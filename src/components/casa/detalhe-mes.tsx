import { Fragment } from "react";
import Link from "next/link";
import { ChevronRightIcon, RotateCcwIcon } from "lucide-react";

import { corDoSaldo } from "@/components/cor-do-saldo";
import { useDados } from "@/components/dados-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cartaoDasFaturas, parteDasDespesas, totaisDaCasa, type MesCasa } from "@/lib/casa";
import type { Fatura } from "@/lib/faturas";
import { emCentavos, formatarCentavos } from "@/lib/financas";
import { MORADORES } from "@/lib/perfis";
import type { Ocorrencia } from "@/lib/recorrentes";
import { cn } from "@/lib/utils";
import { CampoData } from "./campo-data";
import { CampoValor } from "./campo-valor";

/** Cópia da lista com o item da posição i alterado. */
const alterar = <T,>(lista: T[], i: number, mudanca: Partial<T>) =>
  lista.map((item, j) => (j === i ? { ...item, ...mudanca } : item));

const PAGO = "bg-positivo text-positivo-foreground";
const PENDENTE = "bg-atencao text-atencao-foreground";

/** Não aparece na lista do aluguel; a parte dele continua no fechamento. */
const FORA_DO_ALUGUEL = "Kauan";

export function DetalheMes({
  mes,
  recorrentes,
  faturas,
  onMesChange,
}: {
  mes: MesCasa;
  recorrentes: Ocorrencia[];
  faturas: Fatura[];
  onMesChange: (mes: MesCasa) => void;
}) {
  const totais = totaisDaCasa(mes, recorrentes);

  return (
    <main className="grid items-start gap-4 tabular-nums lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4">
        <Cartao mes={mes} faturas={faturas} onMesChange={onMesChange} />
        <Card className="py-0">
          <details className="group/fechamento">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
              <CardTitle>Fechamento</CardTitle>
              <ChevronRightIcon
                aria-hidden
                className="size-4 text-muted-foreground transition-transform group-open/fechamento:rotate-90"
              />
            </summary>
            <CardContent className="pb-4">
              <dl className="grid grid-cols-[1fr_auto] items-center gap-y-2 *:odd:text-muted-foreground">
                <dt>Total recebido</dt>
                <dd className="px-2.5 text-right">{formatarCentavos(totais.contribuicoes)}</dd>
                <dt>Financiamento</dt>
                <dd className="w-28">
                  <CampoValor
                    rotulo="Financiamento"
                    valor={mes.financiamento}
                    onValorChange={(financiamento) => onMesChange({ ...mes, financiamento })}
                  />
                </dd>
                <dt>Despesas fixas</dt>
                <dd className="px-2.5 text-right">{formatarCentavos(totais.despesasFixas)}</dd>
                <dt className="font-medium text-foreground!">Restou</dt>
                <dd className={cn("rounded-md px-2.5 py-1 text-right font-medium", corDoSaldo(totais.restou))}>
                  {formatarCentavos(totais.restou)}
                </dd>
              </dl>
            </CardContent>
          </details>
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Secao titulo="Aluguel">
          <Colunas nomes={["Pessoa", "Pago", "Valor"]} />
          <TableBody>
            {mes.contribuicoes.map((c, i) => c.pessoa !== FORA_DO_ALUGUEL && (
              <TableRow key={c.pessoa}>
                <TableCell className="pl-4">{c.pessoa}</TableCell>
                <TableCell>
                  <Checkbox
                    className="mx-auto"
                    aria-label={`Parte de ${c.pessoa} paga`}
                    checked={c.pago}
                    onCheckedChange={(pago) =>
                      onMesChange({
                        ...mes,
                        contribuicoes: alterar(mes.contribuicoes, i, { pago }),
                      })
                    }
                  />
                </TableCell>
                <TableCell className="py-1 pr-4">
                  <CampoValor
                    rotulo={`Parte de ${c.pessoa}`}
                    valor={c.valor}
                    className={c.pago ? PAGO : PENDENTE}
                    onValorChange={(valor) =>
                      onMesChange({
                        ...mes,
                        contribuicoes: alterar(mes.contribuicoes, i, { valor }),
                      })
                    }
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Secao>

        <DespesasFixas
          mes={mes}
          recorrentes={recorrentes}
          total={totais.despesasFixas}
          onMesChange={onMesChange}
        />
      </div>
    </main>
  );
}

function DespesasFixas({
  mes,
  recorrentes,
  total,
  onMesChange,
}: {
  mes: MesCasa;
  recorrentes: Ocorrencia[];
  total: number;
  onMesChange: (mes: MesCasa) => void;
}) {
  const { ajustarRecorrente } = useDados();

  return (
    <Secao titulo="Despesas fixas">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="h-8 pl-4 font-normal text-muted-foreground">Despesa</TableHead>
          <TableHead className="h-8 w-26 px-1 font-normal text-muted-foreground sm:w-38 sm:pl-4">Vence</TableHead>
          <TableHead className="h-8 w-10 px-0 text-center font-normal text-muted-foreground sm:w-16">Pago</TableHead>
          <TableHead className="h-8 w-25 pr-6.5 text-right font-normal text-muted-foreground sm:w-32">Valor</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {mes.despesasFixas.map((d, i) => {
          const mudar = (mudanca: Partial<typeof d>) =>
            onMesChange({ ...mes, despesasFixas: alterar(mes.despesasFixas, i, mudanca) });
          return (
            <TableRow key={d.nome}>
              <TableCell className="pr-1 pl-4 wrap-break-word whitespace-normal">{d.nome}</TableCell>
              <TableCell className="px-1 py-1 sm:px-2">
                <CampoData
                  rotulo={`Vencimento: ${d.nome}`}
                  data={d.vencimento}
                  onDataChange={(vencimento) => mudar({ vencimento })}
                />
              </TableCell>
              <TableCell>
                <Checkbox
                  className="mx-auto"
                  aria-label={`${d.nome}: pago`}
                  checked={d.pago ?? false}
                  onCheckedChange={(pago) => mudar({ pago })}
                />
              </TableCell>
              <TableCell className="py-1 pr-4">
                <CampoValor
                  rotulo={d.nome}
                  valor={d.valor}
                  className={d.pago ? PAGO : PENDENTE}
                  onValorChange={(valor) => mudar({ valor })}
                />
              </TableCell>
            </TableRow>
          );
        })}
        {recorrentes.map(({ recorrente: r, valor, data, pago, alterada }) => (
          <TableRow key={r.id}>
            <TableCell className="pr-1 pl-4">
              <p className="wrap-break-word whitespace-normal">{r.descricao}</p>
              <p className="text-xs whitespace-normal text-muted-foreground">{r.pessoas.join(", ")}</p>
              {alterada && (
                <Button
                  variant="link"
                  size="xs"
                  className="px-0 has-data-[icon=inline-start]:pl-0"
                  aria-label={`Voltar ${r.descricao} ao padrão neste mês`}
                  onClick={() => ajustarRecorrente(r.id, mes.id, null)}
                >
                  <RotateCcwIcon data-icon="inline-start" />
                  Desfazer ajuste
                </Button>
              )}
            </TableCell>
            <TableCell className="px-1 py-1 sm:px-2">
              <CampoData
                rotulo={`Vencimento: ${r.descricao}`}
                data={data}
                onDataChange={(nova) => ajustarRecorrente(r.id, mes.id, { data: nova })}
              />
            </TableCell>
            <TableCell>
              <Checkbox
                className="mx-auto"
                aria-label={`${r.descricao}: pago`}
                checked={pago}
                onCheckedChange={(marcado) => ajustarRecorrente(r.id, mes.id, { pago: marcado })}
              />
            </TableCell>
            <TableCell className="py-1 pr-4">
              <CampoValor
                rotulo={r.descricao}
                valor={valor}
                className={pago ? PAGO : PENDENTE}
                onValorChange={(novo) => ajustarRecorrente(r.id, mes.id, { valor: novo })}
              />
            </TableCell>
          </TableRow>
        ))}
        {MORADORES.map((pessoa) => (
          <TableRow key={pessoa} className="font-medium hover:bg-transparent">
            <TableCell colSpan={3} className="pl-4">
              {pessoa} paga
            </TableCell>
            <TableCell className="pr-6.5 text-right">{formatarCentavos(parteDasDespesas(total))}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Secao>
  );
}

function Cartao({
  mes,
  faturas,
  onMesChange,
}: {
  mes: MesCasa;
  faturas: Fatura[];
  onMesChange: (mes: MesCasa) => void;
}) {
  const { faturas: colecao } = useDados();
  const linhas = cartaoDasFaturas(faturas);
  const avulsos = mes.cartao.map((c, i) => ({ ...c, i }));
  const grupos = MORADORES.map((pessoa) => {
    const doMes = avulsos.filter((c) => c.pessoa === pessoa);
    const dasFaturas = linhas.filter((l) => l.pessoa === pessoa);
    const total =
      doMes.reduce((s, c) => s + emCentavos(c.valor ?? 0), 0) +
      dasFaturas.reduce((s, l) => s + l.valor, 0);
    return { pessoa, doMes, dasFaturas, total };
  }).filter((g) => g.doMes.length + g.dasFaturas.length > 0);

  return (
    <Secao titulo="Saídas - Cartão">
      <Colunas nomes={["Cartão", "Pago", "Valor"]} />
      <TableBody>
        {grupos.length === 0 && (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={3} className="px-4 whitespace-normal text-muted-foreground">
              Nenhum gasto de cartão neste mês.{" "}
              <Link href="/casa/faturas" className="text-foreground underline underline-offset-4">
                Adicionar em Faturas
              </Link>
            </TableCell>
          </TableRow>
        )}
        {grupos.map(({ pessoa, doMes, dasFaturas, total }) => (
          <Fragment key={pessoa}>
            <TableRow className="bg-muted/50 font-medium hover:bg-muted/50">
              <TableHead scope="row" colSpan={2} className="h-9 pl-4">
                {pessoa}
              </TableHead>
              <TableCell className="pr-6.5 text-right">{formatarCentavos(total)}</TableCell>
            </TableRow>
            {doMes.map(({ i, ...c }, n) => (
              <TableRow key={c.id}>
                <TableCell className="pl-8">
                  Cartão{doMes.length > 1 && ` ${n + 1}`}
                </TableCell>
                <TableCell>
                  <Checkbox
                    className="mx-auto"
                    aria-label={`Cartão ${n + 1} (${pessoa}) pago`}
                    checked={c.pago}
                    onCheckedChange={(pago) =>
                      onMesChange({ ...mes, cartao: alterar(mes.cartao, i, { pago }) })
                    }
                  />
                </TableCell>
                <TableCell className="py-1 pr-4">
                  <CampoValor
                    rotulo={`Valor do cartão ${n + 1} (${pessoa})`}
                    valor={c.valor}
                    className={c.pago ? PAGO : PENDENTE}
                    onValorChange={(valor) =>
                      onMesChange({ ...mes, cartao: alterar(mes.cartao, i, { valor }) })
                    }
                  />
                </TableCell>
              </TableRow>
            ))}
            {dasFaturas.map(({ fatura, valor, pago }) => (
              <TableRow key={fatura.id}>
                <TableCell className="truncate pl-8">{fatura.nome}</TableCell>
                <TableCell>
                  <Checkbox
                    className="mx-auto"
                    aria-label={`${fatura.nome}: parte de ${pessoa} paga`}
                    checked={pago}
                    onCheckedChange={(marcado) =>
                      colecao.salvar({
                        ...fatura,
                        pagoPor: marcado
                          ? [...fatura.pagoPor, pessoa]
                          : fatura.pagoPor.filter((p) => p !== pessoa),
                      })
                    }
                  />
                </TableCell>
                <TableCell className="py-1 pr-4">
                  <p className={cn("rounded-lg px-2.5 py-1 text-right", pago ? PAGO : PENDENTE)}>
                    {formatarCentavos(valor)}
                  </p>
                </TableCell>
              </TableRow>
            ))}
          </Fragment>
        ))}
      </TableBody>
    </Secao>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <Card className="gap-2 pb-0">
      <CardHeader>
        <CardTitle>{titulo}</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        <Table className="table-fixed">{children}</Table>
      </CardContent>
    </Card>
  );
}

function Colunas({ nomes: [primeira, meio, ultima] }: { nomes: [string, string, string] }) {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead className="h-8 pl-4 font-normal text-muted-foreground">{primeira}</TableHead>
        <TableHead className="h-8 w-16 text-center font-normal text-muted-foreground">{meio}</TableHead>
        <TableHead className="h-8 w-34 pr-6.5 text-right font-normal text-muted-foreground">{ultima}</TableHead>
      </TableRow>
    </TableHeader>
  );
}
