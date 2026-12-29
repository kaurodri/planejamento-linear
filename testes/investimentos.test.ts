import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { calcularCarteira } from "@/lib/investimentos";
import { deEscala, lerDecimal, paraEscala, valorEmCentavos, type Operacao } from "@/lib/operacoes";
import { montarWizard } from "@/lib/wizard";
import { excluirItem, lerDados, lerTabela, salvarItem, salvarItens } from "@/server/banco";
import { lerCalendario } from "@/server/calendario";
import { excluirConta, gravarConta } from "@/server/gravar-contas";
import {
  classificarAtivo,
  criarAtivo,
  excluirCambio,
  excluirInstituicao,
  excluirMoeda,
  excluirOperacao,
  gravarAtivo,
  gravarCambio,
  gravarInstituicao,
  gravarMoeda,
  gravarOperacao,
  gravarPreco,
  gravarTaxaAtual,
} from "@/server/gravar-investimentos";
import { lerInvestimentos } from "@/server/investimentos";
import { lerPtax } from "@/server/ptax";
import { lerContasDaLinha, lerPeriodo } from "@/server/periodo";
import { bancoDeTeste, semear } from "./apoio";

const HOJE = "2026-06-15";
let banco: ReturnType<typeof bancoDeTeste>;
beforeEach(() => {
  banco = bancoDeTeste();
  semear(0);
  salvarItens([
    { colecao: "instituicoes", item: { id: "ca", nome: "Corretora A", moeda: "BRL", meta: 50, classes: [{ nome: "Ações", meta: 100 }] } },
    { colecao: "instituicoes", item: { id: "cus", nome: "Corretora US", moeda: "USD", meta: 50, classes: [{ nome: "ETFs", meta: 100 }] } },
    { colecao: "ativos", item: { id: "bb", instituicao: "Corretora A", moeda: "BRL", classe: "Ações", nome: "ACAO3", quantidade: 10, preco: 30 } },
  ]);
  gravarConta({ id: "poupanca", nome: "Poupança", tipo: "banco", moeda: "BRL", somar: false, saldoInicialCentavos: 100_000 }, false);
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
  const dados = { nome: "FUND11", instituicao: "Corretora A", moeda: "BRL", classe: "Ações", tipo: "fundo", vencimento: null } as const;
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
  const base = { id: "z", nome: "ACAOG30", instituicao: "Corretora A", moeda: "BRL", classe: "Ações",  };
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
  salvarItem("ativos", { id: "tbil", instituicao: "Corretora US", moeda: "USD", classe: "ETFs", nome: "TBIL", quantidade: 1.5, preco: 100.33 });
  const d = lerDados();
  assert.equal(lerInvestimentos(HOJE).carteira, calcularCarteira(d.instituicoes, d.ativos, d.moedas, 0).total);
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
  assert.deepEqual(lerContasDaLinha().transacoes.map((t) => [t.tipo, t.valorCentavos]), [["transferencia", 18_000]]);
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

const dolar = (data: string, taxa: number) => gravarCambio("USD", data, paraEscala(taxa), HOJE);
const usd = () => lerDados().moedas.find((m) => m.id === "USD")!;
const taxaDoDolar = () => usd().taxa;
const comDolar = () => {
  salvarItem("ativos", { id: "voo", instituicao: "Corretora US", moeda: "USD", classe: "ETFs", nome: "VOO", quantidade: 2, preco: 100 });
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
  assert.equal(visao.carteira, 30_000 + 110_000);
  assert.deepEqual(visao.moedas[0].cambios.map((c) => c.data), ["2026-06-01", "2026-05-20", "2026-03-31"]);
  assert.equal(taxaDoDolar(), 5.5);
});

test("INV-FR-03 o dólar mudado na tela do Kauan ganha a data de hoje; outro campo não muda", () => {
  gravarTaxaAtual({ ...usd(), nome: "Outro" }, HOJE);
  assert.equal(usd().nome, "Dólar");
  assert.equal(lerTabela("cambios").length, 0);
  gravarTaxaAtual({ ...usd(), taxa: 5.43 }, HOJE);
  assert.deepEqual(lerTabela("cambios"), [{ id: `USD:${HOJE}`, moeda: "USD", data: HOJE, taxa: paraEscala(5.43) }]);
  assert.equal(taxaDoDolar(), 5.43);
  assert.throws(() => gravarTaxaAtual({ ...usd(), taxa: 0 }, HOJE), /taxa/);
  assert.equal(taxaDoDolar(), 5.43);
});

test("INV-FR-03 corrigir e excluir o dólar de uma data", () => {
  assert.match(dolar("2026-06-16", 5)!, /futura/);
  assert.match(dolar("1999-01-01", 5)!, /2000/);
  dolar("2026-06-10", 5.1);
  dolar("2026-06-12", 9);
  dolar("2026-06-12", 5.3);
  assert.equal(taxaDoDolar(), 5.3);
  assert.equal(excluirCambio("USD:2026-06-12"), null);
  assert.equal(taxaDoDolar(), 5.1);
  assert.match(excluirCambio("USD:2026-06-12")!, /não existe/);
  assert.match(excluirCambio("USD:2026-06-10")!, /única/);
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

type Corretora = Parameters<typeof gravarInstituicao>[0];
const corretora = (mudanca: Partial<Corretora> = {}, editar = true) =>
  gravarInstituicao({ id: "ca", nome: "Corretora A", moeda: "BRL", classes: [{ de: "Ações", nome: "Ações" }], ...mudanca }, editar);
const instituicao = (id: string) => lerDados().instituicoes.find((i) => i.id === id);

test("INV-FR-04 renomear a corretora e a classe leva os ativos junto e mantém as metas", () => {
  const { carteira } = lerInvestimentos(HOJE);
  const classes = [{ de: "Ações", nome: "Bolsa" }, { de: null, nome: " Caixa " }];
  assert.equal(corretora({ nome: " Corretora Nova ", classes }), null);
  assert.deepEqual(instituicao("ca"), {
    id: "ca", nome: "Corretora Nova", moeda: "BRL", meta: 50, classes: [{ nome: "Bolsa", meta: 100 }, { nome: "Caixa", meta: 0 }],
  });
  assert.deepEqual([ativo().instituicao, ativo().classe], ["Corretora Nova", "Bolsa"]);
  assert.equal(lerInvestimentos(HOJE).carteira, carteira);
});

test("INV-FR-04 trocar os nomes de duas classes entre si não mistura os ativos", () => {
  corretora({ classes: [{ de: "Ações", nome: "Ações" }, { de: null, nome: "Caixa" }] });
  gravarAtivo({ ...lerDados().ativos[0], id: "cx", classe: "Caixa" }, HOJE);
  assert.equal(corretora({ classes: [{ de: "Ações", nome: "Caixa" }, { de: "Caixa", nome: "Ações" }] }), null);
  assert.deepEqual([ativo().classe, ativo("cx").classe], ["Caixa", "Ações"]);
});

test("INV-FR-04 corretora nova entra sem meta, e a classe única fica com tudo", () => {
  assert.equal(corretora({ id: "nova", nome: "Nova", moeda: "USD", classes: [{ de: null, nome: "ETFs" }] }, false), null);
  assert.deepEqual(instituicao("nova"), { id: "nova", nome: "Nova", moeda: "USD", meta: 0, classes: [{ nome: "ETFs", meta: 100 }] });
});

test("INV-FR-04 mudança que perderia ativos ou confundiria nomes é recusada", () => {
  const nova = { de: null, nome: "Caixa" };
  assert.match(corretora({ nome: " " })!, /nome/);
  assert.match(corretora({ nome: "corretora us" })!, /Já existe/);
  assert.match(corretora({ classes: [] })!, /classe/);
  assert.match(corretora({ classes: [{ de: "Ações", nome: " " }] })!, /classe/);
  assert.match(corretora({ classes: [{ de: "Ações", nome: "Caixa" }, { de: null, nome: "caixa" }] })!, /mesmo nome/);
  assert.match(corretora({ classes: [nova] })!, /tem ativos/);
  assert.match(corretora({ classes: [{ de: "Sumiu", nome: "X" }] })!, /mudaram/);
  assert.match(corretora({ id: "sumiu" })!, /não existe/);
  assert.match(excluirInstituicao("ca", false)!, /ativos/);
  assert.equal(instituicao("ca")!.classes[0].nome, "Ações");
  // Sem ativos, a corretora pode ser excluída.
  assert.equal(corretora({ id: "cus", nome: "Corretora US", moeda: "BRL", classes: [nova] }), null);
  assert.equal(excluirInstituicao("cus", false), null);
  assert.equal(instituicao("cus"), undefined);
});

const libra = { id: "GBP", nome: " Libra ", simbolo: " £ " };
const criarLibra = () => gravarMoeda(libra, { data: "2026-05-10", taxa: paraEscala(7) }, HOJE);

test("INV-FR-05 moeda nova entra com a primeira cotação e converte os ativos dela", () => {
  const antes = lerInvestimentos(HOJE).carteira;
  assert.equal(criarLibra(), null);
  assert.deepEqual(lerDados().moedas.find((m) => m.id === "GBP"), { id: "GBP", nome: "Libra", simbolo: "£", taxa: 7 });
  assert.equal(corretora({ id: "uk", nome: "Corretora UK", moeda: "GBP", classes: [{ de: null, nome: "ETFs" }] }, false), null);
  salvarItem("ativos", { id: "vwrl", instituicao: "Corretora UK", moeda: "GBP", classe: "ETFs", nome: "VWRL", quantidade: 2, preco: 100 });
  assert.equal(lerInvestimentos(HOJE).carteira, antes + 140_000);
  // Cada moeda tem o seu histórico: o dólar não mexe na libra.
  dolar(HOJE, 9);
  gravarCambio("GBP", "2026-06-10", paraEscala(8), HOJE);
  assert.equal(ativo("vwrl").valor, 160_000);
  gravarPreco("vwrl", "2026-05-20", paraEscala(100), HOJE);
  assert.equal(lerInvestimentos(HOJE).historico.at(-1)!.valor, 30_000 + 140_000);
  assert.equal(ativo("vwrl").moeda, "GBP");
});

test("INV-FR-05 moeda repetida, sem cotação válida ou em uso é recusada", () => {
  const cotacao = { data: HOJE, taxa: paraEscala(6) };
  assert.match(gravarMoeda({ ...libra, id: "EUR" }, cotacao, HOJE)!, /já existe/);
  assert.match(gravarMoeda({ ...libra, id: "BRL" }, cotacao, HOJE)!, /já existe/);
  assert.match(gravarMoeda({ ...libra, nome: " " }, cotacao, HOJE)!, /nome/);
  assert.match(gravarMoeda({ ...libra, simbolo: " " }, cotacao, HOJE)!, /símbolo/);
  assert.match(gravarMoeda(libra, { ...cotacao, data: "2026-06-16" }, HOJE)!, /futura/);
  assert.match(gravarMoeda(libra, null, HOJE)!, /não existe/);
  assert.match(gravarCambio("GBP", HOJE, 1, HOJE)!, /não existe/);
  assert.match(corretora({ id: "uk", nome: "UK", moeda: "GBP" , classes: [{ de: null, nome: "X" }] }, false)!, /moeda/);
  assert.match(excluirMoeda("USD")!, /Corretora US/);
  assert.equal(lerDados().moedas.length, 2);
});

test("INV-FR-05 editar muda só o nome e o símbolo; excluir leva as cotações", () => {
  criarLibra();
  assert.equal(gravarMoeda({ id: "GBP", nome: "Libra esterlina", simbolo: "GB£" }, null, HOJE), null);
  assert.deepEqual(lerDados().moedas.at(-1), { id: "GBP", nome: "Libra esterlina", simbolo: "GB£", taxa: 7 });
  assert.equal(excluirMoeda("GBP"), null);
  assert.equal(lerTabela("cambios").length, 0);
  assert.match(excluirMoeda("GBP")!, /não existe/);
});

test("INV-FR-05 a cotação do Banco Central é a última publicada", () => {
  const b = (dataHoraCotacao: string, cotacaoVenda: unknown) => ({ dataHoraCotacao, cotacaoVenda });
  assert.deepEqual(lerPtax({ value: [b("2026-12-24 11:08:38.1", 6.0765), b("2026-12-28 13:04:12.1", 6.0529), b("2026-12-28 10:07:12.7", 6.0531)] }), {
    data: "2026-12-28", taxa: 605_290_000,
  });
  assert.equal(lerPtax({ value: [] }), null);
  for (const ruim of [null, {}, { value: [b("ontem", 6)] }, { value: [b("2026-12-28 10", "6")] }, { value: [b("2026-12-28 10", -1)] }])
    assert.throws(() => lerPtax(ruim));
});

test("INV-FR-04 excluir a corretora com os ativos leva os preços e não toca nas outras", () => {
  gravarPreco("bb", HOJE, paraEscala(40), HOJE);
  salvarItem("ativos", { id: "voo", instituicao: "Corretora US", moeda: "USD", classe: "ETFs", nome: "VOO", quantidade: 2, preco: 100 });
  assert.equal(excluirInstituicao("ca", true), null);
  assert.equal(instituicao("ca"), undefined);
  assert.deepEqual(lerDados().ativos.map((a) => a.id), ["voo"]);
  assert.equal(lerTabela("precos").length, 0);
});

test("INV-FR-04 corretora com compras ou vendas registradas não é excluída, nem em parte", () => {
  gravarAtivo({ ...lerDados().ativos[0], id: "a0", nome: "SEMOP" }, HOJE);
  operar();
  assert.match(excluirInstituicao("ca", true)!, /ACAO3/);
  assert.equal(lerDados().ativos.length, 2);
  assert.ok(instituicao("ca"));
});

test("INV-FR-06 a mesma corretora tem ativos em moedas diferentes", () => {
  const [bb] = lerDados().ativos;
  assert.equal(gravarAtivo({ ...bb, id: "eu", nome: "EURO", moeda: "EUR", quantidade: 1, preco: 100 }, HOJE), null);
  const taxa = lerDados().moedas.find((m) => m.id === "EUR")!.taxa;
  const visao = lerInvestimentos(HOJE);
  assert.deepEqual([ativo().valor, ativo("eu").valor, ativo("eu").simbolo], [30_000, taxa * 10_000, "€"]);
  assert.equal(visao.carteira, 30_000 + taxa * 10_000);
  const d = lerDados();
  assert.equal(calcularCarteira(d.instituicoes, d.ativos, d.moedas, 0).instituicoes.find((i) => i.inst.id === "ca")!.valor, visao.carteira);
  // A da corretora é só a sugestão para os próximos: mudá-la não mexe nos ativos.
  assert.equal(corretora({ moeda: "USD" }), null);
  assert.equal(lerInvestimentos(HOJE).carteira, visao.carteira);
});

test("INV-FR-06 a moeda do ativo muda, menos com compras e vendas registradas", () => {
  assert.equal(classificarAtivo("bb", { tipo: null, vencimento: null, moeda: "EUR" }, HOJE), null);
  assert.equal(ativo().moeda, "EUR");
  assert.match(excluirMoeda("EUR")!, /ACAO3/);
  assert.match(classificarAtivo("bb", { tipo: null, vencimento: null, moeda: "GBP" }, HOJE)!, /não existe/);
  operar();
  assert.match(classificarAtivo("bb", { tipo: null, vencimento: null, moeda: "BRL" }, HOJE)!, /compras ou vendas/);
  assert.equal(classificarAtivo("bb", { tipo: "acao", vencimento: null, moeda: "EUR" }, HOJE), null);
});
