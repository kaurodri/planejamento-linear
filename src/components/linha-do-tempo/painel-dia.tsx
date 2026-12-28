"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CampoConta } from "@/components/wizard/contas/pecas";
import type { MovimentoDeCaixa, saldosNoDia } from "@/lib/caixa";
import { CONTA_PRINCIPAL, efeitoNoTotal } from "@/lib/contas";
import {
  formatarCentavos,
  formatarData,
  lerValor,
  NOME_TIPO,
  type Lancamento,
  type Tipo,
} from "@/lib/financas";
import { cn } from "@/lib/utils";
import { ItemLancamento, type Edicao } from "./item-lancamento";

type NovoLancamento = Omit<Lancamento, "id">;

type PainelProps = {
  data: string;
  min: string;
  max: string;
  onDataChange: (data: string) => void;
  onAdicionar: (novo: NovoLancamento) => void;
};

export function PainelDia({
  aberto,
  onAbertoChange,
  movimentos,
  somadas,
  saldos,
  emAberto,
  saldo,
  minEdicao,
  maxEdicao,
  onEditar,
  onRestaurar,
  onExcluir,
  onNavegar,
  ...form
}: PainelProps & {
  aberto: boolean;
  onAbertoChange: (aberto: boolean) => void;
  movimentos: MovimentoDeCaixa[];
  /** As contas que entram no saldo do dia. */
  somadas: string[];
  /** De todas as contas, no fim do dia. */
  saldos: ReturnType<typeof saldosNoDia>;
  /** Se já venceu e não foi pago. */
  emAberto: (m: MovimentoDeCaixa) => boolean;
  saldo: number;
  /** Limites de data ao editar; vão além dos meses visíveis. */
  minEdicao: string;
  maxEdicao: string;
  onEditar: (lancamento: Lancamento, edicao: Edicao) => void;
  onRestaurar: (lancamento: Lancamento) => void;
  onExcluir: (id: string) => void;
  onNavegar: () => void;
}) {
  const contas = saldos.map(({ id, nome }) => ({ id, nome }));
  return (
    <Sheet open={aberto} onOpenChange={onAbertoChange}>
      <SheetContent className="gap-0 data-[side=right]:w-full">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>
            {formatarData(form.data, { day: "numeric", month: "long", year: "numeric" })}
          </SheetTitle>
          <SheetDescription className="tabular-nums">
            Saldo do dia: {formatarCentavos(saldo)}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4">
          {saldos.length > 1 && <SaldosDasContas saldos={saldos} />}
          {movimentos.length === 0 ? (
            <p className="py-6 text-muted-foreground">Nenhum lançamento neste dia.</p>
          ) : (
            <ul className="divide-y">
              {movimentos.map((m) => (
                <ItemLancamento
                  key={m.ref}
                  movimento={m}
                  efeito={efeitoNoTotal(m, somadas)}
                  emAberto={emAberto(m)}
                  contas={contas}
                  min={minEdicao}
                  max={maxEdicao}
                  onEditar={(edicao) => m.lancamento && onEditar(m.lancamento, edicao)}
                  onRestaurar={() => m.lancamento && onRestaurar(m.lancamento)}
                  onExcluir={() => onExcluir(m.id)}
                  onNavegar={onNavegar}
                />
              ))}
            </ul>
          )}
        </div>

        <FormLancamento {...form} contas={contas} />
      </SheetContent>
    </Sheet>
  );
}

function SaldosDasContas({ saldos }: { saldos: ReturnType<typeof saldosNoDia> }) {
  const grupo = (titulo: string, lista: typeof saldos) =>
    lista.length > 0 && (
      <div>
        <h3 className="text-xs text-muted-foreground">{titulo}</h3>
        <dl className="tabular-nums">
          {lista.map((s) => (
            <div key={s.id} className="flex justify-between gap-4">
              <dt className="min-w-0 wrap-break-word">{s.nome}</dt>
              <dd className={cn("font-medium", s.saldo < 0 && "text-destructive")}>{formatarCentavos(s.saldo)}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  return (
    <div className="flex flex-col gap-2 border-b py-3">
      {grupo("Em cada conta", saldos.filter((s) => s.somar))}
      {grupo("Fora do total", saldos.filter((s) => !s.somar))}
    </div>
  );
}

function FormLancamento({
  data,
  min,
  max,
  onDataChange,
  onAdicionar,
  contas,
}: PainelProps & { contas: { id: string; nome: string }[] }) {
  const [contaId, setContaId] = useState(CONTA_PRINCIPAL);
  const [tipo, setTipo] = useState<Tipo>("saida");
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [erro, setErro] = useState(false);
  const campoValor = useRef<HTMLInputElement>(null);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const numero = lerValor(valor);
    campoValor.current?.focus();
    if (numero === null) {
      setErro(true);
      return;
    }
    onAdicionar({ data, tipo, valor: numero, descricao: descricao.trim(), contaId });
    setValor("");
    setDescricao("");
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-4 border-t p-4">
      <h3 className="font-medium">Adicionar lançamento</h3>

      <ToggleGroup
        aria-label="Tipo"
        variant="outline"
        spacing={0}
        className="w-full"
        value={[tipo]}
        onValueChange={([novo]) => novo && setTipo(novo as Tipo)}
      >
        {(Object.keys(NOME_TIPO) as Tipo[]).map((t) => (
          <ToggleGroupItem key={t} value={t} className="flex-1">
            {NOME_TIPO[t]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="valor">Valor (R$)</Label>
          <Input
            id="valor"
            ref={campoValor}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={valor}
            aria-invalid={erro}
            aria-describedby={erro ? "valor-erro" : undefined}
            onChange={(e) => {
              setValor(e.target.value);
              setErro(false);
            }}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="data">Data</Label>
          {/* Não controlado: durante a digitação o campo passa por datas inválidas. */}
          <Input
            id="data"
            type="date"
            required
            min={min}
            max={max}
            defaultValue={data}
            onChange={(e) => {
              const nova = e.target.value;
              if (nova >= min && nova <= max) onDataChange(nova);
            }}
          />
        </div>
      </div>
      {erro && (
        <p id="valor-erro" role="alert" className="-mt-2 text-destructive">
          Informe um valor maior que zero, como 1.234,56.
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="descricao">Descrição</Label>
        <Input
          id="descricao"
          autoComplete="off"
          placeholder="Ex.: Condomínio"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
        />
      </div>

      <CampoConta contas={contas} valor={contaId} onEscolher={setContaId} />

      <Button type="submit">Adicionar</Button>
    </form>
  );
}
