"use client";

import { useState } from "react";

import { MapearCsv } from "@/components/extrator/mapear-csv";
import { RevisarCsv } from "@/components/extrator/revisar-csv";
import type { ImportacaoCsv, Passo } from "@/components/extrator/use-importacao-csv";
import { Figuras } from "@/components/figuras";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Contagens } from "@/lib/extrator";

const TITULO: Record<Passo, string> = {
  mapear: "Etapa 2 de 4: classificar e mapear",
  revisar: "Etapa 3 de 4: revisar",
  pronto: "Etapa 4 de 4: importado",
};

export const figurasDasContagens = (c: Contagens) => [
  { rotulo: "Importadas", valor: c.importadas },
  { rotulo: "Duplicadas", valor: c.duplicadas },
  { rotulo: "Ignoradas", valor: c.ignoradas },
  { rotulo: "Com erro", valor: c.com_erro, negativo: c.com_erro > 0 },
];

/** Assistente que aparece depois de escolher um CSV (a etapa 1 é o envio). */
export function ImportarCsv({
  importacao: i,
  bloqueado,
  onDesfazer,
}: {
  importacao: ImportacaoCsv;
  /** Há PDFs sendo lidos: a prévia funciona, mas gravar precisa esperar. */
  bloqueado: boolean;
  onDesfazer: (lote: string) => void;
}) {
  const [perfil, setPerfil] = useState("");
  const { previa, opcoes, passo, resultado } = i;
  if (!i.arquivo) return null;
  const importadas = previa?.contagens.importadas ?? 0;

  return (
    <Card aria-busy={i.ocupado}>
      <CardHeader>
        <CardTitle className="wrap-anywhere">{i.arquivo.name}</CardTitle>
        <CardDescription role="status">
          {TITULO[passo]}
          {i.ocupado && " · Atualizando..."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {i.erro && (
          <p role="alert" className="rounded-lg bg-negativo px-3 py-2 text-negativo-foreground">
            {i.erro}
          </p>
        )}
        {previa?.ja_importado && passo !== "pronto" && (
          <p className="rounded-lg bg-atencao px-3 py-2 text-atencao-foreground">
            Este arquivo já foi importado em{" "}
            {new Date(previa.ja_importado.em).toLocaleString("pt-BR", {
              dateStyle: "short",
              timeStyle: "short",
            })}
            {previa.ja_importado.nome && ` como “${previa.ja_importado.nome}”`}.
          </p>
        )}

        {previa && opcoes && passo === "mapear" && (
          <MapearCsv previa={previa} opcoes={opcoes} onMudar={i.mudar} onPerfil={i.usarPerfil} />
        )}
        {previa && opcoes && passo === "revisar" && (
          <>
            <RevisarCsv
              previa={previa}
              opcoes={opcoes}
              onMudar={i.mudar}
              onBaixarInvalidas={i.baixarInvalidas}
            />
            <div className="flex max-w-sm flex-col gap-1.5">
              <Label htmlFor="csv-perfil">Salvar como perfil (opcional)</Label>
              <Input
                id="csv-perfil"
                autoComplete="off"
                maxLength={80}
                placeholder="Ex.: Planilha da corretora"
                value={perfil}
                onChange={(e) => setPerfil(e.target.value)}
              />
              <p className="text-muted-foreground">
                O próximo arquivo com as mesmas colunas já vem mapeado.
              </p>
            </div>
          </>
        )}
        {resultado && passo === "pronto" && <Figuras itens={figurasDasContagens(resultado.contagens)} />}

        <div className="flex flex-wrap gap-2">
          {previa && passo === "mapear" && (
            <Button
              disabled={i.ocupado || i.erro !== null || previa.faltam.length > 0}
              onClick={() => i.setPasso("revisar")}
            >
              Revisar
            </Button>
          )}
          {previa && passo === "revisar" && (
            <>
              <Button
                disabled={i.ocupado || bloqueado || importadas === 0}
                onClick={() => i.importar(perfil)}
              >
                Importar {importadas} {importadas === 1 ? "linha" : "linhas"}
              </Button>
              <Button variant="outline" onClick={() => i.setPasso("mapear")}>
                Voltar
              </Button>
            </>
          )}
          {passo === "pronto" ? (
            <>
              <Button onClick={i.fechar}>Concluir</Button>
              {resultado && (
                <Button
                  variant="outline"
                  disabled={bloqueado}
                  onClick={() => {
                    onDesfazer(resultado.lote);
                    i.fechar();
                  }}
                >
                  Desfazer importação
                </Button>
              )}
            </>
          ) : (
            <Button variant="ghost" onClick={i.fechar}>
              Cancelar
            </Button>
          )}
        </div>
        {passo === "revisar" && bloqueado && (
          <p className="text-muted-foreground">Espere a leitura dos PDFs terminar para importar.</p>
        )}
      </CardContent>
    </Card>
  );
}
