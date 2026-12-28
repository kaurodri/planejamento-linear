"use client";

import { useState } from "react";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";

import { useDados, useMesesDaCasa } from "@/components/dados-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { emCentavos, formatarCentavos, formatarData, listarMeses, NOME_TIPO } from "@/lib/financas";
import { DONO, MORADORES, type DonoId } from "@/lib/perfis";
import {
  alteraOPadrao,
  contaHabitual,
  ocorrenciasDoMes,
  partePorPessoa,
  type Ocorrencia,
  type Recorrente,
} from "@/lib/recorrentes";
import { cn } from "@/lib/utils";
import { PainelRecorrente } from "./painel-recorrente";

const mesCurto = (mes: string) =>
  formatarData(`${mes}-01`, { month: "short", year: "numeric" });

function quando(r: Recorrente) {
  const dia =
    r.dia === null
      ? "Todo mês"
      : `Todo dia ${r.dia}${r.mesSeguinte ? " do mês seguinte" : ""}`;
  return `${dia}, desde ${mesCurto(r.inicio)}${r.fim ? ` até ${mesCurto(r.fim)}` : ""}`;
}

const mesesAjustados = (r: Recorrente) =>
  Object.keys(r.ajustes ?? {})
    .filter((mes) => alteraOPadrao(r.ajustes?.[mes]))
    .sort();

export function TelaRecorrentes({ perfilId }: { perfilId: DonoId }) {
  const casa = perfilId === "casa";
  const { recorrentes, config, hoje, contasDaLinha } = useDados();
  const { contas } = contasDaLinha;
  const mesesDaCasa = useMesesDaCasa();
  /** Meses que podem ser escolhidos como início e fim. */
  const meses = casa ? mesesDaCasa : listarMeses(config.periodo.inicio, config.periodo.fim);
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<Recorrente | null>(null);
  const mesAtual = hoje.slice(0, 7);

  const doPerfil = recorrentes.itens
    .filter((r) => r.perfil === perfilId)
    .sort((a, b) => (a.dia ?? 32) - (b.dia ?? 32));

  /** A conta deste mês e a próxima troca, se houver. */
  function contaDe(r: Recorrente) {
    const nome = (id: string) => contas.find((c) => c.id === id)?.nome;
    const troca = r.contas?.find((c) => c.desde > mesAtual && c.desde > r.inicio);
    const conta = nome(contaHabitual(r, mesAtual < r.inicio ? r.inicio : mesAtual));
    return `${casa ? "Parte do Kauan sai de" : r.tipo === "saida" ? "Sai de" : "Entra em"} ${conta}${troca ? `, ${nome(troca.contaId)} a partir de ${mesCurto(troca.desde)}` : ""}`;
  }

  function abrir(recorrente: Recorrente | null) {
    setEditando(recorrente);
    setAberto(true);
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">
          {casa ? "Gastos recorrentes da casa" : "Recorrentes do Kauan"}
        </h1>
        <Button onClick={() => abrir(null)}>
          <PlusIcon data-icon="inline-start" />
          Novo recorrente
        </Button>
      </header>

      <Resumo
        mes={mesAtual}
        pessoas={casa ? MORADORES : null}
        ocorrencias={ocorrenciasDoMes(doPerfil, mesAtual)}
      />

      <Card className="py-0">
        <CardContent className="px-0">
          {doPerfil.length === 0 ? (
            <p className="p-4 text-muted-foreground">
              Nada recorrente ainda. O que você criar aqui aparece todo mês no planejamento.
            </p>
          ) : (
            <ul className="divide-y">
              {doPerfil.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-3 pr-2 pl-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{r.descricao}</p>
                    <p className="text-xs text-muted-foreground">
                      {casa ? "" : `${NOME_TIPO[r.tipo]}. `}
                      {quando(r)}
                    </p>
                    {contas.length > 1 && r.pessoas.includes(DONO) && (
                      <p className="text-xs text-muted-foreground">{contaDe(r)}</p>
                    )}
                    {mesesAjustados(r).length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Alterado em {mesesAjustados(r).map(mesCurto).join(", ")}
                      </p>
                    )}
                    {casa && (
                      <div className="mt-2 flex flex-wrap gap-1 tabular-nums">
                        {partePorPessoa(r.valor, r.pessoas).map(([pessoa, parte]) => (
                          <Badge key={pessoa} variant="secondary">
                            {pessoa} {formatarCentavos(parte)}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <span
                    className={cn(
                      "font-medium tabular-nums",
                      r.tipo !== "saida" && "text-positivo-foreground",
                    )}
                  >
                    {!casa && (r.tipo === "saida" ? "-" : "+")}
                    {formatarCentavos(emCentavos(r.valor))}
                  </span>
                  <div className="flex">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Editar ${r.descricao}`}
                      onClick={() => abrir(r)}
                    >
                      <PencilIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Excluir ${r.descricao}`}
                      onClick={() => recorrentes.excluir(r.id)}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <PainelRecorrente
        aberto={aberto}
        onAbertoChange={setAberto}
        perfilId={perfilId}
        meses={meses}
        mesInicial={meses.includes(mesAtual) ? mesAtual : meses[0]}
        contas={contas}
        recorrente={editando}
        onSalvar={(r) => {
          recorrentes.salvar(r);
          setAberto(false);
        }}
      />
    </div>
  );
}

function Resumo({
  mes,
  pessoas,
  ocorrencias,
}: {
  mes: string;
  /** Na casa, mostra a parte de cada um; no perfil pessoal, entradas e saídas. */
  pessoas: string[] | null;
  ocorrencias: Ocorrencia[];
}) {
  const somar = (itens: number[]) => itens.reduce((a, b) => a + b, 0);
  const somarValores = (itens: Ocorrencia[]) =>
    somar(itens.map((o) => emCentavos(o.valor ?? 0)));
  const saidas = somarValores(ocorrencias.filter((o) => o.recorrente.tipo === "saida"));
  const entradas = somarValores(ocorrencias.filter((o) => o.recorrente.tipo !== "saida"));
  const partes = ocorrencias.flatMap((o) =>
    partePorPessoa(o.valor ?? 0, o.recorrente.pessoas),
  );
  const itens: [string, number][] = pessoas
    ? [
        ["Total", saidas],
        ...pessoas.map((p): [string, number] => [
          p,
          somar(partes.filter(([nome]) => nome === p).map(([, valor]) => valor)),
        ]),
      ]
    : [
        ["Entradas", entradas],
        ["Saídas", saidas],
        ["Sobra", entradas - saidas],
      ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Em {formatarData(`${mes}-01`, { month: "long", year: "numeric" })}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="flex flex-wrap gap-x-10 gap-y-3 tabular-nums">
          {itens.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt className="text-muted-foreground">{rotulo}</dt>
              <dd className="text-lg font-medium">{formatarCentavos(valor)}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
