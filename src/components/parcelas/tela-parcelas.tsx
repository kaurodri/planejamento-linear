"use client";

import { useState } from "react";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";

import { useDados, useMesesDaCasa, useMesPadrao } from "@/components/dados-provider";
import { Figuras } from "@/components/figuras";
import { Medidor } from "@/components/medidor";
import { NavegadorMes } from "@/components/navegador-mes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatarCentavos, formatarData, listarMeses } from "@/lib/financas";
import { faturaDaParcela, parcelasDoMes, type Parcela } from "@/lib/parcelas";
import { MORADORES, type DonoId } from "@/lib/perfis";
import { GraficoParcelas } from "./grafico-parcelas";
import { PainelParcela } from "./painel-parcela";

const mesCurto = (mes: string) =>
  formatarData(`${mes}-01`, { month: "short", year: "numeric" });

export function TelaParcelas({ perfil }: { perfil: DonoId }) {
  const { parcelas, faturas } = useDados();
  const meses = useMesesDaCasa();
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<Parcela | null>(null);
  const atual = useMesPadrao(meses);
  const mes = escolhido ?? atual;
  const casa = perfil === "casa";
  const pessoa = casa ? null : "Kauan";

  const doMes = parcelasDoMes(parcelas.itens, mes, pessoa);
  const total = doMes.reduce((s, p) => s + p.valor, 0);
  const terminam = doMes.filter((p) => p.ultimoMes === mes).reduce((s, p) => s + p.valor, 0);
  const falta = doMes.reduce((s, p) => s + p.valor * (p.parcela.total - p.numero + 1), 0);

  const ano = mes.slice(0, 4);
  const barras = listarMeses(`${ano}-01`, `${ano}-12`).map((m) => {
    const itens = parcelasDoMes(parcelas.itens, m, pessoa);
    return {
      mes: m,
      valor: itens.reduce((s, p) => s + p.valor, 0),
      quantidade: itens.length,
      abre: meses.includes(m),
    };
  });

  function abrir(parcela: Parcela | null) {
    setEditando(parcela);
    setAberto(true);
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">
          {casa ? "Parcelas da casa" : "Parcelas"}
        </h1>
        <div className="flex flex-wrap items-center gap-4">
          <NavegadorMes meses={meses} mes={mes} onMesChange={setEscolhido} />
          <Button onClick={() => abrir(null)}>
            <PlusIcon data-icon="inline-start" />
            Nova parcela
          </Button>
        </div>
      </header>

      <Figuras
        itens={[
          { rotulo: "No mês", valor: formatarCentavos(total) },
          ...(casa
            ? [{ rotulo: `Por pessoa (${MORADORES.length})`, valor: formatarCentavos(Math.round(total / MORADORES.length)) }]
            : []),
          { rotulo: "Liberado no mês seguinte", valor: formatarCentavos(terminam) },
          { rotulo: "Falta pagar", valor: formatarCentavos(falta) },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle>Comprometido por mês em {ano}</CardTitle>
        </CardHeader>
        <CardContent>
          <GraficoParcelas barras={barras} mes={mes} onMesChange={setEscolhido} />
        </CardContent>
      </Card>

      {doMes.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          Nenhuma parcela neste mês.
        </p>
      ) : (
        <Card className="py-0">
          <ul className="divide-y">
            {doMes.map(({ parcela: p, numero, valor, ultimoMes }) => {
              const deOutroPerfil = p.perfil !== perfil;
              const fatura = faturaDaParcela(faturas.itens, p);
              return (
                <li key={p.id} className="flex items-center gap-3 py-3 pr-2 pl-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="truncate">{p.descricao}</span>
                      {deOutroPerfil && <Badge variant="outline">Sua parte na casa</Badge>}
                      <span className="ml-auto font-medium tabular-nums">{formatarCentavos(valor)}</span>
                    </div>
                    <Medidor rotulo={`Pago de ${p.descricao}`} valor={numero} limite={p.total} />
                    <p className="flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground tabular-nums">
                      <span>
                        {numero} de {p.total}
                        {fatura && ` · ${fatura}`}
                      </span>
                      <span>
                        {numero === p.total ? "última parcela" : `termina em ${mesCurto(ultimoMes)}`}
                      </span>
                    </p>
                  </div>
                  {/* A parte da casa se edita no perfil Casa; o espaço mantém as barras alinhadas. */}
                  <div className="flex w-14 shrink-0">
                    {!deOutroPerfil && (
                      <>
                        <Button variant="ghost" size="icon-sm" aria-label={`Editar ${p.descricao}`} onClick={() => abrir(p)}>
                          <PencilIcon />
                        </Button>
                        <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${p.descricao}`} onClick={() => parcelas.excluir(p.id)}>
                          <Trash2Icon />
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <PainelParcela
        aberto={aberto}
        onAbertoChange={setAberto}
        parcela={editando}
        perfil={perfil}
        mes={mes}
        onSalvar={(p) => {
          parcelas.salvar(p);
          setAberto(false);
        }}
      />
    </div>
  );
}
