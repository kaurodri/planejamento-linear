import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { moverCompra, mudarLista, ordenarCompras, ordenarSecoes, proximaPosicao, type Compra } from "@/lib/compras";
import { aplicarMudanca } from "@/lib/dados";
import { lerDados, mudarCompras, salvarItem } from "@/server/banco";
import { bancoDeTeste } from "./apoio";

let banco: ReturnType<typeof bancoDeTeste>;
beforeEach(() => {
  banco = bancoDeTeste();
});
afterEach(() => banco.limpar());

const compra = (id: string, grupo: string, posicao: number): Compra => ({
  id, nome: id, grupo, posicao, quantidade: 1, preco: null, comprado: false,
});
const LISTA = [
  compra("a", "Sala", 1), compra("x", "Quarto", 1), compra("b", "Sala", 2),
  compra("c", "Sala", 3), compra("y", "Quarto", 2), compra("d", "Sala", 4),
];
const ordem = (compras: Compra[], grupo: string) =>
  ordenarCompras(compras.filter((c) => c.grupo === grupo)).map((c) => `${c.id}${c.posicao}`).join(" ");

test("o item assume a posição ocupada e os outros andam uma", () => {
  assert.equal(ordem(moverCompra(LISTA, "d", 2), "Sala"), "a1 d2 b3 c4");
  assert.equal(ordem(moverCompra(LISTA, "a", 3), "Sala"), "b1 c2 a3 d4");
  assert.equal(ordem(moverCompra(LISTA, "d", 2), "Quarto"), "x1 y2");
});

test("uma posição fora da seção vira a primeira ou a última", () => {
  assert.equal(ordem(moverCompra(LISTA, "b", 99), "Sala"), "a1 c2 d3 b4");
  assert.equal(ordem(moverCompra(LISTA, "b", 0), "Sala"), "b1 a2 c3 d4");
  assert.deepEqual(moverCompra(LISTA, "sumiu", 1), LISTA);
});

test("mover fecha o buraco de um item excluído", () => {
  const semB = LISTA.filter((c) => c.id !== "b");
  assert.equal(ordem(moverCompra(semB, "d", 1), "Sala"), "d1 a2 c3");
});

test("um item novo entra no fim da seção", () => {
  assert.equal(proximaPosicao(LISTA, "Sala"), 5);
  assert.equal(proximaPosicao(LISTA, "Cozinha"), 1);
});

test("as seções seguem a ordem gravada, e as novas vêm depois", () => {
  assert.deepEqual(ordenarSecoes(LISTA, null), ["Sala", "Quarto"]);
  assert.deepEqual(ordenarSecoes(LISTA, ["Vazia", "Quarto"]), ["Quarto", "Sala"]);
});

test("a seção assume a posição e as outras andam", () => {
  const lista = { compras: [...LISTA, compra("z", "Cozinha", 1)], secoes: null };
  const mover = (nome: string, posicao: number) =>
    mudarLista(lista, { tipo: "moverSecao", colecao: "compras", nome, posicao }).secoes;
  assert.deepEqual(mover("Cozinha", 1), ["Cozinha", "Sala", "Quarto"]);
  assert.deepEqual(mover("Sala", 99), ["Quarto", "Cozinha", "Sala"]);
  assert.deepEqual(mover("Sumiu", 1), ["Sala", "Quarto", "Cozinha"]);
});

test("o item trocado vai para o fim da outra seção, e a ordem das seções não muda", () => {
  const { compras, secoes } = mudarLista(
    { compras: LISTA, secoes: null },
    { tipo: "trocarSecao", colecao: "compras", id: "a", para: "Quarto" },
  );
  assert.equal(ordem(compras, "Quarto"), "x1 y2 a3");
  // "a" é a primeira linha da tabela: sem gravar a ordem, Quarto passaria na frente.
  assert.deepEqual(ordenarSecoes(compras, secoes), ["Sala", "Quarto"]);
});

test("a seção renomeada fica no lugar; juntar tira a antiga da ordem", () => {
  const renomear = (para: string) =>
    mudarLista(
      { compras: LISTA, secoes: ["Quarto", "Sala"] },
      { tipo: "renomearGrupo", colecao: "compras", de: "Quarto", para },
    ).secoes;
  assert.deepEqual(renomear("Suíte"), ["Suíte", "Sala"]);
  assert.deepEqual(renomear("Sala"), ["Sala"]);
  assert.deepEqual(renomear("Quarto"), ["Quarto", "Sala"]);
});

test("a tela e o banco aplicam a mesma mudança", () => {
  lerDados();
  for (const c of LISTA) salvarItem("compras", c);
  const mudar = (mudanca: Parameters<typeof mudarCompras>[0]) => {
    const naTela = aplicarMudanca(lerDados(), mudanca);
    mudarCompras(mudanca);
    assert.deepEqual(lerDados(), naTela);
    return naTela;
  };
  const colecao = "compras";
  mudar({ tipo: "mover", colecao, id: "c", posicao: 1 });
  mudar({ tipo: "moverSecao", colecao, nome: "Quarto", posicao: 1 });
  mudar({ tipo: "trocarSecao", colecao, id: "x", para: "Sala" });
  const juntas = mudar({ tipo: "renomearGrupo", colecao, de: "Quarto", para: "Sala" });
  // y continua na posição 2 de Quarto depois que x sai, então entra com um buraco.
  assert.equal(ordem(juntas.compras, "Sala"), "c1 a2 b3 d4 x5 y7");
  assert.deepEqual(juntas.config[0].secoesDeCompras, ["Sala"]);
});
