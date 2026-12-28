import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { montarCentral } from "@/lib/central";
import { calcularMeses } from "@/lib/financas";
import { lancamentosDeOutrasTelas } from "@/lib/linha-do-tempo";
import { montarWizard } from "@/lib/wizard";
import { excluirItem, lerDados, salvarItem, salvarItens, salvarRegistro } from "@/server/banco";
import { lerContasDaLinha, lerPeriodo } from "@/server/periodo";
import { bancoDeTeste, MESES, semear } from "./apoio";

const banco = bancoDeTeste();
before(() => semear());
after(() => banco.limpar());

const HOJE = "2026-06-15";
const abrir = (mes: string, hoje = HOJE) => montarWizard(lerPeriodo(mes, hoje), "Kauan", hoje);

test("DOM-01 DOM-05 o caixa de cada mês é igual ao da linha do tempo do Kauan", () => {
  const dados = lerDados();
  const { periodo } = dados.config[0];
  const todos = [
    ...dados.lancamentos,
    ...lancamentosDeOutrasTelas("Kauan", dados.recorrentes, dados.faturas, periodo),
  ];
  const meses = calcularMeses(todos, periodo);
  assert.equal(meses.length, MESES.length);
  for (const esperado of meses) {
    const mes = abrir(esperado.id);
    assert.equal(mes.saldoAnterior, esperado.saldoAnterior, esperado.id);
    assert.equal(mes.entradas, esperado.totais.entrada + esperado.totais.diario, esperado.id);
    assert.equal(mes.saidas, esperado.totais.saida, esperado.id);
    assert.equal(mes.restou, esperado.restou, esperado.id);
  }
});

test("BUD-AC-07 DOM-04 pilares, orçamentos e casa são iguais aos da Central", () => {
  salvarItens([
    { colecao: "orcamentos", item: { id: "o1", nome: "Mercado", limite: 100, inicio: "2026-05-20", semanal: false } },
    { colecao: "gastos", item: { id: "g1", mes: "2026-05", data: "2026-05-25", descricao: "Feira", valor: 60.1, pilarId: "essencial", orcamentoId: "o1" } },
    { colecao: "gastos", item: { id: "g2", mes: "2026-06", data: "2026-06-02", descricao: "Feira", valor: 50, pilarId: null, orcamentoId: "o1" } },
    {
      colecao: "mesesCasa",
      item: {
        id: "2026-06", cartao: [], despesasFixas: [], financiamento: null,
        contribuicoes: [{ pessoa: "Kauan", valor: 300, pago: true }],
      },
    },
  ]);
  const central = montarCentral(lerDados(), "Kauan", HOJE, lerContasDaLinha());
  for (const id of ["2026-05", "2026-06", "2026-07"]) {
    const esperado = central.find((m) => m.id === id)!;
    const mes = abrir(id);
    assert.equal(mes.pilares.reduce((s, p) => s + p.gasto, 0), esperado.pilares.gasto);
    assert.deepEqual(mes.orcamentos, esperado.orcamentos);
    assert.deepEqual(mes.casa, esperado.casa?.pessoas.find((p) => p.pessoa === "Kauan") ?? null);
  }
  assert.equal(abrir("2026-06").orcamentos[0].gasto, 11010);
  excluirItem("orcamentos", "o1");
  excluirItem("gastos", "g1");
});

test("DOM-03 item sem categoria fica fora dos pilares e é contado à parte", () => {
  const antes = abrir("2026-06");
  const fatura = lerDados().faturas.find((f) => f.mes === "2026-06")!;
  salvarItem("faturas", {
    ...fatura,
    itens: [...fatura.itens, { id: "novo", descricao: "Sem nome", valor: 30, pessoas: ["Erick", "Kauan", "Victor"], casa: true }],
  });
  const depois = abrir("2026-06");
  assert.deepEqual(depois.pilares, antes.pilares);
  assert.equal(depois.semCategoria.quantidade, antes.semCategoria.quantidade + 1);
  assert.equal(depois.semCategoria.valor, antes.semCategoria.valor + 1000);
  salvarItem("faturas", fatura);
});

test("NFR-02 CON-04 só o mês aberto sai do banco", () => {
  const p = lerPeriodo("2026-06", HOJE);
  assert.ok(p.lancamentos.length > 0 && p.lancamentos.length < 1000);
  assert.ok(p.lancamentos.every((l) => l.data.startsWith("2026-06")));
  assert.ok(p.faturas.every((f) => f.mes === "2026-06" || f.vencimento.startsWith("2026-06")));
  assert.ok(abrir("2026-06").movimentos.every((m) => m.data.startsWith("2026-06")));
});

test("NFR-01 ler e montar o último mês leva até 300 ms com 10 mil lançamentos", () => {
  abrir("2027-11");
  const inicio = performance.now();
  abrir("2027-12");
  const ms = performance.now() - inicio;
  assert.ok(ms < 300, `levou ${ms.toFixed(0)} ms`);
});

test("BIL-AC-02 BIL-AC-05 avisa o que vence em 7 dias e o que venceu sem pagar", () => {
  const fatura = (id: string, vencimento: string, pagoPor: string[] = []) => ({
    colecao: "faturas" as const,
    item: {
      id, nome: id, mes: "2026-06", vencimento, pagoPor,
      itens: [{ id: `${id}-1`, descricao: "x", valor: 10, pessoas: ["Kauan"], casa: false }],
    },
  });
  salvarItens([
    fatura("Hoje", "2026-06-15"),
    fatura("Setimo", "2026-06-22"),
    fatura("Oitavo", "2026-06-23"),
    fatura("Vencida", "2026-06-14"),
    fatura("Paga", "2026-06-16", ["Kauan"]),
  ]);
  const textos = (mes: string) => abrir(mes).avisos.map((a) => a.texto).join("\n");
  assert.match(textos("2026-06"), /Fatura Hoje.*vence hoje/);
  assert.match(textos("2026-06"), /Fatura Setimo.*vence em 22/);
  assert.match(textos("2026-06"), /Fatura Vencida.*venceu em 14/);
  assert.doesNotMatch(textos("2026-06"), /Oitavo|Paga/);
  // Vencimentos dizem respeito a hoje, então aparecem em qualquer mês aberto.
  assert.match(textos("2026-09"), /Fatura Hoje/);
  for (const id of ["Hoje", "Setimo", "Oitavo", "Vencida", "Paga"]) excluirItem("faturas", id);
});

test("BIL-AC-05 conta da casa vencida só gera aviso se não foi paga", () => {
  const luz = lerDados().recorrentes.find((r) => r.id === "luz")!;
  // A luz de abril vence em 31 de maio.
  const textos = () => abrir("2026-06").avisos.map((a) => a.texto).join("\n");
  assert.match(textos(), /Luz.*venceu em 31 de maio/);
  salvarItem("recorrentes", { ...luz, ajustes: { ...luz.ajustes, "2026-04": { pago: true } } });
  assert.doesNotMatch(textos(), /Luz.*venceu/);
  salvarItem("recorrentes", luz);
});

test("DOM-02 BIL-EC-03 transferência muda as duas contas e não é entrada nem saída", () => {
  const antes = abrir("2026-06");
  const seguinte = abrir("2026-07");
  salvarRegistro("contas", { id: "poupanca", nome: "Poupança", tipo: "banco", moeda: "BRL", somar: false, saldoInicialCentavos: 500 });
  salvarRegistro("transacoes", {
    id: "t1", tipo: "transferencia", contaId: "principal", contaDestinoId: "poupanca",
    data: "2026-06-10", valorCentavos: 10_000, descricao: "Guardar", pilarId: null,
  });
  salvarRegistro("transacoes", {
    id: "t2", tipo: "saida", contaId: "poupanca", contaDestinoId: null,
    data: "2026-06-11", valorCentavos: 300, descricao: "Tarifa", pilarId: null,
  });
  const depois = abrir("2026-06");
  assert.equal(depois.entradas, antes.entradas);
  assert.equal(depois.saidas, antes.saidas);
  assert.equal(depois.restou, antes.restou - 10_000);
  assert.deepEqual(depois.contas.map((c) => [c.id, c.saldo]), [
    ["principal", antes.restou - 10_000],
    ["poupanca", 10_200],
  ]);
  assert.equal(abrir("2026-07").saldoAnterior, seguinte.saldoAnterior - 10_000);
  assert.equal(abrir("2026-07").contas[1].saldo, 10_200);
  assert.equal(abrir("2026-05").contas[1].saldo, 500);
});

test("BIL-FR-03 cada aviso leva à tela em que ele se resolve", () => {
  const luz = abrir("2026-06").avisos.find((a) => a.texto.startsWith("Luz"));
  assert.equal(luz?.href, "/casa");
});
