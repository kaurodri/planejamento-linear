"use client";

import { useState } from "react";
import { PlusIcon, Trash2Icon } from "lucide-react";

import { CampoValor } from "@/components/casa/campo-valor";
import { useDados } from "@/components/dados-provider";
import { Figuras } from "@/components/figuras";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { REPOSICAO } from "@/lib/compras";
import { formatarCentavos } from "@/lib/financas";
import { MORADORES } from "@/lib/perfis";
import { somarValores } from "@/lib/pilares";
import { cn } from "@/lib/utils";

export function TelaCompras() {
  const { compras } = useDados();
  const [nome, setNome] = useState("");
  const [grupo, setGrupo] = useState("");
  const grupos = [...new Set(compras.itens.map((c) => c.grupo))];
  const faltam = compras.itens.filter((c) => !c.comprado);
  const semPreco = faltam.filter((c) => c.preco === null).length;
  const total = somarValores(faltam.map((c) => ({ valor: c.preco ?? 0 })));

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <h1 className="text-xl font-semibold tracking-tight">Compras da casa</h1>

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
          <Label htmlFor="compra-grupo">Grupo</Label>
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
        const itens = compras.itens.filter((c) => c.grupo === g);
        return (
          <Card key={g} className="gap-2 pb-0">
            <CardHeader>
              <CardTitle>{g}</CardTitle>
              <CardDescription>
                {g === REPOSICAO
                  ? "Desmarque quando acabar para voltar à lista."
                  : `${itens.filter((c) => c.comprado).length} de ${itens.length} comprados`}
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <ul className="divide-y border-t">
                {itens.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-1.5 pr-2 pl-4">
                    <Label className="min-w-0 flex-1 gap-3 py-1 font-normal">
                      <Checkbox
                        checked={c.comprado}
                        onCheckedChange={(comprado) => compras.salvar({ ...c, comprado })}
                      />
                      <span className={cn("truncate leading-normal", c.comprado && "text-muted-foreground line-through")}>
                        {c.nome}
                      </span>
                    </Label>
                    <CampoValor
                      rotulo={`Preço de ${c.nome}`}
                      className="w-24"
                      valor={c.preco}
                      onValorChange={(preco) => compras.salvar({ ...c, preco })}
                    />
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
