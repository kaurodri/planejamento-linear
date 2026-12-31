import { ehPagamento } from "@/lib/agendamentos";
import { estaConfirmado, montarCaixa, type MovimentoDeCaixa } from "@/lib/caixa";
import {
  CONTA_INVESTIMENTOS,
  CONTA_PRINCIPAL,
  efeitoNaConta,
  NOME_INVESTIMENTOS,
  type Transacao,
} from "@/lib/contas";
import { ultimoDia, type Lancamento } from "@/lib/financas";
import { deslocar } from "@/lib/orcamentos";
import { DONO } from "@/lib/perfis";
import { lerRecorrentes, lerTabela, naMesmaLeitura } from "./banco";
import { emAbertoAte, saldosAntes } from "./periodo";
import { lerTransacoes } from "./transacoes";

/** Como um movimento muda no extrato: por inteiro ou só a conta. */
export type Edicao =
  | { tipo: "lancamento"; lancamento: Lancamento }
  | { tipo: "transacao"; transacao: Transacao }
  | { tipo: "conta"; contaId: string; contaDestinoId: string | null; pagamento: boolean };

function comoEditar(m: MovimentoDeCaixa): Edicao | null {
  const [tabela] = m.ref.split(":");
  if (tabela === "lancamentos") return { tipo: "lancamento", lancamento: m.lancamento! };
  if (tabela === "transacoes") {
    // Compra e venda de ativo se mudam em Investimentos; um vencimento em aberto, em Contas.
    if (m.contaId === CONTA_INVESTIMENTOS || m.contaDestinoId === CONTA_INVESTIMENTOS || m.prevista) return null;
    if (!ehPagamento(m.id)) {
      const { id, tipo, contaId, contaDestinoId, data, valorCentavos, descricao, pilarId } = m;
      return { tipo: "transacao", transacao: { id, tipo, contaId, contaDestinoId, data, valorCentavos, descricao, pilarId } };
    }
  }
  return { tipo: "conta", contaId: m.contaId, contaDestinoId: m.contaDestinoId, pagamento: tabela === "transacoes" };
}

/** O extrato de uma conta em um mês. A conta vem do endereço: se não existir, vale a principal. */
export function lerExtrato(contaPedida: unknown, mes: string, hoje: string) {
  return naMesmaLeitura(() => {
    const { periodo, confirmarDesde } = lerTabela("config")[0];
    const contas = lerTabela("contas");
    const conta = contas.find((c) => c.id === contaPedida) ?? contas.find((c) => c.id === CONTA_PRINCIPAL)!;
    const nomes = new Map([[CONTA_INVESTIMENTOS, NOME_INVESTIMENTOS], ...contas.map((c) => [c.id, c.nome] as const)]);
    const de = `${mes}-01`;
    const ate = `${mes}-${ultimoDia(mes)}`;

    const doMes = montarCaixa(
      {
        periodo,
        lancamentos: lerTabela("lancamentos", "WHERE data BETWEEN ? AND ?", de, ate),
        recorrentes: lerRecorrentes(),
        faturas: lerTabela("faturas", "WHERE vencimento BETWEEN ? AND ?", de, ate),
        transacoes: lerTransacoes(de, ate),
      },
      DONO,
    )
      .filter((m) => m.data >= de && m.data <= ate && efeitoNaConta(m, conta.id) !== 0)
      .sort((a, b) => a.data.localeCompare(b.data));

    // Um mês que ainda não chegou é todo previsão: ele parte do saldo previsto.
    const futuro = de > hoje;
    const emAbertoAntes = futuro ? 0 : emAbertoAte(deslocar(de, -1))(conta.id);
    const anterior = saldosAntes(de).get(conta.id)! - emAbertoAntes;

    let saldo = anterior;
    const comSaldo = (m: MovimentoDeCaixa) => {
      const valor = efeitoNaConta(m, conta.id);
      const outra = m.contaId === conta.id ? m.contaDestinoId : m.contaId;
      saldo += valor;
      return {
        ref: m.ref,
        id: m.id,
        data: m.data,
        descricao: m.descricao,
        /** Em centavos; negativo quando sai da conta. */
        valor,
        /** O saldo da conta depois deste movimento. */
        saldo,
        /** Só nas transferências: o nome do outro lado. */
        outraConta: m.tipo === "transferencia" && outra ? nomes.get(outra)! : null,
        /** Venceu e não foi marcado como pago. */
        vencida: m.pendente && m.data < hoje && m.data >= confirmarDesde,
        href: m.href,
        edicao: comoEditar(m),
      };
    };
    const feito = (m: MovimentoDeCaixa) => estaConfirmado(m, hoje, confirmarDesde);
    const confirmados = doMes.filter(feito).map(comSaldo);
    const confirmado = futuro ? null : saldo;
    saldo += emAbertoAntes;
    const previstos = doMes.filter((m) => !feito(m)).map(comSaldo);

    return {
      mes,
      hoje,
      conta,
      contas,
      /** Só com o confirmado, ou o previsto se o mês ainda não chegou. */
      anterior,
      confirmados,
      /** Depois do último movimento confirmado; nulo se o mês ainda não chegou. */
      confirmado,
      /** O que venceu em meses anteriores e não foi pago. */
      emAbertoAntes,
      previstos,
      fim: saldo,
    };
  });
}

export type VisaoDoExtrato = ReturnType<typeof lerExtrato>;
export type LinhaDoExtrato = VisaoDoExtrato["confirmados"][number];
