import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type Opcao<V extends string> = { value: V; label: string };

/** Lista de escolha com nome acessível. O valor vazio também é uma opção. */
export function Escolha<V extends string>({
  rotulo,
  opcoes,
  valor,
  onEscolher,
  className,
  invalido,
}: {
  rotulo: string;
  opcoes: Opcao<V>[];
  valor: V;
  onEscolher: (valor: V) => void;
  className?: string;
  invalido?: boolean;
}) {
  return (
    <Select items={opcoes} value={valor} onValueChange={(v) => v !== null && onEscolher(v)}>
      <SelectTrigger
        aria-label={rotulo}
        aria-invalid={invalido || undefined}
        className={cn("bg-background", className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opcoes.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
