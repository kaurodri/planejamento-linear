"use server";

import type { Mudanca } from "@/lib/dados";
import { dataLocal } from "@/lib/financas";
import { excluirItem, moverCompraNaSecao, renomearGrupo, salvarItem } from "./banco";
import { concluir } from "./concluir";
import { gravarComConta } from "./gravar-contas";
import { excluirAtivo, excluirMoeda, gravarAtivo, gravarTaxaAtual } from "./gravar-investimentos";
import { COLECOES, conferir } from "./tabelas";
import { codigo, id as validarId, inteiro, texto } from "./validar";

/** Porta única de gravação. O conteúdo vem do navegador, então tudo é conferido antes. Devolve o que impediu, ou nulo. */
export async function gravarMudanca(mudanca: Mudanca) {
  const { colecao, tipo } = mudanca;
  if (!COLECOES.includes(colecao)) throw new Error("Tabela desconhecida");
  let erro: string | null = null;
  if (tipo === "salvar" && colecao === "ativos") {
    validarId(mudanca.item.id, "id");
    erro = gravarAtivo(mudanca.item, dataLocal());
  } else if (tipo === "salvar" && colecao === "moedas")
    erro = gravarTaxaAtual(conferir("moedas", mudanca.item), dataLocal());
  else if (tipo === "excluir" && colecao === "moedas") erro = excluirMoeda(codigo(mudanca.id, "id") as string);
  else if (tipo === "excluir" && colecao === "ativos")
    erro = excluirAtivo(validarId(mudanca.id, "id") as string);
  else if (tipo === "salvar" && (colecao === "lancamentos" || colecao === "recorrentes" || colecao === "faturas"))
    erro = gravarComConta(colecao, mudanca.item);
  else if (tipo === "salvar") salvarItem(colecao, mudanca.item);
  else if (tipo === "excluir") excluirItem(colecao, validarId(mudanca.id, "id") as string);
  else if (tipo === "mover")
    moverCompraNaSecao(validarId(mudanca.id, "id") as string, inteiro(mudanca.posicao, "posicao") as number);
  else if (tipo === "renomearGrupo") {
    const para = (texto(mudanca.para, "para") as string).trim();
    if (!para) throw new Error("Nome vazio");
    renomearGrupo(texto(mudanca.de, "de") as string, para);
  } else throw new Error("Mudança desconhecida");
  return concluir(erro);
}
