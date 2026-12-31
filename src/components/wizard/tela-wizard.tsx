import Link from "next/link";

import { Figuras } from "@/components/figuras";
import { Limite } from "@/components/limite";
import { ListaAvisos } from "@/components/lista-avisos";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NavegadorDoWizard } from "@/components/wizard/navegador";
import { O_QUE_O_ACERTO_INCLUI } from "@/lib/casa";
import { formatarCentavos, formatarData } from "@/lib/financas";
import type { Movimento, VisaoDoWizard } from "@/lib/wizard";

export function TelaWizard({ meses, visao }: { meses: string[]; visao: VisaoDoWizard }) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Wizard</h1>
        <NavegadorDoWizard meses={meses} mes={visao.mes} />
      </header>

      <Figuras
        itens={[
          {
            rotulo: "Saldo no início do mês",
            valor: formatarCentavos(visao.saldoAnterior),
            negativo: visao.saldoAnterior < 0,
          },
          { rotulo: "Entradas", valor: formatarCentavos(visao.entradas) },
          { rotulo: "Saídas", valor: formatarCentavos(visao.saidas) },
          {
            rotulo: "Saldo no fim do mês",
            valor: formatarCentavos(visao.restou),
            negativo: visao.restou < 0,
          },
        ]}
      />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="gap-2 pb-0">
            <CardHeader>
              <CardTitle>Avisos</CardTitle>
            </CardHeader>
            <CardContent className="px-0">
              <ListaAvisos avisos={visao.avisos} vazio="Nenhum aviso." />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Orçamentos</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {visao.envelopes.length + visao.orcamentos.length === 0 && (
                <p className="text-muted-foreground">Nenhum orçamento neste mês.</p>
              )}
              {visao.envelopes.map(({ meta, nome, ...e }) => (
                <Limite key={e.id} {...e} nome={meta ? `${nome} (salvo)` : nome} meta={meta} />
              ))}
              {visao.orcamentos.map((o) => (
                <Limite key={o.id} {...o} nome={`${o.nome} (ciclo do Kauan)`} />
              ))}
              <Link
                href={`/wizard/orcamentos?mes=${visao.mes}`}
                className="w-fit underline underline-offset-4"
              >
                Abrir orçamentos
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pilares</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {visao.pilares.map((p) => (
                <Limite key={p.id} {...p} />
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Contas no fim do mês</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <dl className="flex flex-col gap-2 tabular-nums">
                {visao.contas.map((c) => (
                  <Linha key={c.id} rotulo={c.somar ? c.nome : `${c.nome} (fora do total)`} valor={c.saldo} />
                ))}
              </dl>
              <Link href={`/wizard/contas?mes=${visao.mes}`} className="w-fit underline underline-offset-4">
                Abrir contas
              </Link>
            </CardContent>
          </Card>

          {visao.casa && (
            <Card>
              <CardHeader>
                <CardTitle>Sua parte na casa</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="text-muted-foreground">{O_QUE_O_ACERTO_INCLUI}</p>
                <dl className="flex flex-col gap-2 tabular-nums">
                  <Linha rotulo="Total" valor={visao.casa.total} />
                  <Linha rotulo="Falta pagar" valor={visao.casa.falta} />
                </dl>
              </CardContent>
            </Card>
          )}

          <Card className="gap-2 pb-0">
            <CardHeader>
              <CardTitle>Movimentos</CardTitle>
            </CardHeader>
            <CardContent className="px-0">
              {visao.movimentos.length === 0 ? (
                <p className="px-4 pb-4 text-muted-foreground">Nenhum movimento neste mês.</p>
              ) : (
                <ul className="divide-y border-t">
                  {visao.movimentos.map((m) => (
                    <ItemMovimento key={m.id} movimento={m} />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="font-medium">{formatarCentavos(valor)}</dd>
    </div>
  );
}

function ItemMovimento({ movimento: m }: { movimento: Movimento }) {
  return (
    <li className="flex items-baseline gap-3 px-4 py-2 tabular-nums">
      <span className="shrink-0 text-muted-foreground">
        {formatarData(m.data, { day: "2-digit", month: "2-digit" })}
      </span>
      <span className="min-w-0 flex-1 wrap-break-word">
        <Link href={m.href} className="underline-offset-4 hover:underline focus-visible:underline">
          {m.descricao}
        </Link>
      </span>
      <span>
        {m.valor > 0 && "+"}
        {formatarCentavos(m.valor)}
      </span>
    </li>
  );
}
