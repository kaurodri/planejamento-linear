import { ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react";

import { CampoNumero } from "@/components/campo-numero";
import { CampoValor } from "@/components/casa/campo-valor";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Plano, Subgaveta } from "@/lib/pilares";

export function EditorPlano({
  plano,
  onPlanoChange,
}: {
  plano: Plano;
  onPlanoChange: (plano: Plano) => void;
}) {
  const { fixas, pilares } = plano;
  const trocar = <T extends { id: string }>(lista: T[], id: string, mudanca: Partial<T>) =>
    lista.map((x) => (x.id === id ? { ...x, ...mudanca } : x));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Plano</CardTitle>
        <CardDescription>
          A mudança vale deste mês em diante. Os meses anteriores continuam como estavam.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-2">
        <section className="flex flex-col gap-2">
          <h3 className="font-medium">Renda e despesas fixas</h3>
          <div className="flex items-center gap-2">
            <span className="flex-1">Renda líquida</span>
            <CampoValor
              rotulo="Renda líquida"
              className="w-28"
              valor={plano.renda}
              onValorChange={(v) => onPlanoChange({ ...plano, renda: v ?? 0 })}
            />
            <span className="size-7" />
          </div>
          {fixas.map((f) => (
            <Linha
              key={f.id}
              nome={f.descricao}
              onNome={(descricao) => onPlanoChange({ ...plano, fixas: trocar(fixas, f.id, { descricao }) })}
              onExcluir={() => onPlanoChange({ ...plano, fixas: fixas.filter((x) => x.id !== f.id) })}
            >
              <CampoValor
                rotulo={`Valor de ${f.descricao}`}
                className="w-28"
                valor={f.valor || null}
                onValorChange={(v) => onPlanoChange({ ...plano, fixas: trocar(fixas, f.id, { valor: v ?? 0 }) })}
              />
            </Linha>
          ))}
          <Button
            variant="ghost"
            className="self-start"
            onClick={() =>
              onPlanoChange({
                ...plano,
                fixas: [...fixas, { id: crypto.randomUUID(), descricao: "Nova despesa", valor: 0 }],
              })
            }
          >
            <PlusIcon data-icon="inline-start" />
            Despesa fixa
          </Button>
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="font-medium">Pilares (%)</h3>
          {pilares.map((p) => {
            const subs = p.subs ?? [];
            const mudarSubs = (novas: Subgaveta[]) =>
              onPlanoChange({ ...plano, pilares: trocar(pilares, p.id, { subs: novas }) });
            return (
              <div key={p.id} className="flex flex-col gap-2">
            <Linha
              nome={p.nome}
              onNome={(nome) => onPlanoChange({ ...plano, pilares: trocar(pilares, p.id, { nome }) })}
              onExcluir={() => onPlanoChange({ ...plano, pilares: pilares.filter((x) => x.id !== p.id) })}
            >
              <CampoNumero
                rotulo={`Percentual de ${p.nome}`}
                className="w-16"
                valor={p.percentual}
                onValorChange={(percentual) =>
                  onPlanoChange({ ...plano, pilares: trocar(pilares, p.id, { percentual }) })
                }
              />
            </Linha>
                <div className="flex flex-col gap-2 pl-6">
                  {subs.map((s, i) => (
                    <Linha
                      key={s.id}
                      nome={s.nome}
                      onNome={(nome) => mudarSubs(trocar(subs, s.id, { nome }))}
                      onExcluir={() => mudarSubs(subs.filter((x) => x.id !== s.id))}
                    >
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Subir ${s.nome}`}
                        disabled={i === 0}
                        onClick={() => mudarSubs(subs.toSpliced(i - 1, 2, s, subs[i - 1]))}
                      >
                        <ArrowUpIcon />
                      </Button>
                    </Linha>
                  ))}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="self-start text-muted-foreground"
                    aria-label={`Nova subgaveta em ${p.nome}`}
                    onClick={() => mudarSubs([...subs, { id: crypto.randomUUID(), nome: "Nova subgaveta" }])}
                  >
                    <PlusIcon data-icon="inline-start" />
                    Subgaveta
                  </Button>
                </div>
              </div>
            );
          })}
          <Button
            variant="ghost"
            className="self-start"
            onClick={() =>
              onPlanoChange({
                ...plano,
                pilares: [...pilares, { id: crypto.randomUUID(), nome: "Novo pilar", percentual: 0 }],
              })
            }
          >
            <PlusIcon data-icon="inline-start" />
            Pilar
          </Button>
        </section>
      </CardContent>
    </Card>
  );
}

function Linha({
  nome,
  onNome,
  onExcluir,
  children,
}: {
  nome: string;
  onNome: (nome: string) => void;
  onExcluir: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <Input
        key={nome}
        aria-label={`Nome de ${nome}`}
        autoComplete="off"
        className="h-7 flex-1"
        defaultValue={nome}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const novo = e.target.value.trim();
          if (!novo) e.target.value = nome;
          else if (novo !== nome) onNome(novo);
        }}
      />
      {children}
      <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${nome}`} onClick={onExcluir}>
        <Trash2Icon />
      </Button>
    </div>
  );
}
