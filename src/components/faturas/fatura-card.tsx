"use client";

import { useState } from "react";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";

import { EscolhaCategoria } from "@/components/escolha-categoria";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { resumoDaFatura, type Fatura, type ItemFatura } from "@/lib/faturas";
import { emCentavos, formatarCentavos, formatarData } from "@/lib/financas";
import { cn } from "@/lib/utils";
import { BaixarPdf } from "./baixar-pdf";
import { FormItem } from "./form-item";
import { GastosPorCategoria } from "./gastos-por-categoria";

/** Data, nome, identificador, quem paga e categoria. */
const COLUNAS =
  "md:grid md:grid-cols-[5.25rem_minmax(0,1fr)_minmax(0,1fr)_7rem_9rem] md:items-center md:gap-x-3";

export function FaturaCard({
  fatura,
  onFaturaChange,
  onEditar,
  onExcluir,
}: {
  fatura: Fatura;
  onFaturaChange: (fatura: Fatura) => void;
  onEditar: () => void;
  onExcluir: () => void;
}) {
  /** Id do item em edição, "novo" ou nulo com o formulário fechado. */
  const [form, setForm] = useState<string | null>(fatura.itens.length === 0 ? "novo" : null);
  const { itens } = fatura;

  function salvarItem(item: ItemFatura) {
    onFaturaChange({
      ...fatura,
      itens: itens.some((i) => i.id === item.id)
        ? itens.map((i) => (i.id === item.id ? item : i))
        : [...itens, item],
    });
  }

  return (
    <Card className="pb-0">
      <CardHeader>
        <CardTitle>{fatura.nome}</CardTitle>
        <CardDescription>
          Vence em {formatarData(fatura.vencimento, { day: "numeric", month: "long", year: "numeric" })}
        </CardDescription>
        <CardAction className="flex">
          <GastosPorCategoria fatura={fatura} />
          <BaixarPdf fatura={fatura} />
          <Button variant="ghost" size="icon-sm" aria-label={`Editar fatura ${fatura.nome}`} onClick={onEditar}>
            <PencilIcon />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Excluir fatura ${fatura.nome}`} onClick={onExcluir}>
            <Trash2Icon />
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="px-0">
        <dl className="flex flex-wrap gap-x-8 gap-y-3 px-4 pb-4 tabular-nums">
          {resumoDaFatura(fatura).map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt className="text-muted-foreground">{rotulo}</dt>
              <dd className="font-medium">{formatarCentavos(valor)}</dd>
            </div>
          ))}
        </dl>

        {itens.length > 0 && (
          <div aria-hidden className="hidden border-t py-2 pr-2 pl-4 text-xs text-muted-foreground md:flex md:gap-3">
            <div className={cn(COLUNAS, "flex-1")}>
              <span>Data</span>
              <span>Nome</span>
              <span>Identificador</span>
              <span>Quem paga</span>
              <span>Categoria</span>
            </div>
            <span className="w-16 text-right">Valor</span>
            <span className="w-14" />
          </div>
        )}
        <ul className="divide-y border-t">
          {itens.map((item) =>
            form === item.id ? (
              <li key={item.id}>
                <FormItem
                  item={item}
                  mes={fatura.mes}
                  onSalvar={(novo) => {
                    salvarItem(novo);
                    setForm(null);
                  }}
                  onCancelar={() => setForm(null)}
                />
              </li>
            ) : (
              <li key={item.id} className="flex items-center gap-3 py-2 pr-2 pl-4">
                <div className={cn("flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1", COLUNAS)}>
                  <span className="text-muted-foreground tabular-nums max-md:empty:hidden">
                    {item.data && formatarData(item.data, { dateStyle: "short" })}
                  </span>
                  <span className="truncate" title={item.descricao}>
                    {item.descricao}
                  </span>
                  <span className="truncate text-muted-foreground max-md:empty:hidden" title={item.identificador}>
                    {item.identificador}
                  </span>
                  <span className="flex flex-wrap gap-1">
                    {(item.casa ? ["Gasto da casa"] : item.pessoas).map((nome) => (
                      <Badge key={nome} variant={item.casa ? "outline" : "secondary"}>
                        {nome}
                      </Badge>
                    ))}
                  </span>
                  <EscolhaCategoria
                    rotulo={`Categoria de ${item.descricao}`}
                    className="w-40 md:w-full"
                    mes={fatura.mes}
                    valor={item.pilarId ?? null}
                    subId={item.subId ?? null}
                    onEscolher={(pilarId, subId) => salvarItem({ ...item, pilarId: pilarId ?? undefined, subId })}
                  />
                </div>
                <span className="min-w-16 text-right tabular-nums">{formatarCentavos(emCentavos(item.valor))}</span>
                <div className="flex">
                  <Button variant="ghost" size="icon-sm" aria-label={`Editar ${item.descricao}`} onClick={() => setForm(item.id)}>
                    <PencilIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Excluir ${item.descricao}`}
                    onClick={() => onFaturaChange({ ...fatura, itens: itens.filter((i) => i.id !== item.id) })}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              </li>
            ),
          )}
          <li>
            {form === "novo" ? (
              // Continua aberto depois de salvar, para lançar vários itens em sequência.
              <FormItem mes={fatura.mes} onSalvar={salvarItem} onCancelar={() => setForm(null)} />
            ) : (
              <Button variant="ghost" className="m-2" onClick={() => setForm("novo")}>
                <PlusIcon data-icon="inline-start" />
                Adicionar item
              </Button>
            )}
          </li>
        </ul>
      </CardContent>
    </Card>
  );
}
