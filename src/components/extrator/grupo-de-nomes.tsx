import { useState } from "react";
import { PencilIcon } from "lucide-react";

import { useDados } from "@/components/dados-provider";
import { EscolhaCategoria } from "@/components/escolha-categoria";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { contarLancamentos, juntarCategoria, separarCategoria, type GrupoDeNomes } from "@/lib/extrator";
import { formatarCentavos } from "@/lib/financas";

/** Um nome e as descrições do banco que caem nele. */
export function GrupoDeNomesItem({
  grupo: g,
  marcado,
  bloqueado,
  onMarcar,
  onRenomear,
  onSeparar,
  onCategorizar,
}: {
  grupo: GrupoDeNomes;
  marcado: boolean;
  bloqueado: boolean;
  onMarcar: (marcado: boolean) => void;
  onRenomear: (nome: string) => void;
  onSeparar: (descricao: string) => void;
  onCategorizar: (categoria: string | null) => void;
}) {
  /** Nulo com o formulário fechado. */
  const [nome, setNome] = useState<string | null>(null);
  const mes = useDados().hoje.slice(0, 7);
  const { pilarId, subId } = separarCategoria(g.categoria);

  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2">
      <Checkbox
        className="mt-1.5"
        aria-label={`Marcar ${g.nome}`}
        checked={marcado}
        disabled={bloqueado}
        onCheckedChange={onMarcar}
      />
      <div className="min-w-0 flex-1 basis-60">
        {nome !== null && (
          <form
            className="mb-2 flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              onRenomear(nome);
              setNome(null);
            }}
          >
            <Input
              autoFocus
              aria-label={`Nome novo para ${g.nome}`}
              className="max-w-xs"
              maxLength={80}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
            />
            <Button type="submit" size="sm" disabled={bloqueado || !nome.trim() || nome.trim() === g.nome}>
              Continuar
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setNome(null)}>
              Cancelar
            </Button>
          </form>
        )}
        <details>
          <summary className="cursor-pointer py-1">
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
      </div>
      <EscolhaCategoria
        rotulo={`Categoria de ${g.nome}`}
        className="ml-7 w-full sm:ml-0 sm:w-80"
        mes={mes}
        valor={pilarId}
        subId={subId}
        desativado={bloqueado}
        onEscolher={(pilar, sub) => onCategorizar(juntarCategoria(pilar, sub))}
      />
      <Button
        size="sm"
        variant="ghost"
        disabled={bloqueado}
        aria-label={`Renomear ${g.nome}`}
        onClick={() => setNome(nome === null ? g.nome : null)}
      >
        <PencilIcon data-icon="inline-start" />
        Renomear
      </Button>
    </li>
  );
}
