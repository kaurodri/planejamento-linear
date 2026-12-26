"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRightIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";

import { FormGasto, type ValoresGasto, type Vinculo } from "@/components/form-gasto";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { emCentavos, formatarCentavos, formatarData } from "@/lib/financas";

type Item = { id: string; descricao: string; valor: number; data: string | null; fatura?: string };

/** Lista de gastos com adicionar, editar e excluir na própria linha. */
export function ListaGastos({
  itens,
  dataInicial,
  min,
  max,
  vinculo,
  onSalvar,
  onExcluir,
  onVerFatura,
}: {
  itens: Item[];
  dataInicial: string;
  min: string;
  max: string;
  vinculo: Vinculo;
  /** Id nulo para um gasto novo. */
  onSalvar: (id: string | null, valores: ValoresGasto) => void;
  onExcluir: (id: string) => void;
  /** Os gastos que vêm de uma fatura só mudam na tela Faturas. */
  onVerFatura?: () => void;
}) {
  /** Id em edição, "novo" ou nulo com o formulário fechado. */
  const [form, setForm] = useState<string | null>(null);
  const datas = { dataInicial, min, max, vinculo, onFechar: () => setForm(null) };
  const ordenados = [...itens].sort((a, b) => (a.data ?? "").localeCompare(b.data ?? ""));

  return (
    <ul className="divide-y border-t">
      {ordenados.map((g) => (
        <li key={g.id}>
          {form === g.id ? (
            <FormGasto {...datas} gasto={g} onSalvar={(v) => onSalvar(g.id, v)} />
          ) : (
            <div className="flex items-center gap-3 py-1.5 pr-2 pl-4">
              <span className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">
                {g.data && formatarData(g.data, { day: "2-digit", month: "2-digit" })}
              </span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                <span className="truncate" title={g.descricao}>
                  {g.descricao}
                </span>
                {g.fatura && <Badge variant="secondary">Fatura {g.fatura}</Badge>}
                {vinculo.nome(g.id) && <Badge variant="outline">{vinculo.nome(g.id)}</Badge>}
              </span>
              <span className="tabular-nums">{formatarCentavos(emCentavos(g.valor))}</span>
              {g.fatura ? (
                <div className="flex w-14 justify-end">
                  <Link
                    href="/casa/faturas"
                    aria-label={`Ver ${g.descricao} em Faturas`}
                    className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                    onClick={onVerFatura}
                  >
                    <ArrowUpRightIcon />
                  </Link>
                </div>
              ) : (
                <div className="flex">
                  <Button variant="ghost" size="icon-sm" aria-label={`Editar ${g.descricao}`} onClick={() => setForm(g.id)}>
                    <PencilIcon />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${g.descricao}`} onClick={() => onExcluir(g.id)}>
                    <Trash2Icon />
                  </Button>
                </div>
              )}
            </div>
          )}
        </li>
      ))}
      <li>
        {form === "novo" ? (
          <FormGasto {...datas} onSalvar={(v) => onSalvar(null, v)} />
        ) : (
          <Button variant="ghost" className="m-2" onClick={() => setForm("novo")}>
            <PlusIcon data-icon="inline-start" />
            Adicionar gasto
          </Button>
        )}
      </li>
    </ul>
  );
}
