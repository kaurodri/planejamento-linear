"use client";

import { useState } from "react";
import Link from "next/link";
import { Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Campo, Rodape, Varios } from "@/components/wizard/contas/pecas";
import { useAcao } from "@/components/wizard/use-acao";
import {
  escreverNomes,
  FILTROS,
  lerNomes,
  NOME_DO_PERIODO,
  NOME_DO_RELATORIO,
  paraQuery,
  type Consulta,
} from "@/lib/relatorios";
import { excluirFavorito, salvarFavorito } from "@/server/acoes-relatorios";
import type { OpcoesDeRelatorio } from "@/server/relatorios";

export function FormFiltros({
  consulta,
  opcoes,
  onAplicar,
}: {
  consulta: Consulta;
  opcoes: OpcoesDeRelatorio;
  onAplicar: (filtros: Partial<Consulta>) => void;
}) {
  const [contas, setContas] = useState(consulta.contas);
  const [categorias, setCategorias] = useState(consulta.categorias);
  const [tags, setTags] = useState(consulta.tags);
  const [nomes, setNomes] = useState(escreverNomes(consulta.nomes));
  const usa = (filtro: (typeof FILTROS)[Consulta["tipo"]][number]) => FILTROS[consulta.tipo].includes(filtro);

  return (
    <form
      className="flex flex-col gap-5 p-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        onAplicar({ contas, categorias, tags, nomes: lerNomes(nomes) });
      }}
    >
      {usa("contas") && (
        <Varios
          rotulo="Contas"
          // A fatura não é uma conta com saldo: no fluxo de caixa, ela sai da conta principal.
          opcoes={consulta.tipo === "fluxo" ? opcoes.contas : [...opcoes.contas, opcoes.faturas]}
          escolhidos={contas}
          onEscolher={setContas}
          fora="Conta fora deste relatório"
        />
      )}
      {usa("categorias") && (
        <Varios rotulo="Categorias" opcoes={opcoes.categorias} escolhidos={categorias} onEscolher={setCategorias} />
      )}
      {usa("tags") && (opcoes.tags.length > 0 || tags.length > 0) && (
        <Varios
          rotulo="Tags"
          opcoes={[...new Set([...opcoes.tags, ...tags])].map((t) => ({ id: t, nome: t }))}
          escolhidos={tags}
          onEscolher={setTags}
        />
      )}
      <Campo
        rotulo="Beneficiários"
        placeholder="Ex.: Uber; 99"
        ajuda="O nome da transação, igual e inteiro. Separe por ponto e vírgula."
        valor={nomes}
        onMudar={setNomes}
      />
      <Button type="submit">Aplicar</Button>
      <Button
        type="button"
        variant="outline"
        onClick={() => onAplicar({ contas: [], categorias: [], tags: [], nomes: [] })}
      >
        Limpar filtros
      </Button>
    </form>
  );
}

export function Favoritos({
  consulta,
  favoritos,
  onFechar,
}: {
  consulta: Consulta;
  favoritos: OpcoesDeRelatorio["favoritos"];
  onFechar: () => void;
}) {
  const [nome, setNome] = useState("");
  const acao = useAcao();
  return (
    <div className="flex flex-col gap-5 py-4 text-sm">
      {favoritos.length === 0 ? (
        <p className="px-4 text-muted-foreground">Nenhum favorito ainda.</p>
      ) : (
        <ul className="divide-y border-y">
          {favoritos.map((f) => (
            <li key={f.id} className="flex items-center gap-2 pr-3">
              <Link
                href={`/wizard/relatorios?${paraQuery(f)}`}
                onClick={onFechar}
                className="min-w-0 flex-1 px-4 py-2 wrap-break-word hover:bg-muted"
              >
                {f.nome}
                <span className="block text-xs text-muted-foreground">
                  {NOME_DO_RELATORIO[f.tipo]} · {NOME_DO_PERIODO[f.periodo]}
                </span>
              </Link>
              <Button
                variant="ghost"
                size="icon-sm"
                title="Excluir"
                aria-label={`Excluir o favorito ${f.nome}`}
                disabled={acao.pendente}
                onClick={() => acao.executar(() => excluirFavorito(f.id))}
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-col gap-4 px-4"
        onSubmit={(e) => {
          e.preventDefault();
          acao.executar(() => salvarFavorito(nome, consulta), () => setNome(""));
        }}
      >
        <Campo
          rotulo="Salvar o relatório aberto"
          placeholder="Nome do favorito"
          required
          pattern=".*\S.*"
          maxLength={300}
          valor={nome}
          onMudar={setNome}
          ajuda="Guarda o tipo, o período e os filtros. Os números são sempre os atuais."
        />
        <Rodape acao={acao} />
      </form>
    </div>
  );
}
