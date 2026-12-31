import { ehCartao } from "@/lib/central";
import { CONTA_INVESTIMENTOS, CONTA_PRINCIPAL, NOME_INVESTIMENTOS } from "@/lib/contas";
import {
  CONTA_FATURAS,
  criarClassificador,
  periodoDoMes,
  resumirEnvelope,
  type Fechamento,
  type TransacaoOrcavel,
} from "@/lib/envelopes";
import { emCentavos, somarMeses, ultimoDia } from "@/lib/financas";
import { lancamentosDeOutrasTelas } from "@/lib/linha-do-tempo";
import { deslocar } from "@/lib/orcamentos";
import { nomeDoPilar, planoDoMes } from "@/lib/pilares";
import { partePorPessoa } from "@/lib/recorrentes";
import { consultar, emTransacao, lerRecorrentes, lerTabela, salvarRegistros } from "./banco";
import { DONO } from "@/lib/perfis";
import { lerTransacoes } from "./transacoes";

/** O consumo conta no mês da fatura (DOM-01). O dia da compra só vale se cair nesse mês. */
const diaNoMes = (data: string | null | undefined, mes: string) =>
  data?.startsWith(mes) ? data : `${mes}-01`;

/** Tudo o que um orçamento pode contar entre as duas datas, sem repetir a mesma compra. */
export function lerOrcaveis(de: string, ate: string): TransacaoOrcavel[] {
  const [mesDe, mesAte] = [de.slice(0, 7), ate.slice(0, 7)];
  const itens: TransacaoOrcavel[] = [];

  for (const g of lerTabela("gastos", "WHERE mes BETWEEN ? AND ?", mesDe, mesAte))
    itens.push({
      ref: `gastos:${g.id}`,
      data: diaNoMes(g.data, g.mes),
      compradaEm: g.data ?? null,
      descricao: g.descricao,
      valorCentavos: emCentavos(g.valor),
      sentido: "saida",
      pilarId: g.pilarId,
      contaId: null,
    });

  for (const f of lerTabela("faturas", "WHERE mes BETWEEN ? AND ?", mesDe, mesAte))
    for (const i of f.itens) {
      const parte = partePorPessoa(i.valor, i.pessoas).find(([p]) => p === DONO)?.[1];
      if (parte)
        itens.push({
          ref: `faturas:${f.id}:${i.id}`,
          data: diaNoMes(i.data, f.mes),
          compradaEm: i.data ?? null,
          descricao: i.descricao,
          valorCentavos: parte,
          sentido: "saida",
          pilarId: i.pilarId ?? null,
          contaId: CONTA_FATURAS,
        });
    }

  // Aqui não entra o total da fatura nem o pagamento de cartão digitado à mão: os itens já contaram.
  const daConta = [
    ...lerTabela("lancamentos", "WHERE data BETWEEN ? AND ?", de, ate)
      .filter((l) => l.tipo !== "saida" || !ehCartao(l))
      .map((l) => ({ ...l, ref: `lancamentos:${l.id}` })),
    // Um mês a mais: uma conta pode ser antecipada para o mês anterior ao dela.
    ...lancamentosDeOutrasTelas(DONO, lerRecorrentes(), [], {
      saldoInicial: 0,
      inicio: mesDe,
      fim: somarMeses(mesAte, 1),
    }).map((l) => ({ ...l, ref: `recorrentes:${l.id}` })),
  ];
  for (const l of daConta)
    itens.push({
      ref: l.ref,
      data: l.data,
      descricao: l.descricao,
      valorCentavos: emCentavos(l.valor),
      sentido: l.tipo === "saida" ? "saida" : "entrada",
      pilarId: null,
      contaId: l.contaId ?? CONTA_PRINCIPAL,
    });

  for (const t of lerTransacoes(de, ate))
    itens.push({
      ref: `transacoes:${t.id}`,
      data: t.data,
      descricao: t.descricao,
      valorCentavos: t.valorCentavos,
      // Transferir entre contas não é gasto, mas pode ser dinheiro guardado na conta de destino.
      sentido: t.tipo === "saida" ? "saida" : "entrada",
      pilarId: t.pilarId,
      contaId: t.contaDestinoId ?? t.contaId,
    });

  return itens.filter((t) => t.data >= de && t.data <= ate);
}

/**
 * Os orçamentos de um mês, com as transações de cada um. Com rollover, o último período encerrado
 * fica gravado na primeira leitura. Qualquer mudança nos dados de origem apaga os gravados (veja
 * GATILHOS, em tabelas.ts), e a leitura seguinte refaz.
 */
export function lerOrcamentos(mes: string, hoje: string) {
  return emTransacao(() => {
    const de = `${mes}-01`;
    const ate = `${mes}-${ultimoDia(mes)}`;
    const envelopes = lerTabela("envelopes");
    const limites = lerTabela("limitesDeEnvelope");
    const transferencias = lerTabela("transferenciasDeEnvelope");

    const abertos = envelopes.flatMap((envelope) => {
      const periodo = periodoDoMes(envelope, de, ate, hoje);
      if (!periodo) return [];
      if (!envelope.rollover) return [{ envelope, periodo, fechamento: undefined, lerDesde: periodo.inicio }];
      const fechamento = lerTabela(
        "fechamentos",
        `WHERE id = (SELECT id FROM fechamentos WHERE envelopeId = ? AND inicio < ?
                     ORDER BY inicio DESC LIMIT 1)`,
        envelope.id,
        periodo.inicio,
      ).at(0);
      return [
        {
          envelope,
          periodo,
          fechamento,
          lerDesde: fechamento ? deslocar(fechamento.fim, 1) : envelope.inicio,
        },
      ];
    });

    const orcaveis = lerOrcaveis(
      abertos.reduce((m, a) => (a.lerDesde < m ? a.lerDesde : m), de),
      abertos.reduce((m, a) => (a.periodo.fim > m ? a.periodo.fim : m), ate),
    );
    const vinculos = new Map(
      lerTabela(
        "vinculos",
        "WHERE id IN (SELECT value FROM json_each(?))",
        JSON.stringify(orcaveis.map((t) => t.ref)),
      ).map((v) => [v.id, v]),
    );
    const classificar = criarClassificador(envelopes);
    const nomes = new Map(envelopes.map((e) => [e.id, e.nome]));
    const planos = lerTabela("planos");
    const transacoes = orcaveis.map((t) => {
      const vinculo = vinculos.get(t.ref);
      const { envelopeId, outros } = classificar(t, vinculo);
      return {
        ref: t.ref,
        data: t.data,
        descricao: t.descricao,
        valorCentavos: t.valorCentavos,
        sentido: t.sentido,
        pilarId: t.pilarId,
        envelopeId,
        /** O orçamento escolhido pelo usuário; nulo quando valem os filtros. */
        escolhidoId: vinculo?.envelopeId ?? null,
        tags: vinculo?.tags ?? [],
        /** Outros orçamentos que também aceitariam esta transação. */
        outros: outros.map((id) => nomes.get(id)!),
      };
    });
    const porEnvelope = Map.groupBy(transacoes, (t) => t.envelopeId);

    const novos: Fechamento[] = [];
    const resumos = abertos.map(({ envelope, periodo, fechamento }) => {
      const { resumo, fechar } = resumirEnvelope(envelope, periodo, {
        limites,
        transferencias,
        transacoes: porEnvelope.get(envelope.id) ?? [],
        fechamento,
        hoje,
      });
      if (fechar) novos.push(fechar);
      return resumo;
    });
    salvarRegistros("fechamentos", novos);

    // De todos os meses: excluir um orçamento muda o saldo destes.
    const ligados: Record<string, string[]> = {};
    for (const { deId, paraId } of transferencias)
      for (const [id, outro] of [[deId, nomes.get(paraId)!], [paraId, nomes.get(deId)!]])
        if (!(ligados[id] ??= []).includes(outro)) ligados[id].push(outro);

    const periodos = new Map(abertos.map((a) => [a.envelope.id, a.periodo]));
    const visivel = (data: string, id: string | null) => {
      const p = id === null ? { inicio: de, fim: ate } : periodos.get(id);
      return p !== undefined && data >= p.inicio && data <= p.fim;
    };
    return {
      mes,
      hoje,
      resumos,
      // Só o que aparece na tela: o período de cada orçamento e o que ficou sem orçamento no mês.
      transacoes: transacoes
        .filter((t) => visivel(t.data, t.envelopeId))
        .map(({ pilarId, ...t }) => ({
          ...t,
          categoria: pilarId === null ? null : nomeDoPilar(planos, pilarId),
        }))
        .sort((a, b) => b.data.localeCompare(a.data)),
      transferencias: transferencias
        .filter((t) => visivel(t.data, t.deId) || visivel(t.data, t.paraId))
        .map((t) => ({ ...t, de: nomes.get(t.deId)!, para: nomes.get(t.paraId)! })),
      ligados,
      opcoes: {
        categorias: planoDoMes(planos, mes).pilares.map((p) => ({ id: p.id, nome: p.nome })),
        contas: [
          ...lerTabela("contas").map((c) => ({ id: c.id, nome: c.nome })),
          { id: CONTA_INVESTIMENTOS, nome: NOME_INVESTIMENTOS },
          { id: CONTA_FATURAS, nome: "Faturas de cartão" },
        ],
        tags: consultar(
          `SELECT DISTINCT value AS tag FROM (
             SELECT value FROM vinculos, json_each(vinculos.tags)
             UNION SELECT value FROM envelopes, json_each(envelopes.tags)) ORDER BY tag`,
        ).map((l) => String(l.tag)),
      },
    };
  });
}

export type VisaoDosOrcamentos = ReturnType<typeof lerOrcamentos>;
