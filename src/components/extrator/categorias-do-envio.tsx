import { EscolhaCategoria } from "@/components/escolha-categoria";
import type { ItemDeEnvio } from "@/lib/extrator";
import { formatarCentavos, formatarData } from "@/lib/financas";

/** Categoria de cada item, reunidos por nome: a escolha do nome vale para todos os itens dele. */
export function CategoriasDoEnvio({
  itens,
  mes,
  pilares,
  onMudar,
}: {
  itens: ItemDeEnvio[];
  mes: string;
  /** Na mesma ordem de itens. */
  pilares: (string | null)[];
  onMudar: (pilares: (string | null)[]) => void;
}) {
  const grupos = new Map<string, number[]>();
  itens.forEach((item, i) => grupos.set(item.descricao, [...(grupos.get(item.descricao) ?? []), i]));

  const escolha = (rotulo: string, posicoes: number[]) => {
    const primeiro = pilares[posicoes[0]];
    return (
      <EscolhaCategoria
        rotulo={rotulo}
        className="w-36 shrink-0"
        mes={mes}
        valor={primeiro}
        varias={posicoes.some((i) => pilares[i] !== primeiro)}
        onEscolher={(novo) => onMudar(pilares.map((p, i) => (posicoes.includes(i) ? novo : p)))}
      />
    );
  };
  const detalhe = (i: number) =>
    `${formatarData(itens[i].data, { dateStyle: "short" })}, ${formatarCentavos(itens[i].valor_centavos)}`;

  return (
    <section aria-label="Categorias" className="flex flex-col gap-1.5">
      <h3 className="leading-none font-medium">Categorias nos Pilares do Kauan</h3>
      <p className="text-muted-foreground">
        Opcional. Só a parte do Kauan conta. Depois dá para mudar em Faturas.
      </p>
      <ul className="divide-y border-y">
        {[...grupos].map(([nome, posicoes]) => (
          <li key={nome} className="flex items-start gap-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="wrap-anywhere">{nome}</p>
              {itens[posicoes[0]].identificador !== nome && (
                <p className="text-muted-foreground wrap-anywhere">{itens[posicoes[0]].identificador}</p>
              )}
              {posicoes.length === 1 ? (
                <p className="text-muted-foreground tabular-nums">{detalhe(posicoes[0])}</p>
              ) : (
                <details>
                  <summary className="cursor-pointer text-muted-foreground tabular-nums">
                    {posicoes.length} itens,{" "}
                    {formatarCentavos(posicoes.reduce((s, i) => s + itens[i].valor_centavos, 0))}
                  </summary>
                  <ul className="mt-1 flex flex-col gap-1">
                    {posicoes.map((i) => (
                      <li key={i} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-muted-foreground tabular-nums">{detalhe(i)}</span>
                        {escolha(`Categoria de ${nome}, ${detalhe(i)}`, [i])}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
            {escolha(`Categoria de ${nome}`, posicoes)}
          </li>
        ))}
      </ul>
    </section>
  );
}
