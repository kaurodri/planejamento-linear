import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Nome editável no lugar: confirma ao sair ou no Enter, e Esc desiste. Vazio volta ao anterior. */
export function CampoNome({
  rotulo,
  valor,
  onValorChange,
  className,
}: {
  rotulo: string;
  valor: string;
  /** Devolver false recusa a mudança, e o campo volta ao nome anterior. */
  onValorChange: (valor: string) => boolean | void;
  className?: string;
}) {
  return (
    <Input
      key={valor}
      aria-label={rotulo}
      title={valor}
      autoComplete="off"
      maxLength={300}
      defaultValue={valor}
      className={cn("h-7 border-transparent px-2 hover:border-input", className)}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.currentTarget.value = valor;
        if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const novo = e.target.value.trim();
        if (!novo || novo === valor || onValorChange(novo) === false) e.target.value = valor;
      }}
    />
  );
}
