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
  /** Se entra no total da linha do tempo. Reservas e dívidas ficam de fora. */
  somar: boolean;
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
  /** Vencimento agendado que ainda não foi pago. É calculado: o que está gravado já aconteceu. */
  prevista?: true;
};

export const enderecoDoExtrato = (contaId: string, mes: string) => `/wizard/contas/extrato?conta=${contaId}&mes=${mes}`;

/** Onde a transação é editada. */
export const telaDaTransacao = (t: Transacao) =>
  t.contaId === CONTA_INVESTIMENTOS || t.contaDestinoId === CONTA_INVESTIMENTOS
    ? "/wizard/investimentos"
    : t.prevista
      ? `/wizard/contas?mes=${t.data.slice(0, 7)}`
      : enderecoDoExtrato(t.contaId, t.data.slice(0, 7));

/** As contas que entram no total: o dinheiro disponível, sem reservas nem dívidas. */
export const contasDoTotal = (contas: Pick<Conta, "id" | "somar">[]) =>
  contas.filter((c) => c.somar).map((c) => c.id);

/** Quanto a transação muda o total. Entre duas contas somadas, o dinheiro não saiu do lugar. */
export const efeitoNoTotal = (t: Transacao, somadas: string[]) =>
  somadas.reduce((s, id) => s + efeitoNaConta(t, id), 0);

/** Quanto a transação muda o saldo da conta, em centavos. */
export function efeitoNaConta(t: Transacao, contaId: string) {
  if (t.contaDestinoId === contaId) return t.valorCentavos;
  if (t.contaId !== contaId) return 0;
  return t.tipo === "entrada" ? t.valorCentavos : -t.valorCentavos;
}
