"use server";

import { randomUUID } from "node:crypto";

import type { Agendamento, AlvoDePagamento } from "@/lib/agendamentos";
import type { Conta, Transacao } from "@/lib/contas";
import { dataLocal } from "@/lib/financas";
import { procurarContas } from "./calendario";
import { concluir } from "./concluir";
import * as gravar from "./gravar-contas";
import { conferir } from "./tabelas";
import {
  centavosPositivos,
  data as validarData,
  id as validarId,
  inteiro,
  mes,
  objeto,
  referencia,
  um,
  type Validador,
} from "./validar";

/*
 * Portas de gravação das contas do Wizard. Devolvem a mensagem de erro, ou nulo se gravou. O
 * conteúdo vem do navegador, então tudo é conferido antes.
 */

export async function salvarConta(dados: Omit<Conta, "id">, id: string | null) {
  const conta = conferir("contas", { ...dados, id: id ?? randomUUID() });
  return concluir(gravar.gravarConta({ ...conta, nome: conta.nome.trim() }, id !== null));
}

export async function excluirConta(id: string) {
  return concluir(gravar.excluirConta(validarId(id, "id") as string));
}

export async function salvarTransacao(dados: Omit<Transacao, "id">, id: string | null) {
  const t = conferir("transacoes", { ...dados, id: id ?? randomUUID() });
  return concluir(gravar.gravarTransacao({ ...t, descricao: t.descricao.trim() }, id !== null));
}

export async function excluirTransacao(id: string) {
  gravar.excluirTransacao(validarId(id, "id") as string);
  return concluir(null);
}

export async function salvarAgendamento(dados: Omit<Agendamento, "id">, id: string | null) {
  const a = conferir("agendamentos", { ...dados, id: id ?? randomUUID() });
  return concluir(gravar.gravarAgendamento({ ...a, descricao: a.descricao.trim() }, id !== null));
}

export async function excluirAgendamento(id: string) {
  gravar.excluirAgendamento(validarId(id, "id") as string);
  return concluir(null);
}

function conferirAlvo(alvo: unknown) {
  const { tipo } = objeto({ tipo: um("agendamento", "recorrente", "fatura") })(alvo, "alvo");
  const campos: Record<string, Validador> =
    tipo === "agendamento"
      ? { id: validarId, vencimento: validarData }
      : tipo === "recorrente"
        ? { id: validarId, mes }
        : { id: validarId };
  return { tipo, ...objeto(campos)(alvo, "alvo") } as AlvoDePagamento;
}

export async function marcarComoPaga(alvo: AlvoDePagamento, valorCentavos: number, data: string, contaId: string) {
  return concluir(
    gravar.pagar(
      conferirAlvo(alvo),
      centavosPositivos(valorCentavos, "valor") as number,
      validarData(data, "data") as string,
      validarId(contaId, "contaId") as string,
    ),
  );
}

export async function escolherContaDoMes(id: string, noMes: string, contaId: string) {
  return concluir(
    gravar.escolherContaDoMes(
      validarId(id, "id") as string,
      mes(noMes, "mes") as string,
      validarId(contaId, "contaId") as string,
    ),
  );
}

export async function desfazerPagamento(alvo: AlvoDePagamento) {
  return concluir(gravar.desfazerPagamento(conferirAlvo(alvo)));
}

export async function trocarConta(ref: string, contaId: string) {
  return concluir(gravar.trocarConta(referencia(ref, "ref") as string, validarId(contaId, "contaId") as string));
}

/** Só lê: sugere agendamentos a partir dos pagamentos repetidos. */
export async function buscarContas() {
  return procurarContas(dataLocal());
}

export async function salvarAntecedencia(dias: number) {
  return concluir(gravar.gravarAntecedencia(inteiro(dias, "dias") as number));
}
