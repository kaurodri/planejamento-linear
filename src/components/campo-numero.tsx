import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const formato = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4, useGrouping: false });

/** Campo de número que confirma ao sair ou no Enter. Texto inválido volta ao valor anterior. */
export function CampoNumero({
  rotulo,
  valor,
  onValorChange,
  ajustar = (v) => v,
  className,
}: {
  rotulo: string;
  valor: number;
  onValorChange: (valor: number) => void;
  /** Corrige o número digitado antes de confirmar, por exemplo para caber em um limite. */
  ajustar?: (valor: number) => number;
  className?: string;
}) {
  return (
    <Input
      key={valor}
      aria-label={rotulo}
      inputMode="decimal"
      autoComplete="off"
      defaultValue={formato.format(valor)}
      className={cn("h-7 text-right tabular-nums", className)}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const texto = e.target.value.trim().replace(",", ".");
        const novo = /^\d+(\.\d+)?$/.test(texto) ? ajustar(Number(texto)) : valor;
        e.target.value = formato.format(novo);
        if (novo !== valor) onValorChange(novo);
      }}
    />
  );
}
