"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowUpRightIcon, PencilIcon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CampoConta } from "@/components/wizard/contas/pecas";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { MovimentoDeCaixa } from "@/lib/caixa";
import { CONTA_INVESTIMENTOS, CONTA_PRINCIPAL, NOME_INVESTIMENTOS } from "@/lib/contas";
import {
  emCentavos,
  formatarCentavos,
  lerValor,
  NOME_TIPO,
  type Lancamento,
} from "@/lib/financas";
import { cn } from "@/lib/utils";

export type Edicao = Pick<Lancamento, "valor" | "data" | "descricao" | "contaId">;
type Nomeada = { id: string; nome: string };

type Props = {
  movimento: MovimentoDeCaixa;
  /** Quanto muda o saldo do dia, em centavos. */
  efeito: number;
  emAberto: boolean;
  contas: Nomeada[];
  min: string;
  max: string;
  onEditar: (edicao: Edicao) => void;
  onExcluir: () => void;
  /** Volta um recorrente ajustado ao valor e à data padrão. */
  onRestaurar: () => void;
  /** Ao seguir um link para outra tela. */
  onNavegar: () => void;
};

function origemDe({ tipo, lancamento }: MovimentoDeCaixa) {
  if (tipo === "transferencia") return "Transferência";
  if (!lancamento) return `${NOME_TIPO[tipo]}, das contas do Wizard`;
  const { origem } = lancamento;
  const nome = NOME_TIPO[lancamento.tipo];
  if (origem?.tipo === "casa") return `${nome}, sua parte na casa`;
  if (origem?.tipo === "recorrente")
    return `${nome}, recorrente${origem.alterada ? " (alterado neste mês)" : ""}`;
  return nome;
}

export function ItemLancamento(props: Props) {
  const { movimento: m, efeito, emAberto, contas, onExcluir, onNavegar } = props;
  const nomes = new Map([[CONTA_INVESTIMENTOS, NOME_INVESTIMENTOS], ...contas.map((c) => [c.id, c.nome] as const)]);
  const caminho = [m.contaId, m.contaDestinoId].flatMap((id) => (id ? [nomes.get(id)] : [])).join(" para ");
  const detalhe = [origemDe(m), contas.length > 1 && caminho, emAberto && "não marcado como pago"];
  // Entre duas contas que ficam no total, ou fora dele, o dinheiro só mudou de lugar.
  const sinal = m.tipo === "transferencia" ? Math.sign(efeito) : m.tipo === "saida" ? -1 : 1;
  const externo = !m.lancamento || (m.lancamento.origem && "href" in m.lancamento.origem);
  const [editando, setEditando] = useState(false);
  const nome = m.descricao || "lançamento";

  if (editando && m.lancamento)
    return <FormEdicao {...props} lancamento={m.lancamento} onFechar={() => setEditando(false)} />;

  return (
    <li className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate">{m.descricao || "Sem descrição"}</p>
        <p className="text-xs text-muted-foreground">{detalhe.filter(Boolean).join(" · ")}</p>
      </div>
      <span className={cn("tabular-nums", sinal > 0 && "text-positivo-foreground")}>
        {sinal < 0 ? "-" : sinal > 0 ? "+" : ""}
        {formatarCentavos(m.valorCentavos)}
      </span>
      <div className="flex">
        {externo ? (
          <Button
            variant="ghost"
            size="icon-sm"
            nativeButton={false}
            aria-label={`Ver ${nome} no perfil ${m.lancamento ? "Casa" : "Wizard"}`}
            render={<Link href={m.href} onClick={onNavegar} />}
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
        {m.lancamento && !m.lancamento.origem && (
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
  contas,
  min,
  max,
  onEditar,
  onRestaurar,
  onNavegar,
  onFechar,
}: Props & { lancamento: Lancamento; onFechar: () => void }) {
  const id = useId();
  const recorrente = l.origem?.tipo === "recorrente" ? l.origem : null;
  const [valor, setValor] = useState(formatarCentavos(emCentavos(l.valor)));
  const [data, setData] = useState(l.data);
  const [descricao, setDescricao] = useState(l.descricao);
  const [contaId, setContaId] = useState(l.contaId ?? CONTA_PRINCIPAL);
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
          onEditar({ valor: numero, data, descricao: descricao.trim(), contaId });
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
        {!recorrente && <CampoConta contas={contas} valor={contaId} onEscolher={setContaId} />}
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
