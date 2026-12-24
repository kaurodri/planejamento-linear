"use client";

import { useEffect, useRef, useState } from "react";
import { DownloadIcon, FileSpreadsheetIcon, FolderSyncIcon, SquareIcon, UploadIcon } from "lucide-react";

import { DocumentoCard } from "@/components/extrator/documento-card";
import { EnviarConsolidado } from "@/components/extrator/enviar-consolidado";
import { ImportarCsv } from "@/components/extrator/importar-csv";
import { LoteCard } from "@/components/extrator/lote-card";
import { useImportacaoCsv } from "@/components/extrator/use-importacao-csv";
import { Figuras } from "@/components/figuras";
import { Button, buttonVariants } from "@/components/ui/button";
import type { EstadoExtrator } from "@/lib/extrator";
import { cn } from "@/lib/utils";

const API = "/api/extrator";

export function TelaExtrator({ inicial }: { inicial: EstadoExtrator }) {
  const [estado, setEstado] = useState(inicial);
  const [falha, setFalha] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const campoCsv = useRef<HTMLInputElement>(null);
  const { andamento, documentos, lotes, modelo } = estado;
  const importacao = useImportacaoCsv(() => void atualizar());
  const lendo = andamento !== null;
  const erro = falha ?? estado.erro;

  async function atualizar() {
    try {
      setEstado(await (await fetch(API)).json());
    } catch {
      // Servidor reiniciando: durante uma leitura, tenta de novo na próxima volta.
    }
  }

  // A leitura segue no servidor mesmo que a tela seja fechada; aqui só se acompanha.
  useEffect(() => {
    if (!lendo) return;
    const relogio = setInterval(async () => {
      await atualizar();
    }, 1500);
    return () => clearInterval(relogio);
  }, [lendo]);

  async function pedir(caminho: string, opcoes: RequestInit) {
    setFalha(null);
    setEnviando(true);
    try {
      const resposta = await fetch(API + caminho, opcoes);
      const corpo = await resposta.json();
      if (resposta.ok) setEstado(corpo);
      else setFalha(corpo.erro);
    } catch {
      setFalha("Não foi possível falar com o servidor.");
    } finally {
      setEnviando(false);
    }
  }

  function enviar(arquivos: File[]) {
    const corpo = new FormData();
    for (const a of arquivos) corpo.append("arquivos", a);
    void pedir("", { method: "POST", body: corpo });
  }

  function soltar(arquivos: File[]) {
    const csvs = arquivos.filter((a) => /\.(csv|txt|tsv)$/i.test(a.name));
    if (csvs.length === 0) enviar(arquivos);
    else if (arquivos.length === 1) importacao.abrir(csvs[0]);
    else setFalha("Envie um CSV por vez, separado dos PDFs.");
  }

  const desfazer = (lote: string) => pedir(`/csv/${lote}`, { method: "DELETE" });

  const aprovados = documentos.filter((d) => d.situacao === "aprovado");
  const transacoes =
    aprovados.reduce((n, d) => n + d.transacoes.length, 0) +
    lotes.reduce((n, l) => n + l.contagens.importadas, 0);
  const pendentes = documentos.length - aprovados.length;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Extrator de faturas e extratos</h1>
        <p className="text-sm text-muted-foreground">
          Os PDFs são lidos neste computador, sem internet, e valem para todos os perfis.
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastando(false);
          if (!enviando && e.dataTransfer.files.length) soltar([...e.dataTransfer.files]);
        }}
        className={cn(
          "flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-8 text-center text-sm",
          arrastando && "border-ring bg-muted",
        )}
      >
        <p>
          Arraste PDFs ou um CSV para cá, ou escolha os arquivos. Só PDFs de texto, sem senha.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button disabled={enviando} onClick={() => campo.current?.click()}>
            <UploadIcon data-icon="inline-start" />
            Escolher PDFs
          </Button>
          <Button variant="outline" disabled={enviando} onClick={() => campoCsv.current?.click()}>
            <FileSpreadsheetIcon data-icon="inline-start" />
            Importar CSV
          </Button>
          <Button
            variant="outline"
            disabled={enviando || lendo}
            title="Lê os PDFs colocados em dados/extrator/entrada"
            onClick={() => enviar([])}
          >
            <FolderSyncIcon data-icon="inline-start" />
            Ler pasta de entrada
          </Button>
        </div>
        <input
          ref={campo}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          hidden
          aria-label="PDFs de faturas e extratos"
          onChange={(e) => {
            if (e.target.files?.length) enviar([...e.target.files]);
            e.target.value = "";
          }}
        />
        <input
          ref={campoCsv}
          type="file"
          accept=".csv,.txt,.tsv,text/csv"
          hidden
          aria-label="CSV para importar"
          onChange={(e) => {
            const [arquivo] = e.target.files ?? [];
            if (arquivo) importacao.abrir(arquivo);
            e.target.value = "";
          }}
        />
        <p className="text-muted-foreground">
          {modelo.pronto
            ? `Ollama pronto (${modelo.nome}), usado só quando o layout não é reconhecido.`
            : `Ollama sem o modelo ${modelo.nome}: layouts não reconhecidos vão para a revisão.`}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-sm not-has-[p]:hidden">
        <div role="status" className="min-w-0 flex-1 wrap-anywhere">
          {andamento && (
            <p>
              {andamento.documento ? `${andamento.documento}: ` : ""}
              {andamento.etapa}...
            </p>
          )}
        </div>
        {andamento?.documento && (
          <Button
            variant="outline"
            size="sm"
            disabled={enviando}
            aria-label={`Interromper a leitura de ${andamento.documento}`}
            onClick={() =>
              pedir("", { method: "DELETE", body: JSON.stringify({ documento: andamento.documento }) })
            }
          >
            <SquareIcon data-icon="inline-start" />
            Interromper
          </Button>
        )}
      </div>
      {erro && (
        <p role="alert" className="rounded-lg bg-negativo px-3 py-2 text-sm text-negativo-foreground">
          {erro}
        </p>
      )}

      <ImportarCsv
        key={importacao.arquivo?.name}
        importacao={importacao}
        bloqueado={enviando || lendo}
        onDesfazer={desfazer}
      />

      {documentos.length + lotes.length > 0 && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Figuras
            itens={[
              ...(documentos.length > 0
                ? [
                    { rotulo: "PDFs aprovados", valor: `${aprovados.length} de ${documentos.length}` },
                    { rotulo: "PDFs fora do CSV", valor: pendentes, negativo: pendentes > 0 },
                  ]
                : []),
              ...(lotes.length > 0 ? [{ rotulo: "CSVs importados", valor: lotes.length }] : []),
              { rotulo: "Transações", valor: transacoes },
            ]}
          />
          <div className="flex flex-wrap gap-2">
            {transacoes > 0 && (
              <a download href={`${API}/consolidado`} className={buttonVariants()}>
                <DownloadIcon data-icon="inline-start" />
                CSV consolidado
              </a>
            )}
            {transacoes > 0 && <EnviarConsolidado bloqueado={enviando || lendo} />}
            {pendentes > 0 && (
              <a download href={`${API}/revisao`} className={cn(buttonVariants({ variant: "outline" }))}>
                <DownloadIcon data-icon="inline-start" />
                Relatório de revisão
              </a>
            )}
          </div>
        </div>
      )}

      {lotes.map((l) => (
        <LoteCard key={l.id} lote={l} ocupado={enviando || lendo} onDesfazer={() => desfazer(l.id)} />
      ))}
      {documentos.map((d) => (
        <DocumentoCard
          key={d.hash}
          documento={d}
          ocupado={enviando || lendo}
          hrefCsv={`${API}/${d.hash}`}
          onReprocessar={() => pedir(`/${d.hash}`, { method: "POST" })}
          onExcluir={() => pedir(`/${d.hash}`, { method: "DELETE" })}
        />
      ))}
    </div>
  );
}
