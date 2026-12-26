"use client";

import { useState } from "react";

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
import { Toggle } from "@/components/ui/toggle";
import {
  emCentavos,
  formatarCentavos,
  formatarData,
  lerValor,
  mesesEntre,
  somarMeses,
} from "@/lib/financas";
import type { Parcela } from "@/lib/parcelas";
import { MORADORES, type PerfilId } from "@/lib/perfis";

type FormProps = {
  /** Nula para criar uma nova. */
  parcela: Parcela | null;
  perfil: PerfilId;
  /** Mês a que se refere o número da parcela. */
  mes: string;
  onSalvar: (parcela: Parcela) => void;
};

export function PainelParcela({
  aberto,
  onAbertoChange,
  ...form
}: FormProps & { aberto: boolean; onAbertoChange: (aberto: boolean) => void }) {
  return (
    <Sheet open={aberto} onOpenChange={onAbertoChange}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>{form.parcela ? "Editar parcela" : "Nova parcela"}</SheetTitle>
          <SheetDescription>
            Informe em qual parcela você está em{" "}
            {formatarData(`${form.mes}-01`, { month: "long", year: "numeric" })}. O fim é calculado.
          </SheetDescription>
        </SheetHeader>
        <FormParcela {...form} />
      </SheetContent>
    </Sheet>
  );
}

function FormParcela({ parcela, perfil, mes, onSalvar }: FormProps) {
  const [descricao, setDescricao] = useState(parcela?.descricao ?? "");
  const [valor, setValor] = useState(parcela ? formatarCentavos(emCentavos(parcela.valor)) : "");
  const [numero, setNumero] = useState(
    String(parcela ? mesesEntre(parcela.inicio, mes) + 1 : 1),
  );
  const [total, setTotal] = useState(String(parcela?.total ?? ""));
  const [pessoas, setPessoas] = useState(
    parcela?.pessoas ?? (perfil === "casa" ? MORADORES : ["Kauan"]),
  );
  const [erro, setErro] = useState<string | null>(null);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const lido = lerValor(valor);
    if (lido === null) return setErro("Informe um valor maior que zero, como 1.234,56.");
    if (Number(numero) > Number(total))
      return setErro("A parcela atual não pode ser maior que o total.");
    if (pessoas.length === 0) return setErro("Escolha quem paga.");
    onSalvar({
      id: parcela?.id ?? crypto.randomUUID(),
      perfil,
      descricao: descricao.trim(),
      valor: lido,
      total: Number(total),
      inicio: somarMeses(mes, 1 - Number(numero)),
      pessoas,
    });
  }

  return (
    <form className="flex flex-col gap-5 p-4" onSubmit={salvar}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="parcela-descricao">Compra</Label>
        <Input
          id="parcela-descricao"
          required
          pattern=".*\S.*"
          autoComplete="off"
          placeholder="Ex.: Notebook"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="parcela-valor">Valor de cada parcela (R$)</Label>
        <Input
          id="parcela-valor"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="parcela-numero">Parcela atual</Label>
          <Input
            id="parcela-numero"
            type="number"
            required
            min={1}
            max={120}
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="parcela-total">Total de parcelas</Label>
          <Input
            id="parcela-total"
            type="number"
            required
            min={1}
            max={120}
            value={total}
            onChange={(e) => setTotal(e.target.value)}
          />
        </div>
      </div>
      {perfil === "casa" && (
        <div role="group" aria-label="Quem paga" className="flex flex-col gap-1.5">
          <span className="leading-none font-medium">Quem paga</span>
          <div className="flex flex-wrap gap-1.5">
            {MORADORES.map((p) => (
              <Toggle
                key={p}
                variant="outline"
                className="aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                pressed={pessoas.includes(p)}
                onPressedChange={(marcada) =>
                  setPessoas(MORADORES.filter((x) => (x === p ? marcada : pessoas.includes(x))))
                }
              >
                {p}
              </Toggle>
            ))}
          </div>
        </div>
      )}
      {erro && (
        <p role="alert" className="text-destructive">
          {erro}
        </p>
      )}
      <Button type="submit">Salvar</Button>
    </form>
  );
}
