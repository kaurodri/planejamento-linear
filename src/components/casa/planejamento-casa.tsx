"use client";

import { useDados, useMesCasa } from "@/components/dados-provider";
import { NavegadorMes } from "@/components/navegador-mes";
import { gastosDoMesAnterior, historicoDaCasa } from "@/lib/casa";
import { ocorrenciasDoMes } from "@/lib/recorrentes";
import { DetalheMes } from "./detalhe-mes";
import { HistoricoCasa } from "./historico-casa";

export function PlanejamentoCasa() {
  const { recorrentes, faturas, mesesCasa, hoje } = useDados();
  const meses = mesesCasa.itens;
  const ids = meses.map((m) => m.id);
  const [mesId, setMesId] = useMesCasa(ids);
  const mes = meses.find((m) => m.id === mesId) ?? meses[0];
  const daCasa = recorrentes.itens.filter((r) => r.perfil === "casa");
  const historico = historicoDaCasa(meses, daCasa, faturas.itens, hoje.slice(0, 7));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Planejamento da casa</h1>
        <NavegadorMes meses={ids} mes={mes.id} onMesChange={setMesId} />
      </header>
      <DetalheMes
        key={mes.id}
        mes={mes}
        recorrentes={ocorrenciasDoMes(daCasa, mes.id)}
        faturas={faturas.itens.filter((f) => f.mes === mes.id)}
        anterior={gastosDoMesAnterior(meses, daCasa, faturas.itens, mes.id)}
        onMesChange={mesesCasa.salvar}
      />
      {historico.length > 0 && <HistoricoCasa meses={historico} />}
    </div>
  );
}
