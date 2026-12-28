import { useId } from "react";

import { EscolhaLeve, type Opcao } from "@/components/extrator/escolha";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Toggle } from "@/components/ui/toggle";
import type { useAcao } from "@/components/wizard/use-acao";
import { CONTA_PRINCIPAL, type Conta, type Transacao } from "@/lib/contas";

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
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="leading-none font-medium">{rotulo}</span>
      <EscolhaLeve rotulo={rotulo} {...props} />
    </div>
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
  semPrincipal = false,
}: {
  dados: Movimento;
  onMudar: (mudanca: Partial<Movimento>) => void;
  contas: Conta[];
  /** Entradas e saídas da conta principal são lançadas em outra tela. */
  semPrincipal?: boolean;
}) {
  const transferencia = d.tipo === "transferencia";
  const opcoes = (lista: Conta[]) => lista.map((c) => ({ value: c.id, label: c.nome }));
  const deOrigem = (tipo: Transacao["tipo"]) =>
    contas.filter((c) => !semPrincipal || tipo === "transferencia" || c.id !== CONTA_PRINCIPAL);
  const outra = (id: string) => contas.find((c) => c.id !== id)?.id ?? null;

  function mudarTipo(tipo: Transacao["tipo"]) {
    const origens = deOrigem(tipo);
    const contaId = origens.some((c) => c.id === d.contaId) ? d.contaId : (origens[0]?.id ?? d.contaId);
    onMudar({ tipo, contaId, contaDestinoId: tipo === "transferencia" ? outra(contaId) : null });
  }

  return (
    <>
      <Campo
        rotulo="Nome"
        required
        pattern=".*\S.*"
        maxLength={300}
        valor={d.descricao}
        onMudar={(descricao) => onMudar({ descricao })}
      />
      <CampoEscolha
        rotulo="Tipo"
        opcoes={contas.length > 1 ? TIPOS : TIPOS.filter((t) => t.value !== "transferencia")}
        valor={d.tipo}
        onEscolher={mudarTipo}
      />
      <CampoEscolha
        rotulo={transferencia ? "Da conta" : "Conta"}
        opcoes={opcoes(deOrigem(d.tipo))}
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
}: {
  acao: ReturnType<typeof useAcao>;
  salvar?: string;
  onExcluir?: () => void;
  avisoAoExcluir?: string;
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
            Excluir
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
