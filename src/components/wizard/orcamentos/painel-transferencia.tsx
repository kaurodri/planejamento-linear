import { useState } from "react";

import { EscolhaLeve } from "@/components/extrator/escolha";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { ResumoDeEnvelope } from "@/lib/envelopes";
import { emCentavos, formatarCentavos, lerValor } from "@/lib/financas";
import { transferir } from "@/server/acoes-orcamentos";
import { useAcao } from "@/components/wizard/use-acao";

type Props = {
  resumos: ResumoDeEnvelope[];
  /** Orçamento de onde sai, quando já se sabe. */
  deId: string | null;
  onFechar: () => void;
};

export function PainelTransferencia({ aberto, ...form }: Props & { aberto: boolean }) {
  return (
    <Sheet open={aberto} onOpenChange={(a) => !a && form.onFechar()}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>Transferir entre orçamentos</SheetTitle>
          <SheetDescription>Vale no período de hoje. Não cria nenhuma transação.</SheetDescription>
        </SheetHeader>
        <Formulario {...form} />
      </SheetContent>
    </Sheet>
  );
}

function Formulario({ resumos, deId, onFechar }: Props) {
  const { executar, pendente, erro, setErro } = useAcao();
  const comSaldo = resumos.filter((r) => r.disponivel > 0);
  const [de, setDe] = useState(deId ?? comSaldo[0]?.envelope.id ?? "");
  const [para, setPara] = useState("");
  const [valor, setValor] = useState("");
  const origem = resumos.find((r) => r.envelope.id === de);

  if (comSaldo.length === 0) return <p className="p-4 text-muted-foreground">Nenhum orçamento tem sobra.</p>;

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const lido = lerValor(valor);
    if (!para) return setErro("Escolha para onde vai o dinheiro.");
    if (lido === null) return setErro("Informe um valor maior que zero, como 1.234,56.");
    executar(() => transferir(de, para, emCentavos(lido)), onFechar);
  }

  return (
    <form className="flex flex-col gap-5 p-4" onSubmit={salvar}>
      <div className="flex flex-col gap-1.5">
        <span className="leading-none font-medium">De</span>
        <EscolhaLeve
          rotulo="De"
          opcoes={comSaldo.map((r) => ({
            value: r.envelope.id,
            label: `${r.envelope.nome} (${formatarCentavos(r.disponivel)})`,
          }))}
          valor={de}
          onEscolher={setDe}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="leading-none font-medium">Para</span>
        <EscolhaLeve
          rotulo="Para"
          opcoes={[
            { value: "", label: "Escolha" },
            ...resumos
              .filter((r) => r.envelope.id !== de)
              .map((r) => ({ value: r.envelope.id, label: r.envelope.nome })),
          ]}
          valor={para === de ? "" : para}
          onEscolher={setPara}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="transferencia-valor">Valor (R$)</Label>
        <Input
          id="transferencia-valor"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
        {origem && (
          <p className="text-xs text-muted-foreground">Disponível: {formatarCentavos(origem.disponivel)}</p>
        )}
      </div>
      {erro && (
        <p role="alert" className="text-destructive">
          {erro}
        </p>
      )}
      <Button type="submit" disabled={pendente}>
        Transferir
      </Button>
    </form>
  );
}
