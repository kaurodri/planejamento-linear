"use client";

import { useState } from "react";
import { ChevronDownIcon, SlidersHorizontalIcon } from "lucide-react";

import { useDados, useMesesDosPlanos, useMesPadrao } from "@/components/dados-provider";
import { EscolhaCategoria } from "@/components/escolha-categoria";
import { Figuras } from "@/components/figuras";
import { ListaGastos } from "@/components/lista-gastos";
import { Medidor } from "@/components/medidor";
import { NavegadorMes } from "@/components/navegador-mes";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { emCentavos, formatarCentavos, somarMeses, ultimoDia } from "@/lib/financas";
import { fimDoCiclo } from "@/lib/orcamentos";
import {
  calcularPilares,
  gastosDoMes,
  planoDoMes,
  recategorizar,
  somarValores,
  type Gasto,
} from "@/lib/pilares";
import { cn } from "@/lib/utils";
import { EditorPlano } from "./editor-plano";

export function TelaPilares() {
  const { planos, gastos, faturas } = useDados();
  const meses = useMesesDosPlanos();
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const padrao = useMesPadrao(meses);
  const mes = escolhido ?? padrao;
  const plano = planoDoMes(planos.itens, mes);
  const r = calcularPilares(
    plano,
    gastosDoMes(gastos.itens, faturas.itens, mes, "Kauan"),
  );
  const diferenca = Math.round(r.percentualTotal * 100) / 100 - 100;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Pilares</h1>
        <div className="flex flex-wrap items-center gap-4">
          <NavegadorMes meses={meses} mes={mes} onMesChange={setEscolhido} />
          <Button variant="outline" aria-expanded={editando} onClick={() => setEditando(!editando)}>
            <SlidersHorizontalIcon data-icon="inline-start" />
            {editando ? "Fechar plano" : "Editar plano"}
          </Button>
        </div>
      </header>

      <Figuras
        itens={[
          { rotulo: "Renda líquida", valor: formatarCentavos(emCentavos(plano.renda)) },
          { rotulo: "Despesas fixas", valor: formatarCentavos(r.fixas) },
          { rotulo: "Para dividir", valor: formatarCentavos(r.aDividir) },
          { rotulo: "Gasto", valor: formatarCentavos(r.gasto) },
          {
            rotulo: "Restou",
            valor: formatarCentavos(r.aDividir - r.gasto),
            negativo: r.gasto > r.aDividir,
          },
        ]}
      />

      {diferenca !== 0 && (
        <p className="rounded-lg bg-atencao px-3 py-2 text-sm text-atencao-foreground">
          Os pilares somam {r.percentualTotal.toLocaleString("pt-BR")}%.{" "}
          {diferenca > 0 ? "Passa" : "Falta distribuir"}{" "}
          {formatarCentavos(Math.round((r.aDividir * Math.abs(diferenca)) / 100))}
          {diferenca > 0 && " do que há para dividir"}.
        </p>
      )}

      {editando && (
        <EditorPlano plano={plano} onPlanoChange={(p) => planos.salvar({ ...p, id: mes })} />
      )}

      {r.pilares.map((p) => (
        <PilarCard key={`${mes}:${p.pilar.id}`} mes={mes} {...p} />
      ))}
      {r.semPilar.length > 0 && (
        <PilarCard
          key={`${mes}:sem`}
          mes={mes}
          pilar={{ id: "sem-pilar", nome: "Sem pilar", percentual: 0 }}
          itens={r.semPilar}
          planejado={0}
          gasto={somarValores(r.semPilar)}
          restou={-somarValores(r.semPilar)}
        />
      )}
    </div>
  );
}

function PilarCard({
  mes,
  pilar,
  itens,
  planejado,
  gasto,
  restou,
}: {
  mes: string;
} & ReturnType<typeof calcularPilares>["pilares"][number]) {
  const { gastos, orcamentos, faturas, hoje, setMesCasa } = useDados();
  const [aberto, setAberto] = useState(false);
  // O ciclo segue a fatura e pode começar no mês anterior.
  const min = `${somarMeses(mes, -2)}-01`;
  const max = `${mes}-${ultimoDia(mes)}`;

  return (
    <Card className="gap-0 py-0">
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => setAberto(!aberto)}
        className="flex cursor-pointer flex-col gap-3 p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span className="flex w-full items-center gap-2">
          <span className="text-base font-medium">{pilar.nome}</span>
          <span className="text-muted-foreground tabular-nums">
            {pilar.percentual.toLocaleString("pt-BR")}%
          </span>
          <ChevronDownIcon
            aria-hidden
            className={cn("ml-auto size-4 text-muted-foreground transition-transform", aberto && "rotate-180")}
          />
        </span>
        <span className="w-full">
          <Medidor rotulo={`Usado em ${pilar.nome}`} valor={gasto} limite={planejado} />
        </span>
        <span className="flex w-full flex-wrap justify-between gap-x-4 gap-y-1 tabular-nums">
          <span>
            <span className="text-muted-foreground">Planejado </span>
            {formatarCentavos(planejado)}
          </span>
          <span>
            <span className="text-muted-foreground">Gasto </span>
            {formatarCentavos(gasto)}
          </span>
          <span className={cn("font-medium", restou < 0 && "text-destructive")}>
            {restou < 0 ? "Passou " : "Restou "}
            {formatarCentavos(Math.abs(restou))}
          </span>
        </span>
      </button>
      {aberto && (
        <ListaGastos
          itens={itens}
          subs={pilar.subs}
          categoria={(id) => {
            const g = itens.find((x) => x.id === id);
            if (!g) return null;
            return (
              <EscolhaCategoria
                rotulo={`Categoria de ${g.descricao}`}
                className="w-44 shrink-0"
                mes={mes}
                valor={g.pilarId}
                subId={g.subId ?? null}
                // Sem pilar e sem orçamento, um gasto lançado à mão sumiria de todas as telas.
                obrigatoria={!g.fatura && !g.orcamentoId}
                onEscolher={(pilarId, subId) => {
                  const mudanca = recategorizar(g, faturas.itens, pilarId, subId);
                  if ("fatura" in mudanca) faturas.salvar(mudanca.fatura);
                  else gastos.salvar(mudanca.gasto);
                }}
              />
            );
          }}
          dataInicial={hoje >= min && hoje <= max ? hoje : `${mes}-01`}
          min={min}
          max={max}
          vinculo={{
            rotulo: "Descontar do orçamento",
            opcoes: (data) =>
              orcamentos.itens
                .filter((o) => data >= o.inicio && data <= fimDoCiclo(o.inicio))
                .map((o) => ({ value: o.id, label: o.nome })),
            atual: (id) => itens.find((g) => g.id === id)?.orcamentoId ?? null,
            nome: (id) => {
              const ligado = itens.find((g) => g.id === id)?.orcamentoId;
              return orcamentos.itens.find((o) => o.id === ligado)?.nome;
            },
          }}
          onSalvar={(id, { vinculo, ...valores }) => {
            const atual: Gasto | undefined = itens.find((g) => g.id === id);
            gastos.salvar({
              id: id ?? crypto.randomUUID(),
              mes,
              pilarId: atual?.pilarId ?? pilar.id,
              orcamentoId: vinculo,
              subId: atual?.subId,
              ...valores,
            });
          }}
          onExcluir={gastos.excluir}
          onVerFatura={() => setMesCasa(mes)}
        />
      )}
    </Card>
  );
}
