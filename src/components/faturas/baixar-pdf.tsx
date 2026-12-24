"use client";

import { useState } from "react";
import { DownloadIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Fatura } from "@/lib/faturas";

/** Baixa o PDF da fatura como está salva. */
export function BaixarPdf({ fatura }: { fatura: Fatura }) {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function baixar() {
    setGerando(true);
    setErro(null);
    try {
      const resposta = await fetch(`/api/faturas/${fatura.id}`);
      if (!resposta.ok) {
        setErro(((await resposta.json()) as { erro: string }).erro);
        return;
      }
      const url = URL.createObjectURL(await resposta.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `${fatura.nome.replace(/[\\/:*?"<>|]/g, "-")}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setErro("Não foi possível gerar o PDF.");
    } finally {
      setGerando(false);
    }
  }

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
        onClick={baixar}
      >
        <DownloadIcon data-icon="inline-start" />
        {gerando ? "Gerando..." : "PDF"}
      </Button>
    </>
  );
}
