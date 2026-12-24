import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { SelectMes } from "@/components/filtro-meses";
import { Button } from "@/components/ui/button";

export function NavegadorMes({
  meses,
  mes,
  onMesChange,
}: {
  meses: string[];
  mes: string;
  onMesChange: (mes: string) => void;
}) {
  const i = meses.indexOf(mes);
  return (
    <div role="group" aria-label="Mês" className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon"
        aria-label="Mês anterior"
        disabled={i <= 0}
        onClick={() => onMesChange(meses[i - 1])}
      >
        <ChevronLeftIcon />
      </Button>
      <SelectMes rotulo="Mês" meses={meses} valor={mes} onEscolher={onMesChange} />
      <Button
        variant="outline"
        size="icon"
        aria-label="Próximo mês"
        disabled={i >= meses.length - 1}
        onClick={() => onMesChange(meses[i + 1])}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  );
}
