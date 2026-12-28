"use client";

import { useMemo, useState } from "react";
import { PlusIcon } from "lucide-react";

import { useDados } from "@/components/dados-provider";
import { FiltroMeses, naFaixa } from "@/components/filtro-meses";
import { Button } from "@/components/ui/button";
import { estaConfirmado, montarLinha, saldosDeHoje, saldosNoDia } from "@/lib/caixa";
import { formatarCentavos, ultimoDia } from "@/lib/financas";
import { cn } from "@/lib/utils";
import { MesCard } from "./mes-card";
import { PainelDia } from "./painel-dia";

export function LinhaDoTempo() {
  const { lancamentos: avulsos, recorrentes, faturas, ajustarRecorrente, contasDaLinha, config, hoje } = useDados();
  const { periodo } = config;
  const [aberto, setAberto] = useState(false);
  const [versaoPainel, setVersaoPainel] = useState(0);
  const [faixa, setFaixa] = useState(periodo.exibir);
  const inicio = `${faixa.de}-01`;
  const fim = `${faixa.ate}-${ultimoDia(faixa.ate)}`;
  const [data, setData] = useState(inicio);

  const linha = useMemo(
    () =>
      montarLinha(
        { lancamentos: avulsos.itens, recorrentes: recorrentes.itens, faturas: faturas.itens, config: [config] },
        contasDaLinha,
        "Kauan",
      ),
    [contasDaLinha, avulsos.itens, recorrentes.itens, faturas.itens, config],
  );
  const { meses } = linha;
  const deHoje = useMemo(() => saldosDeHoje(linha, config, hoje), [linha, config, hoje]);
  const saldos = useMemo(() => saldosNoDia(linha, contasDaLinha.contas, data), [linha, contasDaLinha.contas, data]);

  function abrirDia(novaData: string) {
    setData(novaData);
    setAberto(true);
  }

  return (
    <div className="flex flex-1 flex-col gap-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-4 px-4 lg:px-6">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
          <h1 className="text-xl font-semibold tracking-tight">Linha do tempo</h1>
          {deHoje && (
            <dl className="flex flex-wrap gap-x-6 gap-y-1 tabular-nums">
              <SaldoDeHoje rotulo="Confirmado hoje" ajuda="Só o que já foi pago ou recebido" valor={deHoje.confirmado} />
              <SaldoDeHoje rotulo="Previsto hoje" ajuda="Inclui o que venceu e não foi marcado" valor={deHoje.previsto} />
            </dl>
          )}
        </div>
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
        movimentos={linha.caixa.filter((m) => m.data === data)}
        somadas={linha.somadas}
        saldos={saldos}
        emAberto={(m) => m.data <= hoje && !estaConfirmado(m, hoje, config.confirmarDesde)}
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
        onEditar={(lancamento, { valor, data: novaData, descricao, contaId }) => {
          const { origem } = lancamento;
          if (origem?.tipo === "recorrente")
            ajustarRecorrente(origem.id, origem.mes, { valor, data: novaData });
          else avulsos.salvar({ ...lancamento, valor, data: novaData, descricao, contaId });
        }}
        onRestaurar={({ origem }) => {
          if (origem?.tipo === "recorrente") ajustarRecorrente(origem.id, origem.mes, null);
        }}
        onExcluir={avulsos.excluir}
      />
    </div>
  );
}

function SaldoDeHoje({ rotulo, ajuda, valor }: { rotulo: string; ajuda: string; valor: number }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className={cn("font-medium", valor < 0 && "text-destructive")}>{formatarCentavos(valor)}</dd>
      <dd className="text-xs text-muted-foreground">{ajuda}</dd>
    </div>
  );
}
