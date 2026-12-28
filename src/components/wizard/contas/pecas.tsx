import { useId } from "react";

import { EscolhaLeve, type Opcao } from "@/components/extrator/escolha";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Toggle } from "@/components/ui/toggle";
import type { useAcao } from "@/components/wizard/use-acao";
import type { Conta, Transacao } from "@/lib/contas";

export function Painel({
  aberto,
  onFechar,
  titulo,
  descricao,
  children,
}: {
  aberto: boolean;
  onFechar: () => void;
  titulo: string;
  descricao: string;
  children: React.ReactNode;
}) {
  return (
    <Sheet open={aberto} onOpenChange={(a) => !a && onFechar()}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>{titulo}</SheetTitle>
          <SheetDescription>{descricao}</SheetDescription>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  );
}

/** Um campo de texto com rótulo e, se houver, uma explicação embaixo. */
export function Campo({
  rotulo,
  valor,
  onMudar,
  ajuda,
  ...props
}: {
  rotulo: string;
  valor: string;
  onMudar: (valor: string) => void;
  ajuda?: string;
} & Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "id">) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input
        id={id}
        autoComplete="off"
        aria-describedby={ajuda && `${id}-ajuda`}
        {...props}
        value={valor}
        onChange={(e) => onMudar(e.target.value)}
      />
      {ajuda && (
        <p id={`${id}-ajuda`} className="text-xs text-muted-foreground">
          {ajuda}
        </p>
      )}
    </div>
  );
}

export const CampoData = (props: Omit<React.ComponentProps<typeof Campo>, "type">) => (
  <Campo min="2000-01-01" max="2099-12-31" {...props} type="date" />
);
export const CampoDinheiro = (props: React.ComponentProps<typeof Campo>) => (
  <Campo inputMode="decimal" placeholder="0,00" {...props} />
);

export function CampoEscolha<V extends string>({
  rotulo,
  ...props
}: {
  rotulo: string;
  opcoes: Opcao<V>[];
  valor: V;
  onEscolher: (valor: V) => void;
  invalido?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="leading-none font-medium">{rotulo}</span>
      <EscolhaLeve rotulo={rotulo} {...props} />
    </div>
  );
}

/** A lista de contas; com uma só, não há o que escolher. */
export function CampoConta({
  rotulo = "Conta",
  contas,
  valor,
  onEscolher,
}: {
  rotulo?: string;
  contas: Pick<Conta, "id" | "nome">[];
  valor: string;
  onEscolher: (id: string) => void;
}) {
  if (contas.length < 2) return null;
  return (
    <CampoEscolha
      rotulo={rotulo}
      opcoes={contas.map((c) => ({ value: c.id, label: c.nome }))}
      valor={valor}
      onEscolher={onEscolher}
    />
  );
}

const TIPOS: Opcao<Transacao["tipo"]>[] = [
  { value: "saida", label: "Saída" },
  { value: "entrada", label: "Entrada" },
  { value: "transferencia", label: "Transferência entre contas" },
];

type Movimento = Pick<Transacao, "tipo" | "contaId" | "contaDestinoId" | "descricao">;

/** O que um lançamento e um agendamento têm em comum. */
export function CamposDoMovimento({
  dados: d,
  onMudar,
  contas,
  tipos = ["saida", "entrada", "transferencia"],
  nomeOpcional = false,
}: {
  dados: Movimento;
  onMudar: (mudanca: Partial<Movimento>) => void;
  contas: Conta[];
  /** Os que podem ser escolhidos; com um só, o campo não aparece. */
  tipos?: Transacao["tipo"][];
  nomeOpcional?: boolean;
}) {
  const transferencia = d.tipo === "transferencia";
  const opcoes = (lista: Conta[]) => lista.map((c) => ({ value: c.id, label: c.nome }));
  const outra = (id: string) => contas.find((c) => c.id !== id)?.id ?? null;

  const visiveis = TIPOS.filter((t) => tipos.includes(t.value) && (t.value !== "transferencia" || contas.length > 1));

  return (
    <>
      <Campo
        rotulo="Nome"
        required={!nomeOpcional}
        pattern=".*\S.*"
        maxLength={300}
        valor={d.descricao}
        onMudar={(descricao) => onMudar({ descricao })}
      />
      {visiveis.length > 1 && (
        <CampoEscolha
          rotulo="Tipo"
          opcoes={visiveis}
          valor={d.tipo}
          onEscolher={(tipo) => onMudar({ tipo, contaDestinoId: tipo === "transferencia" ? outra(d.contaId) : null })}
        />
      )}
      <CampoConta
        rotulo={transferencia ? "Da conta" : "Conta"}
        contas={contas}
        valor={d.contaId}
        onEscolher={(contaId) =>
          onMudar({ contaId, contaDestinoId: d.contaDestinoId === contaId ? outra(contaId) : d.contaDestinoId })
        }
      />
      {transferencia && (
        <CampoEscolha
          rotulo="Para a conta"
          opcoes={opcoes(contas.filter((c) => c.id !== d.contaId))}
          valor={d.contaDestinoId ?? ""}
          onEscolher={(contaDestinoId) => onMudar({ contaDestinoId })}
        />
      )}
    </>
  );
}

/** O erro, o botão de salvar e, na edição, o de excluir. */
export function Rodape({
  acao,
  salvar = "Salvar",
  onExcluir,
  avisoAoExcluir,
  excluir = "Excluir",
}: {
  acao: ReturnType<typeof useAcao>;
  salvar?: string;
  onExcluir?: () => void;
  avisoAoExcluir?: string;
  excluir?: string;
}) {
  return (
    <>
      {acao.erro && (
        <p role="alert" className="text-destructive">
          {acao.erro}
        </p>
      )}
      <Button type="submit" disabled={acao.pendente}>
        {salvar}
      </Button>
      {onExcluir && (
        <div className="flex flex-col gap-2 border-t pt-4">
          {avisoAoExcluir && <p className="text-muted-foreground">{avisoAoExcluir}</p>}
          <Button type="button" variant="destructive" disabled={acao.pendente} onClick={onExcluir}>
            {excluir}
          </Button>
        </div>
      )}
    </>
  );
}

/** Botões de liga e desliga, para escolher nenhum, um ou vários. */
export function Varios({
  rotulo,
  opcoes,
  escolhidos,
  onEscolher,
  fora: nomeDeFora = "Fora do plano",
}: {
  rotulo: string;
  opcoes: { id: string; nome: string }[];
  escolhidos: string[];
  onEscolher: (ids: string[]) => void;
  fora?: string;
}) {
  // Um item que saiu da lista continua à vista, para poder ser retirado.
  const fora = escolhidos.filter((id) => !opcoes.some((o) => o.id === id)).map((id) => ({ id, nome: nomeDeFora }));
  return (
    <div role="group" aria-label={rotulo} className="flex flex-col gap-1.5">
      <span className="leading-none font-medium">{rotulo}</span>
      <div className="flex flex-wrap gap-1.5">
        {[...opcoes, ...fora].map((o) => (
          <Toggle
            key={o.id}
            variant="outline"
            size="sm"
            pressed={escolhidos.includes(o.id)}
            onPressedChange={(marcado) =>
              onEscolher(marcado ? [...escolhidos, o.id] : escolhidos.filter((id) => id !== o.id))
            }
          >
            {o.nome}
          </Toggle>
        ))}
      </div>
    </div>
  );
}
