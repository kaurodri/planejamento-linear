import { CONTA_PRINCIPAL, efeitoNaConta } from "@/lib/contas";
import { partesDaFatura } from "@/lib/faturas";
import { emCentavos, listarMeses, ultimoDia } from "@/lib/financas";
import { lancamentosDeOutrasTelas } from "@/lib/linha-do-tempo";
import { deslocar } from "@/lib/orcamentos";
import { DIAS_DE_ATRASO, type DadosDoPeriodo } from "@/lib/wizard";
import { consultar, lerTabela, naMesmaLeitura } from "./banco";
import { lerContasAPagar, lerMovimentosDeInvestimentos, lerPrevistas, lerTransacoes } from "./transacoes";

/** De quem é o saldo da conta principal. */
export const DONO = "Kauan";

const lerConfig = () => lerTabela("config")[0];

/** Os meses que podem ser abertos e o escolhido. O pedido vem do endereço: só vale se existir. */
export function escolherMes(pedido: string | string[] | undefined, hoje: string) {
  const { inicio, fim } = lerConfig().periodo;
  const meses = listarMeses(inicio, fim);
  return { meses, mes: meses.find((m) => m === pedido) ?? meses.find((m) => m === hoje.slice(0, 7)) ?? meses[0] };
}

/**
 * Lê um único mês. Os movimentos de antes entram já somados, em saldoAnterior. Recorrentes, planos e
 * contas vêm inteiros: são cadastros pequenos, que valem para vários meses.
 */
export function lerPeriodo(mes: string, hoje: string): DadosDoPeriodo {
  return naMesmaLeitura(() => {
    const { periodo, diasDeAviso } = lerConfig();
    const de = `${mes}-01`;
    const ate = `${mes}-${ultimoDia(mes)}`;
    const recorrentes = lerTabela("recorrentes");
    const orcamentos = lerTabela("orcamentos", "WHERE inicio <= ?", ate);
    const vespera = deslocar(de, -1);
    // Fora da tabela transacoes: o que ainda vai vencer e as compras e vendas de ativos.
    const outrasAntes = [...lerPrevistas("", vespera), ...lerMovimentosDeInvestimentos("", vespera)];

    return {
      mes,
      periodo,
      saldoAnterior: saldoAntes(de),
      recorrentes,
      orcamentos,
      lancamentos: lerTabela("lancamentos", "WHERE data BETWEEN ? AND ?", de, ate),
      faturas: lerTabela("faturas", "WHERE mes = ? OR vencimento BETWEEN ? AND ?", mes, de, ate),
      vencimentos: lerContasAPagar(DONO, deslocar(hoje, -DIAS_DE_ATRASO), deslocar(hoje, diasDeAviso)),
      // Os gastos de um orçamento podem ser de dois meses, porque o ciclo não começa no dia 1.
      gastos: lerTabela(
        "gastos",
        "WHERE mes = ? OR orcamentoId IN (SELECT id FROM orcamentos WHERE inicio BETWEEN ? AND ?)",
        mes,
        deslocar(de, -31),
        ate,
      ),
      planos: lerTabela("planos"),
      mesesCasa: lerTabela("mesesCasa", "WHERE id = ?", mes),
      contas: lerTabela("contas").map((conta) => ({ ...conta, saldoAnterior: saldoDaConta(conta.id, de) })),
      transacoes: lerTransacoes(de, ate),
    };

    /** Saldo da conta principal na véspera, em centavos, com as mesmas regras da linha do tempo. */
    function saldoAntes(data: string) {
      const inicio = `${periodo.inicio}-01`;
      const [{ total }] = consultar(
        `SELECT coalesce(sum(CASE tipo WHEN 'saida' THEN -1 ELSE 1 END * CAST(round(valor * 100) AS INTEGER)), 0)
           AS total
         FROM lancamentos WHERE data >= ? AND data < ?`,
        inicio,
        data,
      );
      const dosRecorrentes = lancamentosDeOutrasTelas(DONO, recorrentes, [], periodo)
        .filter((l) => l.data >= inicio && l.data < data)
        .reduce((s, l) => s + (l.tipo === "saida" ? -1 : 1) * emCentavos(l.valor), 0);
      const dasFaturas = lerTabela("faturas", "WHERE vencimento >= ? AND vencimento < ?", inicio, data).reduce(
        (s, f) => s + (partesDaFatura(f).get(DONO) ?? 0),
        0,
      );
      return emCentavos(periodo.saldoInicial) + Number(total) + dosRecorrentes - dasFaturas;
    }

    /** Só o que está em contas e transacoes; na principal, soma-se ao saldoAnterior. */
    function saldoDaConta(id: string, data: string) {
      // O período da linha do tempo só limita a conta principal.
      const desde = id === CONTA_PRINCIPAL ? `${periodo.inicio}-01` : "";
      const [{ total }] = consultar(
        `SELECT saldoInicialCentavos + coalesce((
           SELECT sum(CASE WHEN contaDestinoId = contas.id OR tipo = 'entrada' THEN valorCentavos
                           ELSE -valorCentavos END)
           FROM transacoes
           WHERE (contaId = contas.id OR contaDestinoId = contas.id) AND data >= ? AND data < ?), 0) AS total
         FROM contas WHERE id = ?`,
        desde,
        data,
        id,
      );
      return outrasAntes
        .filter((t) => t.data >= desde)
        .reduce((s, t) => s + efeitoNaConta(t, id), Number(total));
    }
  });
}
