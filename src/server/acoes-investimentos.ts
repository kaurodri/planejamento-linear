"use server";

import { randomUUID } from "node:crypto";

import { dataLocal } from "@/lib/financas";
import { TIPOS_DE_ATIVO, type Ativo } from "@/lib/investimentos";
import type { Moeda } from "@/lib/investimentos";
import type { Operacao } from "@/lib/operacoes";
import { deslocar } from "@/lib/orcamentos";
import { concluir } from "./concluir";
import * as gravar from "./gravar-investimentos";
import { buscarPtax, type Cotacao } from "./ptax";
import { conferir } from "./tabelas";
import { codigo, data as validarData, decimalPositivo, id as validarId, lista, logico, nulo, objeto, referencia, texto, um } from "./validar";

/*
 * Portas de gravação dos investimentos do Wizard. Devolvem a mensagem de erro, ou nulo se gravou. O
 * conteúdo vem do navegador, então tudo é conferido antes.
 */

type Classificacao = Pick<Ativo, "tipo" | "vencimento" | "moeda">;
const CLASSIFICACAO = { moeda: codigo, tipo: nulo(um(...TIPOS_DE_ATIVO)), vencimento: nulo(validarData) };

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
  const lidos = objeto(CLASSIFICACAO)(dados, "ativo") as Classificacao;
  return concluir(gravar.classificarAtivo(validarId(id, "id") as string, lidos, dataLocal()));
}

export async function excluirAtivo(id: string) {
  return concluir(gravar.excluirAtivo(validarId(id, "id") as string));
}

export async function salvarInstituicao(dados: Omit<gravar.EdicaoDaInstituicao, "id">, id: string | null) {
  const lidos = objeto({
    nome: texto,
    moeda: codigo,
    classes: lista(objeto({ de: nulo(texto), nome: texto })),
  })(dados, "corretora") as typeof dados;
  const chave = id === null ? randomUUID() : (validarId(id, "id") as string);
  return concluir(gravar.gravarInstituicao({ ...lidos, id: chave }, id !== null));
}

export async function excluirInstituicao(id: string, comAtivos: boolean) {
  return concluir(gravar.excluirInstituicao(validarId(id, "id") as string, logico(comAtivos, "comAtivos") as boolean));
}

const COTACAO = objeto({ data: validarData, taxa: decimalPositivo });

/** Com cotação, cria a moeda; sem, muda o nome e o símbolo. */
export async function salvarMoeda(dados: Pick<Moeda, "id" | "nome" | "simbolo">, cotacao: Cotacao | null) {
  const moeda = objeto({ id: codigo, nome: texto, simbolo: texto })(dados, "moeda") as typeof dados;
  return concluir(
    gravar.gravarMoeda(moeda, cotacao && (COTACAO(cotacao, "cotacao") as Cotacao), dataLocal()),
  );
}

export async function excluirMoeda(id: string) {
  return concluir(gravar.excluirMoeda(codigo(id, "moeda") as string));
}

export async function salvarCambio(moeda: string, cotacao: Cotacao) {
  const { data, taxa } = COTACAO(cotacao, "cotacao") as Cotacao;
  return concluir(gravar.gravarCambio(codigo(moeda, "moeda") as string, data, taxa, dataLocal()));
}

export async function excluirCambio(id: string) {
  return concluir(gravar.excluirCambio(referencia(id, "id") as string));
}

/** Não grava nada: devolve a última cotação do Banco Central, ou a mensagem de erro. */
export async function buscarCotacao(moeda: string): Promise<Cotacao | string> {
  const id = codigo(moeda, "moeda") as string;
  const hoje = dataLocal();
  try {
    // Dez dias cobrem fins de semana e feriados seguidos.
    return (await buscarPtax(id, deslocar(hoje, -10), hoje)) ?? `O Banco Central não publica a cotação de ${id}. Informe à mão.`;
  } catch (erro) {
    console.error("Falha ao consultar o Banco Central:", erro);
    return "Não foi possível consultar o Banco Central agora. Informe a cotação à mão ou tente de novo.";
  }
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
