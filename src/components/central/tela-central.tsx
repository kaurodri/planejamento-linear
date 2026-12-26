"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRightIcon, CircleAlertIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";

import { corDoSaldo } from "@/components/cor-do-saldo";
import { useMesPadrao } from "@/components/dados-provider";
import { Figuras } from "@/components/figuras";
import { Medidor } from "@/components/medidor";
import { NavegadorMes } from "@/components/navegador-mes";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Aviso, MesCentral } from "@/lib/central";
import { formatarCentavos, formatarData } from "@/lib/financas";
import { cn } from "@/lib/utils";

const NIVEL = {
  critico: { Icone: CircleAlertIcon, nome: "Crítico", cor: "text-destructive" },
  atencao: { Icone: TriangleAlertIcon, nome: "Atenção", cor: "text-atencao-foreground" },
  info: { Icone: InfoIcon, nome: "Informação", cor: "text-muted-foreground" },
};

export function TelaCentral({ meses }: { meses: MesCentral[] }) {
  const ids = meses.map((m) => m.id);
  const padrao = useMesPadrao(ids);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const i = Math.max(0, ids.indexOf(escolhido ?? padrao));
  const mes = meses[i];
  const doMes = mes.pendencias.reduce((s, p) => s + p.valor, 0);
  const anteriores = mes.restou - mes.previsto - doMes;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Central</h1>
        <NavegadorMes meses={ids} mes={mes.id} onMesChange={setEscolhido} />
      </header>

      <Figuras
        itens={[
          { rotulo: "Entradas", valor: formatarCentavos(mes.entradas) },
          { rotulo: "Saídas", valor: formatarCentavos(mes.saidas) },
          {
            rotulo: `Menor saldo (${formatarData(mes.menorSaldo.data, { day: "2-digit", month: "2-digit" })})`,
            valor: formatarCentavos(mes.menorSaldo.valor),
            negativo: mes.menorSaldo.valor < 0,
          },
          {
            rotulo: "Saldo previsto",
            valor: formatarCentavos(mes.previsto),
            negativo: mes.previsto < 0,
          },
        ]}
      />

      <main className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="gap-2 pb-0">
          <CardHeader>
            <CardTitle>Avisos</CardTitle>
          </CardHeader>
          <CardContent className="px-0">
            {mes.avisos.length === 0 ? (
              <p className="px-4 pb-4 text-muted-foreground">Nada a resolver neste mês.</p>
            ) : (
              <ul className="divide-y border-t">
                {mes.avisos.map((a) => (
                  <ItemAviso key={a.texto} aviso={a} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Como chega no saldo previsto</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="flex flex-col gap-2 tabular-nums">
                <Linha rotulo="Restou na linha do tempo" valor={mes.restou} />
                {mes.pendencias.map((p) => (
                  <Linha
                    key={p.nome}
                    rotulo={
                      <Link href={p.href} className="underline underline-offset-4">
                        {p.nome}
                      </Link>
                    }
                    valor={-p.valor}
                  />
                ))}
                {anteriores > 0 && <Linha rotulo="Pendências de meses anteriores" valor={-anteriores} />}
                <div className="flex items-center justify-between gap-4 border-t pt-2 font-medium">
                  <dt>Saldo previsto</dt>
                  <dd className={cn("-mr-2 rounded-md px-2 py-0.5", corDoSaldo(mes.previsto))}>
                    {formatarCentavos(mes.previsto)}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Limites</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Limite nome="Pilares" gasto={mes.pilares.gasto} limite={mes.pilares.planejado} />
              {mes.orcamentos.map((o) => (
                <Limite key={o.id} nome={o.nome} gasto={o.gasto} limite={o.limite} />
              ))}
            </CardContent>
          </Card>

          {mes.casa && (
            <Card>
              <CardHeader>
                <CardTitle>Acerto da casa</CardTitle>
              </CardHeader>
              <CardContent>
                <table className="w-full tabular-nums">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th className="pb-2 text-left font-normal">Pessoa</th>
                      <th className="pb-2 text-right font-normal">Total</th>
                      <th className="pb-2 text-right font-normal">Falta pagar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mes.casa.pessoas.map((p) => (
                      <tr key={p.pessoa}>
                        <td className="py-1">{p.pessoa}</td>
                        <td className="py-1 text-right">{formatarCentavos(p.total)}</td>
                        <td className="py-1 text-right font-medium">{formatarCentavos(p.falta)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}

function ItemAviso({ aviso }: { aviso: Aviso }) {
  const { Icone, nome, cor } = NIVEL[aviso.nivel];
  return (
    <li>
      <Link
        href={aviso.href}
        className="flex items-start gap-3 px-4 py-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <Icone aria-label={nome} className={cn("mt-0.5 size-4 shrink-0", cor)} />
        <span className="min-w-0 flex-1">{aviso.texto}</span>
        <ChevronRightIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

function Linha({ rotulo, valor }: { rotulo: React.ReactNode; valor: number }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd>{formatarCentavos(valor)}</dd>
    </div>
  );
}

function Limite({ nome, gasto, limite }: { nome: string; gasto: number; limite: number }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="flex justify-between gap-4 tabular-nums">
        <span>{nome}</span>
        <span className="text-muted-foreground">
          {formatarCentavos(gasto)} de {formatarCentavos(limite)}
        </span>
      </p>
      <Medidor rotulo={`Usado em ${nome}`} valor={gasto} limite={limite} />
    </div>
  );
}
