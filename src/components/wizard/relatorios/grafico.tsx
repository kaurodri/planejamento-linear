"use client";

import { useState } from "react";

import { formatarCentavos } from "@/lib/financas";
import type { Grafico as Dados } from "@/lib/relatorios";
import { cn } from "@/lib/utils";

const CORES = ["bg-dado", "bg-dado-2"];
const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

export function Grafico({ dados }: { dados: Dados }) {
  return dados.tipo === "barras" ? <Barras dados={dados} /> : <NoTempo dados={dados} />;
}

/** Os maiores grupos, com o valor ao lado de cada barra. */
function Barras({ dados: { pontos } }: { dados: Dados }) {
  const maximo = Math.max(1, ...pontos.map((p) => p.valores[0]));
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {pontos.map((p) => (
        <li
          key={p.nome}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[12rem_minmax(0,1fr)_6rem]"
        >
          <span className="truncate" title={p.nome}>
            {p.nome}
          </span>
          <span className="text-right tabular-nums sm:order-last">{formatarCentavos(p.valores[0])}</span>
          <span aria-hidden className="col-span-2 h-3 sm:col-span-1">
            <span
              className="block h-full rounded-r-[4px] bg-dado"
              style={{ width: `${(Math.max(0, p.valores[0]) / maximo) * 100}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Marcas redondas (1, 2 ou 5 vezes uma potência de 10) que cobrem os valores e o zero. */
function escala(valores: number[]) {
  const [menor, maior] = [Math.min(0, ...valores), Math.max(0, ...valores)];
  const bruto = Math.max(maior - menor, 400) / 4;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 5, 10].map((n) => n * potencia).find((n) => n >= bruto)!;
  const primeira = Math.floor(menor / passo);
  const ultima = Math.max(Math.ceil(maior / passo), primeira + 1);
  return Array.from({ length: ultima - primeira + 1 }, (_, i) => (primeira + i) * passo);
}

/** Colunas ou linha. O ponto apontado, com o mouse ou as setas, é lido por extenso acima do gráfico. */
function NoTempo({ dados: { tipo, series, pontos } }: { dados: Dados }) {
  const [apontado, setApontado] = useState<number | null>(null);
  const marcas = escala(pontos.flatMap((p) => p.valores));
  const [menor, maior] = [marcas[0], marcas.at(-1)!];
  const altura = (v: number) => ((v - menor) / (maior - menor)) * 100;
  const meio = (i: number) => ((i + 0.5) / pontos.length) * 100;
  const atual = Math.min(apontado ?? pontos.length - 1, pontos.length - 1);
  const lido = pontos[atual];
  const pulo = Math.ceil(pontos.length / 6);

  function mover(e: React.KeyboardEvent) {
    const destino = { ArrowLeft: atual - 1, ArrowRight: atual + 1, Home: 0, End: pontos.length - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    setApontado(Math.max(0, Math.min(pontos.length - 1, destino)));
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p aria-live="polite" className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
        <span className="text-muted-foreground">{lido.nome}</span>
        {series.map((nome, s) => (
          <span key={nome} className="flex items-center gap-1.5">
            {/* Com duas séries, esta linha também é a legenda. */}
            {series.length > 1 && <span aria-hidden className={cn("size-2.5 rounded-xs", CORES[s])} />}
            <span className="font-medium">{formatarCentavos(lido.valores[s])}</span>
            <span className="text-muted-foreground">{nome}</span>
          </span>
        ))}
      </p>
      <div className="flex gap-2">
        <div aria-hidden className="relative h-48 w-12 shrink-0 text-xs text-muted-foreground tabular-nums">
          {marcas.map((m) => (
            <span key={m} className="absolute right-0 translate-y-1/2" style={{ bottom: `${altura(m)}%` }}>
              {compacto.format(m / 100)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div
            role="group"
            tabIndex={0}
            aria-label={`Gráfico de ${series.join(" e ")}. Use as setas para ler cada ponto.`}
            onKeyDown={mover}
            onMouseLeave={() => setApontado(null)}
            onBlur={() => setApontado(null)}
            className="relative h-48 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {marcas.map((m) => (
              <span
                key={m}
                className={cn("absolute inset-x-0 border-t", m === 0 && "border-muted-foreground/60")}
                style={{ bottom: `${altura(m)}%` }}
              />
            ))}
            {tipo === "linha" && (
              <>
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full overflow-visible">
                  <polyline
                    points={pontos.map((p, i) => `${meio(i)},${100 - altura(p.valores[0])}`).join(" ")}
                    fill="none"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    className="stroke-dado"
                  />
                </svg>
                <span
                  className="absolute size-3 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-card bg-dado"
                  style={{ left: `${meio(atual)}%`, bottom: `${altura(lido.valores[0])}%` }}
                />
              </>
            )}
            <div className="absolute inset-0 flex">
              {pontos.map((p, i) => (
                <div
                  key={p.nome}
                  onPointerEnter={() => setApontado(i)}
                  onPointerDown={() => setApontado(i)}
                  className={cn("relative h-full flex-1", apontado === i && "bg-foreground/5")}
                >
                  {tipo === "colunas" && (
                    <div
                      className="absolute inset-x-[10%] top-0 flex items-end justify-center gap-px sm:gap-0.5"
                      style={{ bottom: `${altura(0)}%` }}
                    >
                      {p.valores.map((v, s) => (
                        <span
                          key={series[s]}
                          className={cn("max-w-6 flex-1 rounded-t-[4px] max-sm:rounded-t-xs", CORES[s])}
                          style={{ height: `${(Math.max(0, v) / maior) * 100}%` }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div aria-hidden className="mt-1.5 flex h-4 text-xs text-muted-foreground">
            {pontos.map((p, i) => (
              <span key={p.nome} className="flex w-0 flex-1 justify-center whitespace-nowrap">
                {i % pulo === 0 && p.curto}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
