"use client";

import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { emCentavos, formatarCentavos, lerValor } from "@/lib/financas";
import type { Subgaveta } from "@/lib/pilares";

/** A outra ponta do gasto: o pilar, visto do orçamento, ou o orçamento, visto do pilar. */
export type Vinculo = {
  rotulo: string;
  opcoes: (data: string) => { value: string; label: string }[];
  atual: (gastoId: string) => string | null;
  nome: (gastoId: string) => string | undefined;
  /** Escolhe sozinho até o usuário mexer no campo. */
  sugerir?: (descricao: string, data: string) => string | null;
};

export type ValoresGasto = {
  descricao: string;
  valor: number;
  data: string;
  vinculo: string | null;
  /** Só vem quando o pilar tem subgavetas. */
  subId?: string | null;
};

/** Descrição, valor e data. Continua aberto ao adicionar, para lançar vários em sequência. */
export function FormGasto({
  gasto,
  dataInicial,
  vinculo,
  subs = [],
  min,
  max,
  onSalvar,
  onFechar,
}: {
  gasto?: { id: string; descricao: string; valor: number; data: string | null; subId?: string | null };
  dataInicial: string;
  vinculo: Vinculo;
  subs?: Subgaveta[];
  min: string;
  max: string;
  onSalvar: (valores: ValoresGasto) => void;
  onFechar: () => void;
}) {
  const id = useId();
  const campoDescricao = useRef<HTMLInputElement>(null);
  const [descricao, setDescricao] = useState(gasto?.descricao ?? "");
  const [valor, setValor] = useState(gasto ? formatarCentavos(emCentavos(gasto.valor)) : "");
  const [data, setData] = useState(gasto?.data ?? dataInicial);
  /** undefined enquanto o usuário não escolher. */
  const [escolhido, setEscolhido] = useState<string | null | undefined>(
    gasto ? vinculo.atual(gasto.id) : undefined,
  );
  const [erro, setErro] = useState(false);
  const [subId, setSubId] = useState(gasto?.subId ?? "");
  const opcoesDeSub = [{ value: "", label: "Nenhuma" }, ...subs.map((s) => ({ value: s.id, label: s.nome }))];
  const sub = subs.some((s) => s.id === subId) ? subId : "";

  const opcoes = [{ value: "", label: "Nenhum" }, ...vinculo.opcoes(data)];
  const desejado =
    escolhido === undefined ? (vinculo.sugerir?.(descricao, data) ?? null) : escolhido;
  // Ao mudar a data, a opção escolhida pode deixar de existir.
  const ligado = opcoes.some((o) => o.value === desejado) ? desejado : null;

  return (
    <form
      className="flex flex-col gap-3 bg-muted/50 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const numero = lerValor(valor);
        setErro(numero === null);
        if (numero === null) return;
        onSalvar({
          descricao: descricao.trim(),
          valor: numero,
          data,
          vinculo: ligado || null,
          ...(subs.length > 0 && { subId: sub || null }),
        });
        if (gasto) return onFechar();
        setDescricao("");
        setValor("");
        setEscolhido(undefined);
        campoDescricao.current?.focus();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-descricao`}>Gasto</Label>
        <Input
          id={`${id}-descricao`}
          ref={campoDescricao}
          required
          pattern=".*\S.*"
          autoComplete="off"
          placeholder="Ex.: Supermercado"
          className="bg-background"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-valor`}>Valor (R$)</Label>
          <Input
            id={`${id}-valor`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            className="bg-background"
            aria-invalid={erro}
            aria-describedby={erro ? `${id}-erro` : undefined}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-data`}>Data</Label>
          <Input
            id={`${id}-data`}
            type="date"
            required
            min={min}
            max={max}
            className="bg-background"
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
        </div>
      </div>
      {subs.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="leading-none font-medium">Subgaveta</span>
          <Select items={opcoesDeSub} value={sub} onValueChange={(v) => setSubId(v ?? "")}>
            <SelectTrigger aria-label="Subgaveta" className="w-full bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {opcoesDeSub.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {opcoes.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <span className="leading-none font-medium">{vinculo.rotulo}</span>
          <Select items={opcoes} value={ligado ?? ""} onValueChange={(v) => setEscolhido(v || null)}>
            <SelectTrigger aria-label={vinculo.rotulo} className="w-full bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {opcoes.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {erro && (
        <p id={`${id}-erro`} role="alert" className="text-destructive">
          Informe um valor maior que zero, como 1.234,56.
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit">{gasto ? "Salvar" : "Adicionar"}</Button>
        <Button type="button" variant="ghost" onClick={onFechar}>
          {gasto ? "Cancelar" : "Fechar"}
        </Button>
      </div>
    </form>
  );
}
