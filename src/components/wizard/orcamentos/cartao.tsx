import { useState } from "react";
import { ArrowLeftRightIcon, ChevronRightIcon, PencilIcon, Trash2Icon } from "lucide-react";

import { Figuras, type Figura } from "@/components/figuras";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ResumoDeEnvelope, Saude } from "@/lib/envelopes";
import { formatarCentavos, formatarData } from "@/lib/financas";
import { cn } from "@/lib/utils";
import { ListaTransacoes, type OpcaoDeOrcamento, type Transacao } from "./lista-transacoes";

const COR = {
  bom: { selo: "bg-positivo text-positivo-foreground", trilho: "bg-positivo", barra: "bg-positivo-foreground" },
  atencao: { selo: "bg-atencao text-atencao-foreground", trilho: "bg-atencao", barra: "bg-atencao-foreground" },
  ruim: { selo: "bg-negativo text-negativo-foreground", trilho: "bg-negativo", barra: "bg-destructive" },
  neutro: { selo: "bg-muted text-muted-foreground", trilho: "bg-muted", barra: "bg-muted-foreground" },
};
const SAUDE: Record<Saude, { nome: string; cor: keyof typeof COR }> = {
  "sem-limite": { nome: "Sem limite", cor: "neutro" },
  "limite-zero": { nome: "Limite zero", cor: "atencao" },
  "no-ritmo": { nome: "No ritmo", cor: "bom" },
  acelerado: { nome: "Acima do ritmo", cor: "atencao" },
  estourou: { nome: "Estourou", cor: "ruim" },
  atrasada: { nome: "Abaixo do ritmo", cor: "atencao" },
  concluida: { nome: "Meta atingida", cor: "bom" },
  "nao-atingida": { nome: "Meta não atingida", cor: "ruim" },
};
const REPETE = { semanal: "Semanal", mensal: "Mensal", anual: "Anual", unico: "Único" };

const comSinal = (centavos: number) => `${centavos > 0 ? "+" : ""}${formatarCentavos(centavos)}`;

export function CartaoDeOrcamento({
  resumo: r,
  transacoes,
  orcamentos,
  onEditar,
  onExcluir,
  onTransferir,
}: {
  resumo: ResumoDeEnvelope;
  transacoes: Transacao[];
  orcamentos: OpcaoDeOrcamento[];
  onEditar: () => void;
  onExcluir: () => void;
  /** Ausente quando não há o que transferir. */
  onTransferir?: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const { envelope: e, periodo } = r;
  const despesa = e.tipo === "despesa";
  const { nome: estado, cor } = SAUDE[r.saude];
  const encerrado = r.passou === 1 && r.saude === "no-ritmo";

  const figuras: Figura[] = [{ rotulo: despesa ? "Gasto" : "Salvo", valor: formatarCentavos(r.usado) }];
  if (!r.semLimite)
    figuras.push(
      { rotulo: despesa ? "Orçado" : "Meta", valor: formatarCentavos(r.orcado) },
      {
        rotulo: r.restou >= 0 ? (despesa ? "Restou" : "Falta") : despesa ? "Passou" : "A mais",
        valor: formatarCentavos(Math.abs(r.restou)),
        negativo: despesa && r.restou < 0,
      },
    );
  if (r.recebido !== 0) figuras.push({ rotulo: "Do período anterior", valor: comSinal(r.recebido) });
  if (r.transferido !== 0) figuras.push({ rotulo: "Transferências", valor: comSinal(r.transferido) });

  return (
    <Card className="gap-3 pb-0">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {e.nome}
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", COR[cor].selo)}>
            {encerrado ? "Dentro do limite" : estado}
          </span>
        </CardTitle>
        <CardDescription>
          {REPETE[e.recorrencia]}
          {!despesa && " · Meta"} · {formatarData(periodo.inicio, { day: "numeric", month: "short" })} a{" "}
          {formatarData(periodo.fim, { day: "numeric", month: "short", year: "numeric" })}
        </CardDescription>
        <CardAction>
          {onTransferir && (
            <Button variant="ghost" size="icon-sm" aria-label={`Transferir de ${e.nome}`} title="Transferir" onClick={onTransferir}>
              <ArrowLeftRightIcon />
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" aria-label={`Editar ${e.nome}`} title="Editar" onClick={onEditar}>
            <PencilIcon />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${e.nome}`} title="Excluir" onClick={onExcluir}>
            <Trash2Icon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!r.semLimite && <Barra resumo={r} cor={cor} />}
        <Figuras itens={figuras} />
      </CardContent>
      <div className="border-t">
        <button
          type="button"
          aria-expanded={aberto}
          onClick={() => setAberto(!aberto)}
          className="flex w-full items-center gap-2 px-4 py-2 text-left text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <ChevronRightIcon aria-hidden className={cn("size-4 transition-transform", aberto && "rotate-90")} />
          {transacoes.length} {transacoes.length === 1 ? "transação" : "transações"}
        </button>
        {aberto && <ListaTransacoes itens={transacoes} orcamentos={orcamentos} vazio="Nenhuma transação no período." />}
      </div>
    </Card>
  );
}

/** Quanto foi usado, com uma marca na parte do período que já passou. */
function Barra({ resumo: r, cor }: { resumo: ResumoDeEnvelope; cor: keyof typeof COR }) {
  const parte = r.orcado > 0 ? (r.usado / r.orcado) * 100 : r.usado > 0 ? 100 : 0;
  const largura = Math.min(100, Math.max(0, parte));
  return (
    <div className="flex items-center gap-3">
      <div
        role="meter"
        aria-label={`Progresso de ${r.envelope.nome}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(largura)}
        aria-valuetext={`${Math.round(parte)}%`}
        className="relative h-2 flex-1"
      >
        <div className={cn("h-full overflow-hidden rounded-full", COR[cor].trilho)}>
          <div className={cn("h-full rounded-full", COR[cor].barra)} style={{ width: `${largura}%` }} />
        </div>
        {r.passou > 0 && r.passou < 1 && (
          <span
            title="Quanto do período já passou"
            className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card"
            style={{ left: `${r.passou * 100}%` }}
          />
        )}
      </div>
      <span className="w-12 shrink-0 text-right text-sm tabular-nums">{Math.round(parte)}%</span>
    </div>
  );
}
