import { ehPagamento, idDaOcorrencia, proximoVencimento, type Agendamento } from "@/lib/agendamentos";
import { ultimoDia } from "@/lib/financas";
import { deslocar } from "@/lib/orcamentos";
import { montarWizard } from "@/lib/wizard";
import { lerTabela, naMesmaLeitura } from "./banco";
import { DONO, lerPeriodo } from "./periodo";
import { lerContasAPagar, lerMovimentosDeInvestimentos } from "./transacoes";

/** O que a tela de contas mostra em um mês. */
export function lerContas(mes: string, hoje: string) {
  return naMesmaLeitura(() => {
    const de = `${mes}-01`;
    const ate = `${mes}-${ultimoDia(mes)}`;
    const aPagar = lerContasAPagar(DONO, de, ate);
    const saldos = new Map(montarWizard(lerPeriodo(mes, hoje), DONO, hoje).contas.map((c) => [c.id, c]));
    const naLista = new Set(aPagar.map((c) => c.id));

    return {
      mes,
      hoje,
      diasDeAviso: lerTabela("config")[0].diasDeAviso,
      aPagar,
      contas: lerTabela("contas").map((conta) => ({
        ...conta,
        saldoHoje: saldos.get(conta.id)!.saldoHoje,
        saldoNoFim: saldos.get(conta.id)!.saldo,
      })),
      // Os pagamentos que já aparecem na lista de contas a pagar não se repetem aqui.
      transacoes: [
        ...lerTabela("transacoes", "WHERE data BETWEEN ? AND ?", de, ate)
          .filter((t) => !naLista.has(`transacoes:${t.id}`))
          .map((t) => ({ ...t, origem: ehPagamento(t.id) ? ("pagamento" as const) : null })),
        ...lerMovimentosDeInvestimentos(de, ate).map((t) => ({ ...t, origem: "investimento" as const })),
      ].sort((a, b) => b.data.localeCompare(a.data)),
      agendamentos: lerTabela("agendamentos").map((agendamento) => ({
        agendamento,
        proximo: proximoEmAberto(agendamento, hoje),
      })),
    };
  });
}

function proximoEmAberto(a: Agendamento, hoje: string) {
  let data = proximoVencimento(a, hoje);
  while (data !== null && lerTabela("transacoes", "WHERE id = ?", idDaOcorrencia(a.id, data)).length > 0)
    data = proximoVencimento(a, deslocar(data, 1));
  return data;
}

export type VisaoDasContas = ReturnType<typeof lerContas>;
