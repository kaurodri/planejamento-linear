import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { calcularCarteira } from "@/lib/investimentos";
import { deEscala, lerDecimal, paraEscala, valorEmCentavos, type Operacao } from "@/lib/operacoes";
import { montarWizard } from "@/lib/wizard";
import { excluirItem, lerDados, lerTabela, salvarItem, salvarItens } from "@/server/banco";
import { lerCalendario } from "@/server/calendario";
import { excluirConta, gravarConta } from "@/server/gravar-contas";
import {
  criarAtivo,
  excluirCambio,
  excluirOperacao,
  gravarAtivo,
  gravarCambio,
  gravarConfig,
  gravarOperacao,
  gravarPreco,
} from "@/server/gravar-investimentos";
import { lerInvestimentos } from "@/server/investimentos";
import { lerPeriodo } from "@/server/periodo";
import { lerLancamentosDoWizard } from "@/server/transacoes";
import { bancoDeTeste, semear } from "./apoio";

const HOJE = "2026-06-15";
let banco: ReturnType<typeof bancoDeTeste>;
beforeEach(() => {
  banco = bancoDeTeste();
  semear(0);
  salvarItens([
    { colecao: "instituicoes", item: { id: "ca", nome: "Corretora A", moeda: "BRL", meta: 50, classes: [{ nome: "Ações", meta: 100 }] } },
    { colecao: "instituicoes", item: { id: "cus", nome: "Corretora US", moeda: "USD", meta: 50, classes: [{ nome: "ETFs", meta: 100 }] } },
    { colecao: "ativos", item: { id: "bb", instituicao: "Corretora A", classe: "Ações", nome: "ACAO3", quantidade: 10, preco: 30 } },
  ]);
  gravarConta({ id: "poupanca", nome: "Poupança", tipo: "banco", moeda: "BRL", saldoInicialCentavos: 100_000 }, false);
});
afterEach(() => banco.limpar());

const op = (mudanca: Partial<Operacao> = {}): Operacao => ({
  id: "o1", ativoId: "bb", tipo: "compra", data: "2026-06-10", quantidade: paraEscala(5), preco: paraEscala(36),
  contaId: null, valorCentavos: null, jaContada: false, ...mudanca,
});
const operar = (mudanca: Partial<Operacao> = {}, jaContada = false) =>
  assert.equal(gravarOperacao(op({ ...mudanca, jaContada }), { editar: false, hoje: HOJE }), null);
const erro = (mudanca: Partial<Operacao>, editar = false, jaContada = false) =>
  gravarOperacao(op({ ...mudanca, jaContada }), { editar, hoje: HOJE }) ?? "gravou";
const ativo = (id = "bb") => lerInvestimentos(HOJE).ativos.find((a) => a.id === id)!;

test("INV-T01 decimais: oito casas, sem perder precisão", () => {
  assert.deepEqual(
    ["1.234,56", "0,00000001", "17.13", "0.123", "1.234", "", "abc", "0", "-1", "1,123456789"].map(lerDecimal),
    [123_456_000_000, 1, 1_713_000_000, 12_300_000, 123_400_000_000, null, null, null, null, null],
  );
  assert.equal(deEscala(paraEscala(17.13)), 17.13);
  // 0,1 + 0,2 em ponto flutuante não dá 0,3.
  assert.equal(paraEscala(0.1 + 0.2), paraEscala(0.3));
  assert.equal(valorEmCentavos(paraEscala(3), paraEscala(0.335)), 101);
  assert.equal(valorEmCentavos(paraEscala(90_000_000), paraEscala(1.01)), 9_090_000_000);
});

test("INV-AC-01 ativo novo com símbolo, quantidade e preço de compra", () => {
  const dados = { nome: "FUND11", instituicao: "Corretora A", classe: "Ações", tipo: "fundo", vencimento: null } as const;
  assert.equal(criarAtivo({ id: "mx", ...dados }, op({ id: "o9", ativoId: "mx", quantidade: paraEscala(10), preco: paraEscala(9.5) }), HOJE), null);
  const mx = ativo("mx");
  assert.deepEqual([mx.quantidade, mx.valor, mx.precoMedio, mx.ganho, mx.semCusto], [paraEscala(10), 9_500, paraEscala(9.5), 0, 0]);
  assert.equal(lerDados().ativos.find((a) => a.id === "mx")!.quantidade, 10);
  assert.match(criarAtivo({ id: "x", ...dados, instituicao: "Nada" }, op({ id: "p", ativoId: "x" }), HOJE)!, /instituição/i);
  assert.match(criarAtivo({ id: "x", ...dados, nome: " " }, op({ id: "p", ativoId: "x" }), HOJE)!, /nome/);
  assert.match(criarAtivo({ id: "x", ...dados }, op({ id: "p", ativoId: "x", tipo: "venda" }), HOJE)!, /compra/);
  assert.ok(!lerDados().ativos.some((a) => a.id === "x"));
});

test("INV-FR-01 opção e título têm vencimento; os outros tipos, não", () => {
  const base = { id: "z", nome: "ACAOG30", instituicao: "Corretora A", classe: "Ações" };
  const compra = op({ id: "oz", ativoId: "z" });
  assert.match(criarAtivo({ ...base, tipo: "opcao", vencimento: null }, compra, HOJE)!, /vencimento/);
  assert.match(criarAtivo({ ...base, tipo: "acao", vencimento: "2026-07-17" }, compra, HOJE)!, /vencimento/);
  assert.equal(criarAtivo({ ...base, tipo: "opcao", vencimento: "2026-07-17" }, compra, HOJE), null);
  assert.equal(ativo("z").vencimento, "2026-07-17");
});

test("INV-T01 compra soma e venda subtrai da quantidade; o preço médio só muda na compra", () => {
  operar({}, true);
  // Eram 10: 5 com preço de compra conhecido (36,00) e 5 de antes, sem preço.
  assert.deepEqual([ativo().quantidade, ativo().semCusto, ativo().precoMedio], [paraEscala(10), paraEscala(5), paraEscala(36)]);
  operar({ id: "o2", data: "2026-06-11", quantidade: paraEscala(5), preco: paraEscala(30) });
  assert.deepEqual([ativo().quantidade, ativo().precoMedio], [paraEscala(15), paraEscala(33)]);
  // A venda sai primeiro do que não tem preço de compra; o resto realiza resultado.
  operar({ id: "o3", tipo: "venda", data: "2026-06-12", quantidade: paraEscala(7), preco: paraEscala(40) });
  const a = ativo();
  assert.deepEqual([a.quantidade, a.semCusto, a.precoMedio, a.realizado], [paraEscala(8), 0, paraEscala(33), 1_400]);
  assert.equal(a.ganho, 8 * (3_000 - 3_300));
  assert.equal(lerDados().ativos[0].quantidade, 8);
});

test("INV-T01 excluir ou editar uma operação devolve a quantidade", () => {
  operar();
  assert.equal(erro({ quantidade: paraEscala(2) }, true), "gravou");
  assert.equal(ativo().quantidade, paraEscala(12));
  assert.equal(excluirOperacao("o1"), null);
  assert.equal(ativo().quantidade, paraEscala(10));
  assert.equal(lerTabela("operacoes").length, 0);
});

test("INV-T01 excluir uma compra já contada na quantidade não tira unidades", () => {
  operar({}, true);
  assert.equal(excluirOperacao("o1"), null);
  assert.deepEqual([ativo().quantidade, ativo().semCusto], [paraEscala(10), paraEscala(10)]);
});

test("INV-T01 não vende o que não havia na data, nem deixa a posição negativa depois", () => {
  assert.match(erro({ tipo: "venda", quantidade: paraEscala(11) }), /não havia/);
  operar();
  // Comprou 5 no dia 10: no dia 9 só havia 10.
  assert.match(erro({ id: "o2", tipo: "venda", data: "2026-06-09", quantidade: paraEscala(12) }), /não havia/);
  operar({ id: "o2", tipo: "venda", data: "2026-06-10", quantidade: paraEscala(12) });
  assert.match(excluirOperacao("o1")!, /não havia/);
  assert.match(erro({ quantidade: paraEscala(1) }, true), /não havia/);
  assert.equal(ativo().quantidade, paraEscala(3));
});

test("INV-T01 operação inválida é recusada", () => {
  assert.match(erro({ data: "2026-06-16" }), /futura/);
  assert.match(erro({ data: "1999-01-01" }), /2000/);
  assert.match(erro({ ativoId: "nada" }), /não existe/);
  assert.match(erro({ contaId: "nada", valorCentavos: 10 }), /não existe/);
  assert.match(erro({ contaId: "principal" }), /valor/);
  assert.match(erro({ id: "sumiu" }, true), /não existe/);
  assert.match(erro({ quantidade: paraEscala(11) }, false, true), /já/i);
  // Reduzir a quantidade à mão abaixo das compras registradas pede correção.
  operar();
  gravarAtivo({ ...lerDados().ativos[0], quantidade: 2 }, HOJE);
  assert.match(erro({ id: "o2" }), /à mão/);
  assert.equal(ativo().divergente, true);
});

test("INV-AC-03 preço manual tem data, e o mais recente é o que vale", () => {
  assert.deepEqual([ativo().precoDe, ativo().precoAntigo], [null, true]);
  assert.equal(gravarPreco("bb", "2026-06-10", paraEscala(35.5), HOJE), null);
  assert.equal(gravarPreco("bb", "2026-05-31", paraEscala(20), HOJE), null);
  assert.deepEqual([ativo().preco, ativo().precoDe, ativo().precoAntigo], [paraEscala(35.5), "2026-06-10", false]);
  assert.equal(lerDados().ativos[0].preco, 35.5);
  assert.match(gravarPreco("bb", "2026-06-16", 1, HOJE)!, /futura/);
  assert.match(gravarPreco("nada", HOJE, 1, HOJE)!, /não existe/);
});

test("INV-AC-03 INV-EC-01 o preço mudado na tela do Kauan também ganha data; preço velho avisa", () => {
  const bb = lerDados().ativos[0];
  gravarAtivo({ ...bb, nome: "BB" }, "2026-04-01");
  assert.equal(ativo().precoDe, null);
  gravarAtivo({ ...bb, preco: 31 }, "2026-04-01");
  assert.deepEqual([ativo().precoDe, ativo().precoAntigo, ativo().preco], ["2026-04-01", true, paraEscala(31)]);
});

test("INV-AC-04 INV-US-01 patrimônio soma contas e carteira, e é igual à carteira do Kauan", () => {
  const antes = lerInvestimentos(HOJE);
  assert.equal(antes.patrimonio, antes.contas + antes.carteira);
  gravarPreco("bb", HOJE, paraEscala(40), HOJE);
  assert.equal(lerInvestimentos(HOJE).patrimonio, antes.patrimonio + 10_000);
  salvarItem("ativos", { id: "tbil", instituicao: "Corretora US", classe: "ETFs", nome: "TBIL", quantidade: 1.5, preco: 100.33 });
  const d = lerDados();
  assert.equal(lerInvestimentos(HOJE).carteira, calcularCarteira(d.instituicoes, d.ativos, d.config[0].cambio, 0).total);
});

test("INV-AC-04 DOM-02 comprar troca dinheiro por ativo: o patrimônio não muda e não é gasto", () => {
  gravarPreco("bb", HOJE, paraEscala(36), HOJE);
  const abrir = () => montarWizard(lerPeriodo("2026-06", HOJE), "Kauan", HOJE);
  const [inv, mes, julho] = [lerInvestimentos(HOJE), abrir(), lerPeriodo("2026-07", HOJE)];
  operar({ contaId: "principal", valorCentavos: 18_000 });
  assert.equal(lerInvestimentos(HOJE).patrimonio, inv.patrimonio);
  assert.deepEqual([abrir().entradas, abrir().saidas, abrir().restou], [mes.entradas, mes.saidas, mes.restou - 18_000]);
  assert.equal(abrir().movimentos.find((m) => m.descricao === "Compra de ACAO3")!.href, "/wizard/investimentos");
  // O mês seguinte e a linha do tempo do Kauan partem do mesmo saldo.
  assert.equal(lerPeriodo("2026-07", HOJE).contas[0].saldoAnterior, julho.contas[0].saldoAnterior - 18_000);
  assert.deepEqual(lerLancamentosDoWizard().map((l) => [l.tipo, l.valor]), [["saida", 180]]);
  const dia = lerCalendario("2026-06", HOJE).dias[9];
  assert.deepEqual([dia.eventos[0].conta, dia.saidas], ["Conta principal para Investimentos", 0]);

  operar({ id: "o2", tipo: "venda", data: "2026-06-12", contaId: "poupanca", valorCentavos: 18_000 });
  assert.equal(abrir().contas[1].saldo, 118_000);
  assert.match(excluirConta("poupanca")!, /investimento/);
});

test("INV-EC-02 operação ou preço com data passada recalcula o histórico a partir dela", () => {
  gravarPreco("bb", "2026-03-31", paraEscala(20), HOJE);
  gravarPreco("bb", "2026-05-20", paraEscala(30), HOJE);
  const historico = () => lerInvestimentos(HOJE).historico.map((h) => [h.mes, h.valor]);
  assert.deepEqual(historico(), [["2026-03", 20_000], ["2026-04", 20_000], ["2026-05", 30_000]]);
  operar({ data: "2026-04-15", quantidade: paraEscala(5), preco: paraEscala(25) });
  // Em março nada muda; em abril valem 15 unidades, ao preço da compra.
  assert.deepEqual(historico(), [["2026-03", 20_000], ["2026-04", 37_500], ["2026-05", 45_000]]);
});

const dolar = (data: string, taxa: number) => gravarCambio(data, paraEscala(taxa), HOJE);
const comDolar = () => {
  salvarItem("ativos", { id: "voo", instituicao: "Corretora US", classe: "ETFs", nome: "VOO", quantidade: 2, preco: 100 });
  gravarPreco("voo", "2026-02-10", paraEscala(100), HOJE);
};
/** Só a parte em dólar; a outra vale 300,00 em todos os meses. */
const emDolar = () => lerInvestimentos(HOJE).historico.map((h) => h.valor - 30_000);

test("INV-FR-03 cada mês usa o dólar da data; o atual é o mais recente", () => {
  comDolar();
  assert.deepEqual(emDolar(), [100_000, 100_000, 100_000, 100_000]);
  assert.equal(dolar("2026-06-01", 5.5), null);
  assert.equal(dolar("2026-03-31", 5.2), null);
  assert.equal(dolar("2026-05-20", 6), null);
  // Fevereiro é de antes do primeiro dólar conhecido; abril repete o de março.
  assert.deepEqual(emDolar(), [104_000, 104_000, 104_000, 120_000]);
  const visao = lerInvestimentos(HOJE);
  assert.deepEqual([visao.cambio, visao.carteira], [5.5, 30_000 + 110_000]);
  assert.deepEqual(visao.cambios.map((c) => c.id), ["2026-06-01", "2026-05-20", "2026-03-31"]);
  assert.equal(lerDados().config[0].cambio, 5.5);
});

test("INV-FR-03 o dólar mudado na tela do Kauan ganha a data de hoje; outra mudança, não", () => {
  const [config] = lerDados().config;
  gravarConfig({ ...config, diasDeAviso: 10 }, HOJE);
  assert.equal(lerTabela("cambios").length, 0);
  gravarConfig({ ...config, cambio: 5.43 }, HOJE);
  assert.deepEqual(lerTabela("cambios"), [{ id: HOJE, taxa: paraEscala(5.43) }]);
  assert.equal(lerDados().config[0].cambio, 5.43);
  assert.throws(() => gravarConfig({ ...config, cambio: 0 }, HOJE), /taxa/);
  assert.equal(lerDados().config[0].cambio, 5.43);
});

test("INV-FR-03 corrigir e excluir o dólar de uma data", () => {
  assert.match(dolar("2026-06-16", 5)!, /futura/);
  assert.match(dolar("1999-01-01", 5)!, /2000/);
  dolar("2026-06-10", 5.1);
  dolar("2026-06-12", 9);
  dolar("2026-06-12", 5.3);
  assert.equal(lerDados().config[0].cambio, 5.3);
  assert.equal(excluirCambio("2026-06-12"), null);
  assert.equal(lerDados().config[0].cambio, 5.1);
  assert.match(excluirCambio("2026-06-12")!, /não existe/);
  assert.match(excluirCambio("2026-06-10")!, /único/);
});

test("INV-FR-02 cada ativo traz a corretora e o tipo para agrupar", () => {
  assert.deepEqual([ativo().instituicao, ativo().tipo], ["Corretora A", null]);
  gravarAtivo({ ...lerDados().ativos[0], tipo: "acao" }, HOJE);
  assert.equal(ativo().tipo, "acao");
});

test("CON-05 ativo com operações não pode ser excluído; sem elas, leva os preços junto", () => {
  gravarPreco("bb", HOJE, 100, HOJE);
  operar();
  assert.throws(() => excluirItem("ativos", "bb"));
  excluirOperacao("o1");
  excluirItem("ativos", "bb");
  assert.equal(lerTabela("precos").length, 0);
});
