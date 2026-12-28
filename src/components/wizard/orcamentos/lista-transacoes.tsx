import { EscolhaLeve } from "@/components/extrator/escolha";
import { Input } from "@/components/ui/input";
import type { Envelope } from "@/lib/envelopes";
import { formatarCentavos, formatarData } from "@/lib/financas";
import { anotarTransacao } from "@/server/acoes-orcamentos";
import type { VisaoDosOrcamentos } from "@/server/orcamentos";
import { useAcao } from "@/components/wizard/use-acao";

export type Transacao = VisaoDosOrcamentos["transacoes"][number];
export type OpcaoDeOrcamento = Pick<Envelope, "id" | "nome" | "tipo">;

export const separarPorVirgula = (texto: string) =>
  texto
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

/** Transações com as tags e o orçamento de cada uma, editáveis no lugar. */
export function ListaTransacoes({
  itens,
  orcamentos,
  vazio,
}: {
  itens: Transacao[];
  orcamentos: OpcaoDeOrcamento[];
  vazio: string;
}) {
  if (itens.length === 0) return <p className="px-4 pb-4 text-muted-foreground">{vazio}</p>;
  return (
    <ul className="max-h-120 divide-y overflow-y-auto border-t">
      {itens.map((t) => (
        <Item key={t.ref} transacao={t} orcamentos={orcamentos} />
      ))}
    </ul>
  );
}

function Item({ transacao: t, orcamentos }: { transacao: Transacao; orcamentos: OpcaoDeOrcamento[] }) {
  const { executar, pendente, erro } = useAcao();
  const saida = t.sentido === "saida";
  const opcoes = [
    { value: "", label: "Pelos filtros" },
    ...orcamentos
      .filter((o) => (o.tipo === "despesa") === saida)
      .map((o) => ({ value: o.id, label: o.nome })),
  ];
  // O escolhido pode não ter período neste mês.
  const escolhido = opcoes.some((o) => o.value === t.escolhidoId) ? t.escolhidoId! : "";

  return (
    <li className="flex flex-col gap-2 px-4 py-2 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex min-w-0 flex-1 items-baseline gap-3 tabular-nums">
        <span className="shrink-0 text-muted-foreground">
          {formatarData(t.data, { day: "2-digit", month: "2-digit" })}
        </span>
        <span className="min-w-0 flex-1 wrap-break-word">
          {t.descricao}
          <span className="block text-xs text-muted-foreground">
            {t.categoria ?? "Sem categoria"}
            {t.outros.length > 0 && ` · também serve para ${t.outros.join(", ")}`}
          </span>
        </span>
        <span>
          {!saida && "+"}
          {formatarCentavos(t.valorCentavos)}
        </span>
      </div>
      <div className="flex gap-2">
        <Input
          key={t.tags.join()}
          aria-label={`Tags de ${t.descricao}`}
          placeholder="Tags"
          autoComplete="off"
          list="orcamento-tags"
          maxLength={300}
          disabled={pendente}
          defaultValue={t.tags.join(", ")}
          className="flex-1 sm:w-32"
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const tags = separarPorVirgula(e.target.value);
            if (tags.join() !== t.tags.join()) executar(() => anotarTransacao(t.ref, tags, t.escolhidoId));
          }}
        />
        <EscolhaLeve
          rotulo={`Orçamento de ${t.descricao}`}
          opcoes={opcoes}
          valor={escolhido}
          desativado={pendente}
          onEscolher={(id) => executar(() => anotarTransacao(t.ref, t.tags, id || null))}
          className="w-36"
        />
      </div>
      {erro && (
        <p role="alert" className="text-destructive">
          {erro}
        </p>
      )}
    </li>
  );
}
