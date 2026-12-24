"use client";

import { useState } from "react";
import { DownloadIcon } from "lucide-react";

import { Escolha, EscolhaLeve, type Opcao } from "@/components/extrator/escolha";
import { TIPOS } from "@/components/extrator/mapear-csv";
import { Figuras } from "@/components/figuras";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { LinhaPrevia, OpcoesCsv, PreviaCsv, TipoLancamento } from "@/lib/extrator";
import { formatarCentavos, formatarData } from "@/lib/financas";
import { cn } from "@/lib/utils";

type Filtro = "todas" | "erro" | "duplicada";

/** Milhares de linhas de uma vez travariam a página. */
const LINHAS_POR_VEZ = 300;

const ERRO = "bg-negativo text-negativo-foreground";

export function RevisarCsv({
  previa,
  opcoes,
  onMudar,
  onBaixarInvalidas,
}: {
  previa: PreviaCsv;
  opcoes: OpcoesCsv;
  onMudar: (mudanca: Partial<OpcoesCsv>) => void;
  onBaixarInvalidas: () => void;
}) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [limite, setLimite] = useState(LINHAS_POR_VEZ);
  const { contagens } = previa;
  const linhas = previa.linhas.filter(
    (l) => filtro === "todas" || (filtro === "erro" ? l.situacao === "erro" : l.igual_a !== null),
  );
  const visiveis = linhas.slice(0, limite);
  const filtros: Opcao<Filtro>[] = [
    { value: "todas", label: "Todas as linhas" },
    { value: "erro", label: "Somente linhas com erro" },
    { value: "duplicada", label: "Somente prováveis duplicatas" },
  ];

  return (
    <>
      <Figuras
        itens={[
          { rotulo: "Serão importadas", valor: contagens.importadas },
          { rotulo: "Duplicadas", valor: contagens.duplicadas },
          { rotulo: "Ignoradas", valor: contagens.ignoradas },
          { rotulo: "Com erro", valor: contagens.com_erro, negativo: contagens.com_erro > 0 },
          { rotulo: "Entradas", valor: formatarCentavos(previa.entradas_centavos) },
          { rotulo: "Saídas", valor: formatarCentavos(previa.saidas_centavos) },
        ]}
      />
      {previa.avisos.length > 0 && (
        <ul className="list-disc pl-5 text-muted-foreground">
          {previa.avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Escolha rotulo="Mostrar" className="w-60" opcoes={filtros} valor={filtro} onEscolher={setFiltro} />
        {contagens.com_erro > 0 && (
          <Button variant="outline" onClick={onBaixarInvalidas}>
            <DownloadIcon data-icon="inline-start" />
            Baixar linhas com erro
          </Button>
        )}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Linha</TableHead>
            <TableHead>Data</TableHead>
            <TableHead>Nome</TableHead>
            <TableHead className="text-right">Valor</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>Situação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visiveis.map((l) => (
            <Linha
              key={l.numero}
              linha={l}
              decisao={opcoes.decisoes[l.numero]}
              // Com problema no tipo, fica em branco: até o mesmo tipo precisa ser confirmado.
              tipo={opcoes.tipos[l.numero] ?? (l.problemas.tipo ? null : l.tipo)}
              onTipo={(tipo) => onMudar({ tipos: { ...opcoes.tipos, [l.numero]: tipo } })}
              onDecidir={(d) => onMudar({ decisoes: { ...opcoes.decisoes, [l.numero]: d } })}
            />
          ))}
        </TableBody>
      </Table>
      {visiveis.length < linhas.length && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-muted-foreground">
            Mostrando {visiveis.length} de {linhas.length} linhas.
          </p>
          <Button variant="outline" onClick={() => setLimite(limite + LINHAS_POR_VEZ)}>
            Mostrar mais {Math.min(LINHAS_POR_VEZ, linhas.length - visiveis.length)}
          </Button>
        </div>
      )}
    </>
  );
}

function Linha({
  linha: l,
  tipo,
  decisao,
  onTipo,
  onDecidir,
}: {
  linha: LinhaPrevia;
  tipo: TipoLancamento | null;
  decisao: "importar" | "ignorar" | undefined;
  onTipo: (tipo: TipoLancamento) => void;
  onDecidir: (decisao: "importar" | "ignorar") => void;
}) {
  const p = l.problemas;
  // Total, saldo e cabeçalho repetido não são lançamentos: não há o que decidir.
  const fixa = l.situacao === "ignorada" && decisao !== "ignorar";
  const duplicada = l.igual_a !== null;
  const importar = decisao ? decisao === "importar" : !duplicada;

  return (
    <TableRow className={cn(l.situacao === "ignorada" && "text-muted-foreground")}>
      <TableCell className="tabular-nums">{l.numero}</TableCell>
      <TableCell className={cn("tabular-nums", p.data && ERRO)}>
        {l.data ? formatarData(l.data, { dateStyle: "short" }) : "-"}
      </TableCell>
      <TableCell className={cn("min-w-48 whitespace-normal", p.descricao && ERRO)}>
        <span className="wrap-anywhere">{l.descricao || "-"}</span>
        {l.parcela && !l.descricao.includes(l.parcela) && (
          <span className="text-muted-foreground"> {l.parcela}</span>
        )}
        <span className="block max-w-56 truncate text-xs text-muted-foreground" title={l.original}>
          No arquivo: {l.original}
        </span>
        {l.igual_a !== null && l.igual_a !== l.descricao && (
          <span className="block text-xs wrap-anywhere">Já gravado como: {l.igual_a}</span>
        )}
      </TableCell>
      <TableCell className={cn("text-right tabular-nums", p.valor && ERRO)}>
        {l.valor_centavos === null ? "-" : formatarCentavos(l.valor_centavos)}
      </TableCell>
      <TableCell>
        {!fixa && (
          <EscolhaLeve<TipoLancamento | "">
            rotulo={`Tipo da linha ${l.numero}`}
            className="w-28"
            invalido={Boolean(p.tipo)}
            opcoes={tipo ? TIPOS : [{ value: "", label: "Escolha" }, ...TIPOS]}
            valor={tipo ?? ""}
            onEscolher={(t) => t && onTipo(t)}
          />
        )}
      </TableCell>
      <TableCell className="min-w-40 whitespace-normal">
        {fixa || l.situacao === "erro" ? (
          Object.values(p).join(". ")
        ) : (
          <EscolhaLeve
            rotulo={`O que fazer com a linha ${l.numero}`}
            className="w-44"
            opcoes={[
              { value: "importar", label: duplicada ? "Importar mesmo assim" : "Importar" },
              { value: "ignorar", label: duplicada ? "Duplicata: ignorar" : "Ignorar" },
            ]}
            valor={importar ? "importar" : "ignorar"}
            onEscolher={onDecidir}
          />
        )}
      </TableCell>
    </TableRow>
  );
}
