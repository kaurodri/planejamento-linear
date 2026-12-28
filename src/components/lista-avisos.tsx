import Link from "next/link";
import { ChevronRightIcon, CircleAlertIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";

import type { Aviso } from "@/lib/central";
import { cn } from "@/lib/utils";

const NIVEL = {
  critico: { Icone: CircleAlertIcon, nome: "Crítico", cor: "text-destructive" },
  atencao: { Icone: TriangleAlertIcon, nome: "Atenção", cor: "text-atencao-foreground" },
  info: { Icone: InfoIcon, nome: "Informação", cor: "text-muted-foreground" },
};

export function ListaAvisos({ avisos, vazio }: { avisos: Aviso[]; vazio: string }) {
  if (avisos.length === 0) return <p className="px-4 pb-4 text-muted-foreground">{vazio}</p>;
  return (
    <ul className="divide-y border-t">
      {avisos.map((a, i) => (
        <ItemAviso key={`${i}:${a.texto}`} aviso={a} />
      ))}
    </ul>
  );
}

function ItemAviso({ aviso }: { aviso: Aviso }) {
  const { Icone, nome, cor } = NIVEL[aviso.nivel];
  return (
    <li>
      <Link
        href={aviso.href}
        className="flex items-start gap-3 px-4 py-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <Icone aria-label={nome} className={cn("mt-0.5 size-4 shrink-0", cor)} />
        <span className="min-w-0 flex-1">{aviso.texto}</span>
        <ChevronRightIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}
