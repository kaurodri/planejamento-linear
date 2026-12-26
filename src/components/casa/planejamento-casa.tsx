"use client";

import { useDados, useMesCasa } from "@/components/dados-provider";
import { NavegadorMes } from "@/components/navegador-mes";
import { ocorrenciasDoMes } from "@/lib/recorrentes";
import { DetalheMes } from "./detalhe-mes";

export function PlanejamentoCasa() {
  const { recorrentes, faturas, mesesCasa } = useDados();
  const meses = mesesCasa.itens;
  const ids = meses.map((m) => m.id);
  const [mesId, setMesId] = useMesCasa(ids);
  const mes = meses.find((m) => m.id === mesId) ?? meses[0];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Planejamento da casa</h1>
        <NavegadorMes meses={ids} mes={mes.id} onMesChange={setMesId} />
      </header>
      <DetalheMes
        key={mes.id}
        mes={mes}
        recorrentes={ocorrenciasDoMes(
          recorrentes.itens.filter((r) => r.perfil === "casa"),
          mes.id,
        )}
        faturas={faturas.itens.filter((f) => f.mes === mes.id)}
        onMesChange={mesesCasa.salvar}
      />
    </div>
  );
}
