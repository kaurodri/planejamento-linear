import { Settings2Icon } from "lucide-react";

import { CampoNome } from "@/components/campo-nome";
import { Prioridade } from "@/components/compras/prioridade";
import { useDados } from "@/components/dados-provider";
import { EscolhaLeve } from "@/components/extrator/escolha";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ordenarCompras } from "@/lib/compras";

/** Botão que abre o painel para renomear e ordenar as seções e trocar os itens de seção. */
export function PainelSecoes({
  secoes,
  onRenomear,
}: {
  secoes: string[];
  /** Devolve false se a pessoa desistir de juntar duas seções. */
  onRenomear: (de: string, para: string) => boolean;
}) {
  const { compras, moverSecaoDeCompras, trocarSecaoDaCompra } = useDados();
  const opcoes = secoes.map((s) => ({ value: s, label: s }));

  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" disabled={secoes.length === 0} />}>
        <Settings2Icon data-icon="inline-start" />
        Editar seções
      </SheetTrigger>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>Editar seções</SheetTitle>
          <SheetDescription>
            As mudanças são salvas na hora. Abra os itens de uma seção para levá-los a
            outra. Uma seção sem itens deixa de aparecer.
          </SheetDescription>
        </SheetHeader>
        <ol className="divide-y">
          {secoes.map((s, i) => {
            const itens = ordenarCompras(compras.itens.filter((c) => c.grupo === s));
            return (
              <li key={s} className="flex flex-col gap-2 p-4">
                <div className="flex items-center gap-1">
                  <Prioridade
                    nome={`seção ${s}`}
                    posicao={i + 1}
                    total={secoes.length}
                    onMover={(posicao) => moverSecaoDeCompras(s, posicao)}
                  />
                  <CampoNome
                    rotulo={`Nome da seção ${s}`}
                    className="flex-1 border-input font-medium"
                    valor={s}
                    onValorChange={(novo) => onRenomear(s, novo)}
                  />
                </div>
                <details className="pl-1">
                  <summary className="w-fit cursor-pointer text-muted-foreground">
                    {itens.length === 1 ? "1 item" : `${itens.length} itens`}
                  </summary>
                  <ul className="flex flex-col gap-1 pt-2">
                    {itens.map((c) => (
                      <li key={c.id} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate" title={c.nome}>
                          {c.nome}
                        </span>
                        <EscolhaLeve
                          rotulo={`Seção de ${c.nome}`}
                          className="w-36 shrink-0"
                          opcoes={opcoes}
                          valor={s}
                          desativado={secoes.length === 1}
                          onEscolher={(para) => trocarSecaoDaCompra(c.id, para)}
                        />
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            );
          })}
        </ol>
      </SheetContent>
    </Sheet>
  );
}
