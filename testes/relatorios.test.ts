import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { ultimoDia } from "@/lib/financas";
import { paraEscala } from "@/lib/operacoes";
import { calcularPilares, gastosDoMes, planoDoMes } from "@/lib/pilares";
import { beneficiarioDe, CONSULTA_PADRAO, escreverNomes, intervaloDa, lerConsulta, lerNomes, paraCsv, paraQuery, type Consulta } from "@/lib/relatorios";
import { montarWizard } from "@/lib/wizard";
import { excluirItem, excluirRegistro, lerDados, lerTabela, salvarItens, salvarRegistro } from "@/server/banco";
import { excluirFavorito, gravarFavorito } from "@/server/gravar-relatorios";
import { lerInvestimentos } from "@/server/investimentos";
import { lerPeriodo } from "@/server/periodo";
import { gerarRelatorio } from "@/server/relatorios";
import { bancoDeTeste, PERIODO, semear } from "./apoio";

const HOJE = "2026-06-15";
const banco = bancoDeTeste();
before(() => {
  semear();
  salvarRegistro("contas", { id: "poupanca", nome: "Poupança", tipo: "banco", moeda: "BRL", somar: true, saldoInicialCentavos: 5_000 });
  const t = { data: "2026-03-10", pilarId: null, contaDestinoId: null };
  salvarRegistro("transacoes", { ...t, id: "guardar", tipo: "transferencia", contaId: "principal", contaDestinoId: "poupanca", valorCentavos: 700, descricao: "Guardar" });
  salvarRegistro("transacoes", { ...t, id: "cafe1", tipo: "saida", contaId: "poupanca", valorCentavos: 300, descricao: "Café" });
  salvarRegistro("transacoes", { ...t, id: "cafe2", data: "2026-03-20", tipo: "saida", contaId: "poupanca", valorCentavos: 200, descricao: "CAFE " });
  salvarItens([
    { colecao: "gastos", item: { id: "g1", mes: "2026-03", data: "2026-03-05", descricao: "Café", valor: 9, pilarId: "livre", orcamentoId: null } },
    { colecao: "instituicoes", item: { id: "ca", nome: "Corretora A", moeda: "BRL", meta: 100, classes: [{ nome: "Ações", meta: 100 }] } },
    { colecao: "ativos", item: { id: "bb", instituicao: "Corretora A", moeda: "BRL", classe: "Ações", nome: "ACAO3", quantidade: 10, preco: 30 } },
  ]);
  salvarRegistro("vinculos", { id: "transacoes:cafe1", tags: ["Viagem", "Lazer"], envelopeId: null });
  salvarRegistro("vinculos", { id: "gastos:g1", tags: ["viagem"], envelopeId: null });
});
after(() => banco.limpar());

const consulta = (m: Partial<Consulta>): Consulta => ({ ...CONSULTA_PADRAO, ...m });
const marco = { periodo: "intervalo", de: "2026-03-01", ate: "2026-03-31" } as const;
const gerar = (m: Partial<Consulta>, hoje = HOJE) => gerarRelatorio(consulta(m), hoje);
const figura = (r: ReturnType<typeof gerar>, rotulo: string) =>
  r.relatorio.figuras.find((f) => f.rotulo === rotulo)?.valor;
const linha = (r: ReturnType<typeof gerar>, nome: string) => r.relatorio.linhas.find((l) => l[0] === nome);

test("REP-AC-01 mês atual, 30 dias, 6 meses e intervalo, dentro do período do planejamento", () => {
  const em = (m: Partial<Consulta>, hoje = HOJE) => intervaloDa(consulta(m), hoje, PERIODO);
  assert.deepEqual(em({ periodo: "mes" }), { de: "2026-06-01", ate: "2026-06-30" });
  assert.deepEqual(em({ periodo: "30dias" }), { de: "2026-05-17", ate: HOJE });
  assert.deepEqual(em({ periodo: "6meses" }), { de: "2026-01-01", ate: HOJE });
  assert.deepEqual(em({ periodo: "6meses" }, "2026-02-10"), { de: "2026-01-01", ate: "2026-02-10" });
  assert.deepEqual(em(marco), { de: "2026-03-01", ate: "2026-03-31" });
  assert.equal(em({ periodo: "intervalo", de: "2020-01-01", ate: "2020-02-01" }), null);
});

test("REP-AC-01 o endereço guarda a consulta, e o que for inválido vira o padrão", () => {
  const c = consulta({ tipo: "tag", ...marco, tags: ["Viagem, praia", "b"], contas: ["poupanca"] });
  const doEndereco = (q: string) => {
    const p = new URLSearchParams(q);
    return lerConsulta(Object.fromEntries([...new Set(p.keys())].map((k) => [k, p.getAll(k)])));
  };
  assert.deepEqual(doEndereco(paraQuery(c)), c);
  assert.deepEqual(lerConsulta({ tipo: "x", periodo: "y", conta: "../a b" }), CONSULTA_PADRAO);
  assert.equal(lerConsulta({ periodo: "intervalo", de: "2026-02-31", ate: "2026-03-01" }).periodo, "mes");
  assert.equal(lerConsulta({ periodo: "intervalo", de: "2026-03-02", ate: "2026-03-01" }).de, "2026-03-01");
});

test("REP-FR-01 o fluxo de caixa de cada mês é igual ao da visão geral", () => {
  for (const mes of ["2026-01", "2026-03", "2026-08"]) {
    const v = montarWizard(lerPeriodo(mes, HOJE), "Kauan", HOJE);
    const r = gerar({ tipo: "fluxo", periodo: "intervalo", de: `${mes}-01`, ate: `${mes}-${ultimoDia(mes)}` });
    assert.deepEqual(
      [figura(r, "Entradas"), figura(r, "Saídas"), figura(r, "Saldo no fim")],
      [v.entradas, v.saidas, v.restou],
      mes,
    );
    assert.equal(r.relatorio.linhas.at(-1)!.at(-1), v.restou);
  }
});

test("REP-US-01 o fluxo de 6 meses tem uma linha por mês, e as linhas somam o total", () => {
  const r = gerar({ tipo: "fluxo", periodo: "6meses" });
  assert.equal(r.relatorio.linhas.length, 6);
  assert.equal(r.relatorio.linhas.reduce((s, l) => s + (l[1] as number), 0), figura(r, "Entradas"));
  assert.equal(r.relatorio.grafico.pontos.length, 6);
  const todas = montarWizard(lerPeriodo("2026-06", HOJE), "Kauan", HOJE).contas;
  assert.equal(figura(r, "Saldo no fim"), todas.reduce((s, c) => s + c.saldoHoje!, 0));
});

test("REP-FR-01 DOM-02 transferência entre contas não é entrada nem saída", () => {
  const r = gerar({ tipo: "fluxo", ...marco, contas: ["poupanca"] });
  assert.deepEqual([figura(r, "Entradas"), figura(r, "Saídas"), figura(r, "Saldo no fim")], [0, 500, 5_200]);
  assert.ok(r.relatorio.colunas.some((c) => c.nome === "Transferências"));
  // Com as duas contas, o dinheiro não saiu do lugar.
  assert.ok(!gerar({ tipo: "fluxo", ...marco }).relatorio.colunas.some((c) => c.nome === "Transferências"));
});

test("REP-FR-01 gastos por categoria são iguais aos dos Pilares", () => {
  const d = lerDados();
  const { pilares } = calcularPilares(planoDoMes(d.planos, "2026-03"), gastosDoMes(d.gastos, d.faturas, "2026-03", "Kauan"));
  const r = gerar({ tipo: "categoria", ...marco });
  for (const p of pilares) assert.equal(linha(r, p.pilar.nome)![2], p.gasto);
  assert.ok(linha(r, "Sem categoria"));
  assert.equal(r.relatorio.linhas.reduce((s, l) => s + (l[2] as number), 0), figura(r, "Total"));
});

test("REP-T02 beneficiário junta o mesmo nome e não repete os gastos digitados nos Pilares", () => {
  const r = gerar({ tipo: "beneficiario", ...marco, nomes: ["cafe"] });
  assert.deepEqual(r.relatorio.linhas.map((l) => l.slice(1, 3)), [[2, 500]]);
});

test("REP-T02 as parcelas de uma compra são do mesmo beneficiário", () => {
  const t = { tipo: "saida", contaId: "poupanca", contaDestinoId: null, pilarId: null, valorCentavos: 100 } as const;
  const nomes = ["Notebook 1/3", "NOTEBOOK PARC 02/03", "Notebook parcela 3/3", "Notebook"];
  assert.equal(beneficiarioDe("PADARIA PARC 03/04 CENTRO"), "PADARIA CENTRO");
  assert.equal(beneficiarioDe("Loja PARC02/02"), "Loja");
  assert.equal(beneficiarioDe("1/2"), "1/2");
  nomes.forEach((descricao, i) => salvarRegistro("transacoes", { ...t, id: `n${i}`, data: "2026-04-10", descricao }));
  const abril = { periodo: "intervalo", de: "2026-04-01", ate: "2026-04-30" } as const;
  const r = gerar({ tipo: "beneficiario", ...abril, nomes: ["notebook"] });
  assert.deepEqual(r.relatorio.linhas.map((l) => l.slice(0, 3)), [["Notebook", 4, 400]]);
  assert.equal(r.detalhes.linhas[0][1], "Notebook 1/3");
  nomes.forEach((_, i) => excluirRegistro("transacoes", `n${i}`));
});

test("REP-EC-02 o patrimônio em dólar usa a taxa de cada data, e diz isso", () => {
  const instituicao = { id: "us", nome: "US", moeda: "USD", meta: 0, classes: [{ nome: "Ações", meta: 100 }] } as const;
  const ativo = { id: "voo", instituicao: "US", moeda: "USD", classe: "Ações", nome: "VOO", quantidade: 2, preco: 100 };
  const pedir = () => gerar({ tipo: "patrimonio", ...marco });
  const antes = pedir();
  salvarItens([
    { colecao: "instituicoes", item: { ...instituicao, classes: [...instituicao.classes] } },
    { colecao: "ativos", item: ativo },
  ]);
  const depois = pedir();
  // Câmbio 5 no banco de teste: 2 x 100 x 5.
  depois.relatorio.linhas.forEach((l, i) =>
    assert.equal((l[2] as number) - (antes.relatorio.linhas[i][2] as number), 100_000),
  );
  assert.match(depois.relatorio.nota, /cotação de cada data/);
  // Com a taxa 6 no meio do mês, só os dias a partir dela mudam.
  salvarRegistro("cambios", { id: "USD:2026-03-01", moeda: "USD", data: "2026-03-01", taxa: paraEscala(5) });
  salvarRegistro("cambios", { id: "USD:2026-03-16", moeda: "USD", data: "2026-03-16", taxa: paraEscala(6) });
  const dias = gerar({ tipo: "patrimonio", periodo: "intervalo", de: "2026-03-15", ate: "2026-03-16" }).relatorio.linhas;
  assert.equal((dias[1][2] as number) - (dias[0][2] as number), 20_000);
  excluirRegistro("cambios", "USD:2026-03-01");
  excluirRegistro("cambios", "USD:2026-03-16");
  excluirItem("ativos", "voo");
  excluirItem("instituicoes", "us");
});

test("REP-T02 a diferença do patrimônio conta o primeiro dia do período", () => {
  const r = gerar({ tipo: "patrimonio", periodo: "intervalo", de: "2026-03-10", ate: "2026-03-10", contas: [] });
  const antes = gerar({ tipo: "patrimonio", periodo: "intervalo", de: "2026-03-09", ate: "2026-03-09" });
  assert.equal(figura(r, "Diferença no período"), figura(r, "Patrimônio no fim")! - figura(antes, "Patrimônio no fim")!);
  assert.notEqual(figura(r, "Diferença no período"), 0);
});

test("REP-T02 tags: uma transação conta em cada tag dela, e uma vez só no total", () => {
  const r = gerar({ tipo: "tag", ...marco });
  assert.deepEqual(r.relatorio.linhas.map((l) => [String(l[0]).toLowerCase(), l[1], l[2]]), [["viagem", 2, 1_200], ["lazer", 1, 300]]);
  assert.equal(figura(r, "Total"), 1_200);
  assert.equal(gerar({ tipo: "tag", ...marco, tags: ["LAZER"] }).relatorio.linhas.length, 1);
});

test("REP-T02 o patrimônio de hoje é igual ao da tela de investimentos, e não passa de hoje", () => {
  const r = gerar({ tipo: "patrimonio" });
  const inv = lerInvestimentos(HOJE);
  assert.deepEqual(r.relatorio.linhas.at(-1)!.slice(1), [inv.contas, inv.carteira, inv.patrimonio]);
  assert.equal(r.relatorio.linhas.length, 15);
  const doMes = montarWizard(lerPeriodo("2026-04", HOJE), "Kauan", HOJE);
  const abril = gerar({ tipo: "patrimonio", periodo: "6meses" }).relatorio.linhas[3];
  assert.equal(abril[1], doMes.contas.reduce((s, c) => s + c.saldo, 0));
  assert.ok(gerar({ tipo: "patrimonio", periodo: "intervalo", de: "2026-07-01", ate: "2026-07-31" }).relatorio.vazio);
});

test("REP-FR-02 filtra por conta, categoria, tag e beneficiário", () => {
  const contas = gerar({ tipo: "beneficiario", ...marco, contas: ["poupanca"] });
  assert.equal(figura(contas, "Total"), 500);
  assert.equal(figura(gerar({ tipo: "beneficiario", ...marco, tags: ["viagem"] }), "Total"), 300);
  const livre = gerar({ tipo: "categoria", ...marco, categorias: ["livre"] });
  assert.deepEqual(livre.relatorio.linhas.map((l) => l[0]), ["Livre"]);
  // O saldo não faz sentido com só parte dos movimentos.
  const cafe = gerar({ tipo: "fluxo", ...marco, nomes: ["Café"] });
  assert.equal(figura(cafe, "Saídas"), 500);
  assert.equal(figura(cafe, "Saldo no fim"), undefined);
});

test("REP-EC-01 período sem movimentos", () => {
  assert.equal(gerar({ tipo: "beneficiario", ...marco, nomes: ["não existe"] }).relatorio.vazio, true);
  assert.equal(gerar({ tipo: "fluxo", periodo: "intervalo", de: "2020-01-01", ate: "2020-01-31" }).relatorio.vazio, true);
});

test("REP-T02 a tela recebe no máximo 100 linhas, com o resto somado; o CSV traz tudo", () => {
  const r = gerar({ tipo: "beneficiario", ...marco });
  assert.ok(r.relatorio.linhas.length <= 101);
  assert.match(String(r.relatorio.linhas.at(-1)![0]), /^Outros \d+$/);
  assert.equal(r.relatorio.linhas.reduce((s, l) => s + (l[2] as number), 0), figura(r, "Total"));
  assert.equal(r.detalhes.linhas.reduce((s, l) => s + (l.at(-1) as number), 0), figura(r, "Total"));
});

test("REP-AC-03 o CSV abre no Excel em português e não executa fórmulas", () => {
  const csv = paraCsv({
    colunas: ["Data", "Descrição", "Valor (R$)"],
    linhas: [["2026-03-10", 'Pão; "bom"', -123_456], ["2026-03-11", "=HYPERLINK(1)", 5], ["2026-03-12", "-x", 0]],
  });
  assert.equal(
    csv,
    "\ufeffData;Descrição;Valor (R$)\r\n10/03/2026;\"Pão; \"\"bom\"\"\";-1234,56\r\n11/03/2026;'=HYPERLINK(1);0,05\r\n12/03/2026;'-x;0,00\r\n",
  );
  const fluxo = gerar({ tipo: "fluxo", ...marco, contas: ["poupanca"] }).detalhes;
  assert.deepEqual(fluxo.colunas, ["Data", "Descrição", "Tipo", "Conta", "Tags", "Valor (R$)"]);
  assert.deepEqual(fluxo.linhas[0], ["2026-03-10", "Guardar", "Transferência", "Conta principal para Poupança", "", 700]);
  assert.deepEqual(fluxo.linhas[1], ["2026-03-10", "Café", "Saída", "Poupança", "Viagem, Lazer", -300]);
});

test("REP-AC-04 favorito guarda o tipo, o período e os filtros", () => {
  const c = consulta({ tipo: "tag", periodo: "30dias", tags: ["viagem"] });
  assert.equal(gravarFavorito({ ...c, id: "f1", nome: "Viagens" }), null);
  const { id, nome, ...salva } = lerTabela("relatorios")[0];
  assert.deepEqual([id, nome, salva], ["f1", "Viagens", c]);
  assert.match(gravarFavorito({ ...c, id: "f2", nome: " viagens" })!, /já existe/);
  assert.match(gravarFavorito({ ...c, id: "f2", nome: " " })!, /nome/);
  assert.match(gravarFavorito({ ...c, id: "f2", nome: "b", periodo: "intervalo" })!, /datas/);
  excluirFavorito("f1");
  assert.equal(lerTabela("relatorios").length, 0);
});

/** Uma fatura só para o teste: compra de fevereiro, cobrada na fatura de março, que vence em abril. */
function comFatura(testar: () => void) {
  const item = (id: string, valor: number, data?: string) =>
    ({ id, descricao: `Hotel, praia ${id}`, valor, ...(data && { data }), pilarId: "livre", pessoas: ["Kauan"], casa: false });
  salvarItens([
    {
      colecao: "faturas",
      item: {
        id: "fx", nome: "Teste", mes: "2026-03", vencimento: "2026-04-10", pagoPor: [],
        itens: [item("a", 40, "2026-02-20"), item("b", 60, "2026-03-15"), item("c", 7)],
      },
    } as never,
  ]);
  salvarRegistro("vinculos", { id: "faturas:fx:a", tags: ["hotel"], envelopeId: null });
  try {
    testar();
  } finally {
    excluirItem("faturas", "fx");
    excluirRegistro("vinculos", "faturas:fx:a");
  }
}

test("REP-EC-03 compra de outro mês conta no mês da fatura, com a data real no CSV", () =>
  comFatura(() => {
    const nomes = ["Hotel, praia a", "Hotel, praia b", "Hotel, praia c"];
    const r = gerar({ tipo: "categoria", ...marco, nomes });
    assert.equal(r.relatorio.aviso, null);
    assert.deepEqual(r.detalhes.colunas, ["Data", "Descrição", "Conta", "Categoria", "Tags", "Mês em que conta", "Valor (R$)"]);
    assert.deepEqual(
      r.detalhes.linhas.map((l) => [l[0], l[5], l[6]]),
      [["2026-02-20", "03/2026", 4_000], ["", "03/2026", 700], ["2026-03-15", "03/2026", 6_000]],
    );
  }));

test("REP-EC-03 o período que corta o mês avisa o que ficou de fora, com os mesmos filtros", () =>
  comFatura(() => {
    const dia2 = { periodo: "intervalo", de: "2026-03-02", ate: "2026-03-31" } as const;
    const r = gerar({ tipo: "beneficiario", ...dia2, nomes: ["Hotel, praia a", "Hotel, praia b", "Hotel, praia c"] });
    assert.equal(figura(r, "Total"), 6_000);
    assert.match(r.relatorio.aviso!, /2 gastos de março de 2026.*47,00/);
    const vazio = gerar({ tipo: "tag", ...dia2, tags: ["hotel"] }).relatorio;
    assert.equal(vazio.vazio, true);
    assert.match(vazio.aviso!, /1 gasto .*40,00/);
    assert.equal(gerar({ tipo: "tag", ...dia2, tags: ["lazer"] }).relatorio.aviso, null);
  }));

test("REP-FR-02 no fluxo, os filtros também acham os itens da fatura, no vencimento", () =>
  comFatura(() => {
    const abril = { tipo: "fluxo", periodo: "intervalo", de: "2026-04-01", ate: "2026-04-30" } as const;
    const porTag = gerar({ ...abril, tags: ["hotel"] });
    assert.deepEqual(porTag.detalhes.linhas, [["2026-04-10", "Hotel, praia a", "Saída", "Conta principal", "hotel", -4_000]]);
    assert.equal(figura(porTag, "Saídas"), 4_000);
    assert.equal(figura(gerar({ ...abril, nomes: ["Hotel, praia b"] }), "Saídas"), 6_000);
    // Pelo nome da fatura, ela conta inteira e uma vez só.
    assert.deepEqual(gerar({ ...abril, nomes: ["Fatura Teste", "Hotel, praia b"] }).detalhes.linhas.map((l) => l[5]), [-10_700]);
  }));

test("REP-FR-02 o filtro de faturas não passa para o fluxo, onde não existe", () => {
  assert.deepEqual(lerConsulta({ tipo: "beneficiario", conta: ["faturas", "poupanca"] }).contas, ["faturas", "poupanca"]);
  assert.deepEqual(lerConsulta({ tipo: "fluxo", conta: ["faturas", "poupanca"] }).contas, ["poupanca"]);
});

test("REP-FR-02 um nome com vírgula pode ser filtrado", () => {
  const nomes = ["Silva, Souza Ltda", "99"];
  assert.deepEqual(lerNomes(escreverNomes(nomes)), nomes);
  assert.deepEqual(lerNomes(" Uber ;; uber; 99 "), ["Uber", "99"]);
});

test("REP-AC-02 NFR-04 cada relatório de dois anos sai em até 3 s com 10 mil lançamentos", () => {
  for (const tipo of ["patrimonio", "fluxo", "categoria", "beneficiario", "tag"] as const) {
    const inicio = performance.now();
    gerar({ tipo, periodo: "intervalo", de: "2026-01-01", ate: "2027-12-31" }, "2027-12-31");
    const ms = performance.now() - inicio;
    assert.ok(ms < 3000, `${tipo} levou ${ms.toFixed(0)} ms`);
  }
});
