import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

import { mudarLista, type MudancaDaLista } from "@/lib/compras";
import { CONTA_PRINCIPAL } from "@/lib/contas";
import type { Dados, NomeColecao } from "@/lib/dados";
import { dataLocal } from "@/lib/financas";
import { paraEscala } from "@/lib/operacoes";
import { deslocar } from "@/lib/orcamentos";
import { comAusencias } from "@/lib/recorrentes";
import { DIAS_DE_ATRASO } from "@/lib/wizard";
import { cargaInicial } from "./carga-inicial";
import {
  COLECOES,
  COLUNAS,
  DIAS_DE_AVISO,
  GATILHOS,
  GATILHOS_DA_CASA,
  GATILHOS_DAS_OPERACOES,
  GATILHOS_DOS_AGENDAMENTOS,
  INDICES,
  POSICAO,
  type Coluna,
  type NomeTabela,
  type Tabelas,
  type TabelasEmCentavos,
} from "./tabelas";
import { objeto } from "./validar";

const VERSAO = 16;
const TIPO_SQL = { texto: "TEXT", numero: "REAL", centavos: "INTEGER", logico: "INTEGER", json: "TEXT" } as const;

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

/** Prepara a gravação de uma tabela uma vez, para vários itens. */
function criarGravador(db: DatabaseSync, colecao: NomeTabela) {
  const colunas = COLUNAS[colecao];
  const nomes = Object.keys(colunas);
  const validar = objeto(
    Object.fromEntries(nomes.map((nome) => [nome, colunas[nome].validar])),
  );
  const comando = db.prepare(
    `INSERT INTO ${colecao} (${nomes.join(", ")}) VALUES (${nomes.map(() => "?").join(", ")})
     ON CONFLICT (id) DO UPDATE SET ${nomes.map((c) => `${c} = excluded.${c}`).join(", ")}`,
  );
  return (item: unknown) => {
    const linha = validar(item, colecao);
    comando.run(...nomes.map((nome) => paraBanco(colunas[nome], linha[nome])));
  };
}

const gravar = (db: DatabaseSync, colecao: NomeTabela, item: unknown) => criarGravador(db, colecao)(item);

function criarTabela(db: DatabaseSync, nome: NomeTabela) {
  const colunas = Object.entries(COLUNAS[nome]).map(
    ([coluna, c]) => `${coluna} ${TIPO_SQL[c.formato]} ${c.extra ?? ""}`,
  );
  db.exec(`CREATE TABLE ${nome} (${colunas.join(", ")}) STRICT`);
}

const lerVersao = (db: DatabaseSync) =>
  (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;

function abrir() {
  // PLANEJAMENTO_DB aponta para outro arquivo, por exemplo em testes.
  const arquivo =
    process.env.PLANEJAMENTO_DB ??
    path.join(/* turbopackIgnore: true */ process.cwd(), "dados", "planejamento.db");
  mkdirSync(/* turbopackIgnore: true */ path.dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo, { timeout: 5000 });
  // DELETE em vez de WAL: não deixa arquivos -wal e -shm ao lado do banco.
  db.exec("PRAGMA journal_mode = DELETE; PRAGMA foreign_keys = ON;");
  try {
    transacao(db, () => migrar(db, arquivo));
  } catch (erro) {
    db.close();
    throw erro;
  }
  return db;
}

/** Leva o banco à versão atual, uma etapa por vez. */
function migrar(db: DatabaseSync, arquivo: string) {
  const versao = lerVersao(db);
  if (versao >= VERSAO) return;
  if (versao === 0) {
    const inicial = cargaInicial();
    for (const colecao of COLECOES) {
      criarTabela(db, colecao);
      for (const item of inicial[colecao]) gravar(db, colecao, item);
    }
  } else {
    // A transação já impede outras gravações, e nada mudou ainda: a cópia fica íntegra.
    copyFileSync(
      /* turbopackIgnore: true */ arquivo,
      /* turbopackIgnore: true */ arquivo.replace(/(\.db)?$/, `-antes-da-v${VERSAO}.db`),
    );
  }
  if (versao === 1) db.exec("ALTER TABLE compras ADD COLUMN quantidade REAL NOT NULL DEFAULT 1");
  if (versao < 3) {
    criarTabela(db, "contas");
    criarTabela(db, "transacoes");
    for (const indice of INDICES) db.exec(indice);
    gravar(db, "contas", {
      id: CONTA_PRINCIPAL,
      nome: "Conta principal",
      tipo: "banco",
      moeda: "BRL",
      somar: true,
      saldoInicialCentavos: 0,
    });
  }
  if (versao < 4) {
    for (const tabela of [
      "envelopes",
      "limitesDeEnvelope",
      "transferenciasDeEnvelope",
      "vinculos",
      "fechamentos",
    ] as const)
      criarTabela(db, tabela);
    db.exec("CREATE INDEX fechamentos_envelope ON fechamentos (envelopeId, inicio)");
    for (const gatilho of GATILHOS) db.exec(gatilho);
  }
  // Um banco novo já nasce com a coluna.
  if (versao > 0 && versao < 10) db.exec("ALTER TABLE gastos ADD COLUMN subId TEXT");
  if (versao < 5) {
    if (versao > 0) db.exec(`ALTER TABLE config ADD COLUMN diasDeAviso REAL ${DIAS_DE_AVISO}`);
    criarTabela(db, "agendamentos");
    for (const gatilho of GATILHOS_DOS_AGENDAMENTOS) db.exec(gatilho);
  }
  if (versao < 6) {
    if (versao > 0)
      db.exec("ALTER TABLE ativos ADD COLUMN tipo TEXT; ALTER TABLE ativos ADD COLUMN vencimento TEXT");
    criarTabela(db, "operacoes");
    criarTabela(db, "precos");
    for (const gatilho of GATILHOS_DAS_OPERACOES) db.exec(gatilho);
  }
  if (versao < 7) criarTabela(db, "relatorios");
  // Em um banco novo, as cotações são só um exemplo, sem data.
  if (versao === 0) criarTabela(db, "cambios");
  else if (versao < 11) criarMoedas(db, versao);
  // A moeda era a da corretora; um ativo de corretora excluída, que não aparece em nenhuma tela, fica em real.
  if (versao > 0 && versao < 12)
    db.exec(`ALTER TABLE ativos ADD COLUMN moeda TEXT;
      UPDATE ativos SET moeda = coalesce((SELECT moeda FROM instituicoes WHERE nome = ativos.instituicao LIMIT 1), 'BRL')`);
  if (versao < 9 && versao > 0) {
    // Sem conta, o movimento é da principal: nenhuma linha antiga muda.
    db.exec(`ALTER TABLE lancamentos ADD COLUMN contaId TEXT;
      ALTER TABLE faturas ADD COLUMN contaId TEXT;
      ALTER TABLE faturas ADD COLUMN contaAntes TEXT;
      ALTER TABLE recorrentes ADD COLUMN contas TEXT;
      ALTER TABLE config ADD COLUMN confirmarDesde TEXT;`);
    // Antes da versão 3, a tabela acabou de ser criada no formato atual.
    if (versao >= 3) db.exec("ALTER TABLE contas ADD COLUMN somar INTEGER; UPDATE contas SET somar = (tipo = 'banco')");
    db.prepare("UPDATE config SET confirmarDesde = ?").run(deslocar(dataLocal(), -DIAS_DE_ATRASO));
  }
  if (versao > 0 && versao < 13) db.exec("ALTER TABLE config ADD COLUMN vencimentosDaCasa TEXT");
  if (versao < 14) for (const gatilho of GATILHOS_DA_CASA) db.exec(gatilho);
  // Cada item começa na posição em que já aparecia na seção.
  if (versao > 0 && versao < 15)
    db.exec(`ALTER TABLE compras ADD COLUMN posicao REAL ${POSICAO};
      UPDATE compras SET posicao =
        (SELECT count(*) FROM compras AS c WHERE c.grupo = compras.grupo AND c.rowid <= compras.rowid)`);
  if (versao > 0 && versao < 16) db.exec("ALTER TABLE config ADD COLUMN secoesDeCompras TEXT");
  db.exec(`PRAGMA user_version = ${VERSAO}`);
}

/** Versão 11: o dólar sai de config, vira uma moeda como as outras, e o euro entra. */
function criarMoedas(db: DatabaseSync, versao: number) {
  const { cambio } = db.prepare("SELECT cambio FROM config").get() as { cambio: number };
  criarTabela(db, "moedas");
  gravar(db, "moedas", { id: "USD", nome: "Dólar", simbolo: "US$", taxa: cambio });
  gravar(db, "moedas", { id: "EUR", nome: "Euro", simbolo: "€", taxa: 6.0529 });
  // Os cambios existem desde a versão 8, só com o dólar e a data como id.
  if (versao >= 8) db.exec("ALTER TABLE cambios RENAME TO cambios_antigos");
  criarTabela(db, "cambios");
  if (versao >= 8)
    db.exec(`INSERT INTO cambios (id, moeda, data, taxa) SELECT 'USD:' || id, 'USD', id, taxa FROM cambios_antigos;
      DROP TABLE cambios_antigos;`);
  else if (cambio > 0)
    gravar(db, "cambios", { id: `USD:${dataLocal()}`, moeda: "USD", data: dataLocal(), taxa: paraEscala(cambio) });
  // PTAX de venda do Banco Central, no fechamento desta data.
  gravar(db, "cambios", { id: "EUR:2026-12-28", moeda: "EUR", data: "2026-12-28", taxa: paraEscala(6.0529) });
  db.exec("ALTER TABLE config DROP COLUMN cambio");
}

// No desenvolvimento, este módulo recarrega a cada edição; a conexão continua a mesma,
// a não ser que a versão do banco mude.
const global = globalThis as { bancoPlanejamento?: { versao: number; db: DatabaseSync } };
function conectar() {
  if (global.bancoPlanejamento?.versao !== VERSAO)
    global.bancoPlanejamento = { versao: VERSAO, db: abrir() };
  return global.bancoPlanejamento.db;
}

/** Fecha a conexão; a próxima leitura abre de novo. */
export function fecharBanco() {
  global.bancoPlanejamento?.db.close();
  global.bancoPlanejamento = undefined;
}

export const consultar = (sql: string, ...valores: SQLInputValue[]) =>
  conectar().prepare(sql).all(...valores);

/** As linhas de uma tabela. O filtro é um WHERE escrito no código; os valores vão nos "?". */
export function lerTabela<T extends NomeTabela>(tabela: T, filtro = "", ...valores: SQLInputValue[]) {
  const colunas = Object.entries(COLUNAS[tabela]);
  return consultar(`SELECT * FROM ${tabela} ${filtro} ORDER BY rowid`, ...valores).map((linha) =>
    Object.fromEntries(colunas.map(([nome, c]) => [nome, doBanco(c, linha[nome])])),
  ) as Tabelas[T][];
}

/** Leituras e gravações que valem juntas ou não valem. Dentro de outra, usa a que já está aberta. */
export function emTransacao<T>(fazer: () => T): T {
  const db = conectar();
  return db.isTransaction ? fazer() : transacao(db, fazer);
}

/** Várias consultas sobre os mesmos dados, sem uma gravação no meio. Dentro de outra, usa a já aberta. */
export function naMesmaLeitura<T>(ler: () => T): T {
  const db = conectar();
  if (db.isTransaction) return ler();
  db.exec("BEGIN");
  try {
    return ler();
  } finally {
    db.exec("COMMIT");
  }
}

/** Os recorrentes com quem está fora da casa em cada mês. Use sempre que for dividir as contas. */
export const lerRecorrentes = () => comAusencias(lerTabela("recorrentes"), lerTabela("mesesCasa"));

export function lerDados(): Dados {
  const dados = Object.fromEntries(COLECOES.map((colecao) => [colecao, lerTabela(colecao)])) as Dados;
  return { ...dados, recorrentes: comAusencias(dados.recorrentes, dados.mesesCasa) };
}

export function salvarItem(colecao: NomeColecao, item: unknown) {
  gravar(conectar(), colecao, item);
}

/** Grava em uma tabela de centavos. */
export function salvarRegistro<T extends keyof TabelasEmCentavos>(tabela: T, item: TabelasEmCentavos[T]) {
  gravar(conectar(), tabela, item);
}

export const salvarRegistros = <T extends keyof TabelasEmCentavos>(tabela: T, itens: TabelasEmCentavos[T][]) =>
  emTransacao(() => {
    if (itens.length > 0) itens.forEach(criarGravador(conectar(), tabela));
  });

export function excluirRegistro(tabela: keyof TabelasEmCentavos, id: string) {
  conectar().prepare(`DELETE FROM ${tabela} WHERE id = ?`).run(id);
}

/** Grava vários itens de uma vez. */
export function salvarItens(itens: { colecao: NomeColecao; item: unknown }[]) {
  const db = conectar();
  transacao(db, () => {
    for (const { colecao, item } of itens) gravar(db, colecao, item);
  });
}

/** As regras ficam em lib/compras.ts, as mesmas que a tela aplica antes da resposta. */
export const mudarCompras = (mudanca: MudancaDaLista) =>
  emTransacao(() => {
    const [config] = lerTabela("config");
    const { compras, secoes } = mudarLista(
      { compras: lerTabela("compras"), secoes: config.secoesDeCompras },
      mudanca,
    );
    compras.forEach(criarGravador(conectar(), "compras"));
    salvarItem("config", { ...config, secoesDeCompras: secoes });
  });

export function excluirItem(colecao: NomeColecao, id: string) {
  const db = conectar();
  emTransacao(() => {
    if (colecao === "orcamentos") {
      // Mesma regra de aplicarMudanca, em lib/dados.ts.
      db.prepare("DELETE FROM gastos WHERE orcamentoId = ? AND pilarId IS NULL").run(id);
      db.prepare("UPDATE gastos SET orcamentoId = NULL WHERE orcamentoId = ?").run(id);
    }
    db.prepare(`DELETE FROM ${colecao} WHERE id = ?`).run(id);
  });
}
