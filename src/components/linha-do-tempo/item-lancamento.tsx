"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowUpRightIcon, PencilIcon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  emCentavos,
  formatarCentavos,
  lerValor,
  NOME_TIPO,
  type Lancamento,
} from "@/lib/financas";
import { cn } from "@/lib/utils";

export type Edicao = Pick<Lancamento, "valor" | "data" | "descricao">;

type Props = {
  lancamento: Lancamento;
  min: string;
  max: string;
  onEditar: (edicao: Edicao) => void;
  onExcluir: () => void;
  /** Volta um recorrente ajustado ao valor e à data padrão. */
  onRestaurar: () => void;
  /** Ao seguir um link para outra tela. */
  onNavegar: () => void;
};

function detalhe({ tipo, origem }: Lancamento) {
  const nome = NOME_TIPO[tipo];
  if (origem?.tipo === "casa") return `${nome}, sua parte na casa`;
  if (origem?.tipo === "wizard") return `${nome}, das contas do Wizard`;
  if (origem?.tipo === "recorrente")
    return `${nome}, recorrente${origem.alterada ? " (alterado neste mês)" : ""}`;
  return nome;
}

export function ItemLancamento(props: Props) {
  const { lancamento: l, onExcluir, onNavegar } = props;
  const [editando, setEditando] = useState(false);
  const nome = l.descricao || "lançamento";

  if (editando) return <FormEdicao {...props} onFechar={() => setEditando(false)} />;

  return (
    <li className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate">{l.descricao || "Sem descrição"}</p>
        <p className="text-xs text-muted-foreground">{detalhe(l)}</p>
      </div>
      <span className={cn("tabular-nums", l.tipo !== "saida" && "text-positivo-foreground")}>
        {l.tipo === "saida" ? "-" : "+"}
        {formatarCentavos(emCentavos(l.valor))}
      </span>
      <div className="flex">
        {l.origem && "href" in l.origem ? (
          <Button
            variant="ghost"
            size="icon-sm"
            nativeButton={false}
            aria-label={`Ver ${nome} no perfil ${l.origem.tipo === "casa" ? "Casa" : "Wizard"}`}
            render={<Link href={l.origem.href} onClick={onNavegar} />}
          >
            <ArrowUpRightIcon />
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Editar ${nome}`}
            onClick={() => setEditando(true)}
          >
            <PencilIcon />
          </Button>
        )}
        {!l.origem && (
          <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${nome}`} onClick={onExcluir}>
            <Trash2Icon />
          </Button>
        )}
      </div>
    </li>
  );
}

function FormEdicao({
  lancamento: l,
  min,
  max,
  onEditar,
  onRestaurar,
  onNavegar,
  onFechar,
}: Props & { onFechar: () => void }) {
  const id = useId();
  const recorrente = l.origem?.tipo === "recorrente" ? l.origem : null;
  const [valor, setValor] = useState(formatarCentavos(emCentavos(l.valor)));
  const [data, setData] = useState(l.data);
  const [descricao, setDescricao] = useState(l.descricao);
  const [erro, setErro] = useState(false);

  return (
    <li className="py-3">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const numero = lerValor(valor);
          if (numero === null) return setErro(true);
          onFechar();
          onEditar({ valor: numero, data, descricao: descricao.trim() });
        }}
      >
        {recorrente ? (
          <p>
            <span className="font-medium">{l.descricao}</span>
            <span className="block text-xs text-muted-foreground">
              A mudança vale só para este mês. Para mudar todos, edite em{" "}
              <Link
                href="/recorrentes"
                className="text-foreground underline underline-offset-4"
                onClick={onNavegar}
              >
                Recorrentes
              </Link>
              .
            </span>
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-descricao`}>Descrição</Label>
            <Input
              id={`${id}-descricao`}
              autoComplete="off"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-valor`}>Valor (R$)</Label>
            <Input
              id={`${id}-valor`}
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={erro}
              aria-describedby={erro ? `${id}-erro` : undefined}
              value={valor}
              onChange={(e) => {
                setValor(e.target.value);
                setErro(false);
              }}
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
              value={data}
              onChange={(e) => setData(e.target.value)}
            />
          </div>
        </div>
        {erro && (
          <p id={`${id}-erro`} role="alert" className="text-destructive">
            Informe um valor maior que zero, como 1.234,56.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm">Salvar</Button>
          <Button type="button" size="sm" variant="ghost" onClick={onFechar}>
            Cancelar
          </Button>
          {recorrente?.alterada && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                onFechar();
                onRestaurar();
              }}
            >
              Voltar ao padrão
            </Button>
          )}
        </div>
      </form>
    </li>
  );
}
