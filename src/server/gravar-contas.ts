import {
  erroDoAgendamento,
  idDaOcorrencia,
  ehPagamento,
  vencimentos,
  type Agendamento,
  type AlvoDePagamento,
} from "@/lib/agendamentos";
import { CONTA_PRINCIPAL, type Conta, type Transacao } from "@/lib/contas";
import type { Dados } from "@/lib/dados";
import { desfazerParte, pagarParte, type Fatura } from "@/lib/faturas";
import { ajustarMes, desfazerMes, pagarMes } from "@/lib/recorrentes";
import { consultar, emTransacao, excluirRegistro, lerTabela, salvarItem, salvarRegistro } from "./banco";
import { DONO } from "@/lib/perfis";
import { conferir } from "./tabelas";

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

type ComConta = "lancamentos" | "recorrentes" | "faturas";

/** Todas as contas citadas em um registro, inclusive as guardadas para desfazer um pagamento. */
const contasDe = (item: Dados[ComConta][number]) =>
  ("perfil" in item
    ? [
        ...(item.contas ?? []).map((c) => c.contaId),
        ...Object.values(item.ajustes ?? {}).flatMap((a) => [a.contaId, a.antes?.contaId]),
      ]
    : [item.contaId, "itens" in item ? item.contaAntes : null]
  ).filter((id) => id != null);

/** Grava um lançamento, recorrente ou fatura, se as contas dele existirem. */
export function gravarComConta<T extends ComConta>(tabela: T, item: unknown) {
  const conferido = conferir(tabela, item);
  return emTransacao(() => {
    if (!contasDe(conferido).every((id) => existe("contas", id))) return "Esta conta não existe mais.";
    salvarItem(tabela, conferido);
    return null;
  });
}

export function gravarConta(conta: Conta, editar: boolean) {
  return emTransacao(() => {
    if (editar && !existe("contas", conta.id)) return "Esta conta não existe mais.";
    if (!conta.nome.trim()) return "Dê um nome para a conta.";
    if (conta.id === CONTA_PRINCIPAL && conta.saldoInicialCentavos !== 0)
      return "O saldo inicial da conta principal fica no período do planejamento.";
    if (conta.id === CONTA_PRINCIPAL && !conta.somar) return "A conta principal sempre entra na linha do tempo.";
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
    if (lerTabela("lancamentos", "WHERE contaId = ?", id).length > 0)
      return "Esta conta tem lançamentos. Exclua-os antes.";
    const recorrente = lerTabela("recorrentes").find((r) => contasDe(r).includes(id));
    if (recorrente) return `O recorrente ${recorrente.descricao} usa esta conta. Troque a conta dele antes.`;
    const fatura = lerTabela("faturas", "WHERE contaId = ? OR contaAntes = ?", id, id).at(0);
    if (fatura) return `A Fatura ${fatura.nome} usa esta conta. Troque a conta dela antes.`;
    const orcamento = lerTabela("envelopes").find((e) => e.contas.includes(id));
    if (orcamento) return `O orçamento ${orcamento.nome} filtra por esta conta. Mude o filtro antes.`;
    excluirRegistro("contas", id);
    return null;
  });
}

export function gravarTransacao(t: Transacao, editar: boolean) {
  return emTransacao(() => {
    const anterior = lerTabela("transacoes", "WHERE id = ?", t.id).at(0);
    if (editar && !anterior) return "Este lançamento não existe mais.";
    if (ehPagamento(t.id)) return "Este é um pagamento. Desfaça e marque de novo.";
    if (!t.descricao) return "Dê um nome.";
    // Entrada e saída novas ficam em lancamentos. As que já estão aqui continuam, por causa das tags.
    if (!editar && t.tipo !== "transferencia") return "Entradas e saídas são gravadas como lançamento.";
    if (anterior && (anterior.tipo === "transferencia") !== (t.tipo === "transferencia"))
      return "Uma transferência não vira entrada ou saída, nem o contrário. Exclua e lance de novo.";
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

/** O recorrente, se ele existe naquele mês. */
function recorrenteNoMes(id: string, mes: string) {
  const r = lerTabela("recorrentes", "WHERE id = ?", id).at(0);
  return r && mes >= r.inicio && (r.fim === null || mes <= r.fim) ? r : null;
}

/**
 * O valor, a data e a conta são os do pagamento; sem conta, vale a prevista. A fatura só usa a
 * conta: ela conta inteira, no vencimento.
 */
export function pagar(alvo: AlvoDePagamento, valorCentavos: number, data: string, contaId?: string) {
  return emTransacao(() => {
    if (contaId !== undefined && !existe("contas", contaId)) return SEM_CONTA;
    if (alvo.tipo === "fatura") return mudarFatura(alvo.id, (f) => pagarParte(f, DONO, contaId));
    if (alvo.tipo === "recorrente") {
      const r = recorrenteNoMes(alvo.id, alvo.mes);
      if (!r) return SEM_CONTA;
      if (r.perfil === "casa") return DA_CASA;
      salvarItem("recorrentes", pagarMes(r, alvo.mes, valorCentavos / 100, data, contaId));
      return null;
    }
    const a = lerTabela("agendamentos", "WHERE id = ?", alvo.id).at(0);
    if (!a || vencimentos(a, alvo.vencimento, alvo.vencimento).length === 0) return "Este vencimento não existe mais.";
    const origem = contaId ?? a.contaId;
    const erro = erroDasContas({ ...a, contaId: origem });
    if (erro) return erro;
    salvarRegistro("transacoes", {
      id: idDaOcorrencia(a.id, alvo.vencimento),
      contaId: origem,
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
    if (alvo.tipo === "fatura") return mudarFatura(alvo.id, (f) => desfazerParte(f, DONO));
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

function mudarFatura(id: string, mudar: (f: Fatura) => Fatura) {
  const f = lerTabela("faturas", "WHERE id = ?", id).at(0);
  if (!f) return "Esta fatura não existe mais.";
  salvarItem("faturas", mudar(f));
  return null;
}

/** Troca a conta de um único mês, sem marcar como pago. Serve também para a parte do dono na casa. */
export function escolherContaDoMes(id: string, mes: string, contaId: string) {
  return emTransacao(() => {
    if (!existe("contas", contaId)) return SEM_CONTA;
    const r = recorrenteNoMes(id, mes);
    if (!r) return "Este recorrente não existe mais neste mês.";
    salvarItem("recorrentes", ajustarMes(r, mes, { contaId }));
    return null;
  });
}

/** Corrige a conta de um recorrente, fatura ou pagamento de agendamento, a partir do extrato. */
export function trocarConta(ref: string, contaId: string) {
  return emTransacao(() => {
    if (!existe("contas", contaId)) return SEM_CONTA;
    const [tabela, id, mes] = ref.split(":");
    if (tabela === "recorrentes" && mes) return escolherContaDoMes(id, mes, contaId);
    if (tabela === "faturas")
      // Paga, ela guarda a conta de antes, para desfazer continuar valendo.
      return mudarFatura(id, (f) => (f.pagoPor.includes(DONO) ? pagarParte(f, DONO, contaId) : { ...f, contaId }));
    if (tabela !== "transacoes" || !ehPagamento(id)) return "A conta deste movimento não pode ser trocada aqui.";
    const t = lerTabela("transacoes", "WHERE id = ?", id).at(0);
    if (!t) return "Este pagamento não existe mais.";
    const erro = erroDasContas({ ...t, contaId });
    if (erro) return erro;
    salvarRegistro("transacoes", { ...t, contaId });
    return null;
  });
}

export function gravarAntecedencia(diasDeAviso: number) {
  return emTransacao(() => {
    if (diasDeAviso > 60) return "A antecedência vai de 0 a 60 dias.";
    salvarItem("config", { ...lerTabela("config")[0], diasDeAviso });
    return null;
  });
}
