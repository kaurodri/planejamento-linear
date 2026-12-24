"use client";

import { useState } from "react";

import { formatarCentavos, formatarData } from "@/lib/financas";
import { cn } from "@/lib/utils";

export type BarraMes = { mes: string; valor: number; quantidade: number };

const nomeMes = (mes: string) =>
  formatarData(`${mes}-01`, { month: "long", year: "numeric" });

/** Quanto já está comprometido em cada mês. Clicar numa barra abre o mês. */
export function GraficoParcelas({
  barras,
  mes,
  onMesChange,
}: {
  barras: BarraMes[];
  mes: string;
  onMesChange: (mes: string) => void;
}) {
  const [apontado, setApontado] = useState<string | null>(null);
  const maximo = Math.max(1, ...barras.map((b) => b.valor));
  const lida = barras.find((b) => b.mes === (apontado ?? mes)) ?? barras[0];

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm tabular-nums">
        <span className="text-muted-foreground">{nomeMes(lida.mes)}: </span>
        <span className="font-medium">{formatarCentavos(lida.valor)}</span>
        <span className="text-muted-foreground">
          {" "}
          em {lida.quantidade} {lida.quantidade === 1 ? "parcela" : "parcelas"}
        </span>
      </p>
      <div className="flex h-36 border-b" onMouseLeave={() => setApontado(null)}>
        {barras.map((b) => (
          <button
            key={b.mes}
            type="button"
            aria-label={`${nomeMes(b.mes)}: ${formatarCentavos(b.valor)}`}
            aria-current={b.mes === mes ? "true" : undefined}
            onClick={() => onMesChange(b.mes)}
            onMouseEnter={() => setApontado(b.mes)}
            onFocus={() => setApontado(b.mes)}
            onBlur={() => setApontado(null)}
            className="group flex h-full flex-1 cursor-pointer items-end justify-center rounded-t outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className="w-full max-w-6 rounded-t bg-dado max-sm:mx-0.5"
              style={{ height: `${(b.valor / maximo) * 100}%` }}
            />
          </button>
        ))}
      </div>
      <div aria-hidden className="-mt-2 flex text-xs text-muted-foreground">
        {barras.map((b) => (
          <span
            key={b.mes}
            className={cn("flex-1 text-center", b.mes === mes && "font-semibold text-foreground")}
          >
            {formatarData(`${b.mes}-01`, { month: "short" }).slice(0, 3)}
          </span>
        ))}
      </div>
    </div>
  );
}
