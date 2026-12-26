"use client";

import { useState, useTransition } from "react";
import { RefreshCwIcon } from "lucide-react";

import { useDados } from "@/components/dados-provider";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { AtualizacaoDaBase } from "@/lib/extrator";
import { atualizarBase } from "@/server/envio";

const contarItens = (n: number) => `${n} ${n === 1 ? "item" : "itens"}`;

/** Leva os nomes e as categorias desta tela ao que já foi enviado, depois de mostrar o que muda. */
export function AtualizarBase({ bloqueado }: { bloqueado: boolean }) {
  const { planos } = useDados();
  const [aberto, setAberto] = useState(false);
  const [previa, setPrevia] = useState<AtualizacaoDaBase | null>(null);
  const [feitos, setFeitos] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, comecar] = useTransition();
  const nomeDoPilar = (id: string) =>
    planos.itens.toReversed().flatMap((p) => p.pilares).find((p) => p.id === id)?.nome ?? "Pilar excluído";

  function pedir(aplicar: boolean) {
    setErro(null);
    comecar(async () => {
      try {
        const resposta = await atualizarBase(aplicar);
        if ("erro" in resposta) setErro(resposta.erro);
        else if (aplicar) setFeitos(resposta.itens);
        else setPrevia(resposta);
      } catch {
        setErro("Não foi possível falar com o servidor.");
      }
    });
  }

  return (
    <>
      <Button
        disabled={bloqueado}
        onClick={() => {
          setAberto(true);
          setPrevia(null);
          setFeitos(null);
          pedir(false);
        }}
      >
        <RefreshCwIcon data-icon="inline-start" />
        Atualizar base
      </Button>
      <Sheet open={aberto} onOpenChange={setAberto}>
        <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full">
          <SheetHeader className="border-b pr-12">
            <SheetTitle>Atualizar base</SheetTitle>
            <SheetDescription>
              Troca os nomes e as categorias antigos em Faturas e no Planejamento pelos desta tela. Itens
              sem identificador não mudam.
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-5 p-4 text-sm">
            {erro && (
              <p role="alert" className="text-destructive">
                {erro}
              </p>
            )}
            {!previa && !erro && <p role="status">Conferindo o que muda...</p>}
            {feitos !== null ? (
              <p role="status">Base atualizada: {contarItens(feitos)}.</p>
            ) : (
              previa &&
              (previa.itens === 0 ? (
                <p role="status">A base já está com os nomes e as categorias atuais.</p>
              ) : (
                <>
                  <Button disabled={ocupado} onClick={() => pedir(true)}>
                    {ocupado ? "Atualizando..." : `Atualizar ${contarItens(previa.itens)}`}
                  </Button>
                  {previa.nomes.length > 0 && (
                    <Mudancas
                      titulo="Nomes"
                      linhas={previa.nomes.map((n) => ({ de: n.de, para: n.para, vezes: n.vezes }))}
                    />
                  )}
                  {previa.categorias.length > 0 && (
                    <Mudancas
                      titulo="Categorias"
                      linhas={previa.categorias.map((c) => ({
                        de: c.nome,
                        para: nomeDoPilar(c.pilarId),
                        vezes: c.vezes,
                      }))}
                    />
                  )}
                </>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function Mudancas({
  titulo,
  linhas,
}: {
  titulo: string;
  linhas: { de: string; para: string; vezes: number }[];
}) {
  return (
    <section>
      <h3 className="font-medium">{titulo}</h3>
      <ul className="divide-y">
        {linhas.map((l) => (
          <li key={`${l.de}:${l.para}`} className="flex items-start justify-between gap-3 py-2">
            <span className="min-w-0 wrap-anywhere">
              <span className="block text-muted-foreground">{l.de}</span>
              {l.para}
            </span>
            <span className="shrink-0 text-muted-foreground tabular-nums">{contarItens(l.vezes)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
