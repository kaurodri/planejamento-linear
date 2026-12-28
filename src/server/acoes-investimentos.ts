"use server";

import { randomUUID } from "node:crypto";

import { dataLocal } from "@/lib/financas";
import { TIPOS_DE_ATIVO, type Ativo } from "@/lib/investimentos";
import type { Operacao } from "@/lib/operacoes";
import { concluir } from "./concluir";
import * as gravar from "./gravar-investimentos";
import { conferir } from "./tabelas";
import { data as validarData, decimalPositivo, id as validarId, nulo, objeto, texto, um } from "./validar";

/*
 * Portas de gravação dos investimentos do Wizard. Devolvem a mensagem de erro, ou nulo se gravou. O
 * conteúdo vem do navegador, então tudo é conferido antes.
 */

type Classificacao = Pick<Ativo, "tipo" | "vencimento">;
const CLASSIFICACAO = { tipo: nulo(um(...TIPOS_DE_ATIVO)), vencimento: nulo(validarData) };

export async function salvarOperacao(dados: Omit<Operacao, "id">, id: string | null) {
  const operacao = conferir("operacoes", { ...dados, id: id ?? randomUUID() });
  return concluir(gravar.gravarOperacao(operacao, { editar: id !== null, hoje: dataLocal() }));
}

export async function excluirOperacao(id: string) {
  return concluir(gravar.excluirOperacao(validarId(id, "id") as string));
}

export async function criarAtivo(
  dados: Pick<Ativo, "nome" | "instituicao" | "classe"> & Classificacao,
  compra: Omit<Operacao, "id" | "ativoId">,
) {
  const id = randomUUID();
  const ativo = objeto({ nome: texto, instituicao: texto, classe: texto, ...CLASSIFICACAO })(dados, "ativo");
  return concluir(
    gravar.criarAtivo(
      { ...(ativo as typeof dados), id },
      conferir("operacoes", { ...compra, id: randomUUID(), ativoId: id }),
      dataLocal(),
    ),
  );
}

export async function classificarAtivo(id: string, dados: Classificacao) {
  const { tipo, vencimento } = objeto(CLASSIFICACAO)(dados, "ativo") as Classificacao;
  return concluir(gravar.classificarAtivo(validarId(id, "id") as string, tipo, vencimento, dataLocal()));
}

export async function excluirAtivo(id: string) {
  return concluir(gravar.excluirAtivo(validarId(id, "id") as string));
}

export async function salvarCambio(data: string, taxa: number) {
  const cambio = conferir("cambios", { id: data, taxa });
  return concluir(gravar.gravarCambio(cambio.id, cambio.taxa, dataLocal()));
}

export async function excluirCambio(data: string) {
  return concluir(gravar.excluirCambio(validarData(data, "data") as string));
}

export async function salvarPreco(ativoId: string, data: string, preco: number) {
  return concluir(
    gravar.gravarPreco(
      validarId(ativoId, "ativo") as string,
      validarData(data, "data") as string,
      decimalPositivo(preco, "preco") as number,
      dataLocal(),
    ),
  );
}
