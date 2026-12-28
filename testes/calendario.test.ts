import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import type { Agendamento } from "@/lib/agendamentos";
import { calcularMeses } from "@/lib/financas";
import { encontrarContas, type Pagamento } from "@/lib/encontrar-contas";
import { lancamentosDeOutrasTelas } from "@/lib/linha-do-tempo";
import { deslocar } from "@/lib/orcamentos";
import { emTransacao, lerDados, lerTabela, salvarItem, salvarItens, salvarRegistro } from "@/server/banco";
import { lerCalendario, procurarContas } from "@/server/calendario";
import { gravarAgendamento, gravarConta, pagar } from "@/server/gravar-contas";
import { lerLancamentosDoWizard } from "@/server/transacoes";
import { bancoDeTeste, semear } from "./apoio";

const HOJE = "2026-06-15";
let banco: ReturnType<typeof bancoDeTeste>;
beforeEach(() => {
  banco = bancoDeTeste();
  semear(200);
  gravarConta({ id: "poupanca", nome: "Poupança", tipo: "banco", moeda: "BRL", saldoInicialCentavos: 1000 }, false);
});
afterEach(() => banco.limpar());

const agendar = (mudanca: Partial<Agendamento> = {}) =>
  assert.equal(
    gravarAgendamento(
      {
        id: "ipva", descricao: "IPVA", tipo: "saida", contaId: "principal", contaDestinoId: null,
        valorCentavos: 10_000, inicio: "2026-07-18", fim: null, unidade: "ano", intervalo: 1, ...mudanca,
      },
      false,
    ),
    null,
  );
const dia = (data: string) => lerCalendario(data.slice(0, 7), HOJE).dias.find((d) => d.data === data)!;
const saldo = (data: string, conta: string) => dia(data).saldos.find((s) => s.id === conta)!.saldo;

test("BIL-AC-03 BIL-US-02 o saldo de cada dia é igual ao da linha do tempo", () => {
  agendar({ unidade: "semana" });
  const dados = lerDados();
  const { periodo } = dados.config[0];
  const meses = calcularMeses(
    [
      ...dados.lancamentos,
      ...lancamentosDeOutrasTelas("Kauan", dados.recorrentes, dados.faturas, periodo),
      ...lerLancamentosDoWizard(),
    ],
    periodo,
  );
  for (const mes of meses)
    assert.deepEqual(
      lerCalendario(mes.id, HOJE).dias.map((d) => d.saldos[0].saldo),
      mes.dias.map((d) => d.saldo),
      mes.id,
    );
});

test("BIL-AC-03 BIL-EC-03 a previsão mostra cada conta, e transferência não é gasto", () => {
  const [antes, gastos] = [saldo("2026-07-18", "principal"), dia("2026-07-18").saidas];
  agendar({ tipo: "transferencia", contaDestinoId: "poupanca" });
  assert.equal(saldo("2026-07-17", "poupanca"), 1_000);
  assert.equal(saldo("2026-07-18", "poupanca"), 11_000);
  assert.equal(saldo("2026-08-01", "poupanca"), 11_000);
  assert.equal(saldo("2026-07-18", "principal"), antes - 10_000);
  assert.equal(dia("2026-07-18").saidas, gastos);
  assert.equal(dia("2026-07-18").eventos.filter((e) => e.transferencia).length, 1);
});

test("BIL-FR-01 BIL-EC-02 item sem valor aparece no dia e não muda a previsão", () => {
  const antes = saldo("2026-07-31", "principal");
  agendar({ valorCentavos: null });
  assert.deepEqual(dia("2026-07-18").semValor, ["IPVA"]);
  assert.equal(saldo("2026-07-31", "principal"), antes);
  pagar({ tipo: "agendamento", id: "ipva", vencimento: "2026-07-18" }, 500, "2026-07-20");
  assert.deepEqual(dia("2026-07-18").semValor, []);
  assert.equal(saldo("2026-07-31", "principal"), antes - 500);
});

test("BIL-AC-03 movimento de outra conta aparece no dia, com a conta dele", () => {
  agendar({ contaId: "poupanca" });
  const evento = dia("2026-07-18").eventos.find((e) => e.nome === "IPVA")!;
  assert.deepEqual([evento.valor, evento.conta], [-10_000, "Poupança"]);
});

test("BIL-T05 o mapa de calor vai de 0, sem saídas, a 4, no dia de maior saída", () => {
  const { dias } = lerCalendario("2026-07", HOJE);
  const maior = Math.max(...dias.map((d) => d.saidas));
  assert.ok(maior > 0);
  for (const d of dias) {
    assert.equal(d.nivel === 0, d.saidas === 0, d.data);
    assert.equal(d.nivel === 4, d.saidas > maior * 0.75, d.data);
  }
});

test("NFR-03 BIL-NFR-01 o calendário abre em menos de 1 s com 300 agendamentos", () => {
  emTransacao(() => {
    for (let i = 0; i < 300; i++)
      salvarRegistro("agendamentos", {
        id: `a${i}`, descricao: `Conta ${i}`, tipo: "saida", contaId: "principal", contaDestinoId: null,
        valorCentavos: 100, inicio: "2026-01-02", fim: null, unidade: "semana", intervalo: 1,
      });
  });
  const inicio = performance.now();
  lerCalendario("2027-12", HOJE);
  const ms = performance.now() - inicio;
  assert.ok(ms < 1000, `levou ${ms.toFixed(0)} ms`);
});

const pagamentos = (datas: string[], valores: number[] = [5_000], nome = "Academia"): Pagamento[] =>
  datas.map((data, i) => ({ nome, data, valor: valores[i % valores.length], tipo: "saida", contaId: "principal" }));

test("BIL-AC-04 sugere o pagamento mensal, com o próximo vencimento e o último valor", () => {
  const [s, ...resto] = encontrarContas(
    pagamentos(["2026-02-10", "2026-03-10", "2026-04-12", "2026-05-10", "2026-06-10"], [5_000, 5_000, 5_000, 5_000, 5_100]),
    HOJE,
  );
  assert.equal(resto.length, 0);
  assert.deepEqual([s.vezes, s.confianca, s.ultimo], [5, "alta", "2026-06-10"]);
  assert.deepEqual(s.agendamento, {
    descricao: "Academia", tipo: "saida", contaId: "principal", contaDestinoId: null,
    valorCentavos: 5_100, inicio: "2026-07-10", fim: null, unidade: "mes", intervalo: 1,
  });
});

test("BIL-AC-04 reconhece semana, quinzena, trimestre e ano", () => {
  const achar = (datas: string[], hoje = HOJE) => {
    const a = encontrarContas(pagamentos(datas), hoje)[0]?.agendamento;
    return a && [a.unidade, a.intervalo, a.inicio];
  };
  assert.deepEqual(achar(["2026-05-28", "2026-06-04", "2026-06-11"]), ["semana", 1, "2026-06-18"]);
  assert.deepEqual(achar(["2026-05-14", "2026-05-28", "2026-06-11"]), ["semana", 2, "2026-06-25"]);
  assert.deepEqual(achar(["2025-12-05", "2026-03-05", "2026-06-05"]), ["mes", 3, "2026-09-05"]);
  assert.deepEqual(achar(["2024-03-01", "2025-03-01", "2026-03-02"]), ["ano", 1, "2027-03-02"]);
  // Venceu ontem e ainda não foi lançada: o próximo é o seguinte.
  assert.deepEqual(achar(["2026-03-14", "2026-04-14", "2026-05-14"]), ["mes", 1, "2026-07-14"]);
});

test("BIL-AC-04 não sugere coincidência, intervalo irregular, valor diferente nem conta encerrada", () => {
  const nada = (p: Pagamento[]) => assert.deepEqual(encontrarContas(p, HOJE), []);
  nada(pagamentos(["2026-04-10", "2026-05-10"]));
  nada(pagamentos(["2026-06-10", "2026-06-10", "2026-06-10"]));
  nada(pagamentos(["2026-03-01", "2026-03-09", "2026-05-28", "2026-06-01"]));
  nada(pagamentos(["2026-04-10", "2026-05-10", "2026-06-10"], [5_000, 9_000, 20_000]));
  nada(pagamentos(["2025-10-10", "2025-11-10", "2025-12-10"]));
});

test("BIL-AC-04 junta nomes com acento e maiúscula diferentes e separa valores distantes", () => {
  const datas = ["2026-04-10", "2026-05-10", "2026-06-10"];
  const achadas = encontrarContas(
    [
      ...pagamentos(datas, [5_000]).map((p, i) => ({ ...p, nome: ["Água", "agua", "ÁGUA "][i] })),
      ...pagamentos(datas, [50_000], "Água"),
    ],
    HOJE,
  );
  assert.deepEqual(achadas.map((s) => s.agendamento.valorCentavos).sort(), [5_000, 50_000]);
  assert.ok(achadas.every((s) => s.confianca === "media"));
});

test("BIL-AC-04 procura nos lançamentos e ignora o que já está cadastrado, planejado ou é cartão", () => {
  const lancar = (nome: string, datas: string[]) =>
    salvarItens(
      datas.map((data, i) => ({
        colecao: "lancamentos",
        item: { id: `${nome.replaceAll(" ", "")}${i}`, data, tipo: "saida", valor: 50, descricao: nome },
      })),
    );
  const datas = ["2026-04-10", "2026-05-10", "2026-06-10"];
  for (const nome of ["Academia", "Luz", "Fatura Nu", "Curso"]) lancar(nome, datas);
  salvarItem("lancamentos", { id: "futuro", data: "2026-07-10", tipo: "saida", valor: 50, descricao: "curso" });
  const nomes = () => procurarContas(HOJE).map((s) => s.agendamento.descricao);
  assert.deepEqual(nomes(), ["Academia"]);
  assert.equal(gravarAgendamento({ ...procurarContas(HOJE)[0].agendamento, id: "novo" }, false), null);
  assert.deepEqual(nomes(), []);
  assert.equal(lerTabela("agendamentos")[0].inicio, "2026-07-10");
});

test("BIL-AC-04 com 10 mil pagamentos a busca leva menos de 1 s", () => {
  const muitos = Array.from({ length: 10_000 }, (_, i) => ({
    ...pagamentos([deslocar("2024-01-01", i % 880)])[0], nome: `Loja ${i % 700}`, valor: 1_000 + (i % 37) * 90,
  }));
  const inicio = performance.now();
  encontrarContas(muitos, HOJE);
  assert.ok(performance.now() - inicio < 1000);
});
