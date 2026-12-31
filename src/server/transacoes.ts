import {
  contasAPagar,
  idDaOcorrencia,
  previstas,
  vencimentos,
  type OcorrenciaAgendada,
} from "@/lib/agendamentos";
import { comoTransacao } from "@/lib/operacoes";
import { lerRecorrentes, lerTabela } from "./banco";

/** Os vencimentos agendados entre as duas datas, com a transação dos que já foram pagos. */
export function lerOcorrencias(de: string, ate: string): OcorrenciaAgendada[] {
  const todas = lerTabela("agendamentos").flatMap((agendamento) =>
    vencimentos(agendamento, de, ate).map((vencimento) => ({
      id: idDaOcorrencia(agendamento.id, vencimento),
      agendamento,
      vencimento,
    })),
  );
  // O pagamento pode ter sido em qualquer data, então a busca é pelo id.
  const pagas = new Map(
    lerTabela(
      "transacoes",
      "WHERE id IN (SELECT value FROM json_each(?))",
      JSON.stringify(todas.map((o) => o.id)),
    ).map((t) => [t.id, t]),
  );
  return todas.map((o) => ({ ...o, paga: pagas.get(o.id) ?? null }));
}

export const lerPrevistas = (de: string, ate: string) => previstas(lerOcorrencias(de, ate));

/** As compras e vendas de ativos que mexeram em alguma conta. */
export function lerMovimentosDeInvestimentos(de: string, ate: string) {
  const operacoes = lerTabela("operacoes", "WHERE contaId IS NOT NULL AND data BETWEEN ? AND ?", de, ate);
  if (operacoes.length === 0) return [];
  const nomes = new Map(lerTabela("ativos").map((a) => [a.id, a.nome]));
  return operacoes.flatMap((o) => comoTransacao(o, nomes.get(o.ativoId)!));
}

/** As transações feitas e as que ainda vão vencer. */
export const lerTransacoes = (de: string, ate: string) => [
  ...lerTabela("transacoes", "WHERE data BETWEEN ? AND ?", de, ate),
  ...lerMovimentosDeInvestimentos(de, ate),
  ...lerPrevistas(de, ate),
];

export const lerContasAPagar = (pessoa: string, de: string, ate: string) =>
  contasAPagar(
    lerRecorrentes(),
    lerTabela("faturas", "WHERE vencimento BETWEEN ? AND ?", de, ate),
    lerOcorrencias(de, ate),
    pessoa,
    de,
    ate,
  );
