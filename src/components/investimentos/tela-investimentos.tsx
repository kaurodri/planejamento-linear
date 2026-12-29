"use client";

import { useState } from "react";
import { PlusIcon, SlidersHorizontalIcon, Trash2Icon } from "lucide-react";

import { CampoNumero } from "@/components/campo-numero";
import { CampoValor } from "@/components/casa/campo-valor";
import { useDados, useMesesDosPlanos, useMesPadrao } from "@/components/dados-provider";
import { Figuras } from "@/components/figuras";
import { Medidor } from "@/components/medidor";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { emCentavos, formatarCentavos } from "@/lib/financas";
import { acharMoeda, calcularCarteira } from "@/lib/investimentos";
import { calcularPilares, gastosDoMes, normalizar, planoDoMes } from "@/lib/pilares";
import { EditorMetas } from "./editor-metas";

const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

export function TelaInvestimentos() {
  const { ativos, milhas, moedas, instituicoes, planos, gastos, faturas } = useDados();
  const [editando, setEditando] = useState(false);
  const mes = useMesPadrao(useMesesDosPlanos());
  // Enquanto não for digitado, o aporte é o que resta no pilar de investimentos do mês.
  const [digitado, setDigitado] = useState<number | null | undefined>(undefined);
  const pilar = calcularPilares(
    planoDoMes(planos.itens, mes),
    gastosDoMes(gastos.itens, faturas.itens, mes, "Kauan"),
  ).pilares.find((p) => normalizar(p.pilar.nome).startsWith("investimento"));
  const sugerido = pilar && pilar.restou > 0 ? pilar.restou / 100 : null;
  const aporte = digitado === undefined ? sugerido : digitado;
  const carteira = calcularCarteira(
    instituicoes.itens,
    ativos.itens,
    moedas.itens,
    aporte === null ? 0 : emCentavos(aporte),
  );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Investimentos</h1>
        <Button variant="outline" aria-expanded={editando} onClick={() => setEditando(!editando)}>
          <SlidersHorizontalIcon data-icon="inline-start" />
          {editando ? "Fechar planejamento" : "Editar planejamento"}
        </Button>
      </header>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <Figuras itens={[{ rotulo: "Total em reais", valor: formatarCentavos(carteira.total) }]} />
        <div className="flex flex-wrap gap-4 text-sm">
          {moedas.itens.map((m) => (
            <div key={m.id} className="flex items-center gap-2">
              {m.nome} (R$)
              <CampoNumero
                rotulo={`${m.nome} em reais`}
                className="w-20"
                valor={m.taxa}
                onValorChange={(taxa) => taxa > 0 && moedas.salvar({ ...m, taxa })}
              />
            </div>
          ))}
          <div className="flex items-center gap-2">
            Próximo aporte (R$)
            <CampoValor rotulo="Próximo aporte" className="w-28" valor={aporte} onValorChange={setDigitado} />
          </div>
        </div>
      </div>

      {digitado === undefined && sugerido !== null && (
        <p className="text-sm text-muted-foreground">
          O aporte sugerido é o que resta no pilar {pilar?.pilar.nome} deste mês.
        </p>
      )}

      {editando && <EditorMetas instituicoes={instituicoes.itens} onSalvar={instituicoes.salvar} />}

      {carteira.instituicoes.map(({ inst, classes, valor, atual, aporte: parte }) => (
        <Card key={inst.nome} className="pb-0">
          <CardHeader>
            <CardTitle>{inst.nome}</CardTitle>
            <CardDescription className="tabular-nums">
              {pct(atual)} da carteira, meta {pct(inst.meta)}
            </CardDescription>
            <CardAction className="text-right tabular-nums">
              <p className="font-medium">{formatarCentavos(valor)}</p>
              {parte > 0 && <p className="text-muted-foreground">Aportar {formatarCentavos(parte)}</p>}
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 px-0">
            <div className="px-4">
              <Medidor
                rotulo={`${inst.nome}: ${pct(atual)}, meta ${pct(inst.meta)}`}
                valor={atual}
                limite={100}
                meta={inst.meta}
              />
            </div>
            <ul className="divide-y border-t">
              {classes.map((c) => (
                <li key={c.classe.nome} className="flex flex-col gap-2 px-4 py-3">
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <span className="font-medium">{c.classe.nome}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {pct(c.atual)}, meta {pct(c.classe.meta)}
                    </span>
                    <span className="ml-auto tabular-nums">
                      {c.aporte > 0 && (
                        <span className="mr-3 text-muted-foreground">Aportar {formatarCentavos(c.aporte)}</span>
                      )}
                      {formatarCentavos(c.valor)}
                    </span>
                  </div>
                  {c.itens.map(({ ativo: a, valor: v }) => (
                    <div key={a.id} className="flex flex-wrap items-center gap-2 text-muted-foreground">
                      <Input
                        key={a.nome}
                        aria-label={`Nome de ${a.nome}`}
                        autoComplete="off"
                        className="h-7 min-w-32 flex-1 text-foreground"
                        defaultValue={a.nome}
                        onBlur={(e) => {
                          const nome = e.target.value.trim();
                          if (!nome) e.target.value = a.nome;
                          else if (nome !== a.nome) ativos.salvar({ ...a, nome });
                        }}
                      />
                      <div className="flex items-center gap-2">
                        <CampoNumero
                          rotulo={`Quantidade de ${a.nome}`}
                          className="w-16 text-foreground sm:w-18"
                          valor={a.quantidade}
                          onValorChange={(quantidade) => ativos.salvar({ ...a, quantidade })}
                        />
                        <span className="whitespace-nowrap">× {acharMoeda(moedas.itens, a.moeda).simbolo}</span>
                        <CampoNumero
                          rotulo={`Preço de ${a.nome}`}
                          className="w-18 text-foreground sm:w-20"
                          valor={a.preco}
                          onValorChange={(preco) => ativos.salvar({ ...a, preco })}
                        />
                        <span className="min-w-14 text-right tabular-nums sm:w-18">{formatarCentavos(v)}</span>
                        <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${a.nome}`} onClick={() => ativos.excluir(a.id)}>
                          <Trash2Icon />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="self-start"
                    aria-label={`Adicionar ativo em ${c.classe.nome}, ${inst.nome}`}
                    onClick={() =>
                      ativos.salvar({
                        id: crypto.randomUUID(),
                        instituicao: inst.nome,
                        classe: c.classe.nome,
                        moeda: inst.moeda,
                        nome: "Novo ativo",
                        quantidade: 1,
                        preco: 0,
                      })
                    }
                  >
                    <PlusIcon data-icon="inline-start" />
                    Ativo
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardHeader>
          <CardTitle>Milhas e pontos</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-6">
          {milhas.itens.map((m) => (
            <div key={m.id} className="flex items-center gap-2">
              {m.nome}
              <CampoNumero
                rotulo={`Pontos ${m.nome}`}
                className="w-24"
                valor={m.pontos}
                onValorChange={(pontos) => milhas.salvar({ ...m, pontos })}
              />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
