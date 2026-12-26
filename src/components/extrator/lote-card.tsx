import { DownloadIcon, Undo2Icon } from "lucide-react";

import { EnviarLancamentos } from "@/components/extrator/enviar-lancamentos";
import { figurasDasContagens } from "@/components/extrator/importar-csv";
import { Figuras } from "@/components/figuras";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { NOME_TIPO_CSV, type LoteCsv } from "@/lib/extrator";
import { cn } from "@/lib/utils";

export function LoteCard({
  lote,
  ocupado,
  hrefCsv,
  onDesfazer,
}: {
  lote: LoteCsv;
  ocupado: boolean;
  hrefCsv: string;
  onDesfazer: () => void;
}) {
  const detalhes = [
    "CSV importado",
    lote.nome && lote.arquivo,
    lote.tipo ? NOME_TIPO_CSV[lote.tipo] : "Tipos variados",
    lote.perfil && `perfil ${lote.perfil}`,
    new Date(lote.importado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }),
  ].filter(Boolean);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="wrap-anywhere">{lote.nome || lote.arquivo}</CardTitle>
        <CardDescription className="wrap-anywhere">{detalhes.join(" · ")}</CardDescription>
        <CardAction>
          <Button
            variant="outline"
            size="sm"
            disabled={ocupado}
            onClick={() => {
              if (confirm(`Desfazer a importação de ${lote.arquivo}? As linhas dela saem do extrator. O que já foi enviado às outras telas continua lá.`))
                onDesfazer();
            }}
          >
            <Undo2Icon data-icon="inline-start" />
            Desfazer
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Figuras itens={figurasDasContagens(lote.contagens)} />
        <div className="flex flex-wrap gap-2">
          <a download href={hrefCsv} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            <DownloadIcon data-icon="inline-start" />
            CSV
          </a>
          <EnviarLancamentos origem={lote.id} nome={lote.nome || lote.arquivo} bloqueado={ocupado} />
        </div>
      </CardContent>
    </Card>
  );
}
