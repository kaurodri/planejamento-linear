import {
  contasAPagar,
  idDaOcorrencia,
  previstas,
  vencimentos,
  type OcorrenciaAgendada,
} from "@/lib/agendamentos";
import { CONTA_PRINCIPAL, efeitoNaConta, telaDaTransacao } from "@/lib/contas";
import { comoTransacao } from "@/lib/operacoes";
import { ultimoDia, type Lancamento } from "@/lib/financas";
import { lerTabela } from "./banco";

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
    lerTabela("recorrentes"),
    lerTabela("faturas", "WHERE vencimento BETWEEN ? AND ?", de, ate),
    lerOcorrencias(de, ate),
    pessoa,
    de,
    ate,
  );

/** O que o Wizard move na conta principal, no formato da linha do tempo do Kauan. */
export function lerLancamentosDoWizard(): Lancamento[] {
  const { inicio, fim } = lerTabela("config")[0].periodo;
  return lerTransacoes(`${inicio}-01`, `${fim}-${ultimoDia(fim)}`).flatMap((t) => {
    const efeito = efeitoNaConta(t, CONTA_PRINCIPAL);
    if (efeito === 0) return [];
    return [
      {
        id: t.id,
        data: t.data,
        tipo: efeito < 0 ? "saida" : "entrada",
        valor: Math.abs(efeito) / 100,
        descricao: t.descricao,
        origem: { tipo: "wizard", href: telaDaTransacao(t) },
      },
    ];
  });
}
