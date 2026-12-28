"use client";

import { useMemo, useState } from "react";
import { PlusIcon } from "lucide-react";

import { useDados } from "@/components/dados-provider";
import { FiltroMeses, naFaixa } from "@/components/filtro-meses";
import { Button } from "@/components/ui/button";
import {
  calcularMeses,
  ultimoDia,
} from "@/lib/financas";
import { lancamentosDeOutrasTelas } from "@/lib/linha-do-tempo";
import { MesCard } from "./mes-card";
import { PainelDia } from "./painel-dia";

export function LinhaDoTempo() {
  const { lancamentos: avulsos, recorrentes, faturas, ajustarRecorrente, doWizard, config, hoje } = useDados();
  const { periodo } = config;
  const [aberto, setAberto] = useState(false);
  const [versaoPainel, setVersaoPainel] = useState(0);
  const [faixa, setFaixa] = useState(periodo.exibir);
  const inicio = `${faixa.de}-01`;
  const fim = `${faixa.ate}-${ultimoDia(faixa.ate)}`;
  const [data, setData] = useState(inicio);

  const lancamentos = useMemo(
    () => [
      ...avulsos.itens,
      ...lancamentosDeOutrasTelas("Kauan", recorrentes.itens, faturas.itens, periodo),
      ...doWizard,
    ],
    [doWizard, avulsos.itens, recorrentes.itens, faturas.itens, periodo],
  );
  const meses = useMemo(
    () => calcularMeses(lancamentos, periodo),
    [lancamentos, periodo],
  );

  function abrirDia(novaData: string) {
    setData(novaData);
    setAberto(true);
  }

  return (
    <div className="flex flex-1 flex-col gap-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-4 px-4 lg:px-6">
        <h1 className="text-xl font-semibold tracking-tight">Linha do tempo</h1>
        <div className="flex flex-wrap items-center gap-4">
          <FiltroMeses
            meses={meses.map((m) => m.id)}
            faixa={faixa}
            onFaixaChange={setFaixa}
          />
          <Button
            onClick={() =>
              abrirDia(hoje >= inicio && hoje <= fim ? hoje : inicio)
            }
          >
            <PlusIcon data-icon="inline-start" />
            Novo lançamento
          </Button>
        </div>
      </header>

      <div
        tabIndex={0}
        role="region"
        aria-label="Meses"
        className="flex snap-x scroll-px-4 items-start gap-4 overflow-x-auto px-4 pt-1 pb-4 lg:scroll-px-6 lg:px-6"
      >
        {meses.filter((m) => naFaixa(m.id, faixa)).map((mes) => (
          <MesCard key={mes.id} mes={mes} hoje={hoje} onAbrirDia={abrirDia} />
        ))}
      </div>

      <PainelDia
        key={versaoPainel}
        aberto={aberto}
        onAbertoChange={setAberto}
        data={data}
        min={inicio}
        max={fim}
        onDataChange={setData}
        lancamentos={lancamentos.filter((l) => l.data === data)}
        saldo={meses.flatMap((m) => m.dias).find((d) => d.data === data)?.saldo ?? 0}
        onAdicionar={(novo) => avulsos.salvar({ ...novo, id: crypto.randomUUID() })}
        // Ao sair da tela, remonta o painel já fechado: a animação de saída não terminaria
        // com a tela oculta e o painel continuaria bloqueando a tela de destino.
        onNavegar={() => {
          setAberto(false);
          setVersaoPainel((v) => v + 1);
        }}
        minEdicao={`${periodo.inicio}-01`}
        maxEdicao={`${periodo.fim}-${ultimoDia(periodo.fim)}`}
        onEditar={(lancamento, { valor, data: novaData, descricao }) => {
          const { origem } = lancamento;
          if (origem?.tipo === "recorrente")
            ajustarRecorrente(origem.id, origem.mes, { valor, data: novaData });
          else avulsos.salvar({ ...lancamento, valor, data: novaData, descricao });
        }}
        onRestaurar={({ origem }) => {
          if (origem?.tipo === "recorrente") ajustarRecorrente(origem.id, origem.mes, null);
        }}
        onExcluir={avulsos.excluir}
      />
    </div>
  );
}
