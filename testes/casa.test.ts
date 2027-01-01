import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { acertoDaCasa, contribuicoesAtrasadas, historicoDaCasa, diaDeVencimento, gastosDoMesAnterior, mudarDiaDeVencimento, pagamDasFixas, porVencimento, separarSaidas, situacaoDaFixa, sugestaoDoFechamento, totaisDaCasa, variacao, type MesCasa } from "@/lib/casa";
import { montarCentral } from "@/lib/central";
import { aplicarMudanca } from "@/lib/dados";
import { lancamentosDeOutrasTelas } from "@/lib/linha-do-tempo";
import { comAusencias, ocorrenciasDoMes, type Recorrente } from "@/lib/recorrentes";
import { excluirItem, lerDados, salvarItem } from "@/server/banco";
import { montarWizard } from "@/lib/wizard";
import { lerContasDaLinha, lerPeriodo } from "@/server/periodo";
import { bancoDeTeste, semear } from "./apoio";

const banco = bancoDeTeste();
before(() => semear(0));
after(() => banco.limpar());

const MES = "2026-06";
const TODOS = ["Kauan", "Erick", "Victor"];

const recorrente = (id: string, valor: number, pessoas = TODOS): Recorrente => ({
  id, perfil: "casa", descricao: id, tipo: "saida", valor, dia: 10, mesSeguinte: false,
  inicio: MES, fim: MES, pessoas, ajustes: {},
});

const mesCasa = (mudanca: Partial<MesCasa> = {}): MesCasa => ({
  id: MES, cartao: [], despesasFixas: [], financiamento: 1500,
  contribuicoes: [
    { pessoa: "Kauan", valor: 900, pago: false },
    { pessoa: "Erick", valor: 600, pago: true },
    { pessoa: "Victor", valor: 100, pago: false },
  ],
  ...mudanca,
});

const pagam = (mes: MesCasa, recorrentes: Recorrente[]) =>
  pagamDasFixas(mes, ocorrenciasDoMes(comAusencias(recorrentes, [mes]), mes.id));

/** O mês sem algumas pessoas. */
const sem = (mes: MesCasa, ...fora: string[]): MesCasa => ({
  ...mes,
  contribuicoes: mes.contribuicoes.map((c) => (fora.includes(c.pessoa) ? { ...c, fora: true } : c)),
});

test("CAS-AC-01 quem divide as mesmas despesas aparece junto, e quem não participa não paga", () => {
  assert.deepEqual(pagam(mesCasa(), [recorrente("luz", 90)]), [{ pessoas: TODOS, valor: 3000 }]);
  assert.deepEqual(pagam(mesCasa(), [recorrente("luz", 90), recorrente("streaming", 40, ["Erick", "Victor"])]), [
    { pessoas: ["Kauan"], valor: 3000 },
    { pessoas: ["Erick", "Victor"], valor: 5000 },
  ]);
  assert.deepEqual(pagam(mesCasa(), []), []);
});

test("CAS-AC-03 CAS-FR-01 o valor é igual para todos, sem os centavos que sobram de cada despesa", () => {
  // O total é 290,04, e sobram 6 centavos.
  const contas = [100.01, 50.02, 70.01, 40, 30].map((valor, i) => recorrente(`r${i}`, valor));
  assert.deepEqual(pagam(mesCasa(), contas), [{ pessoas: TODOS, valor: 9_666 }]);
});

test("CAS-FR-02 CAS-EC-01 a despesa do mês é de todos os moradores, e a sem valor conta zero", () => {
  const mes = mesCasa({
    despesasFixas: [
      { nome: "Reparo", vencimento: null, valor: 30 },
      { nome: "Água", vencimento: null, valor: null },
    ],
  });
  assert.deepEqual(pagam(mes, []), [{ pessoas: TODOS, valor: 1000 }]);
  assert.deepEqual(pagam(sem(mes, "Victor"), []), [{ pessoas: ["Kauan", "Erick"], valor: 1500 }]);
});

const doKauan = (recorrentes: Recorrente[], mes: MesCasa) =>
  lancamentosDeOutrasTelas("Kauan", comAusencias(recorrentes, [mes]), [], { saldoInicial: 0, inicio: "2026-05", fim: "2026-07" })
    .map((l) => [l.data.slice(0, 7), Math.round(l.valor * 100)]);

test("CAS-AC-02 a parte do Kauan na linha do tempo só difere pelos centavos que sobram", () => {
  const recorrentes = [recorrente("luz", 100), recorrente("agua", 80.01, ["Kauan", "Victor"])];
  const naLinha = doKauan(recorrentes, mesCasa()).reduce((s, [, v]) => s + (v as number), 0);
  const noPainel = pagam(mesCasa(), recorrentes).find((g) => g.pessoas.includes("Kauan"))!.valor;
  assert.deepEqual([noPainel, naLinha], [7333, 7335]);
});

test("CAS-AC-15 quem sai do mês deixa de contar no aluguel, na falta e no acerto, e os valores ficam guardados", () => {
  const mes = sem(mesCasa(), "Victor");
  const { contribuicoes, restou } = totaisDaCasa(mes, []);
  assert.deepEqual([contribuicoes, restou], [150_000, 0]);
  const falta = sem(mesCasa({ financiamento: 1600 }), "Victor");
  assert.deepEqual(sugestaoDoFechamento(falta, totaisDaCasa(falta, [])), {
    tipo: "falta", partes: [["Kauan", 5000], ["Erick", 5000]],
  });
  assert.deepEqual(acertoDaCasa(mes, []).map((a) => a.pessoa), ["Kauan", "Erick"]);
  // O cartão é de quem comprou, então continua.
  const comCartao = { ...mes, cartao: [{ id: "c", pessoa: "Victor", valor: 20, pago: false }] };
  assert.deepEqual(acertoDaCasa(comCartao, [])[2], { pessoa: "Victor", total: 2_000, falta: 2_000 });
  assert.deepEqual(contribuicoesAtrasadas([mes], [{ pessoa: "Victor", dia: 5 }], "2026-06-10", 30), []);
  salvarItem("mesesCasa", mes);
  assert.deepEqual(lerDados().mesesCasa.find((m) => m.id === MES)!.contribuicoes[2], { pessoa: "Victor", valor: 100, pago: false, fora: true });
});

test("CAS-AC-16 a saída muda a parte do Kauan no caixa só naquele mês", () => {
  const luz = { ...recorrente("luz", 90), inicio: "2026-05", fim: "2026-07" };
  assert.deepEqual(doKauan([luz], sem(mesCasa(), "Victor")), [["2026-05", 3000], ["2026-06", 4500], ["2026-07", 3000]]);
  assert.deepEqual(doKauan([luz], sem(mesCasa(), "Kauan")), [["2026-05", 3000], ["2026-07", 3000]]);
});

test("CAS-AC-16 a linha do tempo, a Central e o Wizard concordam depois da saída", () => {
  salvarItem("recorrentes", recorrente("agua", 90));
  const saidas = () => {
    const central = montarCentral(lerDados(), "Kauan", "2026-06-15", lerContasDaLinha()).find((m) => m.id === MES)!;
    const wizard = montarWizard(lerPeriodo(MES, "2026-06-15"), "Kauan", "2026-06-15");
    assert.equal(central.saidas, wizard.saidas);
    const aviso = wizard.avisos.find((a) => a.texto.startsWith("agua"))?.texto;
    return [wizard.saidas, aviso?.match(/R\$ [\d,]+/)?.[0]];
  };
  salvarItem("mesesCasa", mesCasa());
  const [antes, avisoAntes] = saidas();
  salvarItem("mesesCasa", sem(mesCasa(), "Victor"));
  const [depois, avisoDepois] = saidas();
  // A luz de maio vence em junho e não muda; só a água, que é de junho.
  assert.equal((depois as number) - (antes as number), 1500);
  assert.deepEqual([avisoAntes, avisoDepois], ["R$ 30,00", "R$ 45,00"]);
  excluirItem("recorrentes", "agua");
});

test("CAS-AC-16 a tela mostra a saída antes da resposta do servidor", () => {
  salvarItem("mesesCasa", mesCasa());
  const dados = { ...lerDados(), recorrentes: [recorrente("luz", 90)] };
  const pessoas = (d: typeof dados) => ocorrenciasDoMes(d.recorrentes, MES)[0].pessoas;
  const saiu = aplicarMudanca(dados, { tipo: "salvar", colecao: "mesesCasa", item: sem(mesCasa(), "Victor") });
  assert.deepEqual(pessoas(saiu), ["Kauan", "Erick"]);
  const voltou = aplicarMudanca(saiu, { tipo: "salvar", colecao: "mesesCasa", item: mesCasa() });
  assert.deepEqual(pessoas(voltou), TODOS);
});

test("CAS-EC-06 a despesa só de quem saiu continua com ele, para o total não perder valor", () => {
  assert.deepEqual(pagam(sem(mesCasa(), "Victor"), [recorrente("jogo", 40, ["Victor"])]), [{ pessoas: ["Victor"], valor: 4000 }]);
});

test("CAS-AC-05 Restou é contribuições menos financiamento, sem as despesas fixas", () => {
  const totais = totaisDaCasa(mesCasa(), ocorrenciasDoMes([recorrente("luz", 900)], MES));
  assert.deepEqual([totais.contribuicoes, totais.despesasFixas, totais.restou], [160_000, 90_000, 10_000]);
});

test("CAS-AC-07 o acerto continua só com contribuição e cartão", () => {
  assert.deepEqual(acertoDaCasa(mesCasa(), []), [
    { pessoa: "Kauan", total: 90_000, falta: 90_000 },
    { pessoa: "Erick", total: 60_000, falta: 0 },
    { pessoa: "Victor", total: 10_000, falta: 10_000 },
  ]);
});

test("CAS-AC-06 a Central só avisa quando as contribuições não cobrem o financiamento, no mês atual e nos futuros", () => {
  const avisos = (hoje: string) =>
    montarCentral(lerDados(), "Kauan", hoje, lerContasDaLinha())
      .find((m) => m.id === MES)!
      .avisos.filter((a) => a.href === "/casa")
      .map((a) => a.texto);

  // As fixas passam da sobra, mas são rachadas à parte.
  salvarItem("mesesCasa", mesCasa({ despesasFixas: [{ nome: "Reparo", vencimento: null, valor: 900 }] }));
  assert.deepEqual(avisos("2026-06-15"), []);

  salvarItem("mesesCasa", mesCasa({ financiamento: 1700 }));
  for (const hoje of ["2026-06-15", "2026-05-15"]) {
    const [texto, ...outros] = avisos(hoje);
    assert.equal(outros.length, 0);
    assert.match(texto, /financiamento/);
    assert.doesNotMatch(texto, /fixas/);
  }
  assert.deepEqual(avisos("2026-07-15"), []);
});

const totais = (mes: MesCasa) => {
  const { recebido, faltaReceber, faltaCobrir } = totaisDaCasa(mes, []);
  return { recebido, faltaReceber, faltaCobrir };
};

test("CAS-AC-08 CAS-FR-04 recebido é só o que está marcado como pago", () => {
  assert.deepEqual(totais(mesCasa()), { recebido: 60_000, faltaReceber: 100_000, faltaCobrir: 90_000 });
});

test("CAS-AC-09 CAS-EC-05 diz quanto falta para o recebido cobrir o financiamento", () => {
  const pagas = mesCasa().contribuicoes.map((c) => ({ ...c, pago: true }));
  assert.equal(totais(mesCasa({ contribuicoes: pagas })).faltaCobrir, 0);
  assert.equal(totais(mesCasa({ financiamento: null })).faltaCobrir, null);
  assert.equal(totais(mesCasa({ financiamento: 0 })).faltaCobrir, null);
});

const atrasadas = (mes: MesCasa, dia: number, hoje: string) =>
  contribuicoesAtrasadas([mes], [{ pessoa: "Kauan", dia }, { pessoa: "Erick", dia }], hoje, 30);

test("CAS-FR-06 o atraso começa no dia seguinte ao vencimento e dura 30 dias", () => {
  assert.deepEqual(atrasadas(mesCasa(), 5, "2026-06-05"), []);
  // O Erick pagou, e o Victor não tem dia definido (CAS-FR-05).
  const kauan = [{ mes: MES, pessoa: "Kauan", valor: 90_000, data: "2026-06-05" }];
  assert.deepEqual(atrasadas(mesCasa(), 5, "2026-06-06"), kauan);
  assert.deepEqual(atrasadas(mesCasa(), 5, "2026-07-05"), kauan);
  assert.deepEqual(atrasadas(mesCasa(), 5, "2026-07-06"), []);
  assert.deepEqual(contribuicoesAtrasadas([mesCasa()], null, "2026-06-20", 30), []);
});

test("CAS-FR-05 o dia 31 vale o último dia nos meses mais curtos", () => {
  assert.equal(atrasadas(mesCasa(), 31, "2026-07-01")[0].data, "2026-06-30");
});

test("CAS-EC-02 contribuição sem valor ou zerada não atrasa", () => {
  for (const valor of [null, 0])
    assert.deepEqual(atrasadas(mesCasa({ contribuicoes: [{ pessoa: "Kauan", valor, pago: false }] }), 5, "2026-06-10"), []);
});

test("CAS-AC-10 o dia de vencimento é gravado e só aceita morador e dia de 1 a 31", () => {
  const config = lerDados().config[0];
  const gravar = (pessoa: string, dia: number) =>
    salvarItem("config", { ...config, vencimentosDaCasa: [{ pessoa, dia }] });
  for (const dia of [0, 32, 1.5]) assert.throws(() => gravar("Erick", dia), /vencimentosDaCasa/);
  assert.throws(() => gravar("Outro", 5), /vencimentosDaCasa/);
  gravar("Erick", 31);
  assert.deepEqual(lerDados().config[0].vencimentosDaCasa, [{ pessoa: "Erick", dia: 31 }]);
  salvarItem("config", config);
});

test("CAS-AC-11 CAS-FR-06 o Wizard avisa o atraso em qualquer mês aberto, e a Central, no mês da contribuição", () => {
  const config = lerDados().config[0];
  salvarItem("config", { ...config, vencimentosDaCasa: [{ pessoa: "Victor", dia: 30 }] });
  // De 1º de março, 30 dias atrás ainda é janeiro.
  const hoje = "2026-03-01";
  salvarItem("mesesCasa", mesCasa({ id: "2026-01" }));
  const texto = "A contribuição de Victor (R$ 100,00) venceu em 30 de janeiro e não está marcada como paga.";

  const noWizard = (mes: string) =>
    montarWizard(lerPeriodo(mes, hoje), "Kauan", hoje).avisos.filter((a) => a.texto === texto);
  assert.equal(noWizard("2026-03").length, 1);
  assert.equal(noWizard("2026-08").length, 1);
  assert.equal(noWizard("2026-03")[0].href, "/casa");

  const naCentral = montarCentral(lerDados(), "Kauan", hoje, lerContasDaLinha())
    .filter((m) => m.avisos.some((a) => a.texto === texto))
    .map((m) => m.id);
  assert.deepEqual(naCentral, ["2026-01"]);
  salvarItem("config", config);
});

test("CAS-AC-12 CAS-FR-03 o histórico vai do mês atual ao mais antigo, com despesas fixas e cartão", () => {
  const meses = ["2026-05", "2026-06", "2026-07"].map((id) => mesCasa({ id }));
  meses[1].cartao = [{ id: "c", pessoa: "Erick", valor: 20, pago: false }];
  meses[1].despesasFixas = [{ nome: "Reparo", vencimento: null, valor: 30 }];
  const fatura = {
    id: "f", nome: "Banco", mes: MES, vencimento: "2026-06-10", pagoPor: [],
    itens: [{ id: "i", descricao: "Mercado", valor: 10.01, pessoas: TODOS, casa: true }],
  };
  // O recorrente é só de junho.
  assert.deepEqual(historicoDaCasa(meses, [recorrente("luz", 90)], [fatura], MES), [
    { mes: MES, despesasFixas: 12_000, cartao: 3_001 },
    { mes: "2026-05", despesasFixas: 0, cartao: 0 },
  ]);
});

test("CAS-EC-04 com todos os meses no futuro, o histórico é vazio", () => {
  assert.deepEqual(historicoDaCasa([mesCasa()], [], [], "2026-05"), []);
});

const sugestao = (financiamento: number | null) => {
  const mes = mesCasa({ financiamento });
  return sugestaoDoFechamento(mes, totaisDaCasa(mes, []));
};

test("CAS-AC-13 CAS-FR-07 com Restou negativo, a falta é dividida entre os três e a soma fecha", () => {
  assert.deepEqual(sugestao(1700), { tipo: "falta", partes: [["Kauan", 3334], ["Erick", 3333], ["Victor", 3333]] });
});

test("CAS-AC-14 com Restou positivo, sugere só guardar a sobra", () => {
  assert.deepEqual(sugestao(1500), { tipo: "sobra", valor: 10_000 });
});

test("CAS-EC-03 CAS-EC-05 sem sobra nem falta, ou sem financiamento, não há sugestão", () => {
  for (const financiamento of [1600, null, 0]) assert.equal(sugestao(financiamento), null);
});

test("CAS-AC-18 as despesas fixas vão do vencimento mais próximo ao mais distante, e as sem data ficam no fim", () => {
  const datas = ["2027-01-11", null, "2026-12-28", "2027-01-06"].map((data) => ({ data }));
  assert.deepEqual(datas.sort(porVencimento).map((d) => d.data), ["2026-12-28", "2027-01-06", "2027-01-11", null]);
});

test("CAS-AC-26 Internet e Claude são despesas fixas, e o restante são variáveis, cada grupo com o subtotal", () => {
  const saida = (nome: string, valor: number | null) => ({ nome, valor });
  const [agua, internet, luz, claude] = [saida("Água", 50.1), saida("Internet", 100), saida("Luz", null), saida("Claude", 110.55)];
  assert.deepEqual(separarSaidas([agua, internet, luz, claude]), [
    { titulo: "Despesas fixas", saidas: [internet, claude], total: 21_055 },
    { titulo: "Despesas variáveis", saidas: [agua, luz], total: 5_010 },
  ]);
  assert.deepEqual(separarSaidas([agua]).map((g) => g.titulo), ["Despesas variáveis"]);
});

test("CAS-AC-27 o mês anterior soma o cartão de cada pessoa e cada despesa variável pelo nome", () => {
  const maio = mesCasa({
    id: "2026-05",
    cartao: [{ id: "c", pessoa: "Erick", valor: 20, pago: false }],
    despesasFixas: [{ nome: "Internet", vencimento: null, valor: 100 }, { nome: "Água", vencimento: null, valor: 30 }],
  });
  const fatura = (mes: string) => ({
    id: mes, nome: "Banco", mes, vencimento: `${mes}-10`, pagoPor: [],
    itens: [{ id: "i", descricao: "Mercado", valor: 10, pessoas: ["Kauan", "Erick"], casa: true }],
  });
  const luz = { ...recorrente("Luz", 90), inicio: "2026-05" };
  const anterior = gastosDoMesAnterior([maio, mesCasa()], [luz], [fatura("2026-05"), fatura(MES)], MES);
  assert.deepEqual(anterior?.cartao, new Map([["Kauan", 500], ["Erick", 2_500], ["Victor", 0]]));
  assert.deepEqual(anterior?.despesasVariaveis, new Map([["Água", 3_000], ["Luz", 9_000]]));
  assert.equal(gastosDoMesAnterior([maio], [luz], [], "2026-05"), null);
  // O mês anterior a janeiro é dezembro do outro ano.
  assert.notEqual(gastosDoMesAnterior([mesCasa({ id: "2025-12" })], [], [], "2026-01"), null);
});

test("CAS-AC-27 CAS-EC-09 a variação diz se subiu ou caiu, e não aparece sem diferença ou sem valor para comparar", () => {
  assert.deepEqual(variacao(1_500, 1_000), { subiu: true, diferenca: 500 });
  assert.deepEqual(variacao(1_000, 1_500), { subiu: false, diferenca: 500 });
  for (const [atual, anterior] of [[1_000, 1_000], [1_000, 0], [0, 1_000], [1_000, undefined]] as const)
    assert.equal(variacao(atual, anterior), null);
});

test("CAS-AC-19 a situação diz se a despesa está paga, atrasada ou perto de vencer", () => {
  const situacao = (data: string | null, pago?: boolean) => situacaoDaFixa({ data, pago }, "2026-12-31", 7);
  assert.deepEqual(situacao("2026-12-01", true), { tipo: "paga", texto: "Despesa paga" });
  assert.deepEqual(situacao(null, true), { tipo: "paga", texto: "Despesa paga" });
  assert.deepEqual(situacao("2026-12-30", false), { tipo: "atrasada", texto: "Atrasada" });
  assert.deepEqual(situacao("2026-12-31", false), { tipo: "perto", texto: "Vence hoje" });
  assert.deepEqual(situacao("2027-01-01", false), { tipo: "perto", texto: "Vence amanhã" });
  assert.deepEqual(situacao("2027-01-07", false), { tipo: "perto", texto: "Vence em 7 dias" });
  assert.equal(situacao("2027-01-08", false), null);
  assert.equal(situacao(null, false), null);
});

test("CAS-EC-08 a despesa antiga sem registro de pagamento não aparece como atrasada", () => {
  assert.equal(situacaoDaFixa({ data: "2026-08-10", pago: undefined }, "2026-12-31", 7), null);
});

test("CAS-AC-23 mudar o dia de vencimento vale do mês aberto em diante", () => {
  const dias = (lista: ReturnType<typeof mudarDiaDeVencimento>) =>
    ["2026-05", "2026-06", "2026-07", "2026-08"].map((mes) => diaDeVencimento(lista, "Erick", mes));
  // Sem `desde`, como foi gravado antes: vale desde o começo.
  const antigo = [{ pessoa: "Erick", dia: 5 }, { pessoa: "Victor", dia: 9 }];
  assert.deepEqual(dias(antigo), [5, 5, 5, 5]);
  const junho = mudarDiaDeVencimento(antigo, "Erick", "2026-06", 10);
  assert.deepEqual(dias(junho), [5, 10, 10, 10]);
  const agosto = mudarDiaDeVencimento(junho, "Erick", "2026-08", 20);
  assert.deepEqual(dias(agosto), [5, 10, 10, 20]);
  // Mudar um mês do meio também vale para os seguintes, inclusive os que já tinham outra mudança.
  assert.deepEqual(dias(mudarDiaDeVencimento(agosto, "Erick", "2026-07", 15)), [5, 10, 15, 15]);
  assert.deepEqual(dias(mudarDiaDeVencimento(agosto, "Erick", "2026-07", null)), [5, 10, null, null]);
  assert.equal(diaDeVencimento(agosto, "Victor", "2026-08"), 9);
  assert.equal(diaDeVencimento(null, "Erick", "2026-08"), null);
});

test("CAS-AC-23 voltar ao dia anterior não deixa mudança repetida", () => {
  const antigo = [{ pessoa: "Erick", dia: 5 }];
  const junho = mudarDiaDeVencimento(antigo, "Erick", "2026-06", 10);
  assert.deepEqual(mudarDiaDeVencimento(junho, "Erick", "2026-06", 5), antigo);
  assert.deepEqual(mudarDiaDeVencimento([], "Erick", "2026-06", null), []);
});

test("CAS-AC-23 o atraso usa o dia que valia no mês, e a mudança é gravada", () => {
  const meses = ["2026-05", "2026-06"].map((id) => mesCasa({ id }));
  const lista = mudarDiaDeVencimento([{ pessoa: "Victor", dia: 20 }], "Victor", "2026-06", 3);
  assert.deepEqual(contribuicoesAtrasadas(meses, lista, "2026-06-10", 30).map((a) => a.data), ["2026-05-20", "2026-06-03"]);
  const config = lerDados().config[0];
  const semDia = mudarDiaDeVencimento(lista, "Victor", "2026-07", null);
  salvarItem("config", { ...config, vencimentosDaCasa: semDia });
  assert.deepEqual(lerDados().config[0].vencimentosDaCasa, semDia);
  assert.throws(() => salvarItem("config", { ...config, vencimentosDaCasa: [{ pessoa: "Victor", dia: 3, desde: "junho" }] }), /vencimentosDaCasa/);
  salvarItem("config", config);
});
