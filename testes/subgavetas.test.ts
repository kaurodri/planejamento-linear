import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { gastosDoMes, porSubgaveta, recategorizar, type Plano } from "@/lib/pilares";
import { lerDados, salvarItem } from "@/server/banco";
import { bancoDeTeste } from "./apoio";

let banco: ReturnType<typeof bancoDeTeste>;
beforeEach(() => {
  banco = bancoDeTeste();
});
afterEach(() => banco.limpar());

const SUBS = [
  { id: "cuidados", nome: "Cuidados pessoais" },
  { id: "contas", nome: "Contas extras" },
];

test("agrupa na ordem das subgavetas, mesmo as vazias, e deixa o resto no fim", () => {
  const itens = [{ subId: "contas", n: 1 }, { n: 2 }, { subId: "de-outro-pilar", n: 3 }];
  assert.deepEqual(
    porSubgaveta(SUBS, itens).map((g) => [g.sub?.id ?? null, g.itens.map((i) => i.n)]),
    [["cuidados", []], ["contas", [1]], [null, [2, 3]]],
  );
});

test("sem nada solto, não cria o grupo do resto", () => {
  assert.equal(porSubgaveta(SUBS, [{ subId: "contas" }]).length, 2);
});

test("o item de fatura leva a subgaveta para o gasto do mês", () => {
  const fatura = {
    id: "f", nome: "Banco", mes: "2026-01", vencimento: "2026-01-10", pagoPor: [],
    itens: [{ id: "i", descricao: "Salão", valor: 10, pilarId: "estilo", subId: "cuidados", pessoas: ["Kauan"], casa: false }],
  };
  assert.equal(gastosDoMes([], [fatura], "2026-01", "Kauan")[0].subId, "cuidados");
});

test("o banco guarda as subgavetas do plano, do item de fatura e do gasto", () => {
  const plano: Plano = {
    id: "2026-01", renda: 100, fixas: [],
    pilares: [{ id: "estilo", nome: "Estilo de vida", percentual: 10, subs: SUBS }],
  };
  const item = { id: "i", descricao: "Salão", valor: 10, pilarId: "estilo", subId: "cuidados", pessoas: ["Kauan"], casa: false };
  const gasto = { id: "g", mes: "2026-01", data: null, descricao: "Corte", valor: 5, pilarId: "estilo", subId: "cuidados", orcamentoId: null };
  lerDados();
  salvarItem("planos", plano);
  salvarItem("faturas", { id: "f", nome: "Banco", mes: "2026-01", vencimento: "2026-01-10", pagoPor: [], itens: [item] });
  salvarItem("gastos", gasto);

  const dados = lerDados();
  assert.deepEqual(dados.planos.find((p) => p.id === "2026-01")?.pilares[0].subs, SUBS);
  assert.equal(dados.faturas[0].itens[0].subId, "cuidados");
  assert.equal(dados.gastos[0].subId, "cuidados");
});

test("trocar a categoria de um item de fatura muda só ele, na fatura", () => {
  const item = { id: "i:1", descricao: "Salão", valor: 10, pilarId: "estilo", subId: "cuidados", pessoas: ["Kauan"], casa: false };
  const fatura = { id: "f", nome: "Banco", mes: "2026-01", vencimento: "2026-01-10", pagoPor: [], itens: [item, { ...item, id: "outro" }] };
  const [gasto] = gastosDoMes([], [fatura], "2026-01", "Kauan");

  assert.deepEqual(recategorizar(gasto, [fatura], "luxos"), {
    fatura: { ...fatura, itens: [{ ...item, pilarId: "luxos", subId: undefined }, fatura.itens[1]] },
  });
});

test("trocar a categoria de um gasto lançado à mão muda o gasto", () => {
  const gasto = { id: "g", mes: "2026-01", data: null, descricao: "Corte", valor: 5, pilarId: "estilo", subId: "cuidados", orcamentoId: "o" };
  assert.deepEqual(recategorizar(gasto, [], "luxos", "viagens"), {
    gasto: { ...gasto, pilarId: "luxos", subId: "viagens" },
  });
});
