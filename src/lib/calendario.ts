import type { ContaAPagar } from "./agendamentos";
import { montarCaixa, type MovimentoDeCaixa } from "./caixa";
import { CONTA_INVESTIMENTOS, contasDoTotal, efeitoNaConta, efeitoNoTotal, NOME_INVESTIMENTOS } from "./contas";
import { ultimoDia } from "./financas";
import type { DadosDoPeriodo } from "./wizard";

export type Evento = {
  id: string;
  nome: string;
  /** Em centavos; negativo quando sai. Em uma transferência, sempre positivo. */
  valor: number;
  transferencia: boolean;
  conta: string;
};

export type DiaDoCalendario = {
  data: string;
  /** O que passa pelas contas somadas na linha do tempo, sem as transferências. */
  entradas: number;
  saidas: number;
  /** De 0, sem saídas, a 4, perto do dia de maior saída do mês. */
  nivel: number;
  eventos: Evento[];
  /** O que vence no dia e ainda não tem valor: fica fora da previsão. */
  semValor: string[];
  /** Saldo de cada conta no fim do dia. */
  saldos: { id: string; nome: string; somar: boolean; saldo: number }[];
  /** A soma das contas da linha do tempo. */
  total: number;
};

/** Um mês dia a dia, com o saldo previsto de cada conta. */
export function montarCalendario(
  p: DadosDoPeriodo,
  aPagar: ContaAPagar[],
  pessoa: string,
): DiaDoCalendario[] {
  const caixa = montarCaixa(p, pessoa);
  const porDia = Map.groupBy(caixa, (m) => m.data);
  const nomes = new Map([[CONTA_INVESTIMENTOS, NOME_INVESTIMENTOS], ...p.contas.map((c) => [c.id, c.nome] as const)]);
  const paraEvento = (m: MovimentoDeCaixa): Evento => ({
    id: m.id,
    nome: m.descricao,
    valor: m.tipo === "transferencia" ? m.valorCentavos : efeitoNaConta(m, m.contaId),
    transferencia: m.tipo === "transferencia",
    conta: [m.contaId, m.contaDestinoId].flatMap((id) => (id ? [nomes.get(id)!] : [])).join(" para "),
  });
  const somadas = contasDoTotal(p.contas);
  const saldos = new Map(p.contas.map((c) => [c.id, c.saldoAnterior]));

  const dias = Array.from({ length: ultimoDia(p.mes) }, (_, i) => {
    const data = `${p.mes}-${String(i + 1).padStart(2, "0")}`;
    const movimentos = porDia.get(data) ?? [];
    const doDia = movimentos.map(paraEvento);
    const reais = movimentos.filter((m) => m.tipo !== "transferencia").map((m) => efeitoNoTotal(m, somadas));
    for (const [id, saldo] of saldos)
      saldos.set(id, movimentos.reduce((s, m) => s + efeitoNaConta(m, id), saldo));
    return {
      data,
      entradas: reais.reduce((s, e) => s + Math.max(0, e), 0),
      saidas: reais.reduce((s, e) => s + Math.max(0, -e), 0),
      eventos: doDia,
      semValor: aPagar.filter((c) => c.vencimento === data && c.valor === null && !c.paga).map((c) => c.nome),
      saldos: p.contas.map((c) => ({ id: c.id, nome: c.nome, somar: c.somar, saldo: saldos.get(c.id)! })),
      total: somadas.reduce((s, id) => s + saldos.get(id)!, 0),
    };
  });
  const maior = Math.max(...dias.map((d) => d.saidas));
  return dias.map((d) => ({ ...d, nivel: d.saidas === 0 ? 0 : Math.ceil((d.saidas / maior) * 4) }));
}
