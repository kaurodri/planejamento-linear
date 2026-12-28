"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DownloadIcon, ListFilterIcon, StarIcon } from "lucide-react";

import { Escolha } from "@/components/extrator/escolha";
import { Figuras } from "@/components/figuras";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useBaixar } from "@/components/use-baixar";
import { Painel } from "@/components/wizard/contas/pecas";
import { formatarCentavos } from "@/lib/financas";
import {
  descreverFiltros,
  descreverIntervalo,
  ehData,
  FILTROS,
  filtrosAtivos,
  formatarCelula,
  NOME_DO_PERIODO,
  NOME_DO_RELATORIO,
  paraQuery,
  PERIODOS,
  TIPOS_DE_RELATORIO,
  type Consulta,
  type Relatorio,
} from "@/lib/relatorios";
import { cn } from "@/lib/utils";
import type { OpcoesDeRelatorio } from "@/server/relatorios";
import { Grafico } from "./grafico";
import { Favoritos, FormFiltros } from "./paineis";

export function TelaRelatorios({
  consulta,
  relatorio: r,
  opcoes,
  hoje,
}: {
  consulta: Consulta;
  relatorio: Relatorio;
  opcoes: OpcoesDeRelatorio;
  hoje: string;
}) {
  const router = useRouter();
  // Enquanto o próximo relatório não chega, o atual fica na tela, esmaecido.
  const [pendente, iniciar] = useTransition();
  const [painel, setPainel] = useState<"filtros" | "favoritos" | null>(null);
  const { baixar, gerando, erro } = useBaixar();

  const abrir = (mudanca: Partial<Consulta>) =>
    iniciar(() => router.push(`/wizard/relatorios?${paraQuery({ ...consulta, ...mudanca })}`, { scroll: false }));
  const exportar = (formato: "csv" | "pdf") =>
    baixar(
      `/api/relatorios?${paraQuery(consulta)}&formato=${formato}`,
      `${r.titulo} ${r.intervalo!.de} a ${r.intervalo!.ate}.${formato}`,
    );
  const ativos = filtrosAtivos(consulta);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Relatórios</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setPainel("favoritos")}>
            <StarIcon data-icon="inline-start" />
            Favoritos
          </Button>
          {(["csv", "pdf"] as const).map((formato) => (
            <Button
              key={formato}
              variant="outline"
              disabled={gerando || pendente || r.vazio}
              aria-label={`Baixar em ${formato.toUpperCase()}`}
              onClick={() => exportar(formato)}
            >
              <DownloadIcon data-icon="inline-start" />
              {formato.toUpperCase()}
            </Button>
          ))}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <Escolha
          rotulo="Período"
          opcoes={PERIODOS.map((p) => ({ value: p, label: NOME_DO_PERIODO[p] }))}
          valor={consulta.periodo}
          onEscolher={(periodo) =>
            abrir(
              periodo === "intervalo"
                ? { periodo, de: r.intervalo?.de ?? hoje, ate: r.intervalo?.ate ?? hoje }
                : { periodo, de: null, ate: null },
            )
          }
        />
        {consulta.periodo === "intervalo" && (
          <Datas
            key={`${consulta.de} ${consulta.ate}`}
            de={consulta.de!}
            ate={consulta.ate!}
            onMudar={(de, ate) => abrir({ de, ate })}
          />
        )}
        <Escolha
          rotulo="Relatório"
          opcoes={TIPOS_DE_RELATORIO.map((t) => ({ value: t, label: NOME_DO_RELATORIO[t] }))}
          valor={consulta.tipo}
          onEscolher={(tipo) => abrir({ tipo })}
        />
        {FILTROS[consulta.tipo].length > 0 && (
          <Button variant="outline" onClick={() => setPainel("filtros")}>
            <ListFilterIcon data-icon="inline-start" />
            Filtros{ativos > 0 && ` (${ativos})`}
          </Button>
        )}
      </div>
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}

      <div aria-busy={pendente} className={cn("flex flex-col gap-4 transition-opacity", pendente && "opacity-50")}>
        <p className="text-sm text-muted-foreground">
          {r.intervalo && descreverIntervalo(r.intervalo)}
          {ativos > 0 && <span className="block">Filtros: {descreverFiltros(consulta, opcoes)}</span>}
        </p>
        {r.aviso && <p className="text-sm text-atencao-foreground">{r.aviso}</p>}
        {r.vazio ? (
          <Card>
            <CardContent className="text-muted-foreground">
              {!r.intervalo
                ? consulta.tipo === "patrimonio"
                  ? "O patrimônio só vai até hoje e dentro do período do planejamento. Escolha outras datas."
                  : "O período escolhido fica fora do planejamento. Escolha outras datas."
                : consulta.tipo === "tag" && ativos === 0
                  ? "Nenhum gasto com tag neste período. As tags são colocadas nas transações, em Orçamentos."
                  : "Nenhum movimento neste período com estes filtros."}
            </CardContent>
          </Card>
        ) : (
          <>
            <Figuras
              itens={r.figuras.map((f) => ({
                rotulo: f.rotulo,
                valor: formatarCentavos(f.valor),
                negativo: f.valor < 0,
              }))}
            />
            <Card>
              <CardHeader>
                <CardTitle>
                  {r.titulo}
                  {r.grafico.tipo === "barras" && r.linhas.length > r.grafico.pontos.length &&
                    `: os ${r.grafico.pontos.length} maiores`}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Grafico key={paraQuery(consulta)} dados={r.grafico} />
              </CardContent>
            </Card>
            <Card className="py-0">
              <CardContent className="px-0">
                <Table rotulo={`Tabela: ${r.titulo}`}>
                  <TableHeader>
                    <TableRow>
                      {r.colunas.map((c) => (
                        <TableHead key={c.nome} className={cn("px-4", c.formato !== "texto" && "text-right")}>
                          {c.nome}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {r.linhas.map((linha, i) => (
                      <TableRow key={i}>
                        {linha.map((valor, j) => (
                          <TableCell
                            key={j}
                            className={cn(
                              "px-4",
                              r.colunas[j].formato === "texto"
                                ? "min-w-32 wrap-break-word whitespace-normal"
                                : "text-right tabular-nums",
                            )}
                          >
                            {formatarCelula(valor, r.colunas[j])}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <p className="text-sm text-muted-foreground">{r.nota}</p>
          </>
        )}
      </div>

      <Painel
        aberto={painel === "filtros"}
        onFechar={() => setPainel(null)}
        titulo="Filtros"
        descricao="Dentro de um filtro, basta um valor bater. Entre filtros, todos precisam bater."
      >
        <FormFiltros
          consulta={consulta}
          opcoes={opcoes}
          onAplicar={(filtros) => {
            setPainel(null);
            abrir(filtros);
          }}
        />
      </Painel>
      <Painel
        aberto={painel === "favoritos"}
        onFechar={() => setPainel(null)}
        titulo="Favoritos"
        descricao="Relatórios salvos com o período e os filtros."
      >
        <Favoritos consulta={consulta} favoritos={opcoes.favoritos} onFechar={() => setPainel(null)} />
      </Painel>
    </div>
  );
}

/** Só muda com o botão: quem digita passa por anos incompletos. */
function Datas({ de, ate, onMudar }: { de: string; ate: string; onMudar: (de: string, ate: string) => void }) {
  const [datas, setDatas] = useState({ de, ate });
  const [aviso, setAviso] = useState<string | null>(null);

  function aplicar() {
    if (datas.de === de && datas.ate === ate) return setAviso(null);
    if (!ehData(datas.de) || !ehData(datas.ate)) return setAviso("Preencha as duas datas.");
    if (datas.de > datas.ate) return setAviso("A primeira data vem depois da última.");
    setAviso(null);
    onMudar(datas.de, datas.ate);
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        aplicar();
      }}
    >
      {(["de", "ate"] as const).map((campo) => (
        <Input
          key={campo}
          type="date"
          aria-label={campo === "de" ? "Primeiro dia" : "Último dia"}
          min="2000-01-01"
          max="2099-12-31"
          className="w-36 bg-background"
          value={datas[campo]}
          onChange={(e) => setDatas({ ...datas, [campo]: e.target.value })}
        />
      ))}
      <Button type="submit" variant="secondary">
        Aplicar
      </Button>
      {aviso && (
        <p role="alert" className="text-destructive">
          {aviso}
        </p>
      )}
    </form>
  );
}
