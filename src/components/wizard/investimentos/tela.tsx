"use client";

import { useState } from "react";
import { ArrowLeftRightIcon, PencilIcon, PlusIcon } from "lucide-react";

import { Escolha } from "@/components/extrator/escolha";
import { Figuras } from "@/components/figuras";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Painel } from "@/components/wizard/contas/pecas";
import { formatarCentavos, formatarData } from "@/lib/financas";
import { NOME_DO_TIPO } from "@/lib/investimentos";
import { formatarDecimal, paraEscala, valorEmCentavos, type Operacao } from "@/lib/operacoes";
import { cn } from "@/lib/utils";
import type { AtivoDaCarteira, VisaoDosInvestimentos } from "@/server/investimentos";
import {
  FormAtivo,
  FormCorretora,
  FormMoeda,
  FormNovaMoeda,
  FormNovoAtivo,
  FormOperacao,
  FormPreco,
  ListaDeCorretoras,
  ListaDeMoedas,
} from "./formularios";

type Conteudo =
  | { tipo: "novo" }
  | { tipo: "moedas" }
  | { tipo: "moeda"; id: string | null }
  | { tipo: "corretoras" }
  | { tipo: "corretora"; corretora: VisaoDosInvestimentos["instituicoes"][number] | null; daLista: boolean }
  | { tipo: "operacao"; operacao: Operacao | null; ativoId: string }
  | { tipo: "preco"; ativo: AtivoDaCarteira }
  | { tipo: "ativo"; ativo: AtivoDaCarteira };

const completa = (data: string) => formatarData(data, { day: "2-digit", month: "2-digit", year: "numeric" });
const comSinal = (centavos: number) => `${centavos > 0 ? "+" : ""}${formatarCentavos(centavos)}`;

export function TelaInvestimentosDoWizard({ visao }: { visao: VisaoDosInvestimentos }) {
  // O conteúdo fica até o próximo, para o painel não se esvaziar enquanto fecha.
  const [painel, setPainel] = useState<Conteudo | null>(null);
  const [visivel, setVisivel] = useState(false);
  const [grupo, setGrupo] = useState<"instituicao" | "tipo">("instituicao");
  function abrir(conteudo: Conteudo) {
    setPainel(conteudo);
    setVisivel(true);
  }
  const fechar = () => setVisivel(false);

  const { ativos, operacoes, historico } = visao;
  // Pelo id, para as cotações se atualizarem com o painel aberto.
  const moedaAberta = painel?.tipo === "moeda" ? visao.moedas.find((m) => m.id === painel.id) : undefined;
  const nomes = new Map(ativos.map((a) => [a.id, a.nome]));
  const [titulo, descricao] = painel ? textosDoPainel(painel, nomes, moedaAberta?.nome) : ["", ""];
  const grupos = [
    ...Map.groupBy(ativos, (a) =>
      grupo === "instituicao" ? a.instituicao : a.tipo ? NOME_DO_TIPO[a.tipo] : "Sem tipo",
    ),
  ];
  const comGanho = ativos.filter((a) => a.ganho !== null);
  const antigos = ativos.filter((a) => a.precoAntigo).length;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Investimentos</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Escolha
            rotulo="Agrupar por"
            opcoes={[
              { value: "instituicao", label: "Por corretora" },
              { value: "tipo", label: "Por tipo" },
            ]}
            valor={grupo}
            onEscolher={setGrupo}
          />
          <Button variant="outline" onClick={() => abrir({ tipo: "moedas" })}>
            Moedas
          </Button>
          <Button variant="outline" onClick={() => abrir({ tipo: "corretoras" })}>
            Corretoras
          </Button>
          {visao.instituicoes.length > 0 && (
            <Button variant="outline" onClick={() => abrir({ tipo: "novo" })}>
              <PlusIcon data-icon="inline-start" />
              Novo ativo
            </Button>
          )}
          {ativos.length > 0 && (
            <Button onClick={() => abrir({ tipo: "operacao", operacao: null, ativoId: ativos[0].id })}>
              <ArrowLeftRightIcon data-icon="inline-start" />
              Comprar ou vender
            </Button>
          )}
        </div>
      </header>

      <Figuras
        itens={[
          { rotulo: "Patrimônio", valor: formatarCentavos(visao.patrimonio), negativo: visao.patrimonio < 0 },
          { rotulo: "Saldo das contas hoje", valor: formatarCentavos(visao.contas), negativo: visao.contas < 0 },
          { rotulo: "Investimentos", valor: formatarCentavos(visao.carteira) },
          ...(comGanho.length > 0
            ? [
                {
                  rotulo: "Ganho sobre as compras registradas",
                  valor: comSinal(comGanho.reduce((s, a) => s + a.ganho!, 0)),
                },
              ]
            : []),
        ]}
      />
      <p className="text-sm text-muted-foreground">
        Valores em reais.{" "}
        {visao.moedas
          .map((m) => {
            const data = m.cambios.length > 0 ? completa(m.cambios[0].data) : "sem data";
            return `${m.nome} a R$ ${formatarDecimal(paraEscala(m.taxa), 2)} (${data})`;
          })
          .join(", ")}
        {antigos > 0 && (
          <span className="block text-atencao-foreground">
            {antigos === 1 ? "1 ativo está" : `${antigos} ativos estão`} com preço antigo ou sem data. Atualize para o
            patrimônio ficar certo.
          </span>
        )}
      </p>

      <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="flex min-w-0 flex-col gap-4">
          {ativos.length === 0 && <p className="text-muted-foreground">Nenhum ativo na carteira.</p>}
          {grupos.map(([nome, itens]) => {
            const corretora = grupo === "instituicao" && visao.instituicoes.find((i) => i.nome === nome);
            return (
              <Card key={nome} className="pb-0">
                <CardHeader>
                  <CardTitle>{nome}</CardTitle>
                  <CardAction className="flex items-center gap-1 font-medium tabular-nums">
                    {formatarCentavos(itens.reduce((s, a) => s + a.valor, 0))}
                    {corretora && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="Editar ou excluir"
                        aria-label={`Editar ou excluir a corretora ${nome}`}
                        onClick={() => abrir({ tipo: "corretora", corretora, daLista: false })}
                      >
                        <PencilIcon />
                      </Button>
                    )}
                  </CardAction>
                </CardHeader>
                <CardContent className="px-0">
                  <ul className="divide-y border-t">
                    {itens.map((a) => (
                      <ItemAtivo key={a.id} ativo={a} porTipo={grupo === "tipo"} onAbrir={abrir} />
                    ))}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card className="pb-0">
            <CardHeader>
              <CardTitle>Compras e vendas</CardTitle>
            </CardHeader>
            <CardContent className="px-0">
              {operacoes.length === 0 ? (
                <p className="px-4 pb-4 text-muted-foreground">
                  Nenhuma registrada. Com as compras, o Wizard calcula o preço médio e o ganho.
                </p>
              ) : (
                <ul className="divide-y border-t">
                  {operacoes.map((o) => {
                    const { moeda, simbolo } = ativos.find((a) => a.id === o.ativoId)!;
                    return (
                      <li key={o.id} className="flex items-center gap-3 px-4 py-2 tabular-nums">
                        <span className="min-w-0 flex-1 wrap-break-word">
                          {o.tipo === "compra" ? "Compra" : "Venda"} de {nomes.get(o.ativoId)}
                          <span className="block text-xs text-muted-foreground">
                            {completa(o.data)} · {formatarDecimal(o.quantidade)} × {simbolo}{" "}
                            {formatarDecimal(o.preco, 2)}
                          </span>
                        </span>
                        <span>
                          {moeda !== "BRL" && `${simbolo} `}
                          {formatarCentavos(valorEmCentavos(o.quantidade, o.preco))}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Editar"
                          aria-label={`Editar ${o.tipo} de ${nomes.get(o.ativoId)} em ${completa(o.data)}`}
                          onClick={() => abrir({ tipo: "operacao", operacao: o, ativoId: o.ativoId })}
                        >
                          <PencilIcon />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="pb-0">
            <CardHeader>
              <CardTitle>Carteira no fim de cada mês</CardTitle>
            </CardHeader>
            <CardContent className="px-0">
              {historico.length === 0 ? (
                <p className="px-4 pb-4 text-muted-foreground">
                  Aparece depois do primeiro mês encerrado com preço ou operação registrada.
                </p>
              ) : (
                <>
                  <ul className="divide-y border-t">
                    {historico.toReversed().map((h) => (
                      <li key={h.mes} className="flex justify-between gap-3 px-4 py-2 tabular-nums">
                        <span>{formatarData(`${h.mes}-01`, { month: "long", year: "numeric" })}</span>
                        <span>{formatarCentavos(h.valor)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="border-t px-4 py-3 text-xs text-muted-foreground">
                    Usa a cotação de cada data, ou a última informada antes dela. Um ativo sem preço na época, ou um mês
                    antes da primeira cotação, entra com o primeiro valor conhecido.
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Painel aberto={visivel} onFechar={fechar} titulo={titulo} descricao={descricao}>
        {painel?.tipo === "novo" && <FormNovoAtivo visao={visao} onFechar={fechar} />}
        {painel?.tipo === "moedas" && (
          <ListaDeMoedas visao={visao} onAbrir={(id) => abrir({ tipo: "moeda", id })} />
        )}
        {painel?.tipo === "moeda" &&
          (moedaAberta ? (
            <FormMoeda moeda={moedaAberta} hoje={visao.hoje} onFechar={() => abrir({ tipo: "moedas" })} />
          ) : (
            painel.id === null && <FormNovaMoeda hoje={visao.hoje} onFechar={() => abrir({ tipo: "moedas" })} />
          ))}
        {painel?.tipo === "corretoras" && (
          <ListaDeCorretoras visao={visao} onAbrir={(corretora) => abrir({ tipo: "corretora", corretora, daLista: true })} />
        )}
        {painel?.tipo === "corretora" && (
          <FormCorretora
            corretora={painel.corretora}
            visao={visao}
            onFechar={painel.daLista ? () => abrir({ tipo: "corretoras" }) : fechar}
          />
        )}
        {painel?.tipo === "operacao" && (
          <FormOperacao operacao={painel.operacao} ativoId={painel.ativoId} visao={visao} onFechar={fechar} />
        )}
        {painel?.tipo === "preco" && <FormPreco ativo={painel.ativo} hoje={visao.hoje} onFechar={fechar} />}
        {painel?.tipo === "ativo" && <FormAtivo ativo={painel.ativo} moedas={visao.moedas} onFechar={fechar} />}
      </Painel>
    </div>
  );
}

function textosDoPainel(p: Conteudo, nomes: Map<string, string>, moeda = "Moeda"): [titulo: string, descricao: string] {
  if (p.tipo === "novo") return ["Novo ativo", "Entra na carteira com a primeira compra."];
  if (p.tipo === "moedas") return ["Moedas", "O real é a base. As outras são convertidas pela cotação."];
  if (p.tipo === "moeda")
    return p.id === null
      ? ["Nova moeda", "Depois de salvar, uma corretora pode usar esta moeda."]
      : [moeda, "Cada data do patrimônio usa a cotação que valia nela."];
  if (p.tipo === "corretoras") return ["Corretoras", "Onde os ativos estão, com as moedas e as classes de cada uma."];
  if (p.tipo === "corretora")
    return p.corretora
      ? [p.corretora.nome, "Os ativos acompanham o novo nome da corretora e das classes."]
      : ["Nova corretora", "Depois de salvar, ela pode receber ativos."];
  if (p.tipo === "preco") return [`Preço de ${p.ativo.nome}`, "Muda o valor da carteira e o patrimônio."];
  if (p.tipo === "ativo") return [p.ativo.nome, "O tipo serve para agrupar a carteira. O preço vale na moeda do ativo."];
  return [
    p.operacao ? `Editar operação de ${nomes.get(p.ativoId) ?? "ativo"}` : "Comprar ou vender",
    "Só registra o que você já fez na corretora. Não conta como gasto.",
  ];
}

function ItemAtivo({
  ativo: a,
  porTipo,
  onAbrir,
}: {
  ativo: AtivoDaCarteira;
  porTipo: boolean;
  onAbrir: (conteudo: Conteudo) => void;
}) {
  const detalhes = [
    porTipo ? a.instituicao : a.classe,
    !porTipo && a.tipo && NOME_DO_TIPO[a.tipo],
    a.vencimento && `vence em ${completa(a.vencimento)}`,
  ].filter(Boolean);
  return (
    <li className="flex flex-col gap-1 px-4 py-3 tabular-nums">
      <div className="flex items-baseline gap-3">
        <span className="min-w-0 flex-1 font-medium wrap-break-word">{a.nome}</span>
        <span className="font-medium">{formatarCentavos(a.valor)}</span>
      </div>
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1 text-xs text-muted-foreground">
          <p>{detalhes.join(" · ")}</p>
          <p>
            {formatarDecimal(a.quantidade)} × {a.simbolo} {formatarDecimal(a.preco, 2)}
            {", "}
            <span className={cn(a.precoAntigo && "text-atencao-foreground")}>
              {a.precoDe === null ? "preço sem data" : `preço de ${completa(a.precoDe)}`}
              {a.precoAntigo && a.precoDe !== null && " (antigo)"}
            </span>
          </p>
          {a.precoMedio !== null && (
            <p>
              Preço médio {a.simbolo} {formatarCentavos(Math.round(a.precoMedio / 1e6))}
              {", ganho de R$ "}
              {comSinal(a.ganho!)}
              {a.semCusto > 0 && `, sem contar ${formatarDecimal(a.semCusto)} sem compra registrada`}
            </p>
          )}
          {a.realizado !== 0 && <p>Resultado das vendas: R$ {comSinal(a.realizado)}</p>}
          {a.divergente && (
            <p className="text-destructive">A quantidade é menor que a das compras registradas.</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            aria-label={`Atualizar o preço de ${a.nome}`}
            onClick={() => onAbrir({ tipo: "preco", ativo: a })}
          >
            Preço
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="Comprar ou vender"
            aria-label={`Comprar ou vender ${a.nome}`}
            onClick={() => onAbrir({ tipo: "operacao", operacao: null, ativoId: a.id })}
          >
            <ArrowLeftRightIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="Editar"
            aria-label={`Editar ${a.nome}`}
            onClick={() => onAbrir({ tipo: "ativo", ativo: a })}
          >
            <PencilIcon />
          </Button>
        </div>
      </div>
    </li>
  );
}
