"use server";

import { randomUUID } from "node:crypto";

import type { Consulta } from "@/lib/relatorios";
import { concluir } from "./concluir";
import * as gravar from "./gravar-relatorios";
import { conferir } from "./tabelas";
import { id as validarId } from "./validar";

/** O conteúdo vem do navegador, então tudo é conferido antes. Devolve o erro, ou nulo. */
export async function salvarFavorito(nome: string, consulta: Consulta) {
  return concluir(gravar.gravarFavorito(conferir("relatorios", { ...consulta, nome, id: randomUUID() })));
}

export async function excluirFavorito(id: string) {
  gravar.excluirFavorito(validarId(id, "id") as string);
  return concluir(null);
}
