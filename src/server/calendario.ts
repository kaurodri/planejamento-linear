import { ehPagamento } from "@/lib/agendamentos";
import { montarCalendario } from "@/lib/calendario";
import { ehCartao } from "@/lib/central";
import { CONTA_PRINCIPAL } from "@/lib/contas";
import { encontrarContas, type Pagamento } from "@/lib/encontrar-contas";
import { emCentavos, ultimoDia } from "@/lib/financas";
import { normalizar } from "@/lib/pilares";
import { lerTabela, naMesmaLeitura } from "./banco";
import { DONO } from "@/lib/perfis";
import { lerPeriodo } from "./periodo";
import { lerContasAPagar } from "./transacoes";

export function lerCalendario(mes: string, hoje: string) {
  return naMesmaLeitura(() => ({
    mes,
    hoje,
    dias: montarCalendario(
      lerPeriodo(mes, hoje),
      lerContasAPagar(DONO, `${mes}-01`, `${mes}-${ultimoDia(mes)}`),
      DONO,
    ),
  }));
}

export type VisaoDoCalendario = ReturnType<typeof lerCalendario>;

/**
 * Lê o histórico inteiro, então só roda a pedido. As compras no cartão ficam de fora: elas já entram
 * na previsão pela fatura, e agendá-las contaria duas vezes.
 */
export function procurarContas(hoje: string) {
  return naMesmaLeitura(() => {
    const lancamentos = lerTabela("lancamentos");
    const jaConhecidas = new Set(
      [
        ...lerTabela("recorrentes"),
        ...lerTabela("agendamentos"),
        // Quem já lançou o próximo mês à mão não precisa do agendamento.
        ...lancamentos.filter((l) => l.data > hoje),
      ].map((x) => normalizar(x.descricao)),
    );
    const historico: Pagamento[] = [
      ...lancamentos.flatMap((l): Pagamento[] =>
        l.tipo === "diario" || (l.tipo === "saida" && ehCartao(l))
          ? []
          : [{ nome: l.descricao, data: l.data, valor: emCentavos(l.valor), tipo: l.tipo, contaId: l.contaId ?? CONTA_PRINCIPAL }],
      ),
      ...lerTabela("transacoes").flatMap((t): Pagamento[] =>
        t.tipo === "transferencia" || ehPagamento(t.id)
          ? []
          : [{ nome: t.descricao, data: t.data, valor: t.valorCentavos, tipo: t.tipo, contaId: t.contaId }],
      ),
    ].filter((p) => p.data <= hoje && p.valor > 0 && p.nome.trim() && !jaConhecidas.has(normalizar(p.nome)));
    return encontrarContas(historico, hoje);
  });
}
