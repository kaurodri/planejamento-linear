import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

import type { Dados, NomeColecao } from "@/lib/dados";
import { cargaInicial } from "./carga-inicial";
import { COLECOES, TABELAS, type Coluna } from "./tabelas";
import { objeto } from "./validar";

const VERSAO = 2;
const TIPO_SQL = { texto: "TEXT", numero: "REAL", logico: "INTEGER", json: "TEXT" } as const;

const paraBanco = ({ formato }: Coluna, v: unknown) =>
  (v === undefined || v === null
    ? null
    : formato === "json"
      ? JSON.stringify(v)
      : formato === "logico"
        ? Number(v)
        : v) as SQLInputValue;

const doBanco = ({ formato }: Coluna, v: unknown) =>
  v === null ? null : formato === "json" ? JSON.parse(v as string) : formato === "logico" ? v === 1 : v;

/** Tudo ou nada: um erro no meio desfaz o que já foi gravado. */
function transacao<T>(db: DatabaseSync, fazer: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const resultado = fazer();
    db.exec("COMMIT");
    return resultado;
  } catch (erro) {
    db.exec("ROLLBACK");
    throw erro;
  }
}

function gravar(db: DatabaseSync, colecao: NomeColecao, item: unknown) {
  const colunas = TABELAS[colecao];
  const nomes = Object.keys(colunas);
  const validar = objeto(
    Object.fromEntries(nomes.map((nome) => [nome, colunas[nome].validar])),
  );
  const linha = validar(item, colecao);
  db.prepare(
    `INSERT INTO ${colecao} (${nomes.join(", ")}) VALUES (${nomes.map(() => "?").join(", ")})
     ON CONFLICT (id) DO UPDATE SET ${nomes.map((c) => `${c} = excluded.${c}`).join(", ")}`,
  ).run(...nomes.map((nome) => paraBanco(colunas[nome], linha[nome])));
}

function abrir() {
  // PLANEJAMENTO_DB aponta para outro arquivo, por exemplo em testes.
  const arquivo =
    process.env.PLANEJAMENTO_DB ??
    path.join(/* turbopackIgnore: true */ process.cwd(), "dados", "planejamento.db");
  mkdirSync(/* turbopackIgnore: true */ path.dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo, { timeout: 5000 });
  // DELETE em vez de WAL: não deixa arquivos -wal e -shm ao lado do banco.
  db.exec("PRAGMA journal_mode = DELETE; PRAGMA foreign_keys = ON;");
  transacao(db, () => {
    const { user_version: versao } = db.prepare("PRAGMA user_version").get() as {
      user_version: number;
    };
    if (versao >= VERSAO) return;
    if (versao === 1) {
      db.exec("ALTER TABLE compras ADD COLUMN quantidade REAL NOT NULL DEFAULT 1");
      db.exec(`PRAGMA user_version = ${VERSAO}`);
      return;
    }
    const inicial = cargaInicial();
    for (const colecao of COLECOES) {
      const colunas = Object.entries(TABELAS[colecao]).map(
        ([nome, c]) => `${nome} ${TIPO_SQL[c.formato]} ${c.extra ?? ""}`,
      );
      db.exec(`CREATE TABLE ${colecao} (${colunas.join(", ")}) STRICT`);
      for (const item of inicial[colecao]) gravar(db, colecao, item);
    }
    db.exec(`PRAGMA user_version = ${VERSAO}`);
  });
  return db;
}

// No desenvolvimento, este módulo recarrega a cada edição; a conexão continua a mesma,
// a não ser que a versão do banco mude.
const global = globalThis as { bancoPlanejamento?: { versao: number; db: DatabaseSync } };
function conectar() {
  if (global.bancoPlanejamento?.versao !== VERSAO)
    global.bancoPlanejamento = { versao: VERSAO, db: abrir() };
  return global.bancoPlanejamento.db;
}

export function lerDados(): Dados {
  const db = conectar();
  return Object.fromEntries(
    COLECOES.map((colecao) => {
      const colunas = Object.entries(TABELAS[colecao]);
      const linhas = db.prepare(`SELECT * FROM ${colecao} ORDER BY rowid`).all();
      return [
        colecao,
        linhas.map((linha) =>
          Object.fromEntries(colunas.map(([nome, c]) => [nome, doBanco(c, linha[nome])])),
        ),
      ];
    }),
  ) as Dados;
}

export function salvarItem(colecao: NomeColecao, item: unknown) {
  gravar(conectar(), colecao, item);
}

/** Grava vários itens de uma vez. */
export function salvarItens(itens: { colecao: NomeColecao; item: unknown }[]) {
  const db = conectar();
  transacao(db, () => {
    for (const { colecao, item } of itens) gravar(db, colecao, item);
  });
}

export function renomearGrupo(de: string, para: string) {
  conectar().prepare("UPDATE compras SET grupo = ? WHERE grupo = ?").run(para, de);
}

export function excluirItem(colecao: NomeColecao, id: string) {
  const db = conectar();
  transacao(db, () => {
    if (colecao === "orcamentos") {
      // Mesma regra de aplicarMudanca, em lib/dados.ts.
      db.prepare("DELETE FROM gastos WHERE orcamentoId = ? AND pilarId IS NULL").run(id);
      db.prepare("UPDATE gastos SET orcamentoId = NULL WHERE orcamentoId = ?").run(id);
    }
    db.prepare(`DELETE FROM ${colecao} WHERE id = ?`).run(id);
  });
}
