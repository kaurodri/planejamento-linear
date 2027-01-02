import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, test } from "node:test";

import { dataLocal } from "@/lib/financas";
import { paraEscala } from "@/lib/operacoes";
import { deslocar } from "@/lib/orcamentos";
import { consultar, fecharBanco, lerDados, lerTabela, salvarItem, salvarRegistro } from "@/server/banco";
import { saldosAntes } from "@/server/periodo";
import { bancoDeTeste, MESES, semear } from "./apoio";

let banco: ReturnType<typeof bancoDeTeste>;
beforeEach(() => {
  banco = bancoDeTeste();
});
afterEach(() => banco.limpar());

const LANCAMENTO = { id: "a", data: "2026-01-02", tipo: "saida", valor: 10.1, descricao: "Pão" } as const;

/** Volta o banco ao formato de uma versão antiga. */
function voltarPara(versao: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15) {
  lerDados();
  salvarItem("lancamentos", LANCAMENTO);
  salvarItem("compras", { id: "c", nome: "Arroz", grupo: "Mercado", posicao: 1, quantidade: 1, preco: 5, comprado: false });
  fecharBanco();
  const db = new DatabaseSync(banco.arquivo);
  db.exec("ALTER TABLE config DROP COLUMN secoesDeCompras");
  if (versao < 15) db.exec("ALTER TABLE compras DROP COLUMN posicao");
  if (versao < 14) for (const acao of ["INSERT", "UPDATE", "DELETE"]) db.exec(`DROP TRIGGER reabrir_mesesCasa_${acao}`);
  if (versao < 13) db.exec("ALTER TABLE config DROP COLUMN vencimentosDaCasa");
  if (versao < 12) db.exec("ALTER TABLE ativos DROP COLUMN moeda");
  if (versao < 11) db.exec(`DROP TABLE moedas; DROP TABLE cambios; ALTER TABLE config ADD COLUMN cambio REAL; UPDATE config SET cambio = 5;
    CREATE TABLE cambios (id TEXT PRIMARY KEY, taxa INTEGER) STRICT; INSERT INTO cambios VALUES ('2026-03-01', 480000000);`);
  if (versao < 10) db.exec("ALTER TABLE gastos DROP COLUMN subId");
  if (versao < 9) db.exec(`ALTER TABLE lancamentos DROP COLUMN contaId; ALTER TABLE faturas DROP COLUMN contaId;
    ALTER TABLE faturas DROP COLUMN contaAntes; ALTER TABLE recorrentes DROP COLUMN contas;
    ALTER TABLE contas DROP COLUMN somar; ALTER TABLE config DROP COLUMN confirmarDesde;`);
  if (versao < 8) db.exec("DROP TABLE cambios");
  if (versao < 7) db.exec("DROP TABLE relatorios");
  if (versao < 6) db.exec("DROP TABLE operacoes; DROP TABLE precos; ALTER TABLE ativos DROP COLUMN tipo; ALTER TABLE ativos DROP COLUMN vencimento;");
  if (versao < 5) db.exec("DROP TABLE agendamentos; ALTER TABLE config DROP COLUMN diasDeAviso;");
  if (versao < 4) for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger'").all())
    db.exec(`DROP TRIGGER ${name}`);
  if (versao < 4) for (const tabela of ["fechamentos", "vinculos", "transferenciasDeEnvelope", "limitesDeEnvelope", "envelopes"])
    db.exec(`DROP TABLE ${tabela}`);
  if (versao < 3) db.exec("DROP TABLE transacoes; DROP TABLE contas;");
  for (const { name } of db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL")
    .all())
    if (versao < 3) db.exec(`DROP INDEX ${name}`);
  if (versao === 1) db.exec("ALTER TABLE compras DROP COLUMN quantidade");
  db.exec(`PRAGMA user_version = ${versao}`);
  db.close();
}

const versaoDe = (arquivo: string) => {
  const db = new DatabaseSync(arquivo, { readOnly: true });
  const { user_version } = db.prepare("PRAGMA user_version").get() as { user_version: number };
  db.close();
  return user_version;
};

for (const versao of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const)
  test(`NFR-05 migra da versão ${versao} sem perder dados e guarda uma cópia`, () => {
    voltarPara(versao);
    const dados = lerDados();
    // Sem conta, o lançamento é da principal (STM-FR-03).
    assert.deepEqual(dados.lancamentos, [{ ...LANCAMENTO, contaId: null }]);
    assert.deepEqual(lerTabela("contas").map((c) => c.somar), [true]);
    assert.equal(dados.config[0].confirmarDesde, deslocar(dataLocal(), -30));
    assert.equal(dados.compras[0].quantidade, 1);
    assert.deepEqual(lerTabela("contas").map((c) => c.id), ["principal"]);
    assert.equal(dados.config[0].diasDeAviso, 7);
    // Sem dia definido, nenhuma contribuição gera aviso (CAS-FR-05).
    assert.equal(dados.config[0].vencimentosDaCasa, null);
    assert.equal(consultar("SELECT count(*) AS n FROM sqlite_master WHERE type = 'trigger'")[0].n, 36);
    // O dólar que já valia entra no histórico com a data da migração; um histórico que já existia continua igual.
    if (versao < 11) {
      const [data, taxa] = versao < 8 ? [dataLocal(), 5] : ["2026-03-01", 4.8];
      assert.deepEqual(lerTabela("cambios").filter((c) => c.moeda === "USD"), [{ id: `USD:${data}`, moeda: "USD", data, taxa: paraEscala(taxa) }]);
      assert.deepEqual(dados.moedas.map((m) => [m.id, m.taxa]), [["USD", 5], ["EUR", 6.0529]]);
    }
    assert.ok(!("cambio" in consultar("SELECT * FROM config")[0]));
    assert.equal(versaoDe(banco.arquivo), 16);
    assert.equal(versaoDe(path.join(banco.pasta, "teste-antes-da-v16.db")), versao);
  });

test("na migração, cada compra fica com a posição que já tinha na seção dela", () => {
  lerDados();
  for (const [id, grupo] of [["s1", "Sala"], ["q1", "Quarto"], ["s2", "Sala"]])
    salvarItem("compras", { id, nome: id, grupo, posicao: 9, quantidade: 1, preco: null, comprado: false });
  voltarPara(14);
  assert.deepEqual(lerDados().compras.map((c) => [c.id, c.posicao]), [["s1", 1], ["q1", 1], ["s2", 2], ["c", 1]]);
});

test("INV-FR-06 na migração, cada ativo fica com a moeda da corretora dele", () => {
  lerDados();
  salvarItem("instituicoes", { id: "us", nome: "US", moeda: "USD", meta: 0, classes: [{ nome: "ETFs", meta: 100 }] });
  const ativo = { classe: "ETFs", nome: "X", quantidade: 1, preco: 1, moeda: "EUR" };
  salvarItem("ativos", { ...ativo, id: "a", instituicao: "US" });
  salvarItem("ativos", { ...ativo, id: "b", instituicao: "Sumiu" });
  voltarPara(11);
  assert.deepEqual(lerDados().ativos.map((a) => a.moeda), ["USD", "BRL"]);
});

test("STM-FR-03 STM-FR-11 a migração não muda o saldo de nenhuma conta e só soma as do tipo banco", () => {
  lerDados();
  semear(300);
  const nova = (id: string, tipo: "banco" | "emprestimo", saldoInicialCentavos: number) =>
    salvarRegistro("contas", { id, nome: id, tipo, moeda: "BRL", somar: true, saldoInicialCentavos });
  nova("nubank", "banco", 5_000);
  nova("divida", "emprestimo", -90_000);
  salvarRegistro("transacoes", {
    id: "t", tipo: "transferencia", contaId: "principal", contaDestinoId: "nubank",
    data: "2026-03-01", valorCentavos: 700, descricao: "Pix", pilarId: null,
  });
  const saldos = () => MESES.map((m) => [...saldosAntes(`${m}-15`)]);
  const antes = saldos();
  voltarPara(8);
  assert.deepEqual(saldos().map((s) => s.slice(1)), antes.map((s) => s.slice(1)));
  // O lançamento que voltarPara grava, de 10,10, só muda a principal.
  assert.deepEqual(saldos().map((s) => s[0][1]), antes.map((s) => s[0][1] - 1010));
  assert.deepEqual(lerTabela("contas").map((c) => [c.id, c.somar]), [["principal", true], ["nubank", true], ["divida", false]]);
});

test("NFR-05 um erro na migração desfaz tudo", () => {
  voltarPara(1);
  const db = new DatabaseSync(banco.arquivo);
  db.exec("CREATE TABLE transacoes (id TEXT)");
  db.close();
  assert.throws(() => lerDados(), /already exists/);
  assert.equal(versaoDe(banco.arquivo), 1);
  const depois = new DatabaseSync(banco.arquivo, { readOnly: true });
  const colunas = depois.prepare("PRAGMA table_info(compras)").all().map((c) => c.name);
  depois.close();
  assert.ok(!colunas.includes("quantidade"));
});

test("banco novo não gera cópia", () => {
  lerDados();
  assert.equal(versaoDe(banco.arquivo), 16);
  assert.equal(lerTabela("cambios").length, 0);
  assert.ok(!existsSync(path.join(banco.pasta, "teste-antes-da-v16.db")));
});

test("CON-03 as tabelas novas só aceitam centavos inteiros", () => {
  const conta = { id: "poupanca", nome: "Poupança", tipo: "banco", moeda: "BRL", somar: true } as const;
  assert.throws(() => salvarRegistro("contas", { ...conta, saldoInicialCentavos: 10.5 }), /saldoInicialCentavos/);
  salvarRegistro("contas", { ...conta, saldoInicialCentavos: -1050 });
  assert.equal(lerTabela("contas")[1].saldoInicialCentavos, -1050);
});

test("DOM-02 transferência exige duas contas diferentes", () => {
  salvarRegistro("contas", { id: "poupanca", nome: "Poupança", tipo: "banco", moeda: "BRL", somar: true, saldoInicialCentavos: 0 });
  const base = { id: "t", contaId: "principal", data: "2026-01-02", valorCentavos: 100, descricao: "Guardar", pilarId: null };
  assert.throws(() => salvarRegistro("transacoes", { ...base, tipo: "transferencia", contaDestinoId: null }));
  assert.throws(() => salvarRegistro("transacoes", { ...base, tipo: "transferencia", contaDestinoId: "principal" }));
  assert.throws(() => salvarRegistro("transacoes", { ...base, tipo: "saida", contaDestinoId: "poupanca" }));
  assert.throws(() => salvarRegistro("transacoes", { ...base, tipo: "transferencia", contaDestinoId: "nenhuma" }));
  salvarRegistro("transacoes", { ...base, tipo: "transferencia", contaDestinoId: "poupanca" });
  assert.equal(lerTabela("transacoes").length, 1);
});

test("CON-04 as telas antigas não carregam as transações novas", () => {
  assert.ok(!("transacoes" in lerDados()));
});
