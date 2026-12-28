import { emCentavos, somarMeses, ultimoDia } from "./financas";
import { dividir } from "./recorrentes";
import { somarValores, type Gasto } from "./pilares";

export type Orcamento = {
  id: string;
  nome: string;
  limite: number;
  /** Primeiro dia do ciclo; ele termina na véspera do mesmo dia do mês seguinte. */
  inicio: string;
  /** Divide o limite em 5 semanas; o que sobra (ou falta) passa para a seguinte. */
  semanal: boolean;
};

const SEMANAS = 5;
const DIA = 86_400_000;

/** A data, n dias depois (ou antes, se n for negativo). */
export const deslocar = (data: string, dias: number) =>
  new Date(Date.parse(data) + dias * DIA).toISOString().slice(0, 10);

/** Mesmo dia, n meses depois. O dia 31 vira o último dia nos meses mais curtos. */
export function mesmoDia(data: string, n: number) {
  const mes = somarMeses(data.slice(0, 7), n);
  const dia = Math.min(Number(data.slice(8)), ultimoDia(mes));
  return `${mes}-${String(dia).padStart(2, "0")}`;
}

export const fimDoCiclo = (inicio: string) => deslocar(mesmoDia(inicio, 1), -1);

/** Início do próximo ciclo: o que contém hoje ou, se já for este, o seguinte. */
export function proximoCiclo(inicio: string, hoje: string) {
  let n = 1;
  while (mesmoDia(inicio, n + 1) <= hoje) n++;
  return mesmoDia(inicio, n);
}

/** Orçamentos cujo ciclo toca o mês, em centavos. */
export const orcamentosDoMes = (orcamentos: Orcamento[], gastos: Gasto[], mes: string) =>
  orcamentos
    .filter((o) => o.inicio.slice(0, 7) <= mes && fimDoCiclo(o.inicio).slice(0, 7) >= mes)
    .map((o) => ({
      id: o.id,
      nome: o.nome,
      limite: emCentavos(o.limite),
      gasto: somarValores(gastos.filter((g) => g.orcamentoId === o.id)),
    }));

export function calcularSemanas({ inicio, limite }: Orcamento, gastos: Gasto[]) {
  const cotas = dividir(emCentavos(limite), SEMANAS);
  const fim = fimDoCiclo(inicio);
  let restou = 0;
  return cotas.map((cota, i) => {
    const de = deslocar(inicio, i * 7);
    const ate = i === SEMANAS - 1 ? fim : deslocar(de, 6);
    const itens = gastos.filter((g) => g.data !== null && g.data >= de && g.data <= ate);
    const disponivel = restou + cota;
    const gasto = somarValores(itens);
    restou = disponivel - gasto;
    return { de, ate, disponivel, gasto, restou };
  });
}
