"use client";

import { useRef, useState } from "react";

import type { Contagens, OpcoesCsv, PedidoCsv, PreviaCsv } from "@/lib/extrator";

const API = "/api/extrator/csv";

export type Passo = "mapear" | "revisar" | "pronto";

/**
 * Importação de um CSV. O arquivo fica no navegador e vai junto de cada pedido: até a
 * confirmação, o servidor não guarda nada.
 */
export function useImportacaoCsv(onImportado: () => void) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [passo, setPasso] = useState<Passo>("mapear");
  const [previa, setPrevia] = useState<PreviaCsv | null>(null);
  /** O que está na tela; a prévia pode estar atrasada em relação a ele. */
  const [opcoes, setOpcoes] = useState<OpcoesCsv | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ lote: string; contagens: Contagens } | null>(null);
  const ultimo = useRef(0);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);

  async function pedir<T>(alvo: File, pedido: PedidoCsv): Promise<T> {
    const corpo = new FormData();
    corpo.append("arquivo", alvo);
    corpo.append("pedido", JSON.stringify(pedido));
    const resposta = await fetch(API, { method: "POST", body: corpo });
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.erro);
    return dados;
  }

  const mensagem = (e: unknown) =>
    e instanceof TypeError || !(e instanceof Error)
      ? "Não foi possível falar com o servidor."
      : e.message;

  /** Só a resposta do pedido mais recente vale. */
  async function prever(alvo: File, novas: OpcoesCsv | null, perfil: string | null) {
    const numero = ++ultimo.current;
    setOcupado(true);
    try {
      const nova = await pedir<PreviaCsv>(alvo, { acao: "prever", opcoes: novas, perfil });
      if (numero !== ultimo.current) return;
      setPrevia(nova);
      setOpcoes(nova.opcoes);
      setErro(null);
    } catch (e) {
      if (numero !== ultimo.current) return;
      setErro(mensagem(e));
    }
    setOcupado(false);
  }

  function fechar() {
    clearTimeout(espera.current);
    ultimo.current++;
    setArquivo(null);
    setPrevia(null);
    setOpcoes(null);
    setResultado(null);
    setErro(null);
    setOcupado(false);
    setPasso("mapear");
  }

  return {
    arquivo,
    passo,
    setPasso,
    previa,
    opcoes,
    ocupado,
    erro,
    resultado,
    fechar,
    abrir(novo: File) {
      fechar();
      setArquivo(novo);
      void prever(novo, null, null);
    },
    usarPerfil(perfil: string) {
      if (arquivo) void prever(arquivo, null, perfil);
    },
    /** Muda as escolhas e refaz a prévia; ao digitar, espera uma pausa. */
    mudar(mudanca: Partial<OpcoesCsv>, digitando = false) {
      if (!arquivo || !opcoes) return;
      const novas = { ...opcoes, ...mudanca };
      setOpcoes(novas);
      setOcupado(true);
      // Uma resposta em andamento apagaria o que acabou de ser escolhido.
      ultimo.current++;
      clearTimeout(espera.current);
      espera.current = setTimeout(
        () => void prever(arquivo, novas, previa?.perfil ?? ""),
        digitando ? 500 : 0,
      );
    },
    async importar(salvarPerfil: string) {
      if (!arquivo || !opcoes || !previa) return;
      setOcupado(true);
      setErro(null);
      try {
        setResultado(
          await pedir(arquivo, {
            acao: "importar",
            opcoes,
            perfil: previa.perfil ?? "",
            salvar_perfil: salvarPerfil,
            esperadas: previa.contagens.importadas,
          }),
        );
        setPasso("pronto");
      } catch (e) {
        setErro(mensagem(e));
      }
      setOcupado(false);
      onImportado();
    },
    async baixarInvalidas() {
      if (!arquivo || !opcoes) return;
      try {
        const { csv } = await pedir<{ csv: string }>(arquivo, {
          acao: "invalidas",
          opcoes,
          perfil: "",
        });
        const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = arquivo.name.replace(/\.[^.]*$/, "") + " - com erro.csv";
        link.click();
        URL.revokeObjectURL(url);
      } catch (e) {
        setErro(mensagem(e));
      }
    },
  };
}

export type ImportacaoCsv = ReturnType<typeof useImportacaoCsv>;
