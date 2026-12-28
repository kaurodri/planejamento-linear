"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";

import { useDados, useMesCasa, useMesesDaCasa } from "@/components/dados-provider";
import { NavegadorMes } from "@/components/navegador-mes";
import { Button } from "@/components/ui/button";
import type { Fatura } from "@/lib/faturas";
import { FaturaCard } from "./fatura-card";
import { PainelFatura } from "./painel-fatura";

export function TelaFaturas() {
  const { faturas, contasDaLinha } = useDados();
  const meses = useMesesDaCasa();
  const [mes, setMes] = useMesCasa(meses);
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<Fatura | null>(null);
  const doMes = faturas.itens.filter((f) => f.mes === mes);

  function abrir(fatura: Fatura | null) {
    setEditando(fatura);
    setAberto(true);
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Faturas da casa</h1>
        <div className="flex flex-wrap items-center gap-4">
          <NavegadorMes meses={meses} mes={mes} onMesChange={setMes} />
          <Button onClick={() => abrir(null)}>
            <PlusIcon data-icon="inline-start" />
            Nova fatura
          </Button>
        </div>
      </header>

      {doMes.length === 0 && (
        <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          Nenhuma fatura neste mês. Crie uma e adicione os itens com quem paga cada um.
        </p>
      )}
      {doMes.map((f) => (
        <FaturaCard
          key={f.id}
          fatura={f}
          onFaturaChange={faturas.salvar}
          onEditar={() => abrir(f)}
          onExcluir={() => faturas.excluir(f.id)}
        />
      ))}

      <PainelFatura
        aberto={aberto}
        onAbertoChange={setAberto}
        fatura={editando}
        meses={meses}
        mesInicial={mes}
        contas={contasDaLinha.contas}
        onSalvar={(f) => {
          faturas.salvar(f);
          setMes(f.mes);
          setAberto(false);
        }}
      />
    </div>
  );
}
