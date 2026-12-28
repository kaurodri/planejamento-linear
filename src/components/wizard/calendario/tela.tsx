"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NavegadorDoWizard } from "@/components/wizard/navegador";
import type { DiaDoCalendario } from "@/lib/calendario";
import { formatarCentavos, formatarData, ultimoDia } from "@/lib/financas";
import { cn } from "@/lib/utils";
import type { VisaoDoCalendario } from "@/server/calendario";

const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const CALOR = ["", "bg-dado/10", "bg-dado/20", "bg-dado/30", "bg-dado/45"];

const emReais = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const vencimentos = (d: DiaDoCalendario) => d.eventos.length + d.semValor.length;

export function TelaCalendario({
  meses,
  visao,
  diaInicial,
}: {
  meses: string[];
  visao: VisaoDoCalendario;
  diaInicial: string;
}) {
  const { mes, hoje, dias } = visao;
  const router = useRouter();
  const [carregando, iniciar] = useTransition();
  const [escolhido, setEscolhido] = useState(diaInicial);
  const dia = dias.find((d) => d.data === escolhido)!;
  const ultimoMes = meses[meses.length - 1];

  function irPara(data: string) {
    if (dias.some((d) => d.data === data)) return setEscolhido(data);
    // Enquanto se digita o ano, a data ainda não é de um mês conhecido.
    if (meses.includes(data.slice(0, 7)))
      iniciar(() => router.push(`/wizard/calendario?mes=${data.slice(0, 7)}&dia=${data}`));
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Calendário</h1>
        <div className="flex flex-wrap items-center gap-2">
          <NavegadorDoWizard meses={meses} mes={mes} />
          <Input
            type="date"
            aria-label="Ver o saldo previsto em"
            className="w-40"
            min={`${meses[0]}-01`}
            max={`${ultimoMes}-${ultimoDia(ultimoMes)}`}
            // Navegar para outro mês remonta a tela com a data nova.
            key={escolhido}
            defaultValue={escolhido}
            onChange={(e) => irPara(e.target.value)}
          />
        </div>
      </header>

      <div
        aria-busy={carregando}
        className={cn("grid items-start gap-4 lg:grid-cols-[2fr_1fr]", carregando && "opacity-60")}
      >
        <div className="flex min-w-0 flex-col gap-2">
          <div aria-hidden className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
            {SEMANA.map((s) => (
              <span key={s}>{s}</span>
            ))}
          </div>
          <ol className="grid grid-cols-7 gap-1">
            {dias.map((d, i) => (
              <li
                key={d.data}
                style={i === 0 ? { gridColumnStart: new Date(`${d.data}T00:00:00Z`).getUTCDay() + 1 } : undefined}
              >
                <Celula dia={d} hoje={d.data === hoje} marcado={d === dia} onClick={() => setEscolhido(d.data)} />
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">
            Cor mais forte: mais saídas no dia. O valor na célula é a soma das saídas, em reais. O ponto vermelho marca um
            dia com alguma conta negativa, sem contar as que ficam fora do total.
          </p>
        </div>

        <Detalhe dia={dia} hoje={hoje} />
      </div>
    </div>
  );
}

function Celula({
  dia: d,
  hoje,
  marcado,
  onClick,
}: {
  dia: DiaDoCalendario;
  hoje: boolean;
  marcado: boolean;
  onClick: () => void;
}) {
  const quantos = vencimentos(d);
  const negativo = d.saldos.some((s) => s.somar && s.saldo < 0);
  const rotulo = [
    `${formatarData(d.data, { weekday: "long", day: "numeric", month: "long" })}${hoje ? ", hoje" : ""}`,
    quantos > 0 && `${quantos} ${quantos === 1 ? "movimento" : "movimentos"}`,
    d.saidas > 0 && `saídas de R$ ${formatarCentavos(d.saidas)}`,
    negativo && "conta negativa",
  ];
  return (
    <button
      type="button"
      aria-label={rotulo.filter(Boolean).join(", ")}
      aria-pressed={marcado}
      aria-current={hoje ? "date" : undefined}
      onClick={onClick}
      className={cn(
        "flex h-16 w-full flex-col items-start justify-between rounded-lg border p-1.5 text-left tabular-nums outline-none hover:border-foreground/40 focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-20 sm:p-2",
        CALOR[d.nivel],
        marcado && "border-foreground ring-1 ring-foreground",
      )}
    >
      <span className="flex w-full items-center justify-between text-sm">
        <span className={cn(hoje && "font-semibold underline underline-offset-4")}>{Number(d.data.slice(8))}</span>
        {negativo && <span className="size-2 rounded-full bg-destructive" />}
      </span>
      <span className="flex w-full flex-col text-xs">
        {d.saidas > 0 && <span className="truncate">{emReais.format(d.saidas / 100)}</span>}
        {quantos > 0 && (
          <span className="hidden truncate text-foreground/80 sm:block">
            {quantos} {quantos === 1 ? "item" : "itens"}
          </span>
        )}
      </span>
    </button>
  );
}

function Detalhe({ dia: d, hoje }: { dia: DiaDoCalendario; hoje: string }) {
  return (
    <Card aria-live="polite" className="pb-0">
      <CardHeader>
        <CardTitle>{formatarData(d.data, { weekday: "long", day: "numeric", month: "long" })}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <h2 className="text-muted-foreground">{d.data > hoje ? "Saldo previsto no fim do dia" : "Saldo no fim do dia"}</h2>
        <dl className="flex flex-col gap-2 tabular-nums">
          {d.saldos.map((s) => (
            <div key={s.id} className="flex justify-between gap-4">
              <dt>
                {s.nome}
                {!s.somar && <span className="text-muted-foreground"> (fora do total)</span>}
              </dt>
              <dd className={cn("font-medium", s.saldo < 0 && "text-destructive")}>{formatarCentavos(s.saldo)}</dd>
            </div>
          ))}
          {d.saldos.length > 1 && (
            <div className="flex justify-between gap-4 border-t pt-2">
              <dt>Total em conta</dt>
              <dd className={cn("font-medium", d.total < 0 && "text-destructive")}>{formatarCentavos(d.total)}</dd>
            </div>
          )}
        </dl>
      </CardContent>
      <div className="border-t">
        {vencimentos(d) === 0 ? (
          <p className="px-4 py-3 text-muted-foreground">Nenhum movimento neste dia.</p>
        ) : (
          <ul className="divide-y">
            {d.eventos.map((e) => (
              <li key={e.id} className="flex items-baseline gap-3 px-4 py-2 tabular-nums">
                <span className="min-w-0 flex-1 wrap-break-word">
                  {e.nome}
                  <span className="block text-xs text-muted-foreground">
                    {e.transferencia && "Transferência · "}
                    {e.conta}
                  </span>
                </span>
                <span>
                  {!e.transferencia && e.valor > 0 && "+"}
                  {formatarCentavos(e.valor)}
                </span>
              </li>
            ))}
            {d.semValor.map((nome, i) => (
              <li key={`${i}:${nome}`} className="flex items-baseline gap-3 px-4 py-2">
                <span className="min-w-0 flex-1 wrap-break-word">
                  {nome}
                  <span className="block text-xs text-muted-foreground">Fora da previsão</span>
                </span>
                <span>Sem valor</span>
              </li>
            ))}
          </ul>
        )}
        <Link
          href={`/wizard/contas?mes=${d.data.slice(0, 7)}`}
          className="block border-t px-4 py-3 underline underline-offset-4"
        >
          Abrir contas do mês
        </Link>
      </div>
    </Card>
  );
}
