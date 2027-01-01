import assert from "node:assert/strict";
import { test } from "node:test";

import type { Fatura } from "@/lib/faturas";
import { faturaDaParcela, parcelasDoMes, type Parcela } from "@/lib/parcelas";

const parcela = (id: string, inicio: string, total: number): Parcela => ({
  id,
  perfil: "kauan",
  descricao: id,
  valor: 10,
  total,
  inicio,
  pessoas: ["Kauan"],
});

test("as parcelas do mês vêm das que terminam antes para as que terminam depois", () => {
  const parcelas = [
    parcela("longa", "2026-11", 12),
    parcela("última", "2026-11", 3),
    parcela("média", "2026-08", 10),
    parcela("última também", "2026-12", 2),
  ];
  assert.deepEqual(
    parcelasDoMes(parcelas, "2027-01", "Kauan").map((p) => p.parcela.id),
    ["última", "última também", "média", "longa"],
  );
});

const fatura = (nome: string, mes: string, descricao: string, valor: number, identificador?: string): Fatura => ({
  id: nome + mes,
  nome,
  mes,
  vencimento: `${mes}-10`,
  itens: [{ id: "i", descricao, identificador, valor, pessoas: ["Kauan"], casa: false }],
  pagoPor: [],
});

test("a fatura da parcela é a que tem um item com o mesmo valor e o mesmo número", () => {
  const p = parcela("compra", "2026-11", 3);
  const achar = (...faturas: Fatura[]) => faturaDaParcela(faturas, p);

  assert.equal(achar(fatura("Nubank", "2026-12", "Notebook 2/3", 10)), "Nubank");
  assert.equal(achar(fatura("PicPay", "2026-12", "Loja", 10, "LOJA *XPARC02/03")), "PicPay");
  assert.equal(achar(fatura("BB", "2026-12", "LOJA PARC 02/03 OSASCO", 10.05)), "BB", "centavos de arredondamento");
  assert.equal(achar(fatura("Nubank", "2026-12", "Notebook 1/3", 10)), null, "outro número");
  assert.equal(achar(fatura("Nubank", "2026-12", "Notebook 2/4", 10)), null, "outro total");
  assert.equal(achar(fatura("Nubank", "2026-12", "Notebook 2/3", 20)), null, "outro valor");
  assert.equal(achar(fatura("Nubank", "2026-12", "Notebook", 10)), null, "sem número");
});
