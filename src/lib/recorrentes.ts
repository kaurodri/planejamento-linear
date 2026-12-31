import { CONTA_PRINCIPAL } from "./contas";
import { emCentavos, listarMeses, ultimoDia, type Tipo } from "./financas";
import type { DonoId } from "./perfis";

/** O que muda em um mês específico. Campo ausente segue o padrão do recorrente. */
export type Ajuste = {
  valor?: number | null;
  data?: string | null;
  /** De onde saiu, ou onde entrou, neste mês. */
  contaId?: string;
  pago?: boolean;
  /** O que estava ajustado antes de pagar, para poder desfazer. */
  antes?: Pick<Ajuste, "valor" | "data" | "contaId">;
};

/** Marcar como pago ou trocar a conta não conta como alterar o mês. */
export const alteraOPadrao = (a: Ajuste | undefined) =>
  a?.valor !== undefined || a?.data !== undefined;

export type Recorrente = {
  id: string;
  perfil: DonoId;
  descricao: string;
  tipo: Tipo;
  valor: number;
  /** Dia do mês; nulo quando não há data certa. */
  dia: number | null;
  /** O gasto é de um mês, mas vence no seguinte (ex.: a luz de agosto vence em setembro). */
  mesSeguinte: boolean;
  /** Primeiro mês (AAAA-MM) */
  inicio: string;
  /** Último mês, inclusive; nulo quando não termina. */
  fim: string | null;
  /** Quem paga, em partes iguais. */
  pessoas: string[];
  /** A conta habitual a partir de cada mês (AAAA-MM), em ordem. Antes da primeira, é a principal. */
  contas?: { desde: string; contaId: string }[] | null;
  /** Exceções, por mês (AAAA-MM). */
  ajustes?: Record<string, Ajuste> | null;
  /** Quem está fora da casa em cada mês. Vem de mesesCasa, na leitura, e não é gravado aqui. */
  ausentes?: Record<string, string[]>;
};

export type Ocorrencia = {
  recorrente: Recorrente;
  mes: string;
  /** Quem paga neste mês. */
  pessoas: string[];
  valor: number | null;
  data: string | null;
  contaId: string;
  pago: boolean;
  alterada: boolean;
};

const ativoEm = (r: Recorrente, mes: string) =>
  r.inicio <= mes && (r.fim === null || mes <= r.fim);

/** Data padrão em um mês. O dia 31 vira o último dia nos meses mais curtos. */
function dataPadrao(r: Recorrente, mes: string): string | null {
  if (r.dia === null) return null;
  const [ano, m] = mes.split("-").map(Number);
  const alvo = r.mesSeguinte
    ? new Date(Date.UTC(ano, m, 1)).toISOString().slice(0, 7)
    : mes;
  return `${alvo}-${String(Math.min(r.dia, ultimoDia(alvo))).padStart(2, "0")}`;
}

/** A conta de costume em um mês. */
export const contaHabitual = (r: Recorrente, mes: string) =>
  r.contas?.findLast((c) => c.desde <= mes)?.contaId ?? CONTA_PRINCIPAL;

/** A conta de um mês: a escolhida para ele ou a habitual da época. */
export const contaDoMes = (r: Recorrente, mes: string) => r.ajustes?.[mes]?.contaId ?? contaHabitual(r, mes);

/** Muda a conta habitual de um mês em diante. Os meses já pagos ficam na conta em que estavam. */
export function trocarContaHabitual(r: Recorrente, contaId: string, desde: string): Recorrente {
  const ajustes = Object.fromEntries(
    Object.entries(r.ajustes ?? {}).map(([mes, a]) => [
      mes,
      a.pago && mes >= desde ? { ...a, contaId: contaDoMes(r, mes) } : a,
    ]),
  );
  return { ...r, ajustes, contas: [...(r.contas ?? []).filter((c) => c.desde < desde), { desde, contaId }] };
}

/** Muda o primeiro mês. A conta escolhida desde o começo continua valendo desde o começo. */
export const moverInicio = (r: Recorrente, inicio: string): Recorrente => ({
  ...r,
  inicio,
  contas: r.contas?.map((c, i) => (i === 0 && c.desde === r.inicio && inicio < r.inicio ? { ...c, desde: inicio } : c)),
});

/** Quem divide a conta no mês. Se todos saíram, ela continua com eles, para o valor não sumir. */
function pessoasDoMes(r: Recorrente, mes: string) {
  const presentes = r.pessoas.filter((p) => !r.ausentes?.[mes]?.includes(p));
  return presentes.length > 0 ? presentes : r.pessoas;
}

/** Leva aos recorrentes da casa quem foi removido de cada mês. Toda leitura que divide contas passa por aqui. */
export function comAusencias(
  recorrentes: Recorrente[],
  meses: { id: string; contribuicoes: { pessoa: string; fora?: boolean }[] }[],
): Recorrente[] {
  const fora = meses.flatMap((m): [string, string[]][] => {
    const pessoas = m.contribuicoes.filter((c) => c.fora).map((c) => c.pessoa);
    return pessoas.length > 0 ? [[m.id, pessoas]] : [];
  });
  const ausentes = fora.length > 0 ? Object.fromEntries(fora) : undefined;
  return recorrentes.map((r) => (r.perfil === "casa" && (ausentes || r.ausentes) ? { ...r, ausentes } : r));
}

/** Os recorrentes ativos em um mês, já com os ajustes dele. */
export function ocorrenciasDoMes(recorrentes: Recorrente[], mes: string): Ocorrencia[] {
  return recorrentes
    .filter((r) => ativoEm(r, mes))
    .map((r) => ({
      recorrente: r,
      mes,
      pessoas: pessoasDoMes(r, mes),
      valor: r.valor,
      data: dataPadrao(r, mes),
      pago: false,
      ...r.ajustes?.[mes],
      contaId: contaDoMes(r, mes),
      alterada: alteraOPadrao(r.ajustes?.[mes]),
    }));
}

export const todasOcorrencias = (recorrentes: Recorrente[], inicio: string, fim: string) =>
  listarMeses(inicio, fim).flatMap((mes) => ocorrenciasDoMes(recorrentes, mes));

/** Altera um único mês; nulo volta ao padrão, sem mexer no pago nem na conta. Só guarda o que difere do padrão. */
export function ajustarMes(r: Recorrente, mes: string, mudanca: Ajuste | null): Recorrente {
  const { [mes]: atual, ...ajustes } = r.ajustes ?? {};
  const novo: Ajuste = mudanca === null ? { pago: atual?.pago, contaId: atual?.contaId } : { ...atual, ...mudanca };
  if (novo.valor === r.valor) delete novo.valor;
  if (novo.data === dataPadrao(r, mes)) delete novo.data;
  if (!novo.contaId || novo.contaId === contaHabitual(r, mes)) delete novo.contaId;
  if (!novo.pago) delete novo.pago;
  return {
    ...r,
    ajustes: Object.keys(novo).length > 0 ? { ...ajustes, [mes]: novo } : ajustes,
  };
}

/** Marca o mês como pago, com o valor, a data e a conta do pagamento. */
export function pagarMes(r: Recorrente, mes: string, valor: number, data: string, contaId = contaDoMes(r, mes)) {
  const { pago, antes, ...ajuste } = r.ajustes?.[mes] ?? {};
  return ajustarMes(r, mes, { valor, data, contaId, pago: true, antes: pago ? antes : ajuste });
}

/** Volta o mês ao que era antes de pagar. */
export function desfazerMes(r: Recorrente, mes: string) {
  const { [mes]: atual, ...ajustes } = r.ajustes ?? {};
  return ajustarMes({ ...r, ajustes }, mes, { ...atual?.antes });
}

/** Divide em partes iguais; os centavos que sobram vão para os primeiros. */
export function dividir(centavos: number, partes: number) {
  const base = Math.floor(centavos / partes);
  const resto = centavos - base * partes;
  return Array.from({ length: partes }, (_, i) => base + (i < resto ? 1 : 0));
}

/** Parte de cada pessoa, em centavos. */
export function partePorPessoa(valor: number, pessoas: string[]): [string, number][] {
  const partes = dividir(emCentavos(valor), pessoas.length);
  return pessoas.map((p, i) => [p, partes[i]]);
}
