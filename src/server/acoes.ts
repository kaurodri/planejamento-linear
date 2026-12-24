"use server";

import { refresh } from "next/cache";

import type { Mudanca } from "@/lib/dados";
import { excluirItem, salvarItem } from "./banco";
import { COLECOES } from "./tabelas";
import { id as validarId } from "./validar";

/** Porta única de gravação. O conteúdo vem do navegador, então tudo é conferido antes. */
export async function gravarMudanca(mudanca: Mudanca) {
  const { colecao, tipo } = mudanca;
  if (!COLECOES.includes(colecao)) throw new Error("Tabela desconhecida");
  if (tipo === "salvar") salvarItem(colecao, mudanca.item);
  else if (tipo === "excluir") excluirItem(colecao, validarId(mudanca.id, "id") as string);
  else throw new Error("Mudança desconhecida");
  refresh();
}
