import { useState } from "react";
import Link from "next/link";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  ClockIcon,
  EyeIcon,
  EyeOffIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react";

import { corDoSaldo } from "@/components/cor-do-saldo";
import { useDados } from "@/components/dados-provider";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip } from "@/components/ui/tooltip";
import {
  cartaoDasFaturas,
  dataDoVencimento,
  diaDeVencimento,
  mudarDiaDeVencimento,
  pagamDasFixas,
  porVencimento,
  separarSaidas,
  situacaoDaFixa,
  sugestaoDoFechamento,
  totaisDaCasa,
  variacao,
  type GastosDoMesAnterior,
  type MesCasa,
} from "@/lib/casa";
import { desfazerParte, pagarParte, type Fatura } from "@/lib/faturas";
import { emCentavos, formatarCentavos, formatarData } from "@/lib/financas";
import { MORADORES } from "@/lib/perfis";
import type { Ajuste, Ocorrencia } from "@/lib/recorrentes";
import { cn } from "@/lib/utils";
import { CampoData } from "./campo-data";
import { CampoDia } from "./campo-dia";
import { CampoValor } from "./campo-valor";
import { useOcultosDoAluguel } from "./ocultos-do-aluguel";

/** Cópia da lista com o item da posição i alterado. */
const alterar = <T,>(lista: T[], i: number, mudanca: Partial<T>) =>
  lista.map((item, j) => (j === i ? { ...item, ...mudanca } : item));

const juntarNomes = new Intl.ListFormat("pt-BR");

const PAGO = "bg-positivo text-positivo-foreground";
const PENDENTE = "bg-atencao text-atencao-foreground";

const SITUACAO = {
  atrasada: { Icone: CircleAlertIcon, cor: "text-negativo-foreground" },
  perto: { Icone: ClockIcon, cor: "text-atencao-foreground" },
};

export function DetalheMes({
  mes,
  recorrentes,
  faturas,
  anterior,
  onMesChange,
}: {
  mes: MesCasa;
  recorrentes: Ocorrencia[];
  faturas: Fatura[];
  anterior: GastosDoMesAnterior;
  onMesChange: (mes: MesCasa) => void;
}) {
  const totais = totaisDaCasa(mes, recorrentes);
  const sugestao = sugestaoDoFechamento(mes, totais);

  return (
    <div className="grid items-start gap-4 tabular-nums lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4">
        <Cartao mes={mes} faturas={faturas} anterior={anterior?.cartao} onMesChange={onMesChange} />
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
                <dt>Contribuições</dt>
                <dd className="px-2.5 text-right">{formatarCentavos(totais.contribuicoes)}</dd>
                <dt>Recebido</dt>
                <dd className="px-2.5 text-right">{formatarCentavos(totais.recebido)}</dd>
                <dt>Falta receber</dt>
                <dd className="px-2.5 text-right">{formatarCentavos(totais.faltaReceber)}</dd>
                <dt>Financiamento</dt>
                <dd className="w-28">
                  <CampoValor
                    rotulo="Financiamento"
                    valor={mes.financiamento}
                    onValorChange={(financiamento) => onMesChange({ ...mes, financiamento })}
                  />
                </dd>
                <dt className="font-medium text-foreground!">Restou</dt>
                <dd className={cn("rounded-md px-2.5 py-1 text-right font-medium", corDoSaldo(totais.restou))}>
                  {formatarCentavos(totais.restou)}
                </dd>
              </dl>
              {totais.faltaCobrir !== null && (
                <p className="mt-3 text-muted-foreground">
                  {totais.faltaCobrir === 0
                    ? "O recebido já cobre o financiamento."
                    : `Faltam R$ ${formatarCentavos(totais.faltaCobrir)} para o recebido cobrir o financiamento.`}
                </p>
              )}
              {sugestao?.tipo === "sobra" && (
                <p className="mt-3 text-muted-foreground">
                  Sobram R$ {formatarCentavos(sugestao.valor)}. Sugestão: guardar para imprevistos da casa.
                </p>
              )}
              {sugestao?.tipo === "falta" && (
                <div className="mt-3 text-muted-foreground">
                  <p>Para as contribuições cobrirem o financiamento, cada um acrescenta:</p>
                  <ul className="mt-1">
                    {sugestao.partes.map(([pessoa, valor]) => (
                      <li key={pessoa}>
                        {pessoa}: R$ {formatarCentavos(valor)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </details>
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Aluguel mes={mes} onMesChange={onMesChange} />

        <SaidasFixas
          mes={mes}
          recorrentes={recorrentes}
          total={totais.despesasFixas}
          variaveisAntes={anterior?.despesasVariaveis}
          onMesChange={onMesChange}
        />
      </div>
    </div>
  );
}

function Aluguel({ mes, onMesChange }: { mes: MesCasa; onMesChange: (mes: MesCasa) => void }) {
  const { config, salvarConfig, hoje } = useDados();
  const [detalhes, setDetalhes] = useState(false);
  const { ocultos, mostrar, lido } = useOcultosDoAluguel();
  const fora = mes.contribuicoes.filter((c) => c.fora);
  const visiveis = mes.contribuicoes.filter((c) => !ocultos.includes(c.pessoa));
  const mudarPresenca = (pessoa: string, saiu: boolean) =>
    onMesChange({
      ...mes,
      contribuicoes: mes.contribuicoes.map((c) => (c.pessoa === pessoa ? { ...c, fora: saiu } : c)),
    });
  const vencimentos = config.vencimentosDaCasa ?? [];
  const mudarVencimento = (pessoa: string, dia: number | null) =>
    salvarConfig({ vencimentosDaCasa: mudarDiaDeVencimento(vencimentos, pessoa, mes.id, dia) });

  return (
    <Secao
      titulo="Aluguel"
      acao={<BotaoDetalhes secao="do aluguel" abertos={detalhes} onAbertosChange={setDetalhes} />}
    >
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="h-8 pl-4 text-foreground/70">Pessoa</TableHead>
          {detalhes ? (
            <>
              <TableHead className="h-8 w-14 px-0 text-center text-foreground/70 sm:w-16">Mostrar</TableHead>
              <TableHead className="h-8 w-12 px-0 text-center text-foreground/70 sm:w-18">Dia</TableHead>
              <TableHead className="h-8 w-9 px-0 text-center text-foreground/70 sm:w-14">Pago</TableHead>
              <TableHead className="h-8 w-25 pr-4.5 text-right text-foreground/70 sm:w-32">Valor</TableHead>
              <TableHead className="h-8 w-8 p-0 sm:w-11">
                <span className="sr-only">Remover</span>
              </TableHead>
            </>
          ) : (
            <>
              <TableHead className="h-8 w-31 px-1 text-foreground/70 sm:w-38 sm:pl-4">Contribui em</TableHead>
              <TableHead className="h-8 w-25 pr-6.5 text-right text-foreground/70 sm:w-32">Valor</TableHead>
            </>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {!detalhes && visiveis.length === 0 && (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={3} className="px-4 whitespace-normal text-muted-foreground">
              Ninguém marcado para mostrar. Escolha nos detalhes.
            </TableCell>
          </TableRow>
        )}
        {!detalhes &&
          visiveis
            .filter((c) => !c.fora)
            .map(({ pessoa, valor, pago }) => {
              const data = dataDoVencimento(vencimentos, pessoa, mes.id);
              return (
                // Até ler a escolha, só guarda o espaço, para quem está oculto não aparecer ao abrir a página.
                <TableRow key={pessoa} className={cn(!lido && "invisible")}>
                  <TableCell className="pl-4">
                    <span className="flex items-center gap-1.5">
                      {pessoa}
                      {/* Fica no nome, e não na data, porque o dia de vencimento é opcional. */}
                      {pago && <IconePago texto={`Aluguel pago por ${pessoa}`} />}
                    </span>
                  </TableCell>
                  <TableCell className="px-1 text-muted-foreground sm:pl-4">
                    <Vencimento
                      data={data}
                      situacao={pago || !valor ? null : situacaoDaFixa({ data, pago }, hoje, config.diasDeAviso)}
                    />
                  </TableCell>
                  <TableCell className="pr-6.5 text-right">
                    {valor === null ? "–" : formatarCentavos(emCentavos(valor))}
                  </TableCell>
                </TableRow>
              );
            })}
        {detalhes && mes.contribuicoes.map((c, i) => !c.fora && (
          <TableRow key={c.pessoa}>
            <TableCell className="pr-0 pl-4">{c.pessoa}</TableCell>
            <TableCell>
              <Checkbox
                className="mx-auto"
                aria-label={`Mostrar ${c.pessoa} fora dos detalhes`}
                checked={!ocultos.includes(c.pessoa)}
                onCheckedChange={(visivel) => mostrar(c.pessoa, visivel)}
              />
            </TableCell>
            <TableCell className="px-0 py-1">
              <CampoDia
                rotulo={`Dia de vencimento de ${c.pessoa}, deste mês em diante`}
                dia={diaDeVencimento(vencimentos, c.pessoa, mes.id)}
                onDiaChange={(dia) => mudarVencimento(c.pessoa, dia)}
              />
            </TableCell>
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
            <TableCell className="py-1 pr-2">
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
            <TableCell className="px-0 py-1 text-center">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remover ${c.pessoa} deste mês`}
                // Sem ninguém, não haveria com quem dividir as contas.
                disabled={mes.contribuicoes.length - fora.length === 1}
                onClick={() => mudarPresenca(c.pessoa, true)}
              >
                <XIcon />
              </Button>
            </TableCell>
          </TableRow>
        ))}
        {(detalhes ? fora : visiveis.filter((c) => c.fora)).map(({ pessoa }) => (
          <TableRow key={pessoa} className={cn("text-muted-foreground hover:bg-transparent", !lido && "invisible")}>
            <TableCell colSpan={detalhes ? 6 : 3} className="py-1 pl-4 whitespace-normal">
              {pessoa} está fora das contas deste mês.{" "}
              {detalhes && (
                <Button
                  variant="link"
                  size="xs"
                  className="px-0"
                  aria-label={`Incluir de volta ${pessoa} neste mês`}
                  onClick={() => mudarPresenca(pessoa, false)}
                >
                  Incluir de volta
                </Button>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Secao>
  );
}

function SaidasFixas({
  mes,
  recorrentes,
  total,
  variaveisAntes,
  onMesChange,
}: {
  mes: MesCasa;
  recorrentes: Ocorrencia[];
  total: number;
  variaveisAntes?: Map<string, number>;
  onMesChange: (mes: MesCasa) => void;
}) {
  const { ajustarRecorrente, config, hoje } = useDados();
  const [detalhes, setDetalhes] = useState(false);
  const colunasDoRotulo = detalhes ? 3 : 2;
  const linhas = [
    ...mes.despesasFixas.map((d, i) => ({
      id: d.nome,
      nome: d.nome,
      data: d.vencimento,
      valor: d.valor,
      pago: d.pago,
      pessoas: null,
      alterada: false,
      mudar: ({ data, ...mudanca }: Ajuste) =>
        onMesChange({
          ...mes,
          despesasFixas: alterar(mes.despesasFixas, i, {
            ...mudanca,
            ...(data !== undefined && { vencimento: data }),
          }),
        }),
    })),
    ...recorrentes.map(({ recorrente: r, data, valor, pago, pessoas, alterada }) => ({
      id: r.id,
      nome: r.descricao,
      data,
      valor,
      pago,
      pessoas,
      alterada,
      mudar: (ajuste: Ajuste | null) => ajustarRecorrente(r.id, mes.id, ajuste),
    })),
  ].sort(porVencimento);

  return (
    <Secao
      titulo="Saídas fixas"
      acao={
        <BotaoDetalhes secao="das saídas fixas" abertos={detalhes} onAbertosChange={setDetalhes} />
      }
    >
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="h-8 pl-4 text-foreground/70">Despesa</TableHead>
          <TableHead
            className={cn("h-8 px-1 text-foreground/70 sm:pl-4", detalhes ? "w-26 sm:w-38" : "w-31 sm:w-32")}
            aria-sort="ascending"
          >
            Vence
          </TableHead>
          {detalhes && (
            <TableHead className="h-8 w-10 px-0 text-center text-foreground/70 sm:w-16">Pago</TableHead>
          )}
          <TableHead
            className={cn("h-8 w-25 pr-6.5 text-right text-foreground/70", detalhes ? "sm:w-32" : "sm:w-38")}
          >
            Valor
          </TableHead>
        </TableRow>
      </TableHeader>
      {separarSaidas(linhas).map(({ titulo, saidas, total: subtotal }) => (
        <TableBody key={titulo} className="border-b">
          <TableRow className="bg-muted hover:bg-muted">
            <TableHead scope="rowgroup" className="h-9 pl-4 font-semibold">
              {titulo}
            </TableHead>
            <TableCell colSpan={colunasDoRotulo} className="pr-6.5 font-semibold">
              <Subtotal valor={subtotal} />
            </TableCell>
          </TableRow>
          {saidas.map(({ id, nome, data, valor, pago, pessoas, alterada, mudar }) =>
            detalhes ? (
              <TableRow key={id}>
                <TableCell className="pr-1 pl-4">
                  <p className="wrap-break-word whitespace-normal">{nome}</p>
                  {pessoas && (
                    <p className="text-xs whitespace-normal text-muted-foreground">{pessoas.join(", ")}</p>
                  )}
                  {alterada && (
                    <Button
                      variant="link"
                      size="xs"
                      className="px-0 has-data-[icon=inline-start]:pl-0"
                      aria-label={`Desfazer ajuste de ${nome} neste mês`}
                      onClick={() => ajustarRecorrente(id, mes.id, null)}
                    >
                      <RotateCcwIcon data-icon="inline-start" />
                      Desfazer ajuste
                    </Button>
                  )}
                </TableCell>
                <TableCell className="px-1 py-1 sm:px-2">
                  <CampoData rotulo={`Vencimento: ${nome}`} data={data} onDataChange={(nova) => mudar({ data: nova })} />
                </TableCell>
                <TableCell>
                  <Checkbox
                    className="mx-auto"
                    aria-label={`${nome}: pago`}
                    checked={pago ?? false}
                    onCheckedChange={(marcado) => mudar({ pago: marcado })}
                  />
                </TableCell>
                <TableCell className="py-1 pr-4">
                  <CampoValor
                    rotulo={nome}
                    valor={valor}
                    className={pago ? PAGO : PENDENTE}
                    onValorChange={(novo) => mudar({ valor: novo })}
                  />
                  <div className="flex justify-end pr-2.5 not-has-[button]:hidden">
                    <Variacao valor={emCentavos(valor ?? 0)} anterior={variaveisAntes?.get(nome)} />
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              <TableRow key={id}>
                <TableCell className="pr-1 pl-4 wrap-break-word whitespace-normal">{nome}</TableCell>
                <TableCell className="px-1 text-muted-foreground sm:pl-4">
                  <Vencimento data={data} situacao={situacaoDaFixa({ data, pago }, hoje, config.diasDeAviso)} />
                </TableCell>
                <TableCell className="pr-6.5">
                  {/* No celular não cabe ao lado, então a variação fica embaixo do valor. */}
                  <span className="flex flex-col-reverse items-end sm:flex-row sm:items-center sm:justify-end sm:gap-1.5">
                    <Variacao valor={emCentavos(valor ?? 0)} anterior={variaveisAntes?.get(nome)} />
                    {valor === null ? "–" : formatarCentavos(emCentavos(valor))}
                  </span>
                </TableCell>
              </TableRow>
            ),
          )}
        </TableBody>
      ))}
      <TableBody>
        <TableRow className="bg-muted font-medium hover:bg-muted">
          <TableCell colSpan={colunasDoRotulo} className="pl-4">
            Total
          </TableCell>
          <TableCell className="pr-6.5 text-right">{formatarCentavos(total)}</TableCell>
        </TableRow>
        {pagamDasFixas(mes, recorrentes).map(({ pessoas, valor }) => (
          <TableRow key={valor} className="font-medium text-blue-700 hover:bg-transparent">
            <TableCell colSpan={colunasDoRotulo} className="pl-4 whitespace-normal">
              {juntarNomes.format(pessoas)} {pessoas.length > 1 ? "pagam" : "paga"}
            </TableCell>
            <TableCell className="pr-6.5 text-right">{formatarCentavos(valor)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Secao>
  );
}

/** A data e, quando há, a situação. A paga fica só com o ícone, para não encher a lista. */
function Vencimento({ data, situacao }: { data: string | null; situacao: ReturnType<typeof situacaoDaFixa> }) {
  const texto = data ? formatarData(data, { day: "2-digit", month: "2-digit", year: "numeric" }) : "–";
  if (!situacao) return texto;
  if (situacao.tipo === "paga")
    return (
      <span className="flex items-center gap-1.5">
        {texto}
        <IconePago texto={situacao.texto} />
      </span>
    );
  const { Icone, cor } = SITUACAO[situacao.tipo];
  return (
    <>
      {texto}
      <span className={cn("flex items-center gap-1 text-xs font-medium", cor)}>
        <Icone aria-hidden className="size-3.5" />
        {situacao.texto}
      </span>
    </>
  );
}

/** Quanto o gasto subiu ou caiu em relação ao mês anterior, em centavos. */
function Variacao({ valor, anterior }: { valor: number; anterior?: number }) {
  const mudou = variacao(valor, anterior);
  if (!mudou) return null;
  const Seta = mudou.subiu ? ArrowUpIcon : ArrowDownIcon;
  const diferenca = formatarCentavos(mudou.diferenca);
  const texto = `${mudou.subiu ? "Aumentou" : "Diminuiu"} R$ ${diferenca} em relação ao mês anterior`;
  return (
    <Tooltip
      dica={texto}
      className={cn(
        ICONE_COM_DICA,
        "flex items-center gap-0.5 text-xs font-medium",
        mudou.subiu ? "text-negativo-foreground" : "text-positivo-foreground",
      )}
    >
      <span aria-hidden>{diferenca}</span>
      <Seta aria-hidden className="size-4" />
      <span className="sr-only">{texto}</span>
    </Tooltip>
  );
}

function Subtotal({ valor, anterior }: { valor: number; anterior?: number }) {
  return (
    <span className="flex items-center justify-end gap-1.5">
      <Variacao valor={valor} anterior={anterior} />
      {/* No celular, a palavra dá lugar à variação. */}
      <span className="text-xs font-normal text-muted-foreground max-sm:sr-only">Subtotal</span> {formatarCentavos(valor)}
    </span>
  );
}

const ICONE_COM_DICA =
  "-m-1 shrink-0 cursor-default rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-dado";

function IconePago({ texto }: { texto: string }) {
  return (
    <Tooltip dica={texto} className={cn(ICONE_COM_DICA, "text-positivo-foreground")}>
      <CircleCheckIcon aria-hidden className="size-4" />
      <span className="sr-only">{texto}</span>
    </Tooltip>
  );
}

function BotaoDetalhes({
  secao,
  abertos,
  onAbertosChange,
}: {
  secao: string;
  abertos: boolean;
  onAbertosChange: (abertos: boolean) => void;
}) {
  return (
    <Button
      variant="ghost"
      className="-my-2.5 -mr-2 size-10 focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-dado"
      title={abertos ? "Ocultar detalhes" : "Exibir detalhes"}
      aria-label={`Detalhes ${secao}`}
      aria-expanded={abertos}
      onClick={() => onAbertosChange(!abertos)}
    >
      {abertos ? <EyeOffIcon /> : <EyeIcon />}
    </Button>
  );
}

/** Liga os cartões à pessoa por uma linha vertical, na direção da seta dela. */
const SUBITEM =
  "relative pl-11 before:absolute before:inset-y-0 before:left-6 before:w-px before:bg-border sm:pl-14";

function Cartao({
  mes,
  faturas,
  anterior,
  onMesChange,
}: {
  mes: MesCasa;
  faturas: Fatura[];
  anterior?: Map<string, number>;
  onMesChange: (mes: MesCasa) => void;
}) {
  const { faturas: colecao } = useDados();
  const [detalhes, setDetalhes] = useState(false);
  const [recolhidos, setRecolhidos] = useState<string[]>([]);
  const linhas = cartaoDasFaturas(faturas);
  const avulsos = mes.cartao.map((c, i) => ({ ...c, i }));
  const grupos = MORADORES.map((pessoa) => {
    const doMes = avulsos.filter((c) => c.pessoa === pessoa);
    const dasFaturas = linhas.filter((l) => l.pessoa === pessoa);
    const total =
      doMes.reduce((s, c) => s + emCentavos(c.valor ?? 0), 0) +
      dasFaturas.reduce((s, l) => s + l.valor, 0);
    const pagos = [...doMes, ...dasFaturas].filter((c) => c.pago).length;
    return { pessoa, doMes, dasFaturas, total, pagos, quantos: doMes.length + dasFaturas.length };
  }).filter((g) => g.quantos > 0);

  return (
    <Secao
      titulo="Saídas variáveis"
      acao={<BotaoDetalhes secao="das saídas variáveis" abertos={detalhes} onAbertosChange={setDetalhes} />}
    >
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="h-8 pl-4 text-foreground/70">Titular / Cartão</TableHead>
          {detalhes && <TableHead className="h-8 w-16 text-center text-foreground/70">Pago</TableHead>}
          <TableHead className={cn("h-8 pr-6.5 text-right text-foreground/70", detalhes ? "w-28 sm:w-40" : "w-44 sm:w-56")}>
            Valor
          </TableHead>
        </TableRow>
      </TableHeader>
      {grupos.length === 0 && (
        <TableBody>
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={detalhes ? 3 : 2} className="px-4 whitespace-normal text-muted-foreground">
              Nenhum gasto de cartão neste mês.{" "}
              <Link href="/casa/faturas" className="text-foreground underline underline-offset-4">
                Adicionar em Faturas
              </Link>
            </TableCell>
          </TableRow>
        </TableBody>
      )}
      {grupos.map(({ pessoa, doMes, dasFaturas, total, pagos, quantos }) => {
        const aberto = !recolhidos.includes(pessoa);
        const todosPagos = pagos === quantos;
        return (
          <TableBody key={pessoa} className="not-last:border-b">
            <TableRow className="bg-muted hover:bg-muted has-aria-expanded:bg-muted">
              <TableHead scope="rowgroup" className="h-9 p-0">
                <button
                  type="button"
                  aria-expanded={aberto}
                  onClick={() =>
                    setRecolhidos(aberto ? [...recolhidos, pessoa] : recolhidos.filter((p) => p !== pessoa))
                  }
                  className="flex h-9 w-full cursor-pointer items-center gap-1.5 pl-4 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-dado focus-visible:ring-inset"
                >
                  <ChevronRightIcon
                    aria-hidden
                    className={cn("size-4 text-muted-foreground transition-transform", aberto && "rotate-90")}
                  />
                  {pessoa}
                  <span
                    className={cn(
                      "ml-1 flex items-center gap-1 text-xs font-medium",
                      todosPagos ? "text-positivo-foreground" : "text-muted-foreground",
                    )}
                  >
                    {todosPagos && <CircleCheckIcon aria-hidden className="size-3.5" />}
                    {todosPagos ? "Tudo pago" : `${pagos} de ${quantos} ${quantos === 1 ? "pago" : "pagos"}`}
                  </span>
                </button>
              </TableHead>
              <TableCell colSpan={detalhes ? 2 : 1} className="pr-6.5 font-semibold">
                <Subtotal valor={total} anterior={anterior?.get(pessoa)} />
              </TableCell>
            </TableRow>
            {aberto && !detalhes &&
              [
                ...doMes.map((c, n) => ({
                  id: c.id,
                  nome: doMes.length > 1 ? `Cartão ${n + 1}` : "Cartão",
                  valor: c.valor === null ? null : emCentavos(c.valor),
                  pago: c.pago,
                })),
                ...dasFaturas.map(({ fatura, valor, pago }) => ({ id: fatura.id, nome: fatura.nome, valor, pago })),
              ].map(({ id, nome, valor, pago }) => (
                <TableRow key={id}>
                  <TableCell className={SUBITEM}>
                    <span className="flex items-center gap-1.5">
                      <span className="truncate">{nome}</span>
                      {/* Com tudo pago, a linha da pessoa já diz; repetir o ícone seria ruído. */}
                      {pago &&
                        (todosPagos ? <span className="sr-only">Pago</span> : <IconePago texto={`Cartão pago por ${pessoa}`} />)}
                    </span>
                  </TableCell>
                  <TableCell className="pr-6.5 text-right">{valor === null ? "–" : formatarCentavos(valor)}</TableCell>
                </TableRow>
              ))}
            {aberto && detalhes && doMes.map(({ i, ...c }, n) => (
              <TableRow key={c.id}>
                <TableCell className={SUBITEM}>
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
            {aberto && detalhes && dasFaturas.map(({ fatura, valor, pago }) => (
              <TableRow key={fatura.id}>
                <TableCell className={cn("pr-0 wrap-break-word whitespace-normal", SUBITEM)}>{fatura.nome}</TableCell>
                <TableCell>
                  <Checkbox
                    className="mx-auto"
                    aria-label={`${fatura.nome}: parte de ${pessoa} paga`}
                    checked={pago}
                    onCheckedChange={(marcado) =>
                      colecao.salvar(marcado ? pagarParte(fatura, pessoa) : desfazerParte(fatura, pessoa))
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
          </TableBody>
        );
      })}
    </Secao>
  );
}

function Secao({
  titulo,
  acao,
  children,
}: {
  titulo: string;
  acao?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="gap-2 pb-0">
      <CardHeader>
        <CardTitle>{titulo}</CardTitle>
        {acao && <CardAction>{acao}</CardAction>}
      </CardHeader>
      <CardContent className="px-0">
        <Table className="table-fixed">{children}</Table>
      </CardContent>
    </Card>
  );
}
