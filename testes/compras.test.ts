import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { moverCompra, ordenarCompras, proximaPosicao, type Compra } from "@/lib/compras";
import { aplicarMudanca, type Mudanca } from "@/lib/dados";
import { lerDados, moverCompraNaSecao, renomearGrupo, salvarItem } from "@/server/banco";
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

test("a tela e o banco aplicam a mesma ordem ao mover e ao juntar seções", () => {
  lerDados();
  for (const c of LISTA) salvarItem("compras", c);
  const conferir = (mudanca: Mudanca, gravar: () => void) => {
    const naTela = aplicarMudanca(lerDados(), mudanca).compras;
    gravar();
    assert.deepEqual(lerDados().compras, naTela);
    return naTela;
  };
  conferir({ tipo: "mover", colecao: "compras", id: "c", posicao: 1 }, () => moverCompraNaSecao("c", 1));
  const juntas = conferir({ tipo: "renomearGrupo", colecao: "compras", de: "Quarto", para: "Sala" }, () =>
    renomearGrupo("Quarto", "Sala"),
  );
  assert.equal(ordem(juntas, "Sala"), "c1 a2 b3 d4 x5 y6");
});
