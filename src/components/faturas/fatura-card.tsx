"use client";

import { useState } from "react";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";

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
import { partesDaFatura, totalDosItens, type Fatura, type ItemFatura } from "@/lib/faturas";
import { emCentavos, formatarCentavos, formatarData } from "@/lib/financas";
import { MORADORES } from "@/lib/perfis";
import { FormItem } from "./form-item";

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
  const partes = partesDaFatura(fatura);
  const { itens } = fatura;

  function salvarItem(item: ItemFatura) {
    onFaturaChange({
      ...fatura,
      itens: itens.some((i) => i.id === item.id)
        ? itens.map((i) => (i.id === item.id ? item : i))
        : [...itens, item],
    });
  }

  const resumo: [string, number][] = [
    ["Total", totalDosItens(itens)],
    ...MORADORES.map((p): [string, number] => [p, partes.get(p) ?? 0]),
    ["Gasto da casa", totalDosItens(itens.filter((i) => i.casa))],
  ];

  return (
    <Card className="pb-0">
      <CardHeader>
        <CardTitle>{fatura.nome}</CardTitle>
        <CardDescription>
          Vence em {formatarData(fatura.vencimento, { day: "numeric", month: "long", year: "numeric" })}
        </CardDescription>
        <CardAction>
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
          {resumo.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt className="text-muted-foreground">{rotulo}</dt>
              <dd className="font-medium">{formatarCentavos(valor)}</dd>
            </div>
          ))}
        </dl>

        <ul className="divide-y border-t">
          {itens.map((item) =>
            form === item.id ? (
              <li key={item.id}>
                <FormItem
                  item={item}
                  onSalvar={(novo) => {
                    salvarItem(novo);
                    setForm(null);
                  }}
                  onCancelar={() => setForm(null)}
                />
              </li>
            ) : (
              <li key={item.id} className="flex items-center gap-3 py-2 pr-2 pl-4">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                  {item.data && (
                    <span className="text-muted-foreground tabular-nums">
                      {formatarData(item.data, { dateStyle: "short" })}
                    </span>
                  )}
                  <span className="truncate">{item.descricao}</span>
                  <span className="flex flex-wrap gap-1">
                    {(item.casa ? ["Gasto da casa"] : item.pessoas).map((nome) => (
                      <Badge key={nome} variant={item.casa ? "outline" : "secondary"}>
                        {nome}
                      </Badge>
                    ))}
                  </span>
                </div>
                <span className="tabular-nums">{formatarCentavos(emCentavos(item.valor))}</span>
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
              <FormItem onSalvar={salvarItem} onCancelar={() => setForm(null)} />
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
