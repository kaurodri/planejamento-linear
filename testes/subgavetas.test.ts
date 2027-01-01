import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { juntarCategoria, separarCategoria } from "@/lib/extrator";
import { gastosDoMes, porSubgaveta, recategorizar, type Plano } from "@/lib/pilares";
import { lerDados, salvarItem } from "@/server/banco";
import { categoriaDoNome, montarItens, type GrupoLido } from "@/server/itens-do-envio";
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

test("a categoria de um nome junta o pilar e a subgaveta, e volta igual", () => {
  for (const [pilarId, subId, categoria] of [["estilo", "contas", "estilo/contas"], ["estilo", null, "estilo"], [null, null, null]] as const) {
    assert.equal(juntarCategoria(pilarId, subId), categoria);
    assert.deepEqual(separarCategoria(categoria), { pilarId, subId });
  }
});

const PLANO: Plano = {
  id: "2026-01", renda: 100, fixas: [],
  pilares: [{ id: "estilo", nome: "Estilo de vida", percentual: 10, subs: SUBS }, { id: "luxos", nome: "Luxos", percentual: 10 }],
};

test("a subgaveta do nome vai para o item", () => {
  assert.deepEqual(categoriaDoNome({ pilarId: "luxos" }, "estilo/contas", PLANO), { pilarId: "estilo", subId: "contas" });
  assert.deepEqual(categoriaDoNome({ pilarId: "estilo", subId: "cuidados" }, "estilo/contas", PLANO), { pilarId: "estilo", subId: "contas" });
});

test("um nome só com o pilar mantém a subgaveta do item, e a tira se o pilar mudou", () => {
  const item = { pilarId: "estilo", subId: "cuidados" };
  assert.deepEqual(categoriaDoNome(item, "estilo", PLANO), item);
  assert.deepEqual(categoriaDoNome(item, "luxos", PLANO), { pilarId: "luxos", subId: undefined });
});

test("um nome sem categoria não muda a do item", () => {
  const item = { pilarId: "estilo", subId: "cuidados" };
  assert.deepEqual(categoriaDoNome(item, null, PLANO), item);
});

test("uma subgaveta que não está no plano do mês não apaga a do item", () => {
  const item = { pilarId: "estilo", subId: "cuidados" };
  assert.deepEqual(categoriaDoNome(item, "estilo/excluida", PLANO), item);
});

test("o envio grava o pilar e a subgaveta de cada item", () => {
  const transacao = { data: "2026-01-05", descricao_original: "LOL", valor_centavos: -1000, tipo: "fatura" };
  const grupo = { id: "g", destino: "faturas", transacoes: [transacao, transacao, transacao] } as unknown as GrupoLido;
  const fatura = {
    nome: "Nu", mes: "2026-01", vencimento: "2026-01-20", pessoas: ["Kauan"], casa: false,
    categorias: ["estilo/contas", "luxos", null],
  };
  const itens = montarItens([grupo], [{ id: "g", fatura }], {
    mesesCasa: [{ id: "2026-01" }], contas: [{ id: "principal" }], descrever: () => "LOL",
  });
  assert.ok(typeof itens !== "string");
  const [{ item }] = itens;
  assert.deepEqual(
    ((item as { itens: unknown }).itens as { pilarId?: string; subId?: string }[]).map((i) => [i.pilarId, i.subId]),
    [["estilo", "contas"], ["luxos", undefined], [undefined, undefined]],
  );
});
