"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";

import { useDados } from "@/components/dados-provider";
import { Button } from "@/components/ui/button";
import { proximoCiclo, type Orcamento } from "@/lib/orcamentos";
import { OrcamentoCard } from "./orcamento-card";
import { PainelOrcamento } from "./painel-orcamento";

export function TelaOrcamentos() {
  const { orcamentos, gastos, hoje } = useDados();
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<Orcamento | null>(null);
  const recentes = [...orcamentos.itens].sort((a, b) => b.inicio.localeCompare(a.inicio));

  function abrir(orcamento: Orcamento | null) {
    setEditando(orcamento);
    setAberto(true);
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Orçamentos</h1>
        <Button onClick={() => abrir(null)}>
          <PlusIcon data-icon="inline-start" />
          Novo orçamento
        </Button>
      </header>

      {recentes.length === 0 && (
        <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          Nenhum orçamento. Crie um com o limite que você quer respeitar.
        </p>
      )}
      {recentes.map((o) => (
        <OrcamentoCard
          key={o.id}
          orcamento={o}
          hoje={hoje}
          gastos={gastos.itens.filter((g) => g.orcamentoId === o.id)}
          onEditar={() => abrir(o)}
          onExcluir={() => orcamentos.excluir(o.id)}
          onRepetir={() =>
            orcamentos.salvar({
              ...o,
              id: crypto.randomUUID(),
              inicio: proximoCiclo(o.inicio, hoje),
            })
          }
        />
      ))}

      <PainelOrcamento
        aberto={aberto}
        onAbertoChange={setAberto}
        orcamento={editando}
        gastos={gastos.itens.filter((g) => g.orcamentoId === editando?.id)}
        hoje={hoje}
        onSalvar={(o) => {
          orcamentos.salvar(o);
          setAberto(false);
        }}
      />
    </div>
  );
}
