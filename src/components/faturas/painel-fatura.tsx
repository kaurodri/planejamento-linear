"use client";

import { useState } from "react";

import { SelectMes } from "@/components/filtro-meses";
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
import { CampoConta } from "@/components/wizard/contas/pecas";
import { CONTA_PRINCIPAL } from "@/lib/contas";
import type { Fatura } from "@/lib/faturas";

type FormProps = {
  /** Nula para criar uma nova. */
  fatura: Fatura | null;
  meses: string[];
  mesInicial: string;
  contas: { id: string; nome: string }[];
  onSalvar: (fatura: Fatura) => void;
};

export function PainelFatura({
  aberto,
  onAbertoChange,
  ...form
}: FormProps & { aberto: boolean; onAbertoChange: (aberto: boolean) => void }) {
  return (
    <Sheet open={aberto} onOpenChange={onAbertoChange}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>{form.fatura ? "Editar fatura" : "Nova fatura"}</SheetTitle>
          <SheetDescription>
            A parte de cada um entra no planejamento da casa no mês escolhido.
          </SheetDescription>
        </SheetHeader>
        <FormFatura {...form} />
      </SheetContent>
    </Sheet>
  );
}

function FormFatura({ fatura, meses, mesInicial, contas, onSalvar }: FormProps) {
  const [nome, setNome] = useState(fatura?.nome ?? "");
  const [mes, setMes] = useState(fatura?.mes ?? mesInicial);
  const [vencimento, setVencimento] = useState(fatura?.vencimento ?? "");
  const contaAtual = fatura?.contaId ?? CONTA_PRINCIPAL;
  const [contaId, setContaId] = useState(contaAtual);

  return (
    <form
      className="flex flex-col gap-5 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSalvar({
          ...fatura,
          // Escolher outra conta aqui é corrigir: desfazer o pagamento não volta à antiga.
          ...(contaId !== contaAtual && { contaId, contaAntes: null }),
          id: fatura?.id ?? crypto.randomUUID(),
          nome: nome.trim(),
          mes,
          vencimento,
          itens: fatura?.itens ?? [],
          pagoPor: fatura?.pagoPor ?? [],
        });
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="fatura-nome">Nome do cartão</Label>
        <Input
          id="fatura-nome"
          required
          pattern=".*\S.*"
          autoComplete="off"
          placeholder="Ex.: Nubank"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="leading-none font-medium">Mês</span>
          <SelectMes rotulo="Mês da fatura" className="w-full" meses={meses} valor={mes} onEscolher={setMes} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="fatura-vencimento">Vencimento</Label>
          <Input
            id="fatura-vencimento"
            type="date"
            required
            min="2020-01-01"
            max="2099-12-31"
            value={vencimento}
            onChange={(e) => setVencimento(e.target.value)}
          />
        </div>
      </div>
      <CampoConta rotulo="Conta da parte do Kauan" contas={contas} valor={contaId} onEscolher={setContaId} />
      <Button type="submit">Salvar</Button>
    </form>
  );
}
