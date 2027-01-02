"use client";

import { useState } from "react";
import { PlusIcon, Trash2Icon } from "lucide-react";

import { CampoNome } from "@/components/campo-nome";
import { CampoNumero } from "@/components/campo-numero";
import { CampoValor } from "@/components/casa/campo-valor";
import { PainelSecoes } from "@/components/compras/painel-secoes";
import { Prioridade } from "@/components/compras/prioridade";
import { useDados } from "@/components/dados-provider";
import { Figuras } from "@/components/figuras";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { custoDaCompra, ordenarCompras, ordenarSecoes, proximaPosicao, REPOSICAO } from "@/lib/compras";
import { emCentavos, formatarCentavos } from "@/lib/financas";
import { MORADORES } from "@/lib/perfis";
import { somarValores } from "@/lib/pilares";
import { cn } from "@/lib/utils";

/** Larguras iguais no cabeçalho e nas linhas. */
const COLUNA = { quantidade: "w-12 sm:w-18", preco: "w-20 sm:w-24", total: "w-18 shrink-0 sm:w-20" };

export function TelaCompras() {
  const { compras, config, moverCompra, renomearGrupoDeCompras } = useDados();
  const [nome, setNome] = useState("");
  const [grupo, setGrupo] = useState("");
  const grupos = ordenarSecoes(compras.itens, config.secoesDeCompras);
  const faltam = compras.itens.filter((c) => !c.comprado);
  const semPreco = faltam.filter((c) => c.preco === null).length;
  const total = somarValores(faltam.map((c) => ({ valor: custoDaCompra(c) })));

  function renomearSecao(de: string, para: string) {
    if (grupos.includes(para) && !confirm(`A seção ${para} já existe. Juntar os itens de ${de} a ela?`)) return false;
    renomearGrupoDeCompras(de, para);
    return true;
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Compras da casa</h1>
        <PainelSecoes secoes={grupos} onRenomear={renomearSecao} />
      </div>

      <Figuras
        itens={[
          { rotulo: "Faltam", valor: `${faltam.length} de ${compras.itens.length}` },
          { rotulo: "Custo estimado", valor: formatarCentavos(total) },
          {
            rotulo: `Por pessoa (${MORADORES.length})`,
            valor: formatarCentavos(Math.round(total / MORADORES.length)),
          },
          { rotulo: "Sem preço", valor: semPreco },
        ]}
      />

      <form
        className="flex flex-wrap items-end gap-3 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          compras.salvar({
            id: crypto.randomUUID(),
            nome: nome.trim(),
            grupo: grupo.trim(),
            posicao: proximaPosicao(compras.itens, grupo.trim()),
            quantidade: 1,
            preco: null,
            comprado: false,
          });
          setNome("");
        }}
      >
        <div className="flex min-w-40 flex-1 flex-col gap-1.5">
          <Label htmlFor="compra-nome">Item</Label>
          <Input
            id="compra-nome"
            required
            pattern=".*\S.*"
            autoComplete="off"
            placeholder="Ex.: Sofá"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
          />
        </div>
        <div className="flex min-w-32 flex-1 flex-col gap-1.5">
          <Label htmlFor="compra-grupo">Seção</Label>
          <Input
            id="compra-grupo"
            required
            pattern=".*\S.*"
            autoComplete="off"
            list="compra-grupos"
            placeholder="Ex.: Sala"
            value={grupo}
            onChange={(e) => setGrupo(e.target.value)}
          />
          <datalist id="compra-grupos">
            {grupos.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </div>
        <Button type="submit">
          <PlusIcon data-icon="inline-start" />
          Adicionar
        </Button>
      </form>

      {grupos.map((g) => {
        const itens = ordenarCompras(compras.itens.filter((c) => c.grupo === g));
        return (
          <Card key={g} className="gap-2 pb-0">
            <CardHeader>
              <CardTitle>
                <CampoNome
                  rotulo={`Nome da seção ${g}`}
                  className="-ml-2 text-base font-medium md:text-base"
                  valor={g}
                  onValorChange={(novo) => renomearSecao(g, novo)}
                />
              </CardTitle>
              <CardDescription>
                {g === REPOSICAO
                  ? "Desmarque quando acabar para voltar à lista."
                  : `${itens.filter((c) => c.comprado).length} de ${itens.length} comprados`}
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <div aria-hidden className="hidden items-center gap-3 border-t py-1.5 pr-2 pl-4 text-right text-xs text-muted-foreground sm:flex">
                <span className="flex flex-1 gap-1 text-left">
                  <span className="w-22">Prioridade</span>
                  <span className="pl-7">Item</span>
                </span>
                <span className={COLUNA.quantidade}>Quantidade</span>
                <span className={COLUNA.preco}>Preço unitário</span>
                <span className={COLUNA.total}>Total</span>
                <span className="w-7" />
              </div>
              <ul className="divide-y border-t">
                {itens.map((c, i) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 py-1.5 pr-2 pl-4 sm:flex-nowrap sm:gap-x-3">
                    <div className="flex w-full min-w-0 items-center gap-1 sm:w-auto sm:flex-1">
                      <Prioridade
                        nome={c.nome}
                        posicao={i + 1}
                        total={itens.length}
                        onMover={(posicao) => moverCompra(c.id, posicao)}
                      />
                      <Checkbox
                        aria-label={`${c.nome} comprado`}
                        checked={c.comprado}
                        onCheckedChange={(comprado) => compras.salvar({ ...c, comprado })}
                      />
                      <CampoNome
                        rotulo={`Nome de ${c.nome}`}
                        className={cn("flex-1", c.comprado && "text-muted-foreground line-through")}
                        valor={c.nome}
                        onValorChange={(nome) => compras.salvar({ ...c, nome })}
                      />
                    </div>
                    <CampoNumero
                      rotulo={`Quantidade de ${c.nome}`}
                      className={COLUNA.quantidade}
                      valor={c.quantidade}
                      onValorChange={(quantidade) => compras.salvar({ ...c, quantidade })}
                    />
                    <span className="text-xs text-muted-foreground sm:hidden">× R$</span>
                    <CampoValor
                      rotulo={`Preço de ${c.nome}`}
                      className={COLUNA.preco}
                      valor={c.preco}
                      onValorChange={(preco) => compras.salvar({ ...c, preco })}
                    />
                    <span className={cn(COLUNA.total, "text-right text-sm text-muted-foreground tabular-nums")}>
                      {c.preco === null ? "–" : formatarCentavos(emCentavos(custoDaCompra(c)))}
                    </span>
                    <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${c.nome}`} onClick={() => compras.excluir(c.id)}>
                      <Trash2Icon />
                    </Button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
