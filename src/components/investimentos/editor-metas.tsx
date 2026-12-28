import { CampoNumero } from "@/components/campo-numero";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Instituicao } from "@/lib/investimentos";
import { cn } from "@/lib/utils";

const somar = (partes: { meta: number }[]) => Math.round(partes.reduce((s, p) => s + p.meta, 0) * 100) / 100;

/** As metas da carteira: a parte de cada corretora e, dentro dela, a de cada classe. */
export function EditorMetas({
  instituicoes,
  onSalvar,
}: {
  instituicoes: Instituicao[];
  onSalvar: (instituicao: Instituicao) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Planejamento das metas</CardTitle>
        <CardDescription>
          O aporte é dividido pelo que falta para cada meta. Os nomes, as classes e novas corretoras ficam em
          Investimentos, no perfil Wizard.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-2">
        <section className="flex flex-col gap-2">
          <h2 className="font-medium">Corretoras (% da carteira)</h2>
          {instituicoes.map((inst) => (
            <Meta
              key={inst.id}
              nome={inst.nome}
              rotulo={`Meta de ${inst.nome}`}
              valor={inst.meta}
              onMudar={(meta) => onSalvar({ ...inst, meta })}
            />
          ))}
          <Total soma={somar(instituicoes)} />
        </section>
        {instituicoes.map((inst) => (
          <section key={inst.id} className="flex flex-col gap-2">
            <h2 className="font-medium wrap-anywhere">{inst.nome} (% da corretora)</h2>
            {inst.classes.map((classe) => (
              <Meta
                key={classe.nome}
                nome={classe.nome}
                rotulo={`Meta de ${classe.nome}, ${inst.nome}`}
                valor={classe.meta}
                onMudar={(meta) =>
                  onSalvar({ ...inst, classes: inst.classes.map((c) => (c === classe ? { ...c, meta } : c)) })
                }
              />
            ))}
            <Total soma={somar(inst.classes)} />
          </section>
        ))}
      </CardContent>
    </Card>
  );
}

function Meta({
  nome,
  rotulo,
  valor,
  onMudar,
}: {
  nome: string;
  rotulo: string;
  valor: number;
  onMudar: (meta: number) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="min-w-0 flex-1 wrap-anywhere">{nome}</span>
      <CampoNumero rotulo={rotulo} className="w-16" valor={valor} onValorChange={onMudar} />
    </div>
  );
}

function Total({ soma }: { soma: number }) {
  return (
    <p
      aria-live="polite"
      className={cn("border-t pt-2 text-sm tabular-nums", soma === 100 ? "text-muted-foreground" : "text-atencao-foreground")}
    >
      Soma: {soma.toLocaleString("pt-BR")}%{soma !== 100 && ". O certo é 100%."}
    </p>
  );
}
