"use client";

import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toggle } from "@/components/ui/toggle";
import type { ItemFatura } from "@/lib/faturas";
import { emCentavos, formatarCentavos, lerValor } from "@/lib/financas";
import { MORADORES } from "@/lib/perfis";

export function FormItem({
  item,
  onSalvar,
  onCancelar,
}: {
  item?: ItemFatura;
  onSalvar: (item: ItemFatura) => void;
  onCancelar: () => void;
}) {
  const id = useId();
  const campoDescricao = useRef<HTMLInputElement>(null);
  const [descricao, setDescricao] = useState(item?.descricao ?? "");
  const [valor, setValor] = useState(item ? formatarCentavos(emCentavos(item.valor)) : "");
  const [pessoas, setPessoas] = useState(item?.pessoas ?? []);
  const [casa, setCasa] = useState(item?.casa ?? false);
  const [tentou, setTentou] = useState(false);

  const numero = lerValor(valor);
  const erroValor = tentou && numero === null;
  const erroPessoas = tentou && pessoas.length === 0;
  const todos = !casa && pessoas.length === MORADORES.length;

  function escolher(novas: string[], gastoDaCasa = false) {
    setPessoas(novas);
    setCasa(gastoDaCasa);
  }

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setTentou(true);
    if (numero === null || pessoas.length === 0) return;
    onSalvar({
      id: item?.id ?? crypto.randomUUID(),
      descricao: descricao.trim(),
      valor: numero,
      pessoas,
      casa,
    });
    // Quem paga fica marcado: itens seguidos costumam ser da mesma pessoa.
    setDescricao("");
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

      <div role="group" aria-label="De quem é o gasto" className="flex flex-wrap gap-1.5">
        {MORADORES.map((p) => {
          const marcada = !casa && pessoas.includes(p);
          return (
            <Opcao
              key={p}
              marcada={marcada}
              onClick={() =>
                escolher(
                  casa
                    ? [p]
                    : MORADORES.filter((x) => (x === p ? !marcada : pessoas.includes(x))),
                )
              }
            >
              {p}
            </Opcao>
          );
        })}
        <Opcao marcada={todos} onClick={() => escolher(todos ? [] : MORADORES)}>
          Os três
        </Opcao>
        <Opcao marcada={casa} onClick={() => escolher(casa ? [] : MORADORES, !casa)}>
          Gasto da casa
        </Opcao>
      </div>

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

function Opcao({
  marcada,
  onClick,
  children,
}: {
  marcada: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Toggle
      variant="outline"
      className="bg-background aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
      pressed={marcada}
      onPressedChange={onClick}
    >
      {children}
    </Toggle>
  );
}
