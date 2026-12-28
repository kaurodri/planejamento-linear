import { mesesEntre } from "./financas";
import { deslocar, mesmoDia } from "./orcamentos";
import { normalizar } from "./pilares";

/*
 * Orçamentos do Wizard. No código eles se chamam envelopes, porque "orcamentos" já é a tabela dos
 * ciclos avulsos do Kauan. Todos os valores são centavos inteiros.
 */

export type Envelope = {
  id: string;
  nome: string;
  /** despesa: limite de gasto. receita: meta de quanto juntar. */
  tipo: "despesa" | "receita";
  /** Vazio quando não está em um grupo. */
  grupo: string;
  recorrencia: "semanal" | "mensal" | "anual" | "unico";
  /** Primeiro dia do primeiro período (AAAA-MM-DD). */
  inicio: string;
  /** Último dia, inclusive; nulo quando se repete sem fim. */
  fim: string | null;
  /** O que restou, ou faltou, passa para o período seguinte. */
  rollover: boolean;
  /** O que fazer quando o limite é zero. */
  modoZero: "aviso" | "sem-limite";
  /** Desempata a transação que atende a mais de um orçamento. */
  prioridade: "alta" | "normal" | "baixa";
  /** Filtros: basta um valor de cada lista preenchida, mas todas as preenchidas precisam bater. */
  categorias: string[];
  contas: string[];
  tags: string[];
  nomes: string[];
};

/** Vale do período de vigenteDesde até a versão seguinte. */
export type LimiteDeEnvelope = {
  id: string;
  envelopeId: string;
  vigenteDesde: string;
  valorCentavos: number;
};

export type TransferenciaDeEnvelope = {
  id: string;
  deId: string;
  paraId: string;
  data: string;
  valorCentavos: number;
};

/** O que o usuário anotou em uma transação. O id é a ref dela. */
export type Vinculo = { id: string; tags: string[]; envelopeId: string | null };

/** Período encerrado, gravado para o seguinte partir dele. */
export type Fechamento = {
  id: string;
  envelopeId: string;
  inicio: string;
  fim: string;
  limiteCentavos: number;
  recebidoCentavos: number;
  transferidoCentavos: number;
  usadoCentavos: number;
  restouCentavos: number;
};

/** Conta dos itens de fatura nos filtros: o cartão não tem linha na tabela contas. */
export const CONTA_FATURAS = "faturas";

export type TransacaoOrcavel = {
  /** Tabela e id de origem, como "faturas:f1:i3". */
  ref: string;
  /** O dia em que conta. */
  data: string;
  /** Só em gastos e itens de fatura: o dia da compra, que pode ser de outro mês; nulo se não foi informado. */
  compradaEm?: string | null;
  descricao: string;
  valorCentavos: number;
  sentido: "entrada" | "saida";
  pilarId: string | null;
  /** Nula quando a origem não diz de onde saiu. */
  contaId: string | null;
};

export type PeriodoDeEnvelope = { inicio: string; fim: string };

const DIA = 86_400_000;
export const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / DIA);

/** O período que contém a data; nulo antes do início ou depois do fim. */
export function periodoEm(
  e: Pick<Envelope, "inicio" | "fim" | "recorrencia">,
  data: string,
): PeriodoDeEnvelope | null {
  if (data < e.inicio || (e.fim !== null && data > e.fim)) return null;
  if (e.recorrencia === "unico") return { inicio: e.inicio, fim: e.fim ?? "9999-12-31" };
  let inicio: string;
  let proximo: string;
  if (e.recorrencia === "semanal") {
    inicio = deslocar(e.inicio, Math.floor(diasEntre(e.inicio, data) / 7) * 7);
    proximo = deslocar(inicio, 7);
  } else {
    const passo = e.recorrencia === "anual" ? 12 : 1;
    let n = Math.floor(mesesEntre(e.inicio.slice(0, 7), data.slice(0, 7)) / passo);
    if (mesmoDia(e.inicio, n * passo) > data) n--;
    // Sempre a partir do primeiro início: o dia 31 volta a ser 31 depois de fevereiro.
    inicio = mesmoDia(e.inicio, n * passo);
    proximo = mesmoDia(e.inicio, (n + 1) * passo);
  }
  const fim = deslocar(proximo, -1);
  return { inicio, fim: e.fim !== null && e.fim < fim ? e.fim : fim };
}

const PESO = { alta: 0, normal: 1, baixa: 2 };

/**
 * Prepara a escolha do orçamento de cada transação. Uma transação conta em um só: o que o usuário
 * escolheu; senão, o de maior prioridade; no empate, o que filtra por tag, depois por nome, depois o
 * mais antigo.
 */
export function criarClassificador(envelopes: Envelope[]) {
  const conjunto = (itens: string[]) => (itens.length ? new Set(itens.map(normalizar)) : null);
  const especificidade = (e: Envelope) => (e.tags.length ? 0 : e.nomes.length ? 1 : 2);
  const regras = envelopes
    .map((envelope) => ({
      envelope,
      categorias: envelope.categorias.length ? new Set(envelope.categorias) : null,
      contas: envelope.contas.length ? new Set(envelope.contas) : null,
      tags: conjunto(envelope.tags),
      nomes: conjunto(envelope.nomes),
    }))
    .sort(
      (a, b) =>
        PESO[a.envelope.prioridade] - PESO[b.envelope.prioridade] ||
        especificidade(a.envelope) - especificidade(b.envelope),
    )
    .map((regra, ordem) => ({ ...regra, ordem }));

  // Os nomes se repetem muito, e tirar os acentos é a parte cara.
  const normalizados = new Map<string, string>();
  function normalizado(texto: string) {
    let pronto = normalizados.get(texto);
    if (pronto === undefined) normalizados.set(texto, (pronto = normalizar(texto)));
    return pronto;
  }

  // Com centenas de orçamentos, só vale a pena testar os que podem aceitar o nome.
  const porId = new Map(regras.map((r) => [r.envelope.id, r]));
  const semNome = regras.filter((r) => !r.nomes);
  const porNome = new Map<string, typeof regras>();
  for (const r of regras) for (const n of r.nomes ?? []) porNome.set(n, [...(porNome.get(n) ?? []), r]);

  const cabe = ({ envelope: e }: (typeof regras)[number], t: TransacaoOrcavel) =>
    (e.tipo === "despesa") === (t.sentido === "saida") &&
    t.data >= e.inicio &&
    (e.fim === null || t.data <= e.fim);

  return (t: TransacaoOrcavel, vinculo?: Vinculo) => {
    const nome = normalizado(t.descricao);
    const tags = vinculo?.tags.map(normalizado) ?? [];
    const atendidos = [...(porNome.get(nome) ?? []), ...semNome]
      .filter(
        (r) =>
          (r.categorias || r.contas || r.tags || r.nomes) &&
          (!r.categorias || (t.pilarId !== null && r.categorias.has(t.pilarId))) &&
          (!r.contas || (t.contaId !== null && r.contas.has(t.contaId))) &&
          (!r.tags || tags.some((x) => r.tags!.has(x))) &&
          cabe(r, t),
      )
      .sort((a, b) => a.ordem - b.ordem)
      .map((r) => r.envelope.id);
    const manual = vinculo?.envelopeId ? porId.get(vinculo.envelopeId) : undefined;
    const envelopeId = (manual && cabe(manual, t) ? manual.envelope.id : atendidos[0]) ?? null;
    return { envelopeId, outros: atendidos.filter((id) => id !== envelopeId) };
  };
}

export type Saude =
  | "sem-limite"
  | "limite-zero"
  | "no-ritmo"
  | "acelerado"
  | "estourou"
  | "atrasada"
  | "concluida"
  | "nao-atingida";

/** Folga antes de o ritmo virar alerta, em parte do limite. */
const FOLGA = 0.1;

/** Parte do período que já passou, de 0 a 1. Hoje conta inteiro. */
const partePassada = (p: PeriodoDeEnvelope, hoje: string) =>
  hoje < p.inicio ? 0 : hoje > p.fim ? 1 : (diasEntre(p.inicio, hoje) + 1) / (diasEntre(p.inicio, p.fim) + 1);

/** Compara a parte usada com a parte do período que já passou. */
function saudeDe(
  e: Envelope,
  p: PeriodoDeEnvelope,
  { orcado, usado, semLimite }: { orcado: number; usado: number; semLimite: boolean },
  hoje: string,
): Saude {
  const passou = partePassada(p, hoje);
  if (semLimite) return "sem-limite";
  if (e.tipo === "despesa") {
    if (usado > orcado) return "estourou";
    if (orcado === 0) return "limite-zero";
    return usado > orcado * (passou + FOLGA) ? "acelerado" : "no-ritmo";
  }
  if (orcado <= 0 && usado === 0) return "limite-zero";
  if (usado >= orcado) return "concluida";
  if (hoje > p.fim) return "nao-atingida";
  return usado < orcado * (passou - FOLGA) ? "atrasada" : "no-ritmo";
}

export type ResumoDeEnvelope = {
  envelope: Envelope;
  periodo: PeriodoDeEnvelope;
  /** Limite definido para o período. */
  limite: number;
  /** Veio do período anterior, pelo rollover. */
  recebido: number;
  /** Saldo das transferências com outros orçamentos. */
  transferido: number;
  /** Quanto dá para gastar, ou a meta a juntar. */
  orcado: number;
  /** Gasto, nas despesas; salvo, nas receitas. */
  usado: number;
  restou: number;
  /** Quanto pode ir para outro orçamento. */
  disponivel: number;
  semLimite: boolean;
  /** Parte do período que já passou, de 0 a 1. */
  passou: number;
  saude: Saude;
};

type Contexto = {
  limites: LimiteDeEnvelope[];
  transferencias: TransferenciaDeEnvelope[];
  /** Transações já atribuídas a este orçamento. */
  transacoes: Pick<TransacaoOrcavel, "data" | "valorCentavos">[];
  /** Último período gravado antes do pedido, se houver. */
  fechamento?: Fechamento;
  hoje: string;
};

/** Calcula um período. Com rollover, passa antes por todos os que ainda não foram gravados. */
export function resumirEnvelope(e: Envelope, alvo: PeriodoDeEnvelope, c: Contexto) {
  const limites = c.limites
    .filter((l) => l.envelopeId === e.id)
    .sort((a, b) => a.vigenteDesde.localeCompare(b.vigenteDesde));

  function calcular(p: PeriodoDeEnvelope, recebidoAntes: number): ResumoDeEnvelope {
    const dentro = (data: string) => data >= p.inicio && data <= p.fim;
    const limite = (limites.findLast((l) => l.vigenteDesde <= p.inicio) ?? limites[0])?.valorCentavos ?? 0;
    const semLimite = limite === 0 && e.modoZero === "sem-limite";
    const recebido = semLimite ? 0 : recebidoAntes;
    const transferido = c.transferencias
      .filter((t) => dentro(t.data))
      .reduce((s, t) => s + (t.paraId === e.id ? t.valorCentavos : t.deId === e.id ? -t.valorCentavos : 0), 0);
    const somado = c.transacoes.reduce((s, t) => s + (dentro(t.data) ? t.valorCentavos : 0), 0);
    // A transferência muda o "orçado" das despesas e o "salvo" das receitas.
    const despesa = e.tipo === "despesa";
    const orcado = limite + recebido + (despesa ? transferido : 0);
    const usado = somado + (despesa ? 0 : transferido);
    const restou = semLimite ? 0 : orcado - usado;
    return {
      envelope: e,
      periodo: p,
      limite,
      recebido,
      transferido,
      orcado,
      usado,
      restou,
      disponivel: Math.max(0, despesa ? restou : usado),
      semLimite,
      passou: partePassada(p, c.hoje),
      saude: saudeDe(e, p, { orcado, usado, semLimite }, c.hoje),
    };
  }

  if (!e.rollover) return { resumo: calcular(alvo, 0), fechar: null };

  // Basta gravar o último encerrado: ele já traz o saldo de todos os anteriores.
  let fechar: Fechamento | null = null;
  let recebido = c.fechamento?.restouCentavos ?? 0;
  let p = periodoEm(e, c.fechamento ? deslocar(c.fechamento.fim, 1) : e.inicio);
  while (p && p.inicio < alvo.inicio) {
    const r = calcular(p, recebido);
    // Só um período encerrado pode ser gravado; os futuros ainda mudam.
    if (p.fim < c.hoje)
      fechar = {
        id: `${e.id}.${p.inicio}`,
        envelopeId: e.id,
        ...p,
        limiteCentavos: r.limite,
        recebidoCentavos: r.recebido,
        transferidoCentavos: r.transferido,
        usadoCentavos: r.usado,
        restouCentavos: r.restou,
      };
    recebido = r.restou;
    p = periodoEm(e, deslocar(p.fim, 1));
  }
  return { resumo: calcular(alvo, recebido), fechar };
}

/** O período a mostrar em um mês: o de hoje, se for o mês atual; senão, o do último dia. */
export function periodoDoMes(e: Envelope, de: string, ate: string, hoje: string) {
  let dia = hoje >= de && hoje <= ate ? hoje : ate;
  if (dia < e.inicio) dia = e.inicio;
  if (e.fim !== null && dia > e.fim) dia = e.fim;
  const p = periodoEm(e, dia);
  return p && p.inicio <= ate && p.fim >= de ? p : null;
}

/** Soma por grupo, separando despesas de receitas. Os sem grupo ficam no fim. */
export function agrupar(resumos: ResumoDeEnvelope[]) {
  const grupos = Map.groupBy(resumos, (r) => r.envelope.grupo);
  const total = (lista: ResumoDeEnvelope[], tipo: Envelope["tipo"]) => {
    // Um orçamento sem limite deixaria o total sem sentido.
    const doTipo = lista.filter((r) => r.envelope.tipo === tipo && !r.semLimite);
    if (doTipo.length === 0) return null;
    return {
      orcado: doTipo.reduce((s, r) => s + r.orcado, 0),
      usado: doTipo.reduce((s, r) => s + r.usado, 0),
    };
  };
  return [...grupos]
    .map(([nome, itens]) => ({
      nome,
      itens,
      despesa: total(itens, "despesa"),
      receita: total(itens, "receita"),
    }))
    .sort((a, b) => Number(a.nome === "") - Number(b.nome === "") || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Tira espaços, vazios e repetidos ("Viagem" e "viagem" são a mesma). */
export function limparLista(itens: string[]) {
  const vistos = new Map<string, string>();
  for (const item of itens.map((i) => i.trim()))
    if (item && !vistos.has(normalizar(item))) vistos.set(normalizar(item), item);
  return [...vistos.values()];
}

/** O que impede de gravar; nulo se está tudo certo. */
export function erroDoEnvelope(
  e: Envelope,
  anterior: Envelope | null,
  transferencias: TransferenciaDeEnvelope[],
) {
  if (!e.nome.trim()) return "Informe o nome.";
  if (e.recorrencia === "unico" && e.fim === null) return "Informe o último dia do orçamento único.";
  if (e.fim !== null && e.fim < e.inicio) return "O último dia vem antes do primeiro.";
  if (e.tipo === "despesa" && ![e.categorias, e.contas, e.tags, e.nomes].some((f) => f.length > 0))
    return "Escolha ao menos um filtro: categoria, conta, tag ou nome.";
  if (
    anterior &&
    (anterior.tipo !== e.tipo || anterior.recorrencia !== e.recorrencia || anterior.inicio !== e.inicio)
  )
    return "Tipo, repetição e primeiro dia não mudam depois de criar. Crie outro orçamento.";
  if (e.fim !== null && transferencias.some((t) => (t.deId === e.id || t.paraId === e.id) && t.data > e.fim!))
    return "Há transferências depois do novo último dia. Desfaça-as antes.";
  return null;
}
