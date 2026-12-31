import { emAberto, montarCaixa, type ContasDaLinha } from "@/lib/caixa";
import { CONTA_PRINCIPAL, efeitoNaConta } from "@/lib/contas";
import { emCentavos, listarMeses, ultimoDia } from "@/lib/financas";
import { deslocar } from "@/lib/orcamentos";
import { DONO } from "@/lib/perfis";
import { DIAS_DE_ATRASO, type DadosDoPeriodo } from "@/lib/wizard";
import { consultar, lerRecorrentes, lerTabela, naMesmaLeitura } from "./banco";
import { lerContasAPagar, lerMovimentosDeInvestimentos, lerPrevistas, lerTransacoes } from "./transacoes";

const lerConfig = () => lerTabela("config")[0];

/** Os meses que podem ser abertos e o escolhido. O pedido vem do endereço: só vale se existir. */
export function escolherMes(pedido: string | string[] | undefined, hoje: string) {
  const { inicio, fim } = lerConfig().periodo;
  const meses = listarMeses(inicio, fim);
  return { meses, mes: meses.find((m) => m === pedido) ?? meses.find((m) => m === hoje.slice(0, 7)) ?? meses[0] };
}

/** O saldo de cada conta na véspera da data, em centavos, com as mesmas regras da linha do tempo. */
export function saldosAntes(data: string): Map<string, number> {
  const { periodo } = lerConfig();
  const inicio = `${periodo.inicio}-01`;
  const vespera = deslocar(data, -1);
  // Os lançamentos e as transações são muitos: o banco soma. O resto é calculado, então vem para cá.
  const calculados = montarCaixa(
    {
      periodo,
      lancamentos: [],
      recorrentes: lerRecorrentes(),
      faturas: lerTabela("faturas", "WHERE vencimento < ?", data),
      transacoes: [...lerPrevistas("", vespera), ...lerMovimentosDeInvestimentos("", vespera)],
    },
    DONO,
  ).filter((m) => m.data < data);

  return new Map(
    lerTabela("contas").map(({ id, saldoInicialCentavos }) => {
      const principal = id === CONTA_PRINCIPAL;
      // O período da linha do tempo só limita a conta principal.
      const desde = principal ? inicio : "";
      const [{ total }] = consultar(
        `SELECT
           coalesce((SELECT sum(CASE tipo WHEN 'saida' THEN -1 ELSE 1 END * CAST(round(valor * 100) AS INTEGER))
             FROM lancamentos WHERE coalesce(contaId, ?) = ? AND data >= ? AND data < ?), 0)
           + coalesce((SELECT sum(CASE WHEN contaDestinoId = ? OR tipo = 'entrada' THEN valorCentavos
                                       ELSE -valorCentavos END)
             FROM transacoes WHERE (contaId = ? OR contaDestinoId = ?) AND data >= ? AND data < ?), 0) AS total`,
        CONTA_PRINCIPAL, id, desde, data,
        id, id, id, desde, data,
      );
      return [
        id,
        calculados
          .filter((m) => m.data >= desde)
          .reduce(
            (s, m) => s + efeitoNaConta(m, id),
            Number(total) + (principal ? emCentavos(periodo.saldoInicial) : saldoInicialCentavos),
          ),
      ];
    }),
  );
}

/** Quanto venceu até a data e não foi pago, em cada conta. */
export function emAbertoAte(data: string) {
  const config = lerConfig();
  const { periodo, confirmarDesde } = config;
  const caixa = montarCaixa(
    {
      periodo,
      lancamentos: [],
      recorrentes: lerRecorrentes(),
      faturas: lerTabela("faturas", "WHERE vencimento BETWEEN ? AND ?", confirmarDesde, data),
      transacoes: lerPrevistas(confirmarDesde, data),
    },
    DONO,
  );
  return (contaId: string) => emAberto(caixa, contaId, data, config);
}

/** O saldo de cada conta hoje, só com o que já aconteceu: sem o que venceu e não foi pago. */
export function saldosConfirmados(hoje: string): Map<string, number> {
  const aberto = emAbertoAte(hoje);
  return new Map([...saldosAntes(deslocar(hoje, 1))].map(([id, saldo]) => [id, saldo - aberto(id)]));
}

/** As contas e o que o Wizard move nelas, para a linha do tempo e a Central somarem a Dados. */
export function lerContasDaLinha(): ContasDaLinha {
  return naMesmaLeitura(() => {
    const { periodo, confirmarDesde } = lerConfig();
    const inicio = `${periodo.inicio}-01`;
    const saldos = saldosAntes(inicio);
    return {
      contas: lerTabela("contas").map(({ id, nome, somar }) => ({ id, nome, somar, saldoDePartida: saldos.get(id)! })),
      // Um vencimento de antes do período ainda pode estar em aberto.
      transacoes: lerTransacoes(
        confirmarDesde < inicio ? confirmarDesde : inicio,
        `${periodo.fim}-${ultimoDia(periodo.fim)}`,
      ),
    };
  });
}

/**
 * Lê um único mês. Os movimentos de antes entram já somados, em saldoAnterior. Recorrentes, planos e
 * contas vêm inteiros: são cadastros pequenos, que valem para vários meses.
 */
export function lerPeriodo(mes: string, hoje: string): DadosDoPeriodo {
  return naMesmaLeitura(() => {
    const { periodo, diasDeAviso, vencimentosDaCasa } = lerConfig();
    const primeiroAtraso = deslocar(hoje, -DIAS_DE_ATRASO);
    const de = `${mes}-01`;
    const ate = `${mes}-${ultimoDia(mes)}`;
    const recorrentes = lerRecorrentes();
    const orcamentos = lerTabela("orcamentos", "WHERE inicio <= ?", ate);
    const saldos = saldosAntes(de);

    return {
      mes,
      periodo,
      recorrentes,
      orcamentos,
      lancamentos: lerTabela("lancamentos", "WHERE data BETWEEN ? AND ?", de, ate),
      faturas: lerTabela("faturas", "WHERE mes = ? OR vencimento BETWEEN ? AND ?", mes, de, ate),
      vencimentos: lerContasAPagar(DONO, primeiroAtraso, deslocar(hoje, diasDeAviso)),
      contribuicoesDaCasa: {
        meses: lerTabela("mesesCasa", "WHERE id BETWEEN ? AND ?", primeiroAtraso.slice(0, 7), hoje.slice(0, 7)),
        vencimentos: vencimentosDaCasa,
      },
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
      contas: lerTabela("contas").map((conta) => ({ ...conta, saldoAnterior: saldos.get(conta.id)! })),
      transacoes: lerTransacoes(de, ate),
    };
  });
}
