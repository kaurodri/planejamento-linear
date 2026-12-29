"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChartPieIcon, XIcon } from "lucide-react";

import { useDados } from "@/components/dados-provider";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { categoriasDaFatura, partesDaFatura, totalDosItens, type Fatura, type ItemFatura } from "@/lib/faturas";
import { formatarCentavos } from "@/lib/financas";
import { MORADORES } from "@/lib/perfis";
import { nomeDoPilar, planoDoMes, porSubgaveta } from "@/lib/pilares";
import { cn } from "@/lib/utils";

/** Botão que abre a tabela com a parte de cada pessoa em cada categoria da fatura. */
export function GastosPorCategoria({ fatura }: { fatura: Fatura }) {
  const planos = useDados().planos.itens;
  const { pilares } = planoDoMes(planos, fatura.mes);
  const linha = (id: string, nome: string, itens: ItemFatura[], sub = false) => ({
    id,
    nome,
    sub,
    partes: partesDaFatura({ itens }),
    total: totalDosItens(itens),
  });
  const ordem = pilares.map((p) => p.id);
  const linhas = categoriasDaFatura(fatura, ordem).flatMap(({ pilarId, itens }) => {
    const total = linha(pilarId ?? "", pilarId ? nomeDoPilar(planos, pilarId) : "Sem categoria", itens);
    const grupos = porSubgaveta(pilares.find((p) => p.id === pilarId)?.subs ?? [], itens);
    // Sem nada em subgaveta, a linha do pilar já diz tudo.
    if (!grupos.some((g) => g.sub && g.itens.length > 0)) return [total];
    return [
      total,
      ...grupos
        .filter((g) => g.itens.length > 0)
        .map((g) => linha(`${pilarId}/${g.sub?.id ?? ""}`, g.sub?.nome ?? "Sem subgaveta", g.itens, true)),
    ];
  });
  const totais = partesDaFatura(fatura);

  return (
    <Dialog.Root>
      <Dialog.Trigger
        render={
          <Button
            variant="ghost"
            size="sm"
            disabled={fatura.itens.length === 0}
            aria-label={`Categorias da fatura ${fatura.nome}`}
          />
        }
      >
        <ChartPieIcon data-icon="inline-start" />
        Categorias
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/10 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl -translate-1/2 flex-col rounded-xl border bg-popover text-sm text-popover-foreground shadow-lg transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0">
          <header className="p-4 pr-12">
            <Dialog.Title className="text-base font-medium wrap-anywhere">
              Gastos por categoria: {fatura.nome}
            </Dialog.Title>
            <Dialog.Description className="text-muted-foreground">
              A parte de cada pessoa nesta fatura, em reais. Os gastos da casa entram divididos entre todos.
            </Dialog.Description>
          </header>
          <div className="overflow-y-auto border-t px-2 pb-2 tabular-nums">
            <Table className="max-sm:text-xs">
              <TableHeader>
                <TableRow>
                  <TableHead>Categoria</TableHead>
                  {[...MORADORES, "Total"].map((nome) => (
                    <TableHead key={nome} className="text-right">
                      {nome}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {linhas.map((l) => (
                  <TableRow key={l.id}>
                    <TableHead
                      scope="row"
                      className={cn("h-auto py-2 font-normal whitespace-normal", l.sub && "pl-6 text-muted-foreground")}
                    >
                      {l.nome}
                    </TableHead>
                    {MORADORES.map((p) => (
                      <Valor key={p} centavos={l.partes.get(p) ?? 0} />
                    ))}
                    <Valor centavos={l.total} />
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableHead scope="row">Total</TableHead>
                  {MORADORES.map((p) => (
                    <Valor key={p} centavos={totais.get(p) ?? 0} />
                  ))}
                  <Valor centavos={totalDosItens(fatura.itens)} />
                </TableRow>
              </TableFooter>
            </Table>
          </div>
          <Dialog.Close render={<Button variant="ghost" size="icon-sm" className="absolute top-3 right-3" />}>
            <XIcon />
            <span className="sr-only">Fechar</span>
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Valor({ centavos }: { centavos: number }) {
  return (
    <TableCell className={centavos === 0 ? "text-right text-muted-foreground" : "text-right"}>
      {formatarCentavos(centavos)}
    </TableCell>
  );
}
