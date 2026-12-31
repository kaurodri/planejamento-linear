import { Input } from "@/components/ui/input";
import { emCentavos, formatarCentavos, lerValor } from "@/lib/financas";
import { cn } from "@/lib/utils";

const formatar = (valor: number | null) =>
  valor === null ? "" : formatarCentavos(emCentavos(valor));

/** Campo de dinheiro que confirma ao sair ou no Enter. Texto inválido volta ao valor anterior. */
export function CampoValor({
  rotulo,
  valor,
  onValorChange,
  className,
}: {
  rotulo: string;
  valor: number | null;
  onValorChange: (valor: number | null) => void;
  className?: string;
}) {
  return (
    <Input
      key={valor}
      aria-label={rotulo}
      inputMode="decimal"
      autoComplete="off"
      placeholder="0,00"
      defaultValue={formatar(valor)}
      // A borda de 1 px sai do recuo, para o número alinhar com os que não são editáveis.
      className={cn("h-7 pr-[calc(--spacing(2.5)-1px)] text-right tabular-nums", className)}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const texto = e.target.value.trim();
        const lido = lerValor(texto);
        const novo = lido !== null || texto === "" ? lido : valor;
        e.target.value = formatar(novo);
        if (novo !== valor) onValorChange(novo);
      }}
    />
  );
}
