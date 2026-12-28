import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";

import {
  origemDoPdf,
  TAMANHO_MAXIMO,
  TAMANHO_MAXIMO_CSV,
  type DocumentoLido,
  type EstadoExtrator,
  type ListaDeNomes,
  type LoteCsv,
  type NomesResolvidos,
  type OrigemConsolidada,
  type PedidoNomes,
  type TransacaoLida,
} from "@/lib/extrator";

const RAIZ = /* turbopackIgnore: true */ process.cwd();
const CODIGO = path.join(/* turbopackIgnore: true */ RAIZ, "extrator");
// EXTRATOR_DADOS aponta para outra pasta, por exemplo em testes.
const DADOS =
  process.env.EXTRATOR_DADOS ?? path.join(/* turbopackIgnore: true */ RAIZ, "dados", "extrator");
const ENTRADA = path.join(/* turbopackIgnore: true */ DADOS, "entrada");
const REGISTROS = path.join(/* turbopackIgnore: true */ DADOS, "registros");
const LOTES = path.join(/* turbopackIgnore: true */ DADOS, "lotes");
const SAIDA = path.join(/* turbopackIgnore: true */ DADOS, "saida");

/** O que o usuário pode corrigir; a mensagem aparece na tela. */
export class ErroDoExtrator extends Error {}

type Execucao = Pick<EstadoExtrator, "andamento" | "erro"> & {
  deNovo: boolean;
  modeloPronto: boolean | null;
  processo?: ChildProcess;
  /** PDF que o usuário não quer mais ler. */
  interrompido?: string;
};

// No desenvolvimento, este módulo recarrega a cada edição; a execução continua a mesma.
const global = globalThis as { execucaoExtrator?: Execucao };
const execucao = (global.execucaoExtrator ??= {
  andamento: null,
  erro: null,
  deNovo: false,
  modeloPronto: null,
});

function python() {
  const pasta = process.platform === "win32" ? ["Scripts", "python.exe"] : ["bin", "python"];
  return path.join(/* turbopackIgnore: true */ CODIGO, ".venv", ...pasta);
}

const NAO_INSTALADO = "O extrator não está instalado. Siga a seção “Extrator” do README.";

/** Lê os PDFs novos da pasta de entrada, em segundo plano. Só um processo por vez. */
export function iniciar() {
  if (execucao.andamento) {
    execucao.deNovo = true;
    return;
  }
  rodar("processar", "Procurando PDFs novos");
}

/** Para a leitura deste PDF e segue com os outros. Se ele não está mais sendo lido, não faz nada. */
export function interromper(documento: unknown) {
  const { andamento, processo } = execucao;
  if (!andamento?.documento || andamento.documento !== documento || execucao.interrompido) return;
  execucao.interrompido = andamento.documento;
  execucao.andamento = { documento: null, etapa: `Interrompendo a leitura de ${andamento.documento}` };
  // Sem o processo, o Ollama perde a conexão e também para. Os registros são gravados de uma vez só.
  processo?.kill();
}

/** Procura nomes parecidos para juntar, em segundo plano. */
export function buscarNomes() {
  exigirParado();
  rodar("sugerir", "Procurando nomes parecidos");
}

function rodar(comando: "processar" | "sugerir", etapa: string, opcoes: string[] = []) {
  const executavel = python();
  if (!existsSync(executavel)) {
    execucao.erro = NAO_INSTALADO;
    return;
  }
  Object.assign(execucao, { andamento: { documento: null, etapa }, erro: null, deNovo: false });
  const processo = spawn(executavel, ["-m", "extrator", comando, "--dados", DADOS, ...opcoes], {
    cwd: CODIGO,
    windowsHide: true,
    // O erro padrão pode conter trechos do PDF; não vai para o log.
    stdio: ["ignore", "pipe", "ignore"],
  });
  execucao.processo = processo;
  createInterface({ input: processo.stdout }).on("line", (linha) => {
    if (execucao.interrompido) return;
    const evento = JSON.parse(linha) as { documento?: string; etapa?: string; erro?: string };
    if (evento.erro) execucao.erro = evento.erro;
    else execucao.andamento = { documento: evento.documento ?? null, etapa: evento.etapa ?? "" };
  });
  const terminar = (falhou: boolean) => {
    if (!execucao.andamento) return;
    execucao.andamento = null;
    const { interrompido } = execucao;
    execucao.interrompido = undefined;
    if (interrompido) {
      // Com "=", um nome que começa com "-" não vira outra opção.
      rodar("processar", "Continuando com os outros PDFs", [`--interromper=${interrompido}`]);
      return;
    }
    if (falhou) execucao.erro ??= "O extrator parou antes de terminar. Tente de novo.";
    if (execucao.deNovo) iniciar();
  };
  processo.on("error", () => terminar(true));
  processo.on("close", (codigo) => terminar(codigo !== 0));
}

async function lerJsons<T>(pasta: string): Promise<T[]> {
  const nomes = await readdir(/* turbopackIgnore: true */ pasta).catch(() => []);
  return Promise.all(
    nomes
      .filter((n) => n.endsWith(".json"))
      .map(async (n) =>
        JSON.parse(await readFile(path.join(/* turbopackIgnore: true */ pasta, n), "utf8")),
      ),
  );
}

async function lerLotes(): Promise<LoteCsv[]> {
  const lotes = await lerJsons<LoteCsv & { transacoes?: unknown }>(LOTES);
  for (const lote of lotes) delete lote.transacoes;
  return lotes.sort((a, b) => b.importado_em.localeCompare(a.importado_em));
}

async function lerDocumentos(): Promise<DocumentoLido[]> {
  const lidos = await lerJsons<DocumentoLido & { processado_em: string }>(REGISTROS);
  return lidos.sort((a, b) =>
    b.processado_em.localeCompare(a.processado_em) || a.documento.localeCompare(b.documento),
  );
}

/** O mesmo que está no consolidado: PDFs aprovados e CSVs importados, separados por arquivo. */
export async function lerOrigens(): Promise<OrigemConsolidada[]> {
  const [documentos, lotes] = await Promise.all([
    lerJsons<DocumentoLido>(REGISTROS),
    lerJsons<LoteCsv & { transacoes: TransacaoLida[] }>(LOTES),
  ]);
  return [
    ...documentos
      .filter((d) => d.situacao === "aprovado")
      .map((d) => ({ id: origemDoPdf(d.hash), arquivo: d.documento, transacoes: d.transacoes })),
    ...lotes.map((l) => ({ id: l.id, arquivo: l.arquivo, transacoes: l.transacoes })),
  ];
}

/** Nomes que o usuário escolheu na tela Nomes e a categoria de cada chave (Dicionario, em normalizador.py). */
export async function lerNomesEscolhidos(): Promise<{
  nomes: Set<string>;
  categorias: Record<string, string>;
}> {
  const arquivo = path.join(/* turbopackIgnore: true */ DADOS, "nomes", "dicionario.json");
  if (!existsSync(arquivo)) return { nomes: new Set(), categorias: {} };
  const { chaves, descricoes, categorias = {} } = JSON.parse(await readFile(arquivo, "utf8")) as {
    chaves: Record<string, string>;
    descricoes: Record<string, string>;
    /** Falta nos dicionários gravados antes das categorias. */
    categorias?: Record<string, string>;
  };
  return { nomes: new Set([...Object.values(chaves), ...Object.values(descricoes)]), categorias };
}

async function lerModelo(): Promise<EstadoExtrator["modelo"]> {
  const config = path.join(/* turbopackIgnore: true */ CODIGO, "config.json");
  const { modelo: nome } = JSON.parse(await readFile(config, "utf8")) as { modelo: string };
  // Lendo um PDF, o Ollama ocupa a CPU e demora a responder: vale a última resposta.
  if (execucao.andamento && execucao.modeloPronto !== null)
    return { nome, pronto: execucao.modeloPronto };
  execucao.modeloPronto = await temModelo(nome.includes(":") ? nome : `${nome}:latest`);
  return { nome, pronto: execucao.modeloPronto };
}

async function temModelo(nome: string) {
  try {
    const resposta = await fetch("http://127.0.0.1:11434/api/tags", {
      signal: AbortSignal.timeout(3000),
    });
    const { models } = (await resposta.json()) as { models: { name: string }[] };
    return models.some((m) => m.name === nome);
  } catch {
    return false;
  }
}

export async function lerEstado(): Promise<EstadoExtrator> {
  const [documentos, lotes, modelo] = await Promise.all([
    lerDocumentos(),
    lerLotes(),
    lerModelo(),
  ]);
  return { andamento: execucao.andamento, erro: execucao.erro, documentos, lotes, modelo };
}

const hashDe = (conteudo: Buffer) => createHash("sha256").update(conteudo).digest("hex");

/** Guarda os PDFs na pasta de entrada. Um arquivo que já foi lido não é gravado de novo. */
export async function receber(arquivos: File[]) {
  await mkdir(/* turbopackIgnore: true */ ENTRADA, { recursive: true, mode: 0o700 });
  for (const arquivo of arquivos) {
    if (arquivo.size > TAMANHO_MAXIMO) throw new ErroDoExtrator(`${arquivo.name} passa de 25 MB`);
    const conteudo = Buffer.from(await arquivo.arrayBuffer());
    if (!conteudo.subarray(0, 1024).includes("%PDF-"))
      throw new ErroDoExtrator(`${arquivo.name} não é um PDF`);
    const hash = hashDe(conteudo);
    if (existsSync(path.join(/* turbopackIgnore: true */ REGISTROS, `${hash}.json`))) continue;

    const base =
      path
        .basename(arquivo.name)
        .replace(/\.pdf$/i, "")
        .replace(/[^\p{L}\p{N} ._()-]/gu, "_")
        .replace(/^\.+/, "")
        .slice(0, 100) || "documento";
    const destino = (nome: string) => path.join(/* turbopackIgnore: true */ ENTRADA, nome);
    // Outro PDF com o mesmo nome continua onde está.
    const nome = existsSync(destino(`${base}.pdf`)) ? `${base} (${hash.slice(0, 8)}).pdf` : `${base}.pdf`;
    await writeFile(destino(nome), conteudo, { mode: 0o600 });
  }
}

const caminhoDoRegistro = (hash: string) => {
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new ErroDoExtrator("Documento desconhecido");
  return path.join(/* turbopackIgnore: true */ REGISTROS, `${hash}.json`);
};

function exigirParado() {
  if (execucao.andamento) throw new ErroDoExtrator("Espere a leitura atual terminar");
}

export async function reprocessar(hash: string) {
  exigirParado();
  await rm(caminhoDoRegistro(hash), { force: true });
  iniciar();
}

/** Tira o documento dos CSVs e apaga da pasta de entrada o PDF com o mesmo conteúdo. */
export async function excluir(hash: string) {
  exigirParado();
  const registro = caminhoDoRegistro(hash);
  for (const nome of await readdir(/* turbopackIgnore: true */ ENTRADA).catch(() => [])) {
    const arquivo = path.join(/* turbopackIgnore: true */ ENTRADA, nome);
    if (/\.pdf$/i.test(nome) && hashDe(await readFile(arquivo)) === hash) await rm(arquivo);
  }
  await rm(registro, { force: true });
  // Refaz o consolidado sem ele.
  iniciar();
}

/** Executa um comando curto do extrator e devolve o JSON da resposta. */
function perguntar(argumentos: string[], entrada = ""): Promise<unknown> {
  const executavel = python();
  if (!existsSync(executavel)) throw new ErroDoExtrator(NAO_INSTALADO);
  return new Promise((resolver, rejeitar) => {
    const processo = spawn(
      executavel,
      ["-m", "extrator", ...argumentos, "--dados", DADOS],
      // O erro padrão pode conter trechos do arquivo; não vai para o log.
      { cwd: CODIGO, windowsHide: true, stdio: ["pipe", "pipe", "ignore"], timeout: 60_000 },
    );
    const falhou = () => rejeitar(new ErroDoExtrator("Não foi possível ler os dados"));
    const partes: Buffer[] = [];
    processo.stdout.on("data", (parte: Buffer) => partes.push(parte));
    processo.on("error", falhou);
    processo.on("close", (codigo) => {
      if (codigo !== 0) return falhou();
      const resposta = JSON.parse(Buffer.concat(partes).toString("utf8")) as { erro?: string };
      if (resposta.erro) rejeitar(new ErroDoExtrator(resposta.erro));
      else resolver(resposta);
    });
    // O processo pode sair antes de ler tudo; quem responde é o "close".
    processo.stdin.on("error", () => {});
    processo.stdin.end(entrada);
  });
}

/** Segura a leitura de PDFs enquanto os CSVs de saída são refeitos. */
async function comExclusividade<T>(etapa: string, fazer: () => Promise<T>) {
  exigirParado();
  Object.assign(execucao, { andamento: { documento: null, etapa }, erro: null });
  try {
    return await fazer();
  } finally {
    execucao.andamento = null;
    if (execucao.deNovo) iniciar();
  }
}

/** Prévia, linhas inválidas ou importação de um CSV. Só "importar" grava alguma coisa. */
export async function atenderCsv(arquivo: File, pedido: Record<string, unknown>) {
  if (arquivo.size > TAMANHO_MAXIMO_CSV) throw new ErroDoExtrator("O arquivo passa de 5 MB");
  const entrada = JSON.stringify({
    ...pedido,
    arquivo: path.basename(arquivo.name).slice(0, 255) || "arquivo.csv",
    conteudo: Buffer.from(await arquivo.arrayBuffer()).toString("base64"),
  });
  const executar = () => perguntar(["csv"], entrada);
  return pedido.acao === "importar" ? comExclusividade("Importando o CSV", executar) : executar();
}

/** Tira do consolidado todas as linhas de uma importação. */
export async function desfazerLote(id: string) {
  if (!/^[0-9a-f]{12}-\d+$/.test(id)) throw new ErroDoExtrator("Importação desconhecida");
  await comExclusividade("Desfazendo a importação", () => perguntar(["desfazer", id]));
}

export function lerNomes() {
  return perguntar(["nomes"], JSON.stringify({ acao: "listar" })) as Promise<ListaDeNomes>;
}

/** O nome escolhido e a categoria atuais de cada descrição original. */
export async function resolverNomes(descricoes: string[]) {
  const pedido = JSON.stringify({ acao: "resolver", descricoes });
  return ((await perguntar(["nomes"], pedido)) as { nomes: NomesResolvidos }).nomes;
}

/** Prévia ou gravação de uma mudança de nomes. Só com "aplicar" grava alguma coisa. */
export function mudarNomes({ mudanca, aplicar }: PedidoNomes) {
  const executar = () =>
    perguntar(["nomes"], JSON.stringify({ acao: "mudar", mudanca, aplicar: aplicar === true }));
  return aplicar === true ? comExclusividade("Atualizando os nomes", executar) : executar();
}

/** PDF de uma fatura da casa (FaturaPdf, em fatura_pdf.py). */
export async function gerarPdfDaFatura(fatura: {
  titulo: string;
  detalhes: string;
  resumo: [string, string][];
  itens: { data: string; descricao: string; quem: string; valor: string }[];
  total: string;
}) {
  const { pdf } = (await perguntar(["fatura"], JSON.stringify(fatura))) as { pdf: string };
  return Buffer.from(pdf, "base64");
}

/** PDF de um relatório do Wizard (RelatorioPdf, em relatorio_pdf.py). */
export async function gerarPdfDoRelatorio(relatorio: {
  titulo: string;
  detalhes: string;
  figuras: [string, string][];
  /** Valores em centavos. */
  grafico: { tipo: string; series: string[]; pontos: { rotulo: string; valores: number[] }[] };
  colunas: { nome: string; direita: boolean }[];
  linhas: string[][];
  nota: string;
}) {
  const { pdf } = (await perguntar(["relatorio"], JSON.stringify(relatorio))) as { pdf: string };
  return Buffer.from(pdf, "base64");
}

/** CSV de um PDF (hash), de uma importação (id do lote) ou "revisao". */
export async function lerCsv(id: string) {
  const lote = /^[0-9a-f]{12}-\d+$/.test(id);
  if (!lote && !/^(revisao|[0-9a-f]{64})$/.test(id)) return null;
  const ler = (arquivo: string) => readFile(/* turbopackIgnore: true */ arquivo).catch(() => null);
  const conteudo = await ler(path.join(/* turbopackIgnore: true */ SAIDA, `${id}.csv`));
  if (!conteudo) return null;
  if (id === "revisao") return { nome: "revisao.csv", conteudo };
  const registro = await ler(path.join(/* turbopackIgnore: true */ lote ? LOTES : REGISTROS, `${id}.json`));
  const { documento, nome, arquivo } = JSON.parse(registro?.toString() ?? "{}") as Partial<
    DocumentoLido & LoteCsv
  >;
  const base = nome || (documento ?? arquivo ?? id).replace(/\.(pdf|csv|txt|tsv)$/i, "");
  return { nome: `${base}.csv`, conteudo };
}
