import { useEffect, useRef } from "react";

import { Figuras } from "@/components/figuras";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PreviaDeNomes, Repeticao } from "@/lib/extrator";
import { formatarCentavos, formatarData } from "@/lib/financas";

export function PreviaDaMudanca({
  titulo,
  previa,
  bloqueado,
  onAplicar,
  onCancelar,
}: {
  titulo: string;
  previa: PreviaDeNomes;
  bloqueado: boolean;
  onAplicar: () => void;
  onCancelar: () => void;
}) {
  const painel = useRef<HTMLDivElement>(null);
  // O botão que abriu a prévia pode estar longe dela.
  useEffect(() => {
    painel.current?.focus();
    painel.current?.scrollIntoView({ block: "nearest" });
  }, [previa]);

  return (
    <Card ref={painel} tabIndex={-1} role="region" aria-label="Prévia da mudança">
      <CardHeader>
        <CardTitle className="wrap-anywhere">{titulo}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <Figuras
          itens={[
            { rotulo: "Lançamentos que mudam", valor: previa.lancamentos },
            { rotulo: "Repetidos hoje", valor: previa.repeticoes_antes },
            { rotulo: "Repetidos depois", valor: previa.repeticoes_depois },
          ]}
        />
        {previa.novas.length > 0 && (
          <div>
            <p className="font-medium">Passam a contar como repetidos</p>
            <Repeticoes itens={previa.novas} />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button disabled={bloqueado} onClick={onAplicar}>
            Aplicar
          </Button>
          <Button variant="outline" disabled={bloqueado} onClick={onCancelar}>
            Cancelar
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function Repeticoes({ itens, total }: { itens: Repeticao[]; total?: number }) {
  return (
    <>
      <ul className="divide-y text-sm">
        {itens.map((r, i) => (
          <li key={i} className="py-2">
            <p className="tabular-nums">
              {formatarData(r.data, { dateStyle: "short" })}, {r.nome}, {formatarCentavos(r.valor_centavos)}
            </p>
            {r.origens.map((o, j) => (
              <p key={j} className="text-muted-foreground wrap-anywhere">
                {o}
              </p>
            ))}
          </li>
        ))}
      </ul>
      {total !== undefined && total > itens.length && itens.length >= 50 && (
        <p className="text-sm text-muted-foreground">Mostrando os {itens.length} primeiros.</p>
      )}
    </>
  );
}
