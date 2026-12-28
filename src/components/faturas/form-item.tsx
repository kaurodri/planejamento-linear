"use client";

import { useId, useRef, useState } from "react";

import { EscolhaCategoria } from "@/components/escolha-categoria";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ItemFatura } from "@/lib/faturas";
import { emCentavos, formatarCentavos, lerValor } from "@/lib/financas";
import { EscolhaPessoas } from "./escolha-pessoas";

export function FormItem({
  item,
  mes,
  onSalvar,
  onCancelar,
}: {
  item?: ItemFatura;
  /** Mês da fatura: define os pilares que podem ser escolhidos. */
  mes: string;
  onSalvar: (item: ItemFatura) => void;
  onCancelar: () => void;
}) {
  const id = useId();
  const campoDescricao = useRef<HTMLInputElement>(null);
  const [data, setData] = useState(item?.data ?? "");
  const [descricao, setDescricao] = useState(item?.descricao ?? "");
  const [identificador, setIdentificador] = useState(item?.identificador ?? "");
  const [pilarId, setPilarId] = useState(item?.pilarId ?? null);
  const [subId, setSubId] = useState(item?.subId ?? null);
  const [valor, setValor] = useState(item ? formatarCentavos(emCentavos(item.valor)) : "");
  const [pessoas, setPessoas] = useState(item?.pessoas ?? []);
  const [casa, setCasa] = useState(item?.casa ?? false);
  const [tentou, setTentou] = useState(false);

  const numero = lerValor(valor);
  const erroValor = tentou && numero === null;
  const erroPessoas = tentou && pessoas.length === 0;

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setTentou(true);
    if (numero === null || pessoas.length === 0) return;
    onSalvar({
      id: item?.id ?? crypto.randomUUID(),
      data: data || undefined,
      descricao: descricao.trim(),
      identificador: identificador.trim() || undefined,
      valor: numero,
      pilarId: pilarId ?? undefined,
      subId: subId ?? undefined,
      pessoas,
      casa,
    });
    // Data e quem paga ficam: itens seguidos costumam repetir os dois.
    setDescricao("");
    setIdentificador("");
    setPilarId(null);
    setSubId(null);
    setValor("");
    setTentou(false);
    campoDescricao.current?.focus();
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-4 bg-muted/50 p-4">
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-descricao`}>Item</Label>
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
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-valor`}>Valor (R$)</Label>
          <Input
            id={`${id}-valor`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            className="bg-background"
            aria-invalid={erroValor}
            aria-describedby={erroValor ? `${id}-erro` : undefined}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-identificador`}>Identificador (opcional)</Label>
        <Input
          id={`${id}-identificador`}
          maxLength={300}
          autoComplete="off"
          placeholder="Nome que vem na fatura. Ex.: UBER *TRIP"
          className="bg-background"
          value={identificador}
          onChange={(e) => setIdentificador(e.target.value)}
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-data`}>Data (opcional)</Label>
          <Input
            id={`${id}-data`}
            type="date"
            min="2020-01-01"
            max="2099-12-31"
            className="w-40 bg-background"
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="leading-none font-medium">Categoria nos Pilares do Kauan</span>
          <EscolhaCategoria
            rotulo="Categoria"
            className="w-56"
            mes={mes}
            valor={pilarId}
            subId={subId}
            onEscolher={(pilar, sub) => {
              setPilarId(pilar);
              setSubId(sub ?? null);
            }}
          />
        </div>
      </div>

      <EscolhaPessoas
        pessoas={pessoas}
        casa={casa}
        onEscolher={(novas, gastoDaCasa) => {
          setPessoas(novas);
          setCasa(gastoDaCasa);
        }}
      />

      {(erroValor || erroPessoas) && (
        <p id={`${id}-erro`} role="alert" className="text-destructive">
          {erroValor
            ? "Informe um valor maior que zero, como 1.234,56."
            : "Escolha de quem é o gasto."}
        </p>
      )}

      <div className="flex gap-2">
        <Button type="submit">{item ? "Salvar item" : "Adicionar item"}</Button>
        <Button type="button" variant="ghost" onClick={onCancelar}>
          {item ? "Cancelar" : "Fechar"}
        </Button>
      </div>
    </form>
  );
}
