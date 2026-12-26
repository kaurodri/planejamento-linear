"use server";

import { createHash } from "node:crypto";
import { refresh } from "next/cache";

import type { Dados } from "@/lib/dados";
import type { EscolhaDeEnvio, GrupoDeEnvio, PlanoDeEnvio, TransacaoLida } from "@/lib/extrator";
import type { Fatura } from "@/lib/faturas";
import type { Lancamento } from "@/lib/financas";
import { lerDados, salvarItens } from "./banco";
import { lerNomesEscolhidos, lerOrigens } from "./extrator";
import { data, id, lista, logico, mes, objeto, opcional, texto } from "./validar";

/** Limite de itens de uma fatura, em validar.ts. */
const ITENS_MAXIMO = 1000;

type Grupo = GrupoDeEnvio & { transacoes: TransacaoLida[] };

const validarEscolhas = lista(
  objeto({
    id,
    fatura: opcional(
      objeto({ nome: texto, mes, vencimento: data, pessoas: lista(texto, 1), casa: logico }),
    ),
  }),
);

/**
 * Os ids saem do arquivo de origem, então são sempre os mesmos. É assim que um segundo envio
 * reconhece o que já está no banco.
 */
async function montar(dados: Dados, arquivo: string) {
  const { inicio, fim } = dados.config[0].periodo;
  const grupos: Grupo[] = [];
  let creditos = 0;

  for (const origem of (await lerOrigens()).filter((o) => o.id === arquivo)) {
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

  const novos = grupos.filter((g) =>
    g.destino === "faturas"
      ? !dados.faturas.some((f) => f.id === g.id)
      : !dados.lancamentos.some((l) => l.id.startsWith(`${g.id}-`)),
  );
  return { novos, creditos, ja_enviados: grupos.length - novos.length };
}

/** O que falta enviar de um arquivo. Não grava nada. */
export async function prepararEnvio(origem: string): Promise<PlanoDeEnvio> {
  const { novos, ...resto } = await montar(lerDados(), origem);
  return {
    ...resto,
    grupos: novos.map((g) => {
      const { transacoes, ...grupo } = g;
      void transacoes;
      return grupo;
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
  const nomes = await lerNomesEscolhidos();
  const itens: Parameters<typeof salvarItens>[0] = [];

  for (const { id: escolhido, fatura } of escolhas) {
    const grupo = novos.find((g) => g.id === escolhido);
    if (!grupo) return "Os dados mudaram. Feche o painel e abra de novo.";
    const valor = (t: TransacaoLida) => Math.abs(t.valor_centavos) / 100;
    // O nome escolhido na tela Nomes; sem ele, o texto do banco.
    const descricao = ({ estabelecimento: e, descricao_original }: TransacaoLida) =>
      e && nomes.has(e) ? e : descricao_original.slice(0, 300);

    if (grupo.destino === "planejamento") {
      grupo.transacoes.forEach((t, i) =>
        itens.push({
          colecao: "lancamentos",
          item: {
            id: `${grupo.id}-${i}`,
            data: t.data,
            tipo: t.tipo === "entrada" ? "entrada" : "saida",
            valor: valor(t),
            descricao: descricao(t),
          } satisfies Lancamento,
        }),
      );
      continue;
    }
    if (!fatura?.nome.trim()) return "Informe o nome, o mês, o vencimento e quem paga cada fatura.";
    if (!dados.mesesCasa.some((m) => m.id === fatura.mes)) return "Escolha um mês do planejamento da casa.";
    if (grupo.transacoes.length > ITENS_MAXIMO)
      return `A fatura ${fatura.nome} passa de ${ITENS_MAXIMO} itens. Divida o arquivo em partes.`;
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
          descricao: descricao(t),
          valor: valor(t),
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
