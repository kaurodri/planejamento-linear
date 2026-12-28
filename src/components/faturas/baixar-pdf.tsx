"use client";

import { DownloadIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useBaixar } from "@/components/use-baixar";
import type { Fatura } from "@/lib/faturas";

/** Baixa o PDF da fatura como está salva. */
export function BaixarPdf({ fatura }: { fatura: Fatura }) {
  const { baixar, gerando, erro } = useBaixar();
  return (
    <>
      {erro && (
        <p role="alert" className="mr-2 self-center text-sm text-destructive">
          {erro}
        </p>
      )}
      <Button
        variant="ghost"
        size="sm"
        disabled={gerando}
        aria-label={`Baixar PDF da fatura ${fatura.nome}`}
        onClick={() => baixar(`/api/faturas/${fatura.id}`, `${fatura.nome}.pdf`)}
      >
        <DownloadIcon data-icon="inline-start" />
        {gerando ? "Gerando..." : "PDF"}
      </Button>
    </>
  );
}
