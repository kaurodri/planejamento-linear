"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatarData } from "@/lib/financas";

export type Faixa = { de: string; ate: string };

export const naFaixa = (mesId: string, { de, ate }: Faixa) =>
  mesId >= de && mesId <= ate;

export function FiltroMeses({
  meses,
  faixa,
  onFaixaChange,
}: {
  meses: string[];
  faixa: Faixa;
  onFaixaChange: (faixa: Faixa) => void;
}) {
  const { de, ate } = faixa;
  return (
    <div role="group" aria-label="Período" className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">De</span>
      <SelectMes
        rotulo="Mês inicial"
        meses={meses}
        valor={de}
        // Se a escolha cruzar a outra ponta, a faixa vira um único mês.
        onEscolher={(m) => onFaixaChange({ de: m, ate: m > ate ? m : ate })}
      />
      <span className="text-muted-foreground">até</span>
      <SelectMes
        rotulo="Mês final"
        meses={meses}
        valor={ate}
        onEscolher={(m) => onFaixaChange({ de: m < de ? m : de, ate: m })}
      />
    </div>
  );
}

export function SelectMes({
  rotulo,
  meses,
  valor,
  onEscolher,
  vazio,
  className = "w-32",
}: {
  rotulo: string;
  meses: string[];
  valor: string;
  onEscolher: (mes: string) => void;
  /** Rótulo da opção sem mês, que tem valor "". */
  vazio?: string;
  className?: string;
}) {
  const items = meses.map((value) => ({
    value,
    label: formatarData(`${value}-01`, { month: "short", year: "numeric" }),
  }));
  if (vazio) items.unshift({ value: "", label: vazio });
  return (
    <Select items={items} value={valor} onValueChange={(m) => m !== null && onEscolher(m)}>
      <SelectTrigger aria-label={rotulo} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value}>
            {i.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
