"use client";

import { createContext, startTransition, use, useMemo, useOptimistic, useState } from "react";

import type { ContasDaLinha } from "@/lib/caixa";
import {
  aplicarMudanca,
  type Config,
  type Dados,
  type Mudanca,
  type NomeColecao,
} from "@/lib/dados";
import { listarMeses } from "@/lib/financas";
import { ajustarMes, type Ajuste } from "@/lib/recorrentes";
import { gravarMudanca } from "@/server/acoes";

export type Colecao<T> = {
  itens: T[];
  /** Cria, ou substitui se o id já existir. */
  salvar: (item: T) => void;
  excluir: (id: string) => void;
};

type Contexto = { [C in Exclude<NomeColecao, "config">]: Colecao<Dados[C][number]> } & {
  /** AAAA-MM-DD */
  hoje: string;
  /** As contas e o que o Wizard move nelas. Só leitura. */
  contasDaLinha: ContasDaLinha;
  config: Config;
  salvarConfig: (mudanca: Partial<Omit<Config, "id">>) => void;
  /** Muda um único mês do recorrente; nulo volta ao padrão. */
  ajustarRecorrente: (id: string, mes: string, ajuste: Ajuste | null) => void;
  /** Põe o item na posição, a partir de 1, e anda os outros da seção. */
  moverCompra: (id: string, posicao: number) => void;
  /** Põe a seção na posição, a partir de 1, e anda as outras. */
  moverSecaoDeCompras: (nome: string, posicao: number) => void;
  trocarSecaoDaCompra: (id: string, para: string) => void;
  renomearGrupoDeCompras: (de: string, para: string) => void;
  /** Mês aberto nas telas da casa; nulo até o usuário escolher. */
  mesCasa: string | null;
  setMesCasa: (mes: string) => void;
};

const DadosContext = createContext<Contexto | null>(null);

/**
 * O banco é a fonte dos dados. A tela muda na hora e, depois de gravar, o servidor manda os
 * dados de novo. Se a gravação falhar, a mudança é desfeita.
 */
export function DadosProvider({
  dados: doServidor,
  contasDaLinha,
  hoje,
  children,
}: {
  dados: Dados;
  contasDaLinha: ContasDaLinha;
  hoje: string;
  children: React.ReactNode;
}) {
  const [dados, aplicar] = useOptimistic(doServidor, aplicarMudanca);
  const [mesCasa, setMesCasa] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const valor = useMemo<Contexto>(() => {
    function mudar(mudanca: Mudanca) {
      setErro(null);
      startTransition(async () => {
        aplicar(mudanca);
        try {
          const resposta = await gravarMudanca(mudanca);
          startTransition(() => setErro(resposta));
        } catch {
          startTransition(() => setErro("Não foi possível salvar."));
        }
      });
    }
    const colecao = <C extends NomeColecao>(nome: C): Colecao<Dados[C][number]> => ({
      itens: dados[nome],
      salvar: (item) => mudar({ tipo: "salvar", colecao: nome, item } as Mudanca),
      excluir: (id) => mudar({ tipo: "excluir", colecao: nome, id }),
    });
    const recorrentes = colecao("recorrentes");
    const config = dados.config[0];

    return {
      lancamentos: colecao("lancamentos"),
      recorrentes,
      faturas: colecao("faturas"),
      planos: colecao("planos"),
      orcamentos: colecao("orcamentos"),
      gastos: colecao("gastos"),
      parcelas: colecao("parcelas"),
      mesesCasa: colecao("mesesCasa"),
      compras: colecao("compras"),
      moedas: colecao("moedas"),
      instituicoes: colecao("instituicoes"),
      ativos: colecao("ativos"),
      milhas: colecao("milhas"),
      hoje,
      contasDaLinha,
      config,
      salvarConfig: (mudanca) => colecao("config").salvar({ ...config, ...mudanca }),
      ajustarRecorrente: (id, mes, ajuste) => {
        const atual = recorrentes.itens.find((r) => r.id === id);
        if (atual) recorrentes.salvar(ajustarMes(atual, mes, ajuste));
      },
      moverCompra: (id, posicao) => mudar({ tipo: "mover", colecao: "compras", id, posicao }),
      moverSecaoDeCompras: (nome, posicao) =>
        mudar({ tipo: "moverSecao", colecao: "compras", nome, posicao }),
      trocarSecaoDaCompra: (id, para) => mudar({ tipo: "trocarSecao", colecao: "compras", id, para }),
      renomearGrupoDeCompras: (de, para) =>
        mudar({ tipo: "renomearGrupo", colecao: "compras", de, para }),
      mesCasa,
      setMesCasa,
    };
  }, [dados, contasDaLinha, hoje, aplicar, mesCasa]);

  return (
    <DadosContext value={valor}>
      {children}
      {erro && (
        <p
          role="alert"
          className="fixed inset-x-4 bottom-4 z-60 mx-auto w-fit rounded-lg bg-negativo px-4 py-3 text-sm text-negativo-foreground shadow-lg"
        >
          {erro} A última mudança foi desfeita.
        </p>
      )}
    </DadosContext>
  );
}

export function useDados() {
  const contexto = use(DadosContext);
  if (!contexto) throw new Error("useDados precisa do DadosProvider");
  return contexto;
}

/** Meses que podem ser escolhidos nas telas da casa e nas parcelas. */
export const useMesesDaCasa = () => useDados().mesesCasa.itens.map((m) => m.id);

/** Do primeiro plano de pilares até o fim do período. */
export function useMesesDosPlanos() {
  const { planos, config } = useDados();
  const primeiro = planos.itens.reduce((m, p) => (p.id < m ? p.id : m), config.periodo.inicio);
  return listarMeses(primeiro, config.periodo.fim);
}

/** Mês atual, se estiver na lista; senão, o primeiro. */
export function useMesPadrao(meses: string[]) {
  const atual = useDados().hoje.slice(0, 7);
  return meses.includes(atual) ? atual : meses[0];
}

/** Mês aberto nas telas da casa. Começa no mês atual e é o mesmo em todas elas. */
export function useMesCasa(meses: string[]) {
  const { mesCasa, setMesCasa } = useDados();
  const padrao = useMesPadrao(meses);
  return [mesCasa ?? padrao, setMesCasa] as const;
}
