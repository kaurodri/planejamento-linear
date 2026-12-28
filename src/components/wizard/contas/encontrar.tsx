import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type { Agendamento } from "@/lib/agendamentos";
import type { Sugestao } from "@/lib/encontrar-contas";
import { formatarCentavos, formatarData } from "@/lib/financas";
import { buscarContas } from "@/server/acoes-contas";
import { descreverRepeticao } from "./formularios";

/** Procura ao abrir. O histórico inteiro só é lido aqui, a pedido. */
export function Encontrar({ onAgendar }: { onAgendar: (sugestao: Omit<Agendamento, "id">) => void }) {
  const [resposta, setResposta] = useState<Sugestao[] | "erro" | null>(null);
  useEffect(() => {
    let fechou = false;
    buscarContas().then(
      (achadas) => !fechou && setResposta(achadas),
      () => !fechou && setResposta("erro"),
    );
    return () => {
      fechou = true;
    };
  }, []);

  if (resposta === null)
    return (
      <p role="status" className="p-4 text-muted-foreground">
        Procurando…
      </p>
    );
  if (resposta === "erro")
    return (
      <p role="alert" className="p-4 text-destructive">
        Não foi possível procurar. Feche e tente de novo.
      </p>
    );
  if (resposta.length === 0)
    return (
      <p role="status" className="p-4 text-muted-foreground">
        Nada encontrado. Uma conta aparece aqui depois de 3 pagamentos com o mesmo nome, valor parecido e intervalo
        regular.
      </p>
    );
  return (
    <ul className="divide-y">
      {resposta.map(({ agendamento: a, vezes, ultimo, confianca }) => (
        <li
          key={`${a.tipo}:${a.contaId}:${a.descricao}:${a.valorCentavos}`}
          className="flex items-center gap-3 px-4 py-3 tabular-nums"
        >
          <span className="min-w-0 flex-1 wrap-break-word">
            {a.descricao}
            <span className="block text-xs text-muted-foreground">
              {descreverRepeticao(a)} · {vezes} vezes, a última em{" "}
              {formatarData(ultimo, { day: "2-digit", month: "2-digit", year: "numeric" })}
            </span>
            <span className="block text-xs text-muted-foreground">
              Confiança {confianca === "alta" ? "alta" : "média"}
            </span>
          </span>
          <span>
            {a.tipo === "entrada" ? "+" : "-"}
            {formatarCentavos(a.valorCentavos!)}
          </span>
          <Button variant="outline" size="sm" aria-label={`Agendar ${a.descricao}`} onClick={() => onAgendar(a)}>
            Agendar
          </Button>
        </li>
      ))}
    </ul>
  );
}
