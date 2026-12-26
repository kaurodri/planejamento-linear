"use server";

import { createHash } from "node:crypto";
import { refresh } from "next/cache";

import type { Dados } from "@/lib/dados";
import type {
  AtualizacaoDaBase,
  EscolhaDeEnvio,
  GrupoDeEnvio,
  OrigemConsolidada,
  PlanoDeEnvio,
  TransacaoLida,
} from "@/lib/extrator";
import type { Fatura } from "@/lib/faturas";
import type { Lancamento } from "@/lib/financas";
import { lerDados, salvarItens } from "./banco";
import { ErroDoExtrator, lerNomesEscolhidos, lerOrigens, resolverNomes } from "./extrator";
import { data, id, lista, logico, mes, nulo, objeto, opcional, texto } from "./validar";

/** Limite de itens de uma fatura, em validar.ts. */
const ITENS_MAXIMO = 1000;

type Grupo = Omit<GrupoDeEnvio, "itens"> & { transacoes: TransacaoLida[] };

const validarEscolhas = lista(
  objeto({
    id,
    fatura: opcional(
      objeto({
        nome: texto,
        mes,
        vencimento: data,
        pessoas: lista(texto, 1),
        casa: logico,
        pilares: lista(nulo(id)),
      }),
    ),
  }),
);

/**
 * Os ids saem do arquivo de origem, então são sempre os mesmos. É assim que um segundo envio
 * reconhece o que já está no banco.
 */
function agrupar(dados: Dados, origens: OrigemConsolidada[]) {
  const { inicio, fim } = dados.config[0].periodo;
  const grupos: Grupo[] = [];
  let creditos = 0;

  for (const origem of origens) {
    const adicionar = (
      destino: GrupoDeEnvio["destino"],
      sufixo: string,
      nome: string,
      transacoes: TransacaoLida[],
    ) => {
      if (transacoes.length === 0) return;
      const datas = transacoes.map((t) => t.data).sort();
      const somar = (sinal: number) =>
        transacoes.reduce((s, t) => s + (t.valor_centavos * sinal > 0 ? t.valor_centavos : 0), 0);
      grupos.push({
        id: `ext-${origem.id}-${sufixo}`,
        destino,
        arquivo: origem.arquivo,
        nome,
        lancamentos: transacoes.length,
        entradas_centavos: somar(1),
        saidas_centavos: somar(-1),
        de: datas[0],
        ate: datas[datas.length - 1],
        fora_do_periodo: datas.filter((d) => d.slice(0, 7) < inicio || d.slice(0, 7) > fim).length,
        transacoes,
      });
    };

    const faturas = new Map<string, TransacaoLida[]>();
    const avulsas: TransacaoLida[] = [];
    for (const t of origem.transacoes) {
      if (t.tipo === "fatura") {
        const nome = t.fatura ?? (t.tipo_documento === "fatura" ? t.emissor : "");
        faturas.set(nome, [...(faturas.get(nome) ?? []), t]);
      } else if (t.tipo === "entrada" && (t.fatura || t.tipo_documento === "fatura")) creditos++;
      else avulsas.push(t);
    }
    for (const [nome, transacoes] of faturas)
      adicionar("faturas", createHash("sha256").update(nome).digest("hex").slice(0, 12), nome, transacoes);
    adicionar("planejamento", "avulsos", "", avulsas);
  }

  return { grupos, creditos };
}

async function montar(dados: Dados, arquivo: string) {
  const origens = (await lerOrigens()).filter((o) => o.id === arquivo);
  const { grupos, creditos } = agrupar(dados, origens);
  const novos = grupos.filter((g) =>
    g.destino === "faturas"
      ? !dados.faturas.some((f) => f.id === g.id)
      : !dados.lancamentos.some((l) => l.id.startsWith(`${g.id}-`)),
  );
  return { novos, creditos, ja_enviados: grupos.length - novos.length };
}

type Escolhidos = Awaited<ReturnType<typeof lerNomesEscolhidos>>;

const identificadorDe = (t: TransacaoLida) => t.descricao_original.slice(0, 300);

/** O nome escolhido na tela Nomes; sem ele, o texto do banco. */
const descricaoDe = (t: TransacaoLida, { nomes }: Escolhidos) =>
  t.estabelecimento && nomes.has(t.estabelecimento) ? t.estabelecimento : identificadorDe(t);

/** O que falta enviar de um arquivo. Não grava nada. */
export async function prepararEnvio(origem: string): Promise<PlanoDeEnvio> {
  const [{ novos, ...resto }, escolhidos] = await Promise.all([
    montar(lerDados(), origem),
    lerNomesEscolhidos(),
  ]);
  return {
    ...resto,
    grupos: novos.map((g) => {
      const { transacoes, ...grupo } = g;
      if (g.destino !== "faturas") return { ...grupo, itens: [] };
      return {
        ...grupo,
        itens: transacoes.map((t) => ({
          data: t.data,
          descricao: descricaoDe(t, escolhidos),
          identificador: identificadorDe(t),
          valor_centavos: Math.abs(t.valor_centavos),
          pilarId: escolhidos.categorias[t.chave ?? ""] ?? null,
        })),
      };
    }),
  };
}

/** Grava os grupos escolhidos, todos ou nenhum. Devolve a mensagem de erro, se houver. */
export async function enviarLancamentos(
  origem: string,
  pedido: EscolhaDeEnvio[],
): Promise<string | null> {
  const escolhas = validarEscolhas(pedido, "escolhas") as EscolhaDeEnvio[];
  const dados = lerDados();
  const { novos } = await montar(dados, origem);
  const escolhidos = await lerNomesEscolhidos();
  const itens: Parameters<typeof salvarItens>[0] = [];

  for (const { id: escolhido, fatura } of escolhas) {
    const grupo = novos.find((g) => g.id === escolhido);
    if (!grupo) return "Os dados mudaram. Feche o painel e abra de novo.";
    const valor = (t: TransacaoLida) => Math.abs(t.valor_centavos) / 100;

    if (grupo.destino === "planejamento") {
      grupo.transacoes.forEach((t, i) =>
        itens.push({
          colecao: "lancamentos",
          item: {
            id: `${grupo.id}-${i}`,
            data: t.data,
            tipo: t.tipo === "entrada" ? "entrada" : "saida",
            valor: valor(t),
            descricao: descricaoDe(t, escolhidos),
          } satisfies Lancamento,
        }),
      );
      continue;
    }
    if (!fatura?.nome.trim()) return "Informe o nome, o mês, o vencimento e quem paga cada fatura.";
    if (!dados.mesesCasa.some((m) => m.id === fatura.mes)) return "Escolha um mês do planejamento da casa.";
    if (grupo.transacoes.length > ITENS_MAXIMO)
      return `A fatura ${fatura.nome} passa de ${ITENS_MAXIMO} itens. Divida o arquivo em partes.`;
    if (fatura.pilares.length !== grupo.transacoes.length)
      return "Os dados mudaram. Feche o painel e abra de novo.";
    itens.push({
      colecao: "faturas",
      item: {
        id: grupo.id,
        nome: fatura.nome.trim(),
        mes: fatura.mes,
        vencimento: fatura.vencimento,
        pagoPor: [],
        itens: grupo.transacoes.map((t, i) => ({
          id: `${grupo.id}-${i}`,
          data: t.data,
          descricao: descricaoDe(t, escolhidos),
          identificador: identificadorDe(t),
          valor: valor(t),
          pilarId: fatura.pilares[i] ?? undefined,
          pessoas: fatura.pessoas,
          casa: fatura.casa,
        })),
      } satisfies Fatura,
    });
  }
  salvarItens(itens);
  refresh();
  return null;
}

/** Conta as repetições de cada par, das maiores para as menores. */
function contar<T extends object>(pares: T[]) {
  const vezes = new Map<string, T & { vezes: number }>();
  for (const par of pares) {
    const chave = JSON.stringify(par);
    vezes.set(chave, { ...par, vezes: (vezes.get(chave)?.vezes ?? 0) + 1 });
  }
  return [...vezes.values()].sort((a, b) => b.vezes - a.vezes);
}

/**
 * Leva os nomes e as categorias atuais da tela Nomes ao que já está no banco: itens de fatura com
 * identificador e lançamentos enviados pelo extrator. Um nome sem categoria não apaga a do item.
 */
export async function atualizarBase(aplicar: boolean): Promise<AtualizacaoDaBase | { erro: string }> {
  const origens = await lerOrigens();
  // Os lançamentos não guardam o texto do banco; ele sai do arquivo de origem.
  const originais = new Map<string, string>(
    agrupar(lerDados(), origens)
      .grupos.filter((g) => g.destino === "planejamento")
      .flatMap((g) => g.transacoes.map((t, i) => [`${g.id}-${i}`, identificadorDe(t)] as const)),
  );
  const { faturas, lancamentos } = lerDados();
  const descricoes = new Set([
    ...faturas.flatMap((f) => f.itens.flatMap((i) => i.identificador ?? [])),
    ...lancamentos.flatMap((l) => originais.get(l.id) ?? []),
  ]);
  let resolvidos: Awaited<ReturnType<typeof resolverNomes>>;
  try {
    resolvidos = await resolverNomes([...descricoes]);
  } catch (erro) {
    if (!(erro instanceof ErroDoExtrator)) throw erro;
    return { erro: erro.message };
  }

  // Lido de novo: o usuário pode ter mudado algo enquanto o Python respondia.
  const atuais = lerDados();
  const mudancas: Parameters<typeof salvarItens>[0] = [];
  const nomes: { de: string; para: string }[] = [];
  const categorias: { nome: string; pilarId: string }[] = [];
  let itens = 0;

  for (const fatura of atuais.faturas) {
    let mudou = false;
    const novos = fatura.itens.map((item) => {
      const novo = resolvidos[item.identificador ?? ""];
      const descricao = novo?.nome ?? item.descricao;
      const pilarId = novo?.categoria ?? item.pilarId;
      if (descricao === item.descricao && pilarId === item.pilarId) return item;
      if (descricao !== item.descricao) nomes.push({ de: item.descricao, para: descricao });
      if (pilarId && pilarId !== item.pilarId) categorias.push({ nome: descricao, pilarId });
      mudou = true;
      itens++;
      return { ...item, descricao, pilarId };
    });
    if (mudou) mudancas.push({ colecao: "faturas", item: { ...fatura, itens: novos } });
  }
  for (const l of atuais.lancamentos) {
    const nome = resolvidos[originais.get(l.id) ?? ""]?.nome;
    if (!nome || nome === l.descricao) continue;
    nomes.push({ de: l.descricao, para: nome });
    mudancas.push({ colecao: "lancamentos", item: { ...l, descricao: nome } });
    itens++;
  }
  if (aplicar === true && mudancas.length > 0) {
    salvarItens(mudancas);
    refresh();
  }
  return { itens, nomes: contar(nomes), categorias: contar(categorias) };
}
