import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";

import { CampoNumero } from "@/components/campo-numero";
import { Button } from "@/components/ui/button";

/** Posição na lista, a partir de 1: dá para digitar o número ou usar as setas. */
export function Prioridade({
  nome,
  posicao,
  total,
  onMover,
}: {
  nome: string;
  posicao: number;
  total: number;
  onMover: (posicao: number) => void;
}) {
  return (
    <>
      <CampoNumero
        rotulo={`Prioridade de ${nome}`}
        className="w-9 shrink-0 px-1 text-center"
        valor={posicao}
        ajustar={(v) => Math.min(Math.max(Math.round(v), 1), total)}
        onValorChange={onMover}
      />
      <div className="flex shrink-0">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Subir ${nome}`}
          disabled={posicao === 1}
          onClick={() => onMover(posicao - 1)}
        >
          <ChevronUpIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Descer ${nome}`}
          disabled={posicao === total}
          onClick={() => onMover(posicao + 1)}
        >
          <ChevronDownIcon />
        </Button>
      </div>
    </>
  );
}
