import { ChevronDownIcon } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type Opcao<V extends string> = { value: V; label: string };

type Props<V extends string> = {
  rotulo: string;
  opcoes: Opcao<V>[];
  valor: V;
  onEscolher: (valor: V) => void;
  className?: string;
  invalido?: boolean;
};

type PropsLeve<V extends string> = Props<V> & { desativado?: boolean };

/** Lista de escolha com nome acessível. O valor vazio também é uma opção. */
export function Escolha<V extends string>({
  rotulo,
  opcoes,
  valor,
  onEscolher,
  className,
  invalido,
}: Props<V>) {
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

/** A mesma escolha com a lista do navegador, bem mais leve: para tabelas com centenas de linhas. */
export function EscolhaLeve<V extends string>({
  rotulo,
  opcoes,
  valor,
  onEscolher,
  className,
  invalido,
  desativado,
}: PropsLeve<V>) {
  return (
    <span className={cn("relative inline-block", className)}>
      <select
        aria-label={rotulo}
        aria-invalid={invalido || undefined}
        disabled={desativado}
        value={valor}
        onChange={(e) => onEscolher(e.target.value as V)}
        className="h-8 w-full appearance-none truncate rounded-lg border border-input bg-background pr-7 pl-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 disabled:opacity-50"
      >
        {opcoes.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </span>
  );
}
