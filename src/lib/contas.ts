/** Conta de sempre: os lançamentos, recorrentes e faturas saem dela. */
export const CONTA_PRINCIPAL = "principal";

/** O outro lado de uma compra ou venda de ativo. Não é uma linha da tabela contas. */
export const CONTA_INVESTIMENTOS = "investimentos";
export const NOME_INVESTIMENTOS = "Investimentos";

export type Conta = {
  id: string;
  nome: string;
  tipo: "banco" | "cartao" | "emprestimo" | "investimento";
  moeda: "BRL";
  /** Zero na conta principal: o saldo inicial dela fica em config.periodo. */
  saldoInicialCentavos: number;
};

/** O que os lançamentos não representam: movimento de outra conta e transferência entre contas. */
export type Transacao = {
  id: string;
  contaId: string;
  /** Só nas transferências. */
  contaDestinoId: string | null;
  /** AAAA-MM-DD */
  data: string;
  tipo: "entrada" | "saida" | "transferencia";
  /** Sempre positivo; o tipo diz a direção. */
  valorCentavos: number;
  descricao: string;
  pilarId: string | null;
};

/** Onde a transação é editada. */
export const telaDaTransacao = (t: Transacao) =>
  t.contaId === CONTA_INVESTIMENTOS || t.contaDestinoId === CONTA_INVESTIMENTOS
    ? "/wizard/investimentos"
    : `/wizard/contas?mes=${t.data.slice(0, 7)}`;

/** Quanto a transação muda o saldo da conta, em centavos. */
export function efeitoNaConta(t: Transacao, contaId: string) {
  if (t.contaDestinoId === contaId) return t.valorCentavos;
  if (t.contaId !== contaId) return 0;
  return t.tipo === "entrada" ? t.valorCentavos : -t.valorCentavos;
}
