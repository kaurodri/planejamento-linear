import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Envelope } from "@/lib/envelopes";
import { excluirOrcamento } from "@/server/acoes-orcamentos";
import { useAcao } from "@/components/wizard/use-acao";

export function PainelExcluir({
  envelope,
  onFechar,
  afetados,
}: {
  /** Nulo quando o painel está fechado. */
  envelope: Envelope | null;
  onFechar: () => void;
  /** Nomes dos orçamentos que têm transferências com este. */
  afetados: string[];
}) {
  return (
    <Sheet open={envelope !== null} onOpenChange={(aberto) => !aberto && onFechar()}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>Excluir orçamento</SheetTitle>
          <SheetDescription>As transações continuam onde estão. Não dá para desfazer.</SheetDescription>
        </SheetHeader>
        {envelope && <Confirmacao envelope={envelope} onFechar={onFechar} afetados={afetados} />}
      </SheetContent>
    </Sheet>
  );
}

function Confirmacao({
  envelope: e,
  onFechar,
  afetados,
}: {
  envelope: Envelope;
  onFechar: () => void;
  /** Nomes dos orçamentos que têm transferências com este. */
  afetados: string[];
}) {
  const { executar, pendente, erro } = useAcao();
  return (
    <div className="flex flex-col gap-4 p-4">
      <p>
        {e.nome} será excluído, com os limites de todos os períodos e as transferências dele em qualquer mês.
      </p>
      {afetados.length > 0 && (
        <p role="alert" className="rounded-lg bg-atencao p-3 text-atencao-foreground">
          O saldo destes orçamentos vai mudar: {afetados.join(", ")}.
        </p>
      )}
      {erro && (
        <p role="alert" className="text-destructive">
          {erro}
        </p>
      )}
      <div className="flex gap-2">
        <Button variant="destructive" disabled={pendente} onClick={() => executar(() => excluirOrcamento(e.id), onFechar)}>
          Excluir {e.nome}
        </Button>
        <Button variant="outline" onClick={onFechar}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
