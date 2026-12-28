import {
  erroDoAgendamento,
  idDaOcorrencia,
  ehPagamento,
  vencimentos,
  type Agendamento,
  type AlvoDePagamento,
} from "@/lib/agendamentos";
import { CONTA_PRINCIPAL, type Conta, type Transacao } from "@/lib/contas";
import { desfazerMes, pagarMes } from "@/lib/recorrentes";
import { consultar, emTransacao, excluirRegistro, lerTabela, salvarItem, salvarRegistro } from "./banco";
import { DONO } from "./periodo";

/* Todas devolvem o que impede de gravar, ou nulo se gravaram. */

const existe = (tabela: "contas" | "transacoes" | "agendamentos", id: string) =>
  lerTabela(tabela, "WHERE id = ?", id).length > 0;

/** Regras comuns às transações e aos agendamentos. */
function erroDasContas({ tipo, contaId, contaDestinoId }: Pick<Transacao, "tipo" | "contaId" | "contaDestinoId">) {
  if (!existe("contas", contaId)) return "Esta conta não existe mais.";
  if (tipo !== "transferencia") return contaDestinoId === null ? null : "Só a transferência tem conta de destino.";
  if (contaDestinoId === null) return "Escolha a conta de destino.";
  if (contaDestinoId === contaId) return "Escolha duas contas diferentes.";
  return existe("contas", contaDestinoId) ? null : "A conta de destino não existe mais.";
}

export function gravarConta(conta: Conta, editar: boolean) {
  return emTransacao(() => {
    if (editar && !existe("contas", conta.id)) return "Esta conta não existe mais.";
    if (!conta.nome.trim()) return "Dê um nome para a conta.";
    if (conta.id === CONTA_PRINCIPAL && conta.saldoInicialCentavos !== 0)
      return "O saldo inicial da conta principal fica no período do planejamento.";
    salvarRegistro("contas", conta);
    return null;
  });
}

export function excluirConta(id: string) {
  return emTransacao(() => {
    if (id === CONTA_PRINCIPAL) return "A conta principal não pode ser excluída.";
    const usa = "WHERE contaId = ? OR contaDestinoId = ?";
    if (lerTabela("transacoes", usa, id, id).length > 0) return "Esta conta tem lançamentos. Exclua-os antes.";
    if (lerTabela("agendamentos", usa, id, id).length > 0) return "Esta conta tem agendamentos. Exclua-os antes.";
    if (lerTabela("operacoes", "WHERE contaId = ?", id).length > 0)
      return "Esta conta tem compras ou vendas de investimento. Exclua-as antes.";
    const orcamento = lerTabela("envelopes").find((e) => e.contas.includes(id));
    if (orcamento) return `O orçamento ${orcamento.nome} filtra por esta conta. Mude o filtro antes.`;
    excluirRegistro("contas", id);
    return null;
  });
}

export function gravarTransacao(t: Transacao, editar: boolean) {
  return emTransacao(() => {
    if (editar && !existe("transacoes", t.id)) return "Este lançamento não existe mais.";
    if (ehPagamento(t.id)) return "Este é um pagamento. Desfaça e marque de novo.";
    if (!t.descricao) return "Dê um nome.";
    if (t.tipo !== "transferencia" && t.contaId === CONTA_PRINCIPAL)
      return "Entradas e saídas da conta principal são lançadas no Planejamento do Kauan.";
    const erro = erroDasContas(t);
    if (erro) return erro;
    salvarRegistro("transacoes", t);
    return null;
  });
}

export const excluirTransacao = (id: string) => excluirRegistro("transacoes", id);

export function gravarAgendamento(a: Agendamento, editar: boolean) {
  return emTransacao(() => {
    const anterior = lerTabela("agendamentos", "WHERE id = ?", a.id).at(0);
    if (editar && !anterior) return "Este agendamento não existe mais.";
    const erro = erroDoAgendamento({ ...a, descricao: a.descricao.trim() }) ?? erroDasContas(a);
    if (erro) return erro;
    // Com outras datas, os pagamentos deixariam de casar com os vencimentos deles.
    const mudouDatas =
      anterior &&
      (anterior.inicio !== a.inicio || anterior.unidade !== a.unidade || anterior.intervalo !== a.intervalo);
    const [{ pagos }] = consultar(
      "SELECT count(*) AS pagos FROM transacoes WHERE substr(id, 1, ?) = ?",
      a.id.length + 1,
      idDaOcorrencia(a.id, ""),
    );
    if (mudouDatas && Number(pagos) > 0)
      return "Este agendamento já tem pagamento. Para mudar as datas, defina o último dia dele e crie outro.";
    salvarRegistro("agendamentos", a);
    return null;
  });
}

/** O que já foi pago continua no histórico. */
export const excluirAgendamento = (id: string) => excluirRegistro("agendamentos", id);

const DA_CASA = "As contas da casa são marcadas como pagas no perfil Casa.";
const SEM_CONTA = "Esta conta não existe mais.";

/** O valor e a data são os do pagamento. A fatura não os usa: ela conta inteira, no vencimento. */
export function pagar(alvo: AlvoDePagamento, valorCentavos: number, data: string) {
  return emTransacao(() => {
    if (alvo.tipo === "fatura") return marcarFatura(alvo.id, true);
    if (alvo.tipo === "recorrente") {
      const r = lerTabela("recorrentes", "WHERE id = ?", alvo.id).at(0);
      if (!r || alvo.mes < r.inicio || (r.fim !== null && alvo.mes > r.fim)) return SEM_CONTA;
      if (r.perfil === "casa") return DA_CASA;
      salvarItem("recorrentes", pagarMes(r, alvo.mes, valorCentavos / 100, data));
      return null;
    }
    const a = lerTabela("agendamentos", "WHERE id = ?", alvo.id).at(0);
    if (!a || vencimentos(a, alvo.vencimento, alvo.vencimento).length === 0) return "Este vencimento não existe mais.";
    salvarRegistro("transacoes", {
      id: idDaOcorrencia(a.id, alvo.vencimento),
      contaId: a.contaId,
      contaDestinoId: a.contaDestinoId,
      data,
      tipo: a.tipo,
      valorCentavos,
      descricao: a.descricao,
      pilarId: null,
    });
    return null;
  });
}

export function desfazerPagamento(alvo: AlvoDePagamento) {
  return emTransacao(() => {
    if (alvo.tipo === "fatura") return marcarFatura(alvo.id, false);
    if (alvo.tipo === "agendamento") {
      excluirTransacao(idDaOcorrencia(alvo.id, alvo.vencimento));
      return null;
    }
    const r = lerTabela("recorrentes", "WHERE id = ?", alvo.id).at(0);
    if (!r) return SEM_CONTA;
    if (r.perfil === "casa") return DA_CASA;
    salvarItem("recorrentes", desfazerMes(r, alvo.mes));
    return null;
  });
}

function marcarFatura(id: string, paga: boolean) {
  const f = lerTabela("faturas", "WHERE id = ?", id).at(0);
  if (!f) return "Esta fatura não existe mais.";
  const outros = f.pagoPor.filter((p) => p !== DONO);
  salvarItem("faturas", { ...f, pagoPor: paga ? [...outros, DONO] : outros });
  return null;
}

export function gravarAntecedencia(diasDeAviso: number) {
  return emTransacao(() => {
    if (diasDeAviso > 60) return "A antecedência vai de 0 a 60 dias.";
    salvarItem("config", { ...lerTabela("config")[0], diasDeAviso });
    return null;
  });
}
