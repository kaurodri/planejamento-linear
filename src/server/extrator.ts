import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";

import { TAMANHO_MAXIMO, type DocumentoLido, type EstadoExtrator } from "@/lib/extrator";

const RAIZ = /* turbopackIgnore: true */ process.cwd();
const CODIGO = path.join(/* turbopackIgnore: true */ RAIZ, "extrator");
// EXTRATOR_DADOS aponta para outra pasta, por exemplo em testes.
const DADOS =
  process.env.EXTRATOR_DADOS ?? path.join(/* turbopackIgnore: true */ RAIZ, "dados", "extrator");
const ENTRADA = path.join(/* turbopackIgnore: true */ DADOS, "entrada");
const REGISTROS = path.join(/* turbopackIgnore: true */ DADOS, "registros");
const SAIDA = path.join(/* turbopackIgnore: true */ DADOS, "saida");

/** O que o usuário pode corrigir; a mensagem aparece na tela. */
export class ErroDoExtrator extends Error {}

type Execucao = Pick<EstadoExtrator, "andamento" | "erro"> & {
  deNovo: boolean;
  modeloPronto: boolean | null;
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

/** Lê os PDFs novos da pasta de entrada, em segundo plano. Só um processo por vez. */
export function iniciar() {
  if (execucao.andamento) {
    execucao.deNovo = true;
    return;
  }
  const executavel = python();
  if (!existsSync(executavel)) {
    execucao.erro = "O extrator não está instalado. Siga a seção “Extrator” do README.";
    return;
  }
  Object.assign(execucao, {
    andamento: { documento: null, etapa: "Procurando PDFs novos" },
    erro: null,
    deNovo: false,
  });
  const processo = spawn(executavel, ["-m", "extrator", "processar", "--dados", DADOS], {
    cwd: CODIGO,
    windowsHide: true,
    // O erro padrão pode conter trechos do PDF; não vai para o log.
    stdio: ["ignore", "pipe", "ignore"],
  });
  createInterface({ input: processo.stdout }).on("line", (linha) => {
    const evento = JSON.parse(linha) as { documento?: string; etapa?: string; erro?: string };
    if (evento.erro) execucao.erro = evento.erro;
    else execucao.andamento = { documento: evento.documento ?? null, etapa: evento.etapa ?? "" };
  });
  const terminar = (falhou: boolean) => {
    if (!execucao.andamento) return;
    execucao.andamento = null;
    if (falhou) execucao.erro ??= "O extrator parou antes de terminar. Tente processar de novo.";
    if (execucao.deNovo) iniciar();
  };
  processo.on("error", () => terminar(true));
  processo.on("close", (codigo) => terminar(codigo !== 0));
}

async function lerDocumentos(): Promise<DocumentoLido[]> {
  const nomes = await readdir(/* turbopackIgnore: true */ REGISTROS).catch(() => []);
  const lidos = await Promise.all(
    nomes
      .filter((n) => n.endsWith(".json"))
      .map(async (n) =>
        JSON.parse(await readFile(path.join(/* turbopackIgnore: true */ REGISTROS, n), "utf8")),
      ),
  );
  return (lidos as (DocumentoLido & { processado_em: string })[]).sort((a, b) =>
    b.processado_em.localeCompare(a.processado_em) || a.documento.localeCompare(b.documento),
  );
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
  const [documentos, modelo] = await Promise.all([lerDocumentos(), lerModelo()]);
  return { andamento: execucao.andamento, erro: execucao.erro, documentos, modelo };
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

/** CSV de um documento, "consolidado" ou "revisao". */
export async function lerCsv(id: string) {
  if (!/^(consolidado|revisao|[0-9a-f]{64})$/.test(id)) return null;
  const ler = (arquivo: string) => readFile(/* turbopackIgnore: true */ arquivo).catch(() => null);
  const conteudo = await ler(path.join(/* turbopackIgnore: true */ SAIDA, `${id}.csv`));
  if (!conteudo) return null;
  if (id.length < 64) return { nome: `${id}.csv`, conteudo };
  const registro = await ler(caminhoDoRegistro(id));
  const { documento } = JSON.parse(registro?.toString() ?? "{}") as Partial<DocumentoLido>;
  return { nome: (documento ?? id).replace(/\.pdf$/i, "") + ".csv", conteudo };
}
