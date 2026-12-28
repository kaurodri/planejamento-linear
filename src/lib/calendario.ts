import type { ContaAPagar } from "./agendamentos";
import { CONTA_INVESTIMENTOS, CONTA_PRINCIPAL, efeitoNaConta, NOME_INVESTIMENTOS } from "./contas";
import { ultimoDia } from "./financas";
import { montarWizard, type DadosDoPeriodo } from "./wizard";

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
  /** Sem as transferências. */
  entradas: number;
  saidas: number;
  /** De 0, sem saídas, a 4, perto do dia de maior saída do mês. */
  nivel: number;
  eventos: Evento[];
  /** O que vence no dia e ainda não tem valor: fica fora da previsão. */
  semValor: string[];
  /** Saldo de cada conta no fim do dia. */
  saldos: { id: string; nome: string; saldo: number }[];
};

/** Um mês dia a dia, com o saldo previsto de cada conta. */
export function montarCalendario(
  p: DadosDoPeriodo,
  aPagar: ContaAPagar[],
  pessoa: string,
  hoje: string,
): DiaDoCalendario[] {
  const { movimentos, saldoAnterior } = montarWizard(p, pessoa, hoje);
  const nomes = new Map([[CONTA_INVESTIMENTOS, NOME_INVESTIMENTOS], ...p.contas.map((c) => [c.id, c.nome] as const)]);
  const transferencias = new Set(p.transacoes.filter((t) => t.tipo === "transferencia").map((t) => t.id));
  const caminho = new Map(
    p.transacoes.map((t) => [
      t.id,
      [t.contaId, t.contaDestinoId].flatMap((id) => (id ? [nomes.get(id)!] : [])).join(" para "),
    ]),
  );

  const eventos = [
    ...movimentos.map((m) => ({ ...m, nome: m.descricao })),
    ...p.transacoes
      .filter((t) => efeitoNaConta(t, CONTA_PRINCIPAL) === 0)
      .map((t) => ({ id: t.id, data: t.data, nome: t.descricao, valor: efeitoNaConta(t, t.contaId) })),
  ].map(({ id, data, nome, valor }) => {
    const transferencia = transferencias.has(id);
    return {
      data,
      evento: {
        id,
        nome,
        valor: transferencia ? Math.abs(valor) : valor,
        transferencia,
        conta: caminho.get(id) ?? nomes.get(CONTA_PRINCIPAL)!,
      },
    };
  });
  const eventosPorDia = Map.groupBy(eventos, (e) => e.data);
  const movimentosPorDia = Map.groupBy(movimentos, (m) => m.data);
  const transacoesPorDia = Map.groupBy(p.transacoes, (t) => t.data);
  const saldos = new Map(p.contas.map((c) => [c.id, c.id === CONTA_PRINCIPAL ? saldoAnterior : c.saldoAnterior]));

  const dias = Array.from({ length: ultimoDia(p.mes) }, (_, i) => {
    const data = `${p.mes}-${String(i + 1).padStart(2, "0")}`;
    const doDia = (eventosPorDia.get(data) ?? []).map((e) => e.evento);
    const reais = doDia.filter((e) => !e.transferencia);
    for (const [id, saldo] of saldos)
      saldos.set(
        id,
        id === CONTA_PRINCIPAL
          ? (movimentosPorDia.get(data) ?? []).reduce((s, m) => s + m.valor, saldo)
          : (transacoesPorDia.get(data) ?? []).reduce((s, t) => s + efeitoNaConta(t, id), saldo),
      );
    return {
      data,
      entradas: reais.reduce((s, e) => s + Math.max(0, e.valor), 0),
      saidas: reais.reduce((s, e) => s + Math.max(0, -e.valor), 0),
      eventos: doDia,
      semValor: aPagar.filter((c) => c.vencimento === data && c.valor === null && !c.paga).map((c) => c.nome),
      saldos: p.contas.map((c) => ({ id: c.id, nome: c.nome, saldo: saldos.get(c.id)! })),
    };
  });
  const maior = Math.max(...dias.map((d) => d.saidas));
  return dias.map((d) => ({ ...d, nivel: d.saidas === 0 ? 0 : Math.ceil((d.saidas / maior) * 4) }));
}
