import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { idDaOcorrencia, vencimentos, type Agendamento } from "@/lib/agendamentos";
import { montarCentral } from "@/lib/central";
import { calcularMeses, lerCentavos } from "@/lib/financas";
import { lancamentosDeOutrasTelas } from "@/lib/linha-do-tempo";
import { montarWizard } from "@/lib/wizard";
import { emTransacao, lerDados, lerTabela, salvarItem, salvarItens, salvarRegistro } from "@/server/banco";
import { lerContas } from "@/server/contas";
import {
  desfazerPagamento,
  excluirAgendamento,
  excluirConta,
  gravarAgendamento,
  gravarAntecedencia,
  gravarConta,
  gravarTransacao,
  pagar,
} from "@/server/gravar-contas";
import { gravarEnvelope } from "@/server/gravar-orcamentos";
import { lerOrcamentos } from "@/server/orcamentos";
import { lerPeriodo } from "@/server/periodo";
import { lerLancamentosDoWizard } from "@/server/transacoes";
import { bancoDeTeste, semear } from "./apoio";

const HOJE = "2026-06-15";
let banco: ReturnType<typeof bancoDeTeste>;
beforeEach(() => {
  banco = bancoDeTeste();
  semear(0);
  salvarItens(lerDados().faturas.map((f) => ({ colecao: "faturas", item: { ...f, itens: [] } })));
  gravarConta({ id: "poupanca", nome: "Poupança", tipo: "banco", moeda: "BRL", saldoInicialCentavos: 1000 }, false);
});
afterEach(() => banco.limpar());

const agendamento = (mudanca: Partial<Agendamento> = {}): Agendamento => ({
  id: "ipva", descricao: "IPVA", tipo: "saida", contaId: "principal", contaDestinoId: null,
  valorCentavos: 10_000, inicio: "2026-06-18", fim: null, unidade: "ano", intervalo: 1, ...mudanca,
});
const agendar = (mudanca: Partial<Agendamento> = {}) =>
  assert.equal(gravarAgendamento(agendamento(mudanca), false), null);
const abrir = (mes: string, hoje = HOJE) => montarWizard(lerPeriodo(mes, hoje), "Kauan", hoje);
const textos = (hoje = HOJE) => abrir("2026-06", hoje).avisos.map((a) => a.texto).join("\n");
const alvo = (vencimento = "2026-06-18", id = "ipva") => ({ tipo: "agendamento", id, vencimento }) as const;

test("BIL-AC-01 vencimentos por semana, mês, ano, uma vez e personalizado", () => {
  const datas = (m: Partial<Agendamento>, de: string, ate: string) => vencimentos(agendamento(m), de, ate);
  assert.deepEqual(datas({ unidade: "semana" }, "2026-07-01", "2026-07-15"), ["2026-07-02", "2026-07-09"]);
  assert.deepEqual(datas({ unidade: "semana", intervalo: 2 }, "2026-06-01", "2026-07-20"), ["2026-06-18", "2026-07-02", "2026-07-16"]);
  assert.deepEqual(datas({ unidade: "dia", intervalo: 10 }, "2026-07-01", "2026-07-20"), ["2026-07-08", "2026-07-18"]);
  assert.deepEqual(datas({}, "2026-01-01", "2028-12-31"), ["2026-06-18", "2027-06-18", "2028-06-18"]);
  assert.deepEqual(datas({ unidade: "unico" }, "2026-01-01", "2028-12-31"), ["2026-06-18"]);
  assert.deepEqual(datas({ unidade: "mes", fim: "2026-08-17" }, "2026-01-01", "2028-12-31"), ["2026-06-18", "2026-07-18"]);
  // O dia 31 volta depois de um mês curto.
  assert.deepEqual(datas({ unidade: "mes", inicio: "2026-01-31" }, "2026-02-01", "2026-04-01"), ["2026-02-28", "2026-03-31"]);
  // Bissexto.
  assert.deepEqual(datas({ inicio: "2024-02-29" }, "2025-01-01", "2028-12-31"), ["2025-02-28", "2026-02-28", "2027-02-28", "2028-02-29"]);
});

test("BIL-EC-01 vencimento no fim de semana não muda de data", () => {
  // 20 de junho de 2026 é um sábado.
  assert.deepEqual(vencimentos(agendamento({ inicio: "2026-06-20" }), "2026-06-01", "2026-06-30"), ["2026-06-20"]);
});

test("BIL-AC-01 BIL-FR-01 o agendamento entra na previsão, mês a mês", () => {
  const [junho, julho] = [abrir("2026-06"), abrir("2026-07")];
  agendar({ unidade: "semana" });
  assert.equal(abrir("2026-06").restou, junho.restou - 20_000);
  assert.equal(abrir("2026-07").saldoAnterior, julho.saldoAnterior - 20_000);
  assert.equal(abrir("2026-07").restou, julho.restou - 70_000);
});

test("BIL-EC-02 item sem valor aparece na lista e nos avisos, fora da previsão", () => {
  const antes = abrir("2026-06").restou;
  agendar({ valorCentavos: null });
  assert.equal(abrir("2026-06").restou, antes);
  const item = lerContas("2026-06", HOJE).aPagar.find((c) => c.nome === "IPVA");
  assert.equal(item?.valor, null);
  assert.match(textos(), /IPVA \(sem valor\) vence em 18/);
  assert.equal(pagar(alvo(), 7_000, "2026-06-15"), null);
  assert.equal(abrir("2026-06").restou, antes - 7_000);
});

test("BIL-FR-02 marcar como paga usa o valor e a data reais e tira o aviso", () => {
  const [junho, julho] = [abrir("2026-06"), abrir("2026-07")];
  agendar();
  assert.match(textos(), /IPVA.*vence em 18/);
  assert.equal(pagar(alvo(), 12_000, "2026-07-01"), null);
  assert.doesNotMatch(textos(), /IPVA/);
  assert.equal(abrir("2026-06").restou, junho.restou);
  assert.equal(abrir("2026-07").restou, julho.restou - 12_000);
  const item = lerContas("2026-06", HOJE).aPagar.find((c) => c.nome === "IPVA")!;
  assert.deepEqual([item.paga, item.valor, item.vencimento], [true, 12_000, "2026-06-18"]);
  assert.equal(lerContas("2026-06", HOJE).agendamentos[0].proximo, "2027-06-18");
  // Pagar de novo não duplica.
  pagar(alvo(), 12_000, "2026-07-01");
  assert.equal(lerTabela("transacoes").length, 1);
  assert.equal(desfazerPagamento(alvo()), null);
  assert.match(textos(), /IPVA.*vence em 18/);
  assert.equal(abrir("2026-06").restou, junho.restou - 10_000);
});

test("BIL-FR-02 só paga um vencimento que existe", () => {
  agendar();
  assert.match(pagar(alvo("2026-06-19"), 100, HOJE)!, /não existe/);
  assert.match(pagar(alvo("2026-06-18", "outro"), 100, HOJE)!, /não existe/);
  assert.equal(lerTabela("transacoes").length, 0);
});

test("BIL-FR-02 recorrente próprio: pagar ajusta o mês e desfazer devolve o ajuste de antes", () => {
  const net = {
    id: "net", perfil: "kauan", descricao: "Internet", tipo: "saida", valor: 50, dia: 10, mesSeguinte: false,
    inicio: "2026-06", fim: null, pessoas: ["Kauan"], ajustes: { "2026-06": { valor: 55 } },
  } as const;
  salvarItem("recorrentes", net);
  const conta = { tipo: "recorrente", id: "net", mes: "2026-06" } as const;
  const antes = abrir("2026-06").restou;
  assert.match(textos(), /Internet.*venceu em 10/);
  assert.equal(pagar(conta, 6_000, "2026-06-12"), null);
  assert.equal(pagar(conta, 6_100, "2026-06-13"), null);
  assert.doesNotMatch(textos(), /Internet/);
  assert.equal(abrir("2026-06").restou, antes - 600);
  assert.ok(abrir("2026-06").movimentos.some((m) => m.descricao === "Internet" && m.data === "2026-06-13"));
  assert.equal(desfazerPagamento(conta), null);
  assert.deepEqual(lerDados().recorrentes.find((r) => r.id === "net")!.ajustes, net.ajustes);
});

test("BIL-FR-02 BIL-FR-04 fatura: marca só a parte do Kauan; conta da casa se marca em Casa", () => {
  salvarItem("faturas", {
    id: "nu", nome: "Nu", mes: "2026-06", vencimento: "2026-06-16", pagoPor: ["Erick"],
    itens: [{ id: "i", descricao: "x", valor: 20, pessoas: ["Kauan", "Erick"], casa: true }],
  });
  assert.match(textos(), /Fatura Nu.*16/);
  assert.equal(pagar({ tipo: "fatura", id: "nu" }, 1, HOJE), null);
  assert.doesNotMatch(textos(), /Fatura Nu/);
  const pagoPor = () => lerDados().faturas.find((f) => f.id === "nu")!.pagoPor;
  assert.deepEqual(pagoPor(), ["Erick", "Kauan"]);
  assert.equal(desfazerPagamento({ tipo: "fatura", id: "nu" }), null);
  assert.deepEqual(pagoPor(), ["Erick"]);

  const luz = lerContas("2026-05", HOJE).aPagar.find((c) => c.nome === "Luz")!;
  assert.deepEqual([luz.alvo, luz.href], [null, "/casa"]);
  assert.match(pagar({ tipo: "recorrente", id: "luz", mes: "2026-04" }, 100, HOJE)!, /Casa/);
});

test("BIL-EC-04 conta vencida e não paga continua na previsão, no dia do vencimento", () => {
  const antes = abrir("2026-06", "2026-06-30").restou;
  agendar();
  const mes = abrir("2026-06", "2026-06-30");
  assert.equal(mes.restou, antes - 10_000);
  assert.equal(mes.movimentos.find((m) => m.descricao === "IPVA")!.data, "2026-06-18");
});

test("BIL-EC-05 mudar ou excluir um agendamento não altera o que já foi pago", () => {
  agendar({ unidade: "mes" });
  assert.equal(pagar(alvo(), 9_000, "2026-06-17"), null);
  const pago = () => lerTabela("transacoes").map((t) => [t.descricao, t.valorCentavos, t.data]);
  const antes = pago();
  assert.equal(antes.length, 1);
  assert.equal(gravarAgendamento(agendamento({ unidade: "mes", valorCentavos: 20_000 }), true), null);
  assert.deepEqual(pago(), antes);
  assert.notEqual(gravarAgendamento(agendamento({ unidade: "mes", inicio: "2026-06-20" }), true), null);
  excluirAgendamento("ipva");
  assert.deepEqual(pago(), antes);
});

test("BIL-AC-02 a antecedência do aviso é configurável", () => {
  agendar({ inicio: "2026-06-25" });
  assert.doesNotMatch(textos(), /IPVA/);
  gravarAntecedencia(10);
  assert.match(textos(), /IPVA.*vence em 25/);
  gravarAntecedencia(0);
  assert.doesNotMatch(textos(), /IPVA/);
  assert.match(textos("2026-06-25"), /IPVA.*vence hoje/);
});

test("BIL-EC-03 transferência agendada muda as duas contas e não é entrada nem saída", () => {
  const antes = abrir("2026-06");
  agendar({ tipo: "transferencia", contaDestinoId: "poupanca" });
  const depois = abrir("2026-06");
  assert.deepEqual([depois.entradas, depois.saidas], [antes.entradas, antes.saidas]);
  assert.deepEqual(depois.contas.map((c) => c.saldo), [antes.restou - 10_000, 11_000]);
  assert.deepEqual(depois.contas.map((c) => c.saldoHoje), [antes.restou, 1_000]);
});

test("DOM-05 a linha do tempo e a Central do Kauan fecham com o mesmo saldo do Wizard", () => {
  agendar({ unidade: "semana" });
  agendar({ id: "guardar", tipo: "transferencia", contaDestinoId: "poupanca", unidade: "mes" });
  agendar({ id: "fora", contaId: "poupanca", unidade: "mes" });
  pagar(alvo(), 12_345, "2026-07-03");
  const dados = lerDados();
  const doWizard = lerLancamentosDoWizard();
  const { periodo } = dados.config[0];
  const linha = calcularMeses(
    [...dados.lancamentos, ...lancamentosDeOutrasTelas("Kauan", dados.recorrentes, dados.faturas, periodo), ...doWizard],
    periodo,
  );
  const central = montarCentral(dados, "Kauan", HOJE, doWizard);
  for (const [i, mes] of linha.entries()) {
    assert.equal(abrir(mes.id).restou, mes.restou, mes.id);
    assert.equal(central[i].restou, mes.restou, mes.id);
  }
});

test("CON-05 mudar ou excluir um agendamento não mexe no que já foi pago", () => {
  agendar({ unidade: "semana" });
  pagar(alvo(), 10_000, "2026-06-18");
  assert.match(gravarAgendamento(agendamento({ unidade: "mes" }), true)!, /já tem pagamento/);
  assert.equal(gravarAgendamento(agendamento({ unidade: "semana", valorCentavos: 99 }), true), null);
  assert.equal(lerTabela("transacoes")[0].valorCentavos, 10_000);
  excluirAgendamento("ipva");
  assert.deepEqual(lerTabela("transacoes").map((t) => t.id), [idDaOcorrencia("ipva", "2026-06-18")]);
  // Sem o agendamento, o pagamento continua à vista entre os lançamentos.
  assert.equal(lerContas("2026-06", HOJE).transacoes.length, 1);
});

test("BIL-T02 contas: valida, protege a principal e a que está em uso", () => {
  const conta = lerTabela("contas")[1];
  assert.match(gravarConta({ ...conta, nome: " " }, true)!, /nome/);
  assert.match(gravarConta({ ...lerTabela("contas")[0], saldoInicialCentavos: 5 }, true)!, /principal/i);
  assert.match(excluirConta("principal")!, /principal/i);
  agendar({ contaId: "poupanca" });
  assert.match(excluirConta("poupanca")!, /agendamento/);
  excluirAgendamento("ipva");
  const t = {
    id: "t", contaId: "poupanca", contaDestinoId: null, data: HOJE, tipo: "saida", valorCentavos: 5,
    descricao: "Tarifa", pilarId: null,
  } as const;
  assert.equal(gravarTransacao(t, false), null);
  assert.match(excluirConta("poupanca")!, /lançamento/);
  assert.match(gravarTransacao({ ...t, id: "t2", contaId: "principal" }, false)!, /Planejamento/);
  assert.match(gravarTransacao({ ...t, id: "t3", contaId: "nada" }, false)!, /não existe/);
  assert.match(gravarTransacao({ ...t, id: "t4", tipo: "transferencia" }, false)!, /destino/);
  assert.match(gravarTransacao({ ...t, id: "sumiu" }, true)!, /não existe/);
});

test("BIL-T03 agendamento inválido é recusado", () => {
  for (const [mudanca, erro] of [
    [{ descricao: " " }, /nome/],
    [{ intervalo: 0 }, /intervalo/],
    [{ inicio: "1900-01-01" }, /2000/],
    [{ fim: "2026-01-01" }, /último dia/],
    [{ tipo: "transferencia" }, /destino/],
    [{ tipo: "transferencia", contaDestinoId: "principal" }, /diferentes/],
    [{ contaId: "nada" }, /não existe/],
  ] as const)
    assert.match(gravarAgendamento(agendamento(mudanca), false)!, erro);
  assert.equal(lerTabela("agendamentos").length, 0);
});

test("BUD-FR-01 o agendamento conta no orçamento, e a tag continua depois de pagar", () => {
  agendar({ unidade: "mes", inicio: "2026-05-18" });
  gravarEnvelope(
    {
      id: "carro", nome: "Carro", tipo: "despesa", grupo: "", recorrencia: "mensal", inicio: "2026-05-01", fim: null,
      rollover: true, modoZero: "aviso", prioridade: "normal", categorias: [], contas: [], tags: ["Carro"], nomes: [],
    },
    20_000, false, HOJE,
  );
  const usado = () => lerOrcamentos("2026-06", HOJE).resumos[0];
  for (const v of ["2026-05-18", "2026-06-18"])
    salvarRegistro("vinculos", { id: `transacoes:${idDaOcorrencia("ipva", v)}`, tags: ["Carro"], envelopeId: null });
  assert.deepEqual([usado().usado, usado().recebido], [10_000, 10_000]);
  pagar(alvo("2026-05-18"), 15_000, "2026-05-18");
  assert.deepEqual([usado().usado, usado().recebido], [10_000, 5_000]);
});

test("BIL-NFR-01 abre em menos de 1 s com 300 agendamentos", () => {
  emTransacao(() => {
    for (let i = 0; i < 300; i++)
      salvarRegistro("agendamentos", agendamento({ id: `a${i}`, inicio: "2026-01-02", unidade: "semana" }));
  });
  const inicio = performance.now();
  lerContas("2027-12", HOJE);
  const ms = performance.now() - inicio;
  assert.ok(ms < 1000, `levou ${ms.toFixed(0)} ms`);
});

test("lerCentavos aceita zero e negativo, e recusa texto", () => {
  assert.deepEqual(["0", "-1.234,56", "10,5", "R$ 3", "", "abc", "--1"].map(lerCentavos), [0, -123456, 1050, 300, null, null, null]);
});
