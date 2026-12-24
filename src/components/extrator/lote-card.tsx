import { Undo2Icon } from "lucide-react";

import { figurasDasContagens } from "@/components/extrator/importar-csv";
import { Figuras } from "@/components/figuras";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { NOME_TIPO_CSV, type LoteCsv } from "@/lib/extrator";

export function LoteCard({
  lote,
  ocupado,
  onDesfazer,
}: {
  lote: LoteCsv;
  ocupado: boolean;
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
              if (confirm(`Desfazer a importação de ${lote.arquivo}? As linhas dela saem do CSV consolidado. O que já foi enviado às outras telas continua lá.`))
                onDesfazer();
            }}
          >
            <Undo2Icon data-icon="inline-start" />
            Desfazer
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <Figuras itens={figurasDasContagens(lote.contagens)} />
      </CardContent>
    </Card>
  );
}
