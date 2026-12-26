import { Toggle } from "@/components/ui/toggle";
import { MORADORES } from "@/lib/perfis";

/** De quem é o gasto: uma ou mais pessoas, ou a casa inteira. */
export function EscolhaPessoas({
  pessoas,
  casa,
  onEscolher,
}: {
  pessoas: string[];
  casa: boolean;
  onEscolher: (pessoas: string[], casa: boolean) => void;
}) {
  const todos = !casa && pessoas.length === MORADORES.length;

  return (
    <div role="group" aria-label="De quem é o gasto" className="flex flex-wrap gap-1.5">
      {MORADORES.map((p) => {
        const marcada = !casa && pessoas.includes(p);
        return (
          <Opcao
            key={p}
            marcada={marcada}
            onClick={() =>
              onEscolher(
                casa ? [p] : MORADORES.filter((x) => (x === p ? !marcada : pessoas.includes(x))),
                false,
              )
            }
          >
            {p}
          </Opcao>
        );
      })}
      <Opcao marcada={todos} onClick={() => onEscolher(todos ? [] : MORADORES, false)}>
        Os três
      </Opcao>
      <Opcao marcada={casa} onClick={() => onEscolher(casa ? [] : MORADORES, !casa)}>
        Gasto da casa
      </Opcao>
    </div>
  );
}

function Opcao({
  marcada,
  onClick,
  children,
}: {
  marcada: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Toggle
      variant="outline"
      className="bg-background aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
      pressed={marcada}
      onPressedChange={onClick}
    >
      {children}
    </Toggle>
  );
}
