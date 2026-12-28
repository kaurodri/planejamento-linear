import { randomUUID } from "node:crypto";

import { erroDoEnvelope, periodoEm, type Envelope, type Vinculo } from "@/lib/envelopes";
import { formatarCentavos } from "@/lib/financas";
import { emTransacao, excluirRegistro, lerTabela, salvarRegistro } from "./banco";
import { lerOrcamentos } from "./orcamentos";

const SUMIU = "Este orçamento não existe mais.";
const buscar = (id: string) => lerTabela("envelopes", "WHERE id = ?", id).at(0) ?? null;

/** Primeiro dia do período de hoje; se o orçamento não está ativo, o do período mais próximo. */
function inicioDoPeriodoAtual(e: Envelope, hoje: string) {
  const dia = hoje < e.inicio ? e.inicio : e.fim !== null && hoje > e.fim ? e.fim : hoje;
  return periodoEm(e, dia)!.inicio;
}

/** Devolve o que impede de gravar, ou nulo. O limite novo vale do período atual em diante. */
export function gravarEnvelope(envelope: Envelope, limite: number, editar: boolean, hoje: string) {
  return emTransacao(() => {
    const anterior = buscar(envelope.id);
    if (editar && !anterior) return SUMIU;
    const erro = erroDoEnvelope(envelope, anterior, lerTabela("transferenciasDeEnvelope"));
    if (erro) return erro;
    salvarRegistro("envelopes", envelope);

    const desde = anterior ? inicioDoPeriodoAtual(envelope, hoje) : envelope.inicio;
    const vigente = lerTabela("limitesDeEnvelope", "WHERE envelopeId = ?", envelope.id)
      .sort((a, b) => a.vigenteDesde.localeCompare(b.vigenteDesde))
      .findLast((l) => l.vigenteDesde <= desde);
    if (vigente?.valorCentavos !== limite)
      salvarRegistro("limitesDeEnvelope", {
        id: `${envelope.id}.${desde}`,
        envelopeId: envelope.id,
        vigenteDesde: desde,
        valorCentavos: limite,
      });
    return null;
  });
}

/** Os limites e as transferências vão junto, e as escolhas manuais se desfazem (chaves estrangeiras). */
export const excluirEnvelope = (id: string) => excluirRegistro("envelopes", id);

/** Move o valor no período de hoje dos dois orçamentos. */
export function transferirEntreEnvelopes(deId: string, paraId: string, valorCentavos: number, hoje: string) {
  return emTransacao(() => {
    if (deId === paraId) return "Escolha dois orçamentos diferentes.";
    const [de, para] = [buscar(deId), buscar(paraId)];
    if (!de || !para) return SUMIU;
    for (const e of [de, para]) if (!periodoEm(e, hoje)) return `${e.nome} não está ativo hoje.`;
    const disponivel =
      lerOrcamentos(hoje.slice(0, 7), hoje).resumos.find((r) => r.envelope.id === deId)?.disponivel ?? 0;
    if (valorCentavos > disponivel)
      return `${de.nome} só tem R$ ${formatarCentavos(disponivel)} para transferir.`;
    salvarRegistro("transferenciasDeEnvelope", { id: randomUUID(), deId, paraId, data: hoje, valorCentavos });
    return null;
  });
}

/** Só enquanto os dois períodos estão abertos: depois, o passado não muda. */
export function desfazerTransferencia(id: string, hoje: string) {
  return emTransacao(() => {
    const t = lerTabela("transferenciasDeEnvelope", "WHERE id = ?", id).at(0);
    if (!t) return null;
    for (const e of [buscar(t.deId), buscar(t.paraId)]) {
      const p = e && periodoEm(e, t.data);
      if (p && p.fim < hoje) return `O período de ${e.nome} já terminou. Faça uma transferência de volta.`;
    }
    excluirRegistro("transferenciasDeEnvelope", id);
    return null;
  });
}

export function gravarVinculo(vinculo: Vinculo) {
  return emTransacao(() => {
    if (vinculo.envelopeId !== null && !buscar(vinculo.envelopeId)) return SUMIU;
    if (vinculo.tags.length === 0 && vinculo.envelopeId === null) excluirRegistro("vinculos", vinculo.id);
    else salvarRegistro("vinculos", vinculo);
    return null;
  });
}
