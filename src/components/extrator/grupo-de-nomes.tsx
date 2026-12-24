import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { contarLancamentos, type GrupoDeNomes } from "@/lib/extrator";
import { formatarCentavos } from "@/lib/financas";

/** Um nome e as descrições do banco que caem nele. */
export function GrupoDeNomesItem({
  grupo: g,
  marcado,
  bloqueado,
  onMarcar,
  onSeparar,
}: {
  grupo: GrupoDeNomes;
  marcado: boolean;
  bloqueado: boolean;
  onMarcar: (marcado: boolean) => void;
  onSeparar: (descricao: string) => void;
}) {
  return (
    <li className="flex items-start gap-3 py-2">
      <Checkbox
        className="mt-0.5"
        aria-label={`Marcar ${g.nome}`}
        checked={marcado}
        disabled={bloqueado}
        onCheckedChange={onMarcar}
      />
      <details className="min-w-0 flex-1">
        <summary className="cursor-pointer">
          <span className="font-medium wrap-anywhere">{g.nome}</span>{" "}
          <span className="text-muted-foreground tabular-nums">
            {contarLancamentos(g.lancamentos)}, {formatarCentavos(g.total_centavos)}
          </span>
        </summary>
        <ul className="mt-1 flex flex-col gap-1">
          {g.descricoes.map((d) => (
            <li key={d.texto} className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 text-muted-foreground wrap-anywhere">
                {d.texto} ({d.vezes})
              </span>
              {g.descricoes.length > 1 && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={bloqueado}
                  aria-label={`Separar ${d.texto}`}
                  onClick={() => onSeparar(d.texto)}
                >
                  Separar
                </Button>
              )}
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}
