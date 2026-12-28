"use server";

import { randomUUID } from "node:crypto";

import { limparLista, type Envelope } from "@/lib/envelopes";
import { dataLocal } from "@/lib/financas";
import { concluir } from "./concluir";
import {
  desfazerTransferencia as desfazer,
  excluirEnvelope,
  gravarEnvelope,
  gravarVinculo,
  transferirEntreEnvelopes,
} from "./gravar-orcamentos";
import { conferir } from "./tabelas";
import { centavos, centavosPositivos, id as validarId, lista, nulo, referencia, texto } from "./validar";

/*
 * Portas de gravação dos orçamentos do Wizard. Devolvem a mensagem de erro, ou nulo se gravou. O
 * conteúdo vem do navegador, então tudo é conferido antes.
 */

export async function salvarOrcamento(dados: Omit<Envelope, "id">, limiteCentavos: number, id: string | null) {
  const envelope = conferir("envelopes", { ...dados, id: id ?? randomUUID() });
  const limite = centavos(limiteCentavos, "limite") as number;
  if (limite < 0) return "O limite não pode ser negativo.";
  return concluir(
    gravarEnvelope(
      {
        ...envelope,
        nome: envelope.nome.trim(),
        grupo: envelope.grupo.trim(),
        tags: limparLista(envelope.tags),
        nomes: limparLista(envelope.nomes),
      },
      limite,
      id !== null,
      dataLocal(),
    ),
  );
}

export async function excluirOrcamento(id: string) {
  excluirEnvelope(validarId(id, "id") as string);
  return concluir(null);
}

export async function transferir(deId: string, paraId: string, valorCentavos: number) {
  return concluir(
    transferirEntreEnvelopes(
      validarId(deId, "deId") as string,
      validarId(paraId, "paraId") as string,
      centavosPositivos(valorCentavos, "valor") as number,
      dataLocal(),
    ),
  );
}

export async function desfazerTransferencia(id: string) {
  return concluir(desfazer(validarId(id, "id") as string, dataLocal()));
}

/** Guarda as tags e o orçamento escolhidos para uma transação. */
export async function anotarTransacao(ref: string, tags: string[], envelopeId: string | null) {
  return concluir(
    gravarVinculo({
      id: referencia(ref, "ref") as string,
      tags: limparLista(lista(texto)(tags, "tags") as string[]),
      envelopeId: nulo(validarId)(envelopeId, "envelopeId") as string | null,
    }),
  );
}
