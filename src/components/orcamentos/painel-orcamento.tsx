"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { emCentavos, formatarCentavos, lerValor } from "@/lib/financas";
import { fimDoCiclo, type Orcamento } from "@/lib/orcamentos";
import type { Gasto } from "@/lib/pilares";

type FormProps = {
  /** Nulo para criar um novo. */
  orcamento: Orcamento | null;
  /** Os que já descontam deste orçamento. */
  gastos: Gasto[];
  hoje: string;
  onSalvar: (orcamento: Orcamento) => void;
};

export function PainelOrcamento({
  aberto,
  onAbertoChange,
  ...form
}: FormProps & { aberto: boolean; onAbertoChange: (aberto: boolean) => void }) {
  return (
    <Sheet open={aberto} onOpenChange={onAbertoChange}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>{form.orcamento ? "Editar orçamento" : "Novo orçamento"}</SheetTitle>
          <SheetDescription>O ciclo dura um mês a partir do primeiro dia.</SheetDescription>
        </SheetHeader>
        <FormOrcamento {...form} />
      </SheetContent>
    </Sheet>
  );
}

function FormOrcamento({ orcamento, gastos, hoje, onSalvar }: FormProps) {
  const [nome, setNome] = useState(orcamento?.nome ?? "");
  const [limite, setLimite] = useState(
    orcamento ? formatarCentavos(emCentavos(orcamento.limite)) : "",
  );
  const [inicio, setInicio] = useState(orcamento?.inicio ?? hoje);
  const [semanal, setSemanal] = useState(orcamento?.semanal ?? false);
  const [erro, setErro] = useState<string | null>(null);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const lido = lerValor(limite);
    if (lido === null) return setErro("Informe um limite maior que zero, como 1.234,56.");
    const fim = fimDoCiclo(inicio);
    // Fora do ciclo, o gasto contaria no total mas em nenhuma semana.
    if (gastos.some((g) => g.data !== null && (g.data < inicio || g.data > fim)))
      return setErro("Há gastos fora deste ciclo. Mude a data deles antes.");
    onSalvar({
      id: orcamento?.id ?? crypto.randomUUID(),
      nome: nome.trim(),
      limite: lido,
      inicio,
      semanal,
    });
  }

  return (
    <form className="flex flex-col gap-5 p-4" onSubmit={salvar}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="orcamento-nome">Nome</Label>
        <Input
          id="orcamento-nome"
          required
          pattern=".*\S.*"
          autoComplete="off"
          placeholder="Ex.: iFood"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="orcamento-limite">Limite (R$)</Label>
          <Input
            id="orcamento-limite"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={limite}
            onChange={(e) => setLimite(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="orcamento-inicio">Primeiro dia</Label>
          <Input
            id="orcamento-inicio"
            type="date"
            required
            min="2020-01-01"
            max="2099-12-31"
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
          />
        </div>
      </div>
      <Label className="items-start gap-2 leading-normal font-normal">
        <Checkbox className="mt-0.5" checked={semanal} onCheckedChange={setSemanal} />
        Dividir em 5 semanas. O que sobrar em uma passa para a seguinte.
      </Label>
      {erro && (
        <p role="alert" className="text-destructive">
          {erro}
        </p>
      )}
      <Button type="submit">Salvar</Button>
    </form>
  );
}
