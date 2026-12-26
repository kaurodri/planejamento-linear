"use client";

import { useState } from "react";
import { DownloadIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";

import { EnviarLancamentos } from "@/components/extrator/enviar-lancamentos";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NOME_SITUACAO, origemDoPdf, type DocumentoLido, type Situacao } from "@/lib/extrator";
import { formatarCentavos, formatarData } from "@/lib/financas";
import { cn } from "@/lib/utils";

const COR: Record<Situacao, string> = {
  aprovado: "bg-positivo text-positivo-foreground",
  revisao: "bg-atencao text-atencao-foreground",
  rejeitado: "bg-negativo text-negativo-foreground",
  interrompido: "bg-muted text-muted-foreground",
};

export function DocumentoCard({
  documento: d,
  ocupado,
  hrefCsv,
  onReprocessar,
  onExcluir,
}: {
  documento: DocumentoLido;
  ocupado: boolean;
  hrefCsv: string;
  onReprocessar: () => void;
  onExcluir: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const aprovado = d.situacao === "aprovado";
  const n = d.transacoes.length;
  const detalhes = [
    d.tipo_documento === "fatura" ? "Fatura" : d.tipo_documento === "extrato" && "Extrato",
    d.tipo_documento && d.emissor === "Desconhecido" ? "emissor não identificado" : d.tipo_documento && d.emissor,
    d.paginas > 0 && `${d.paginas} ${d.paginas === 1 ? "página" : "páginas"}`,
    d.metodo && (d.metodo === "llm" ? `lido com ${d.modelo}` : "lido pelo parser"),
  ].filter(Boolean);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="wrap-anywhere">{d.documento}</CardTitle>
        <CardDescription>{detalhes.join(" · ")}</CardDescription>
        <CardAction>
          <Badge className={COR[d.situacao]}>{NOME_SITUACAO[d.situacao]}</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {d.motivos.length > 0 && (
          <ul className="list-disc pl-5">
            {d.motivos.map((m) => (
              <li key={`${m.pagina} ${m.texto}`}>
                {m.pagina && `Página ${m.pagina}: `}
                {m.texto}
              </li>
            ))}
          </ul>
        )}
        {d.avisos.map((a) => (
          <p key={a} className="text-muted-foreground">
            {a}.
          </p>
        ))}

        <div className="flex flex-wrap gap-2">
          {n > 0 && (
            <Button variant="outline" size="sm" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
              {aberto ? "Ocultar" : "Ver"} {n} {n === 1 ? "transação" : "transações"}
            </Button>
          )}
          {aprovado && (
            <a download href={hrefCsv} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              <DownloadIcon data-icon="inline-start" />
              CSV
            </a>
          )}
          {aprovado && (
            <EnviarLancamentos origem={origemDoPdf(d.hash)} nome={d.documento} bloqueado={ocupado} />
          )}
          {(d.situacao === "revisao" || d.situacao === "interrompido") && (
            <Button variant="outline" size="sm" disabled={ocupado} onClick={onReprocessar}>
              <RefreshCwIcon data-icon="inline-start" />
              {d.situacao === "interrompido" ? "Ler de novo" : "Reprocessar"}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            className="ml-auto"
            disabled={ocupado}
            aria-label={`Excluir ${d.documento}`}
            onClick={() => {
              if (confirm(`Excluir ${d.documento}? O PDF sai da pasta de entrada e dos CSVs.`)) onExcluir();
            }}
          >
            <Trash2Icon />
          </Button>
        </div>

        {aberto && (
          <>
            {!aprovado && (
              <p className="text-muted-foreground">
                Leitura mais próxima do total. Estas linhas não entram no CSV.
              </p>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.transacoes.map((t, i) => (
                  <TableRow key={i}>
                    <TableCell className="tabular-nums">
                      {formatarData(t.data, { dateStyle: "short" })}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {t.descricao}
                      {t.parcela_total && (
                        <span className="text-muted-foreground">
                          {" "}
                          {t.parcela_atual}/{t.parcela_total}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatarCentavos(t.valor_centavos)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </CardContent>
    </Card>
  );
}
