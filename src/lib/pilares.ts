import type { Fatura } from "./faturas";
import { emCentavos } from "./financas";
import { partePorPessoa } from "./recorrentes";

/** Divisão de um pilar, só para organizar: não tem percentual próprio. */
export type Subgaveta = { id: string; nome: string };
type Pilar = { id: string; nome: string; percentual: number; subs?: Subgaveta[] };
type Fixa = { id: string; descricao: string; valor: number };

/** Vale do mês do id (AAAA-MM) até o plano seguinte. */
export type Plano = { id: string; renda: number; fixas: Fixa[]; pilares: Pilar[] };

export type Gasto = {
  id: string;
  mes: string;
  /** Nulo quando o gasto só está em um orçamento. */
  pilarId: string | null;
  /** Subgaveta do pilar; a que não está no plano do mês conta como nenhuma. */
  subId?: string | null;
  /** Orçamento que o gasto também consome. */
  orcamentoId: string | null;
  descricao: string;
  valor: number;
  data: string | null;
  /** Nome da fatura da casa de onde vem; ausente nos gastos lançados à mão. */
  fatura?: string;
};

/** O plano mais recente que já começou no mês; antes do primeiro, vale o primeiro. */
export function planoDoMes(planos: Plano[], mes: string): Plano {
  const ordenados = [...planos].sort((a, b) => a.id.localeCompare(b.id));
  return ordenados.findLast((p) => p.id <= mes) ?? ordenados[0];
}

/** Nome no plano mais recente que tem o pilar. */
export const nomeDoPilar = (planos: Plano[], id: string) =>
  [...planos]
    .sort((a, b) => b.id.localeCompare(a.id))
    .flatMap((p) => p.pilares)
    .find((p) => p.id === id)?.nome ?? "Pilar excluído";

/** Como a categoria aparece nas telas, com a subgaveta quando ela existe no plano. */
export function nomeDaCategoria(planos: Plano[], pilarId: string, subId?: string | null) {
  const sub = [...planos]
    .sort((a, b) => b.id.localeCompare(a.id))
    .flatMap((p) => p.pilares.find((x) => x.id === pilarId)?.subs ?? [])
    .find((s) => s.id === subId);
  return sub ? `${nomeDoPilar(planos, pilarId)} › ${sub.nome}` : nomeDoPilar(planos, pilarId);
}

export const somarValores = (itens: { valor: number }[]) =>
  itens.reduce((soma, i) => soma + emCentavos(i.valor), 0);

/** Os gastos do mês: os lançados à mão e a parte da pessoa nos itens de fatura com categoria. */
export function gastosDoMes(gastos: Gasto[], faturas: Fatura[], mes: string, pessoa: string): Gasto[] {
  const dasFaturas = faturas
    .filter((f) => f.mes === mes)
    .flatMap((f) =>
      f.itens.flatMap((i): Gasto[] => {
        const parte = partePorPessoa(i.valor, i.pessoas).find(([p]) => p === pessoa)?.[1];
        if (!i.pilarId || !parte) return [];
        return [
          {
            id: `${f.id}:${i.id}`,
            mes,
            pilarId: i.pilarId,
            subId: i.subId,
            orcamentoId: null,
            descricao: i.descricao,
            valor: parte / 100,
            data: i.data ?? null,
            fatura: f.nome,
          },
        ];
      }),
    );
  return [...gastos.filter((g) => g.mes === mes), ...dasFaturas];
}

/** Itens em cada subgaveta, na ordem delas e mesmo as vazias; o que ficou fora de todas vem no fim. */
export function porSubgaveta<T extends { subId?: string | null }>(subs: Subgaveta[], itens: T[]) {
  const grupos: { sub: Subgaveta | null; itens: T[] }[] = subs.map((sub) => ({
    sub,
    itens: itens.filter((i) => i.subId === sub.id),
  }));
  const soltos = itens.filter((i) => !subs.some((s) => s.id === i.subId));
  if (soltos.length > 0) grupos.push({ sub: null, itens: soltos });
  return grupos;
}

/**
 * O que gravar para mudar a categoria de um gasto. O que veio de uma fatura muda o item dela; nulo tira a categoria.
 */
export function recategorizar(
  gasto: Gasto,
  faturas: Fatura[],
  pilarId: string | null,
  subId?: string,
): { fatura: Fatura } | { gasto: Gasto } {
  // O id do gasto de fatura é "fatura:item", montado em gastosDoMes.
  const fatura = gasto.fatura ? faturas.find((f) => gasto.id.startsWith(`${f.id}:`)) : undefined;
  if (!fatura) return { gasto: { ...gasto, pilarId, subId: subId ?? null } };
  const itemId = gasto.id.slice(fatura.id.length + 1);
  const itens = fatura.itens.map((i) => (i.id === itemId ? { ...i, pilarId: pilarId ?? undefined, subId } : i));
  return { fatura: { ...fatura, itens } };
}

/** Tira as fixas da renda e divide o resto pelos percentuais. Tudo em centavos. */
export function calcularPilares(plano: Plano, todos: Gasto[]) {
  const gastos = todos.filter((g) => g.pilarId !== null);
  const fixas = somarValores(plano.fixas);
  const aDividir = Math.max(0, emCentavos(plano.renda) - fixas);
  const pilares = plano.pilares.map((pilar) => {
    const itens = gastos.filter((g) => g.pilarId === pilar.id);
    const planejado = Math.round((aDividir * pilar.percentual) / 100);
    const gasto = somarValores(itens);
    return { pilar, itens, planejado, gasto, restou: planejado - gasto };
  });
  return {
    fixas,
    aDividir,
    pilares,
    percentualTotal: plano.pilares.reduce((s, p) => s + p.percentual, 0),
    gasto: somarValores(gastos),
    /** Gastos de um pilar que não existe mais no plano. */
    semPilar: gastos.filter((g) => !plano.pilares.some((p) => p.id === g.pilarId)),
  };
}

export const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** O pilar usado da última vez em um gasto com o mesmo nome, se ainda estiver no plano. */
export function sugerirPilar(descricao: string, gastos: Gasto[], plano: Plano) {
  const nome = normalizar(descricao);
  const anterior = gastos.findLast(
    (g) =>
      plano.pilares.some((p) => p.id === g.pilarId) &&
      ` ${normalizar(g.descricao)} `.includes(` ${nome} `),
  );
  return nome.length >= 3 ? (anterior?.pilarId ?? null) : null;
}
