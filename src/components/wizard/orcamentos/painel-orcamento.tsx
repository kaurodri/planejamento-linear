import { useState } from "react";

import { Escolha, type Opcao } from "@/components/extrator/escolha";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Toggle } from "@/components/ui/toggle";
import type { Envelope, ResumoDeEnvelope } from "@/lib/envelopes";
import { formatarCentavos, formatarData, lerCentavos } from "@/lib/financas";
import { salvarOrcamento } from "@/server/acoes-orcamentos";
import type { VisaoDosOrcamentos } from "@/server/orcamentos";
import { separarPorVirgula } from "./lista-transacoes";
import { useAcao } from "@/components/wizard/use-acao";

type Props = {
  /** Nulo para criar um novo. */
  resumo: ResumoDeEnvelope | null;
  opcoes: VisaoDosOrcamentos["opcoes"];
  inicioPadrao: string;
  onFechar: () => void;
};

const TIPOS: Opcao<Envelope["tipo"]>[] = [
  { value: "despesa", label: "Despesa: limitar gastos" },
  { value: "receita", label: "Receita: juntar dinheiro" },
];
const REPETICOES: Opcao<Envelope["recorrencia"]>[] = [
  { value: "mensal", label: "Todo mês" },
  { value: "semanal", label: "Toda semana" },
  { value: "anual", label: "Todo ano" },
  { value: "unico", label: "Uma vez" },
];
const PRIORIDADES: Opcao<Envelope["prioridade"]>[] = [
  { value: "alta", label: "Alta" },
  { value: "normal", label: "Normal" },
  { value: "baixa", label: "Baixa" },
];

export function PainelOrcamento({ aberto, ...form }: Props & { aberto: boolean }) {
  return (
    <Sheet open={aberto} onOpenChange={(a) => !a && form.onFechar()}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>{form.resumo ? "Editar orçamento" : "Novo orçamento"}</SheetTitle>
          <SheetDescription>As transações que atendem aos filtros entram sozinhas.</SheetDescription>
        </SheetHeader>
        <Formulario {...form} />
      </SheetContent>
    </Sheet>
  );
}

function Formulario({ resumo, opcoes, inicioPadrao, onFechar }: Props) {
  const { executar, pendente, erro, setErro } = useAcao();
  const e = resumo?.envelope;
  const [dados, setDados] = useState<Omit<Envelope, "id">>(
    e ?? {
      nome: "",
      tipo: "despesa",
      grupo: "",
      recorrencia: "mensal",
      inicio: inicioPadrao,
      fim: null,
      rollover: false,
      modoZero: "aviso",
      prioridade: "normal",
      categorias: [],
      contas: [],
      tags: [],
      nomes: [],
    },
  );
  const [limite, setLimite] = useState(resumo ? formatarCentavos(resumo.limite) : "");
  const [tags, setTags] = useState(dados.tags.join(", "));
  const [nomes, setNomes] = useState(dados.nomes.join(", "));
  const mudar = (mudanca: Partial<typeof dados>) => setDados({ ...dados, ...mudanca });
  const despesa = dados.tipo === "despesa";
  const lido = lerCentavos(limite);

  function salvar(evento: React.FormEvent) {
    evento.preventDefault();
    if (lido === null) return setErro("Informe um valor, como 1.234,56. Zero também vale.");
    executar(
      () =>
        salvarOrcamento(
          { ...dados, tags: separarPorVirgula(tags), nomes: separarPorVirgula(nomes) },
          lido,
          e?.id ?? null,
        ),
      onFechar,
    );
  }

  return (
    <form className="flex flex-col gap-5 p-4" onSubmit={salvar}>
      <Campo id="nome" rotulo="Nome">
        <Input
          id="orc-nome"
          required
          pattern=".*\S.*"
          maxLength={300}
          autoComplete="off"
          placeholder="Ex.: Uber"
          value={dados.nome}
          onChange={(x) => mudar({ nome: x.target.value })}
        />
      </Campo>
      {!e && (
        <div className="flex flex-col gap-1.5">
          <span className="leading-none font-medium">Tipo</span>
          <Escolha rotulo="Tipo" opcoes={TIPOS} valor={dados.tipo} onEscolher={(tipo) => mudar({ tipo, categorias: [], contas: [] })} className="w-full" />
        </div>
      )}
      <Campo id="limite" rotulo={despesa ? "Limite (R$)" : "Meta (R$)"}>
        <Input
          id="orc-limite"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={limite}
          onChange={(x) => setLimite(x.target.value)}
        />
        {e && (
          <p className="text-xs text-muted-foreground">
            O valor novo vale do período de hoje em diante. Os anteriores não mudam.
          </p>
        )}
      </Campo>
      {lido === 0 && (
        <Marcar
          marcado={dados.modoZero === "sem-limite"}
          onMarcar={(m) => mudar({ modoZero: m ? "sem-limite" : "aviso" })}
        >
          Zero significa sem limite. Desmarcado, o orçamento avisa.
        </Marcar>
      )}

      {e ? (
        <p className="text-muted-foreground">
          {REPETICOES.find((r) => r.value === e.recorrencia)?.label}, desde{" "}
          {formatarData(e.inicio, { day: "numeric", month: "long", year: "numeric" })}.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="leading-none font-medium">Repete</span>
            <Escolha
              rotulo="Repete"
              opcoes={REPETICOES}
              valor={dados.recorrencia}
              onEscolher={(recorrencia) => mudar({ recorrencia })}
              className="w-full"
            />
          </div>
          <Campo id="inicio" rotulo="Primeiro dia">
            <Input
              id="orc-inicio"
              type="date"
              required
              min="2020-01-01"
              max="2099-12-31"
              value={dados.inicio}
              onChange={(x) => mudar({ inicio: x.target.value })}
            />
          </Campo>
        </div>
      )}
      <Campo id="fim" rotulo={dados.recorrencia === "unico" ? "Último dia" : "Último dia (opcional)"}>
        <Input
          id="orc-fim"
          type="date"
          required={dados.recorrencia === "unico"}
          min={dados.inicio}
          max="2099-12-31"
          value={dados.fim ?? ""}
          onChange={(x) => mudar({ fim: x.target.value || null })}
        />
      </Campo>
      {dados.recorrencia !== "unico" && (
        <Marcar marcado={dados.rollover} onMarcar={(rollover) => mudar({ rollover })}>
          {despesa
            ? "Passar para o período seguinte o que sobrar ou faltar."
            : "Somar à meta seguinte o que faltar juntar."}
        </Marcar>
      )}

      <fieldset className="flex flex-col gap-4 border-t pt-4">
        <legend className="sr-only">Filtros</legend>
        <p className="text-muted-foreground">
          Dentro de um filtro, basta um valor bater. Se preencher mais de um filtro, todos precisam bater.
          {!despesa && " Sem filtro, a meta só recebe transferências."}
        </p>
        {despesa && (
          <Varios
            rotulo="Categorias"
            opcoes={opcoes.categorias}
            escolhidos={dados.categorias}
            onEscolher={(categorias) => mudar({ categorias })}
          />
        )}
        <Varios
          rotulo="Contas"
          opcoes={despesa ? opcoes.contas : opcoes.contas.filter((c) => c.id !== "faturas")}
          escolhidos={dados.contas}
          onEscolher={(contas) => mudar({ contas })}
        />
        <Campo id="tags" rotulo="Tags">
          <Input id="orc-tags" autoComplete="off" list="orcamento-tags" placeholder="Ex.: Casamento, Viagem" value={tags} onChange={(x) => setTags(x.target.value)} />
        </Campo>
        <Campo id="nomes" rotulo="Nomes">
          <Input id="orc-nomes" autoComplete="off" placeholder="Ex.: Uber, 99" value={nomes} onChange={(x) => setNomes(x.target.value)} />
          <p className="text-xs text-muted-foreground">O nome da transação, igual e inteiro. Separe por vírgula.</p>
        </Campo>
      </fieldset>

      <div className="grid grid-cols-2 gap-3 border-t pt-4">
        <Campo id="grupo" rotulo="Grupo (opcional)">
          <Input id="orc-grupo" autoComplete="off" maxLength={300} list="orcamento-grupos" placeholder="Ex.: Essenciais" value={dados.grupo} onChange={(x) => mudar({ grupo: x.target.value })} />
        </Campo>
        <div className="flex flex-col gap-1.5">
          <span className="leading-none font-medium">Prioridade</span>
          <Escolha
            rotulo="Prioridade"
            opcoes={PRIORIDADES}
            valor={dados.prioridade}
            onEscolher={(prioridade) => mudar({ prioridade })}
            className="w-full"
          />
        </div>
        <p className="col-span-2 text-xs text-muted-foreground">
          Uma transação conta em um só orçamento. Se servir para vários, vale o de maior prioridade; no empate, o
          que filtra por tag, depois por nome.
        </p>
      </div>

      {erro && (
        <p role="alert" className="text-destructive">
          {erro}
        </p>
      )}
      <Button type="submit" disabled={pendente}>
        Salvar
      </Button>
    </form>
  );
}

function Campo({ id, rotulo, children }: { id: string; rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`orc-${id}`}>{rotulo}</Label>
      {children}
    </div>
  );
}

function Marcar({
  marcado,
  onMarcar,
  children,
}: {
  marcado: boolean;
  onMarcar: (marcado: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <Label className="items-start gap-2 leading-normal font-normal">
      <Checkbox className="mt-0.5" checked={marcado} onCheckedChange={onMarcar} />
      {children}
    </Label>
  );
}

function Varios({
  rotulo,
  opcoes,
  escolhidos,
  onEscolher,
}: {
  rotulo: string;
  opcoes: { id: string; nome: string }[];
  escolhidos: string[];
  onEscolher: (ids: string[]) => void;
}) {
  // Uma categoria que saiu do plano continua à vista, para poder ser retirada.
  const fora = escolhidos.filter((id) => !opcoes.some((o) => o.id === id)).map((id) => ({ id, nome: "Fora do plano" }));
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
