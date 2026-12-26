import { cn } from "@/lib/utils";

export type Figura = { rotulo: string; valor: React.ReactNode; negativo?: boolean };

/** Números de resumo, lado a lado. */
export function Figuras({ itens, className }: { itens: Figura[]; className?: string }) {
  return (
    <dl className={cn("flex flex-wrap gap-x-8 gap-y-3 text-sm tabular-nums", className)}>
      {itens.map(({ rotulo, valor, negativo }) => (
        <div key={rotulo}>
          <dt className="text-muted-foreground">{rotulo}</dt>
          <dd className={cn("font-medium", negativo && "text-destructive")}>{valor}</dd>
        </div>
      ))}
    </dl>
  );
}
