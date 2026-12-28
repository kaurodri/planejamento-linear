import { idDaOcorrencia, proximoVencimento, type Agendamento } from "@/lib/agendamentos";
import { ultimoDia } from "@/lib/financas";
import { deslocar } from "@/lib/orcamentos";
import { montarWizard } from "@/lib/wizard";
import { lerTabela, naMesmaLeitura } from "./banco";
import { DONO } from "@/lib/perfis";
import { lerPeriodo, saldosConfirmados } from "./periodo";
import { lerContasAPagar } from "./transacoes";

/** O que a tela de contas mostra em um mês. */
export function lerContas(mes: string, hoje: string) {
  return naMesmaLeitura(() => {
    const de = `${mes}-01`;
    const ate = `${mes}-${ultimoDia(mes)}`;
    const aPagar = lerContasAPagar(DONO, de, ate);
    const saldos = new Map(montarWizard(lerPeriodo(mes, hoje), DONO, hoje).contas.map((c) => [c.id, c]));
    const confirmados = hoje.startsWith(mes) ? saldosConfirmados(hoje) : null;

    return {
      mes,
      hoje,
      diasDeAviso: lerTabela("config")[0].diasDeAviso,
      aPagar,
      contas: lerTabela("contas").map((conta) => ({
        ...conta,
        saldoHoje: saldos.get(conta.id)!.saldoHoje,
        /** Sem o que venceu e não foi pago. Nulo quando o mês aberto não é o de hoje. */
        confirmadoHoje: confirmados?.get(conta.id) ?? null,
        saldoNoFim: saldos.get(conta.id)!.saldo,
      })),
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
