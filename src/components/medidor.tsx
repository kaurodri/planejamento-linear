import { cn } from "@/lib/utils";

/** Barra de quanto do limite foi usado. Passa a vermelho quando estoura. */
export function Medidor({
  rotulo,
  valor,
  limite,
  meta,
}: {
  rotulo: string;
  valor: number;
  limite: number;
  /** Posição da marca de meta, na mesma unidade do limite. */
  meta?: number;
}) {
  const parte = (v: number) => (limite > 0 ? Math.min(100, (v / limite) * 100) : v > 0 ? 100 : 0);
  const estourou = meta === undefined && valor > limite;
  return (
    <div
      role="meter"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(parte(valor))}
      className="relative h-2"
    >
      <div className={cn("h-full overflow-hidden rounded-full", estourou ? "bg-negativo" : "bg-dado-trilho")}>
        <div
          className={cn("h-full rounded-full", estourou ? "bg-destructive" : "bg-dado")}
          style={{ width: `${parte(valor)}%` }}
        />
      </div>
      {meta !== undefined && (
        <span
          className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card"
          style={{ left: `${parte(meta)}%` }}
        />
      )}
    </div>
  );
}
