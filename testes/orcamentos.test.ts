import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { agrupar, periodoEm, type Envelope } from "@/lib/envelopes";
import { emTransacao, excluirItem, lerTabela, salvarItem, salvarItens, salvarRegistro } from "@/server/banco";
import {
  desfazerTransferencia,
  excluirEnvelope,
  gravarEnvelope,
  gravarVinculo,
  transferirEntreEnvelopes,
} from "@/server/gravar-orcamentos";
import { lerOrcamentos } from "@/server/orcamentos";
import { bancoDeTeste, semear } from "./apoio";

let banco: ReturnType<typeof bancoDeTeste>;
beforeEach(() => {
  banco = bancoDeTeste();
});
afterEach(() => banco.limpar());

const HOJE = "2026-03-15";

function criar(id: string, limite: number, mudancas: Partial<Envelope> = {}) {
  const envelope: Envelope = {
    id, nome: id, tipo: "despesa", grupo: "", recorrencia: "mensal", inicio: "2026-01-01", fim: null,
    rollover: false, modoZero: "aviso", prioridade: "normal",
    categorias: [], contas: [], tags: [], nomes: [id], ...mudancas,
  };
  assert.equal(gravarEnvelope(envelope, limite, false, HOJE), null);
  return envelope;
}
const gastar = (id: string, data: string, reais: number, descricao: string, pilarId: string | null = null) =>
  salvarItem("gastos", { id, mes: data.slice(0, 7), data, descricao, valor: reais, pilarId, orcamentoId: null });
const ver = (id: string, mes = "2026-03", hoje = HOJE) =>
  lerOrcamentos(mes, hoje).resumos.find((r) => r.envelope.id === id)!;
const dono = (ref: string, mes = "2026-03") =>
  lerOrcamentos(mes, HOJE).transacoes.find((t) => t.ref === ref)?.envelopeId;

test("BUD-US-01 BUD-AC-01 orçamento mensal soma o que atende ao filtro e mostra o que resta", () => {
  criar("Uber", 80_000);
  gastar("a", "2026-03-02", 100.1, "UBER");
  gastar("b", "2026-03-31", 50, "Uber");
  gastar("c", "2026-02-28", 70, "Uber");
  gastar("d", "2026-03-02", 30, "Mercado");
  const r = ver("Uber");
  assert.equal(r.usado, 15_010);
  assert.equal(r.restou, 64_990);
});

test("BUD-AC-01 categoria, conta e tag se combinam", () => {
  criar("Categoria", 100, { nomes: [], categorias: ["livre", "essencial"] });
  criar("Faturas", 100, { nomes: [], contas: ["faturas"], tags: ["viagem"] });
  salvarItem("faturas", {
    id: "f", nome: "Banco", mes: "2026-03", vencimento: "2026-04-05", pagoPor: [],
    itens: [
      { id: "1", descricao: "Hotel", valor: 90, pessoas: ["Erick", "Kauan", "Victor"], casa: true },
      { id: "2", descricao: "Hotel", valor: 10, pessoas: ["Kauan"], casa: false },
      { id: "3", data: "2026-02-20", descricao: "Cinema", valor: 7, pilarId: "livre", pessoas: ["Kauan"], casa: false },
      { id: "4", descricao: "Do Erick", valor: 5, pilarId: "livre", pessoas: ["Erick"], casa: false },
    ],
  });
  gastar("g", "2026-03-03", 8, "Praia");
  gravarVinculo({ id: "faturas:f:1", tags: ["Viagem"], envelopeId: null });
  gravarVinculo({ id: "gastos:g", tags: ["Viagem"], envelopeId: null });
  assert.equal(ver("Faturas").usado, 3000, "só a parte do Kauan, com a tag e na fatura");
  assert.equal(ver("Categoria").usado, 700, "conta no mês da fatura, não no da compra");
});

test("DOM-01 a mesma compra não conta duas vezes", () => {
  criar("Conta", 100, { nomes: [], contas: ["principal"] });
  salvarItens([
    { colecao: "lancamentos", item: { id: "pix", data: "2026-03-02", tipo: "saida", valor: 10, descricao: "Pix" } },
    { colecao: "lancamentos", item: { id: "cartao", data: "2026-03-02", tipo: "saida", valor: 500, descricao: "Card Banco" } },
  ]);
  assert.equal(ver("Conta").usado, 1000);
});

test("BUD-US-04 a tag vence a categoria", () => {
  criar("Pessoal", 100, { nomes: [], categorias: ["livre"] });
  criar("Casamento", 100, { nomes: [], tags: ["Casamento"], recorrencia: "unico", fim: "2026-12-31" });
  gastar("taxi", "2026-03-02", 20, "Táxi", "livre");
  assert.equal(dono("gastos:taxi"), "Pessoal");
  gravarVinculo({ id: "gastos:taxi", tags: ["casamento"], envelopeId: null });
  assert.equal(dono("gastos:taxi"), "Casamento");
  assert.equal(ver("Pessoal").usado, 0);
  assert.equal(ver("Casamento").usado, 2000);
});

test("BUD-EC-01 quando dois orçamentos servem, valem a escolha e a prioridade", () => {
  criar("Uber", 100);
  const viagem = criar("Viagem", 100, { nomes: [], categorias: ["livre"] });
  gastar("x", "2026-03-02", 20, "Uber", "livre");
  assert.equal(dono("gastos:x"), "Uber");
  assert.deepEqual(lerOrcamentos("2026-03", HOJE).transacoes[0].outros, ["Viagem"]);
  gravarEnvelope({ ...viagem, prioridade: "alta" }, 100, true, HOJE);
  assert.equal(dono("gastos:x"), "Viagem");
  gravarVinculo({ id: "gastos:x", tags: [], envelopeId: "Uber" });
  assert.equal(dono("gastos:x"), "Uber");
  assert.equal(ver("Uber").usado + ver("Viagem").usado, 2000);
});

test("BUD-AC-02 a saúde compara o gasto com o tempo que passou", () => {
  criar("Uber", 10_000);
  gastar("a", "2026-03-02", 40, "Uber");
  assert.equal(ver("Uber").saude, "no-ritmo");
  gastar("b", "2026-03-03", 40, "Uber");
  assert.equal(ver("Uber").saude, "acelerado");
  gastar("c", "2026-03-04", 20, "Uber");
  assert.equal(ver("Uber").saude, "acelerado", "100% ainda não estourou");
  gastar("d", "2026-03-04", 0.01, "Uber");
  assert.equal(ver("Uber").saude, "estourou");
});

test("BUD-US-03 BUD-AC-03 transferir ajusta o orçado das despesas e não cria transação", () => {
  criar("Lazer", 10_000);
  criar("Casa", 5000);
  gastar("a", "2026-03-02", 70, "Casa");
  gastar("b", "2026-03-02", 60, "Lazer");
  assert.match(transferirEntreEnvelopes("Lazer", "Casa", 4001, HOJE)!, /só tem R\$ 40,00/);
  assert.equal(transferirEntreEnvelopes("Lazer", "Casa", 2000, HOJE), null);
  assert.deepEqual([ver("Lazer").orcado, ver("Casa").orcado], [8000, 7000]);
  assert.equal(ver("Casa").restou, 0);
  assert.equal(ver("Lazer", "2026-04").orcado, 10_000, "vale só no período");
  assert.match(transferirEntreEnvelopes("Lazer", "Lazer", 1, HOJE)!, /diferentes/);
});

test("BUD-EC-05 transferir entre despesa e receita ajusta o orçado de uma e o salvo da outra", () => {
  criar("Lazer", 10_000);
  criar("Ferias", 50_000, { tipo: "receita", nomes: [] });
  assert.equal(transferirEntreEnvelopes("Lazer", "Ferias", 3000, HOJE), null);
  assert.deepEqual([ver("Lazer").orcado, ver("Ferias").orcado, ver("Ferias").usado], [7000, 50_000, 3000]);
  assert.match(transferirEntreEnvelopes("Ferias", "Lazer", 3001, HOJE)!, /só tem/);
  assert.equal(transferirEntreEnvelopes("Ferias", "Lazer", 1000, HOJE), null);
  assert.deepEqual([ver("Lazer").orcado, ver("Ferias").usado], [8000, 2000]);
});

test("BUD-US-05 BUD-FR-03 a receita soma entradas, não gastos", () => {
  criar("Ferias", 100_000, { tipo: "receita", nomes: ["Freela"] });
  salvarItem("lancamentos", { id: "e", data: "2026-03-05", tipo: "entrada", valor: 250, descricao: "Freela" });
  gastar("a", "2026-03-02", 70, "Freela");
  assert.equal(ver("Ferias").usado, 25_000);
  assert.equal(ver("Ferias").saude, "atrasada");
});

test("BUD-AC-04 BUD-FR-05 períodos semanal, mensal, anual e único", () => {
  const p = (recorrencia: Envelope["recorrencia"], inicio: string, data: string, fim: string | null = null) =>
    periodoEm({ recorrencia, inicio, fim }, data);
  assert.deepEqual(p("semanal", "2026-01-05", "2026-01-18"), { inicio: "2026-01-12", fim: "2026-01-18" });
  assert.deepEqual(p("mensal", "2026-01-31", "2026-02-28"), { inicio: "2026-02-28", fim: "2026-03-30" });
  assert.deepEqual(p("mensal", "2026-01-31", "2026-03-31"), { inicio: "2026-03-31", fim: "2026-04-29" });
  assert.deepEqual(p("mensal", "2026-01-10", "2026-03-09"), { inicio: "2026-02-10", fim: "2026-03-09" });
  assert.deepEqual(p("anual", "2024-02-29", "2026-02-27"), { inicio: "2025-02-28", fim: "2026-02-27" });
  assert.deepEqual(p("unico", "2026-01-10", "2026-05-01", "2026-06-01"), { inicio: "2026-01-10", fim: "2026-06-01" });
  assert.equal(p("mensal", "2026-01-10", "2026-01-09"), null);
  assert.equal(p("mensal", "2026-01-10", "2026-04-01", "2026-03-31"), null);
});

test("BUD-US-02 BUD-AC-05 BUD-EC-03 o rollover leva a sobra e a dívida, e fica gravado", () => {
  criar("Lazer", 10_000, { rollover: true });
  criar("Semrollover", 10_000);
  gastar("a", "2026-01-10", 40, "Lazer");
  gastar("b", "2026-02-10", 200, "Lazer");
  assert.equal(ver("Lazer").recebido, -4000);
  assert.equal(ver("Lazer").orcado, 6000);
  assert.equal(ver("Semrollover").orcado, 10_000);
  assert.deepEqual(lerTabela("fechamentos").map((f) => [f.inicio, f.restouCentavos]), [
    ["2026-02-01", -4000],
  ]);
  // Meses futuros são previsão: não ficam gravados.
  assert.equal(ver("Lazer", "2026-06").recebido, 26_000);
  assert.equal(lerTabela("fechamentos").length, 1);
  // Voltar a um mês anterior ao gravado também funciona.
  assert.equal(ver("Lazer", "2026-02").recebido, 6000);
  assert.equal(ver("Lazer").recebido, -4000);
});

test("BUD-FR-01 toda mudança em uma transação refaz os períodos gravados", () => {
  criar("Lazer", 10_000, { rollover: true });
  gastar("a", "2026-01-10", 40, "Lazer");
  assert.equal(ver("Lazer").recebido, 16_000);
  gastar("a", "2026-01-10", 50, "Lazer");
  assert.equal(ver("Lazer").recebido, 15_000);
  salvarItem("lancamentos", { id: "l", data: "2026-02-10", tipo: "saida", valor: 5, descricao: "lazer" });
  assert.equal(ver("Lazer").recebido, 14_500);
  gastar("a", "2026-01-10", 50, "Outro nome");
  assert.equal(ver("Lazer").recebido, 19_500);
  gravarVinculo({ id: "gastos:a", tags: [], envelopeId: "Lazer" });
  assert.equal(ver("Lazer").recebido, 14_500);
  excluirItem("gastos", "a");
  assert.equal(ver("Lazer").recebido, 19_500);
});

test("BUD-FR-02 CON-05 o limite novo não muda os períodos passados", () => {
  const e = criar("Lazer", 10_000, { rollover: true });
  assert.equal(gravarEnvelope(e, 30_000, true, HOJE), null);
  assert.equal(ver("Lazer", "2026-02").limite, 10_000);
  assert.equal(ver("Lazer").limite, 30_000);
  assert.equal(ver("Lazer").recebido, 20_000);
  assert.equal(ver("Lazer", "2026-04").limite, 30_000);
  gravarEnvelope(e, 15_000, true, HOJE);
  assert.equal(ver("Lazer").limite, 15_000);
  assert.equal(lerTabela("limitesDeEnvelope").length, 2);
  assert.match(gravarEnvelope({ ...e, inicio: "2026-02-01" }, 1, true, HOJE)!, /não mudam/);
});

test("BUD-AC-06 o grupo soma os orçamentos e separa despesas de receitas", () => {
  criar("Agua", 10_000, { grupo: "Essenciais" });
  criar("Luz", 20_000, { grupo: "Essenciais" });
  criar("Reserva", 5000, { grupo: "Essenciais", tipo: "receita" });
  criar("Livre", 0, { grupo: "Essenciais", modoZero: "sem-limite" });
  criar("Solto", 1000);
  gastar("a", "2026-03-02", 30, "Luz");
  gastar("b", "2026-03-02", 99, "Livre");
  const [essenciais, soltos] = agrupar(lerOrcamentos("2026-03", HOJE).resumos);
  assert.deepEqual(essenciais.despesa, { orcado: 30_000, usado: 3000 });
  assert.deepEqual(essenciais.receita, { orcado: 5000, usado: 0 });
  assert.equal(soltos.nome, "");
});

test("BUD-EC-02 limite zero avisa ou vale como sem limite", () => {
  criar("Zero", 0);
  criar("Livre", 0, { modoZero: "sem-limite", rollover: true });
  assert.equal(ver("Zero").saude, "limite-zero");
  gastar("a", "2026-03-02", 10, "Zero");
  gastar("b", "2026-02-02", 10, "Livre");
  assert.equal(ver("Zero").saude, "estourou");
  assert.equal(ver("Livre").saude, "sem-limite");
  assert.equal(ver("Livre").recebido, 0);
});

test("BUD-FR-04 BUD-EC-04 excluir leva as transferências e as escolhas manuais", () => {
  criar("Lazer", 10_000);
  criar("Casa", 5000);
  gastar("a", "2026-03-02", 1, "Outro");
  gravarVinculo({ id: "gastos:a", tags: ["x"], envelopeId: "Lazer" });
  transferirEntreEnvelopes("Lazer", "Casa", 2000, HOJE);
  // O aviso vale em qualquer mês aberto, não só no da transferência.
  assert.deepEqual(lerOrcamentos("2026-09", HOJE).ligados, { Lazer: ["Casa"], Casa: ["Lazer"] });
  excluirEnvelope("Lazer");
  assert.equal(ver("Casa").orcado, 5000);
  assert.equal(lerTabela("transferenciasDeEnvelope").length, 0);
  assert.equal(lerTabela("limitesDeEnvelope").length, 1);
  assert.deepEqual(lerTabela("vinculos"), [{ id: "gastos:a", tags: ["x"], envelopeId: null }]);
});

test("CON-05 só se desfaz uma transferência com o período aberto", () => {
  criar("Lazer", 10_000);
  criar("Casa", 5000);
  transferirEntreEnvelopes("Lazer", "Casa", 2000, HOJE);
  const [{ id }] = lerTabela("transferenciasDeEnvelope");
  assert.match(desfazerTransferencia(id, "2026-04-01")!, /já terminou/);
  assert.equal(desfazerTransferencia(id, HOJE), null);
  assert.equal(ver("Casa").orcado, 5000);
});

test("BUD-NFR-01 BUD-NFR-02 500 orçamentos e 10 mil lançamentos em menos de 1 s", () => {
  semear();
  emTransacao(() => {
  for (let i = 0; i < 500; i++) {
    salvarRegistro("envelopes", {
      id: `e${i}`, nome: `e${i}`, tipo: "despesa", grupo: `g${i % 9}`, recorrencia: i % 5 ? "mensal" : "semanal",
      inicio: "2026-01-01", fim: null, rollover: i % 2 === 0, modoZero: "aviso", prioridade: "normal",
      categorias: [], contas: [], tags: [], nomes: [`Lançamento ${i}`, `Compra ${i % 100}`],
    });
    salvarRegistro("limitesDeEnvelope", { id: `e${i}.x`, envelopeId: `e${i}`, vigenteDesde: "2026-01-01", valorCentavos: 10_000 });
  }
  });
  // Depois de uma mudança, todo o histórico é refeito: é o pior caso.
  const refazer = performance.now();
  lerOrcamentos("2027-12", "2027-12-20");
  const msRefazer = performance.now() - refazer;
  const reler = performance.now();
  lerOrcamentos("2027-12", "2027-12-20");
  const msReler = performance.now() - reler;
  console.log(`refazer: ${msRefazer.toFixed(0)} ms, reler: ${msReler.toFixed(0)} ms`);
  assert.ok(msRefazer < 1000, `refazer levou ${msRefazer.toFixed(0)} ms`);
  assert.ok(msReler < 300, `reler levou ${msReler.toFixed(0)} ms`);
});
