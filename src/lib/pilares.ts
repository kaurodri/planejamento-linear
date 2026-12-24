import { emCentavos } from "./financas";

type Pilar = { id: string; nome: string; percentual: number };
type Fixa = { id: string; descricao: string; valor: number };

/** Vale do mês do id (AAAA-MM) até o plano seguinte. */
export type Plano = { id: string; renda: number; fixas: Fixa[]; pilares: Pilar[] };

export type Gasto = {
  id: string;
  mes: string;
  /** Nulo quando o gasto só está em um orçamento. */
  pilarId: string | null;
  /** Orçamento que o gasto também consome. */
  orcamentoId: string | null;
  descricao: string;
  valor: number;
  data: string | null;
};

/** O plano mais recente que já começou no mês; antes do primeiro, vale o primeiro. */
export function planoDoMes(planos: Plano[], mes: string): Plano {
  const ordenados = [...planos].sort((a, b) => a.id.localeCompare(b.id));
  return ordenados.findLast((p) => p.id <= mes) ?? ordenados[0];
}

export const somarValores = (itens: { valor: number }[]) =>
  itens.reduce((soma, i) => soma + emCentavos(i.valor), 0);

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
