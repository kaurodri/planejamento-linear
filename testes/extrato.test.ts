import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { montarLinha, saldosDeHoje, saldosNoDia } from "@/lib/caixa";
import type { Transacao } from "@/lib/contas";
import { montarCentral } from "@/lib/central";
import { ultimoDia } from "@/lib/financas";
import { desfazerParte, pagarParte } from "@/lib/faturas";
import { ajustarMes, contaDoMes, desfazerMes, moverInicio, pagarMes, trocarContaHabitual, type Recorrente } from "@/lib/recorrentes";
import { CONSULTA_PADRAO } from "@/lib/relatorios";
import { montarWizard } from "@/lib/wizard";
import type { EscolhaDeEnvio, TransacaoLida } from "@/lib/extrator";
import { lerDados, lerTabela, salvarItem, salvarItens, salvarRegistro } from "@/server/banco";
import { montarItens, type GrupoLido } from "@/server/itens-do-envio";
import { lerCalendario } from "@/server/calendario";
import { lerContas } from "@/server/contas";
import { lerExtrato } from "@/server/extrato";
import {
  desfazerPagamento,
  escolherContaDoMes,
  excluirConta,
  gravarComConta,
  gravarConta,
  gravarTransacao,
  pagar,
  trocarConta,
} from "@/server/gravar-contas";
import { lerOrcaveis } from "@/server/orcamentos";
import { lerContasDaLinha, lerPeriodo, saldosAntes, saldosConfirmados } from "@/server/periodo";
import { gerarRelatorio } from "@/server/relatorios";
import { bancoDeTeste, semear } from "./apoio";

const HOJE = "2026-06-15";
let banco: ReturnType<typeof bancoDeTeste>;
beforeEach(() => {
  banco = bancoDeTeste();
  semear(200);
  for (const id of ["nubank", "picpay"])
    assert.equal(
      gravarConta({ id, nome: id, tipo: "banco", moeda: "BRL", somar: true, saldoInicialCentavos: 100_000 }, false),
      null,
    );
});
afterEach(() => banco.limpar());

const net = (mudanca: Partial<Recorrente> = {}): Recorrente => ({
  id: "net", perfil: "kauan", descricao: "Internet", tipo: "saida", valor: 50, dia: 10, mesSeguinte: false,
  inicio: "2026-01", fim: null, pessoas: ["Kauan"], ajustes: {}, ...mudanca,
});
const abrir = (mes: string) => montarWizard(lerPeriodo(mes, HOJE), "Kauan", HOJE);
const saldo = (mes: string, id: string) => abrir(mes).contas.find((c) => c.id === id)!.saldo;
const fatura = (mudanca = {}) => ({
  id: "nu", nome: "Nu", mes: "2026-06", vencimento: "2026-06-10", pagoPor: [], contaId: "nubank",
  itens: [{ id: "i", descricao: "x", valor: 20, pessoas: ["Kauan", "Erick"], casa: true }], ...mudanca,
});

test("STM-FR-04 a conta habitual vale do mês escolhido em diante, e o já pago não muda", () => {
  const pago = pagarMes(net(), "2026-07", 50, "2026-07-10");
  const r = trocarContaHabitual(pago, "nubank", "2026-06");
  assert.deepEqual(
    ["2026-05", "2026-06", "2026-07", "2026-08"].map((m) => contaDoMes(r, m)),
    ["principal", "nubank", "principal", "nubank"],
  );
  const depois = trocarContaHabitual(r, "picpay", "2026-08");
  assert.deepEqual(
    ["2026-05", "2026-06", "2026-07", "2026-08"].map((m) => contaDoMes(depois, m)),
    ["principal", "nubank", "principal", "picpay"],
  );
  // Escolher um mês anterior substitui as trocas seguintes.
  assert.equal(contaDoMes(trocarContaHabitual(depois, "nubank", "2026-06"), "2026-08"), "nubank");
});

test("STM-EC-01 a conta de um mês sobrevive a pagar, desfazer e voltar ao padrão", () => {
  const r = ajustarMes(net(), "2026-06", { contaId: "nubank" });
  assert.equal(contaDoMes(r, "2026-06"), "nubank");
  assert.equal(contaDoMes(ajustarMes(r, "2026-06", null), "2026-06"), "nubank");
  const pago = pagarMes(r, "2026-06", 60, "2026-06-12");
  assert.equal(contaDoMes(pago, "2026-06"), "nubank");
  assert.deepEqual(desfazerMes(pago, "2026-06").ajustes, r.ajustes);
});

test("um recorrente gravado sem ajustes pode ser salvo de novo", () => {
  salvarItem("recorrentes", net({ ajustes: undefined }));
  const lido = lerDados().recorrentes.find((r) => r.id === "net")!;
  salvarItem("recorrentes", { ...lido, valor: 60 });
  assert.equal(lerDados().recorrentes.find((r) => r.id === "net")!.valor, 60);
});

test("STM-FR-05 STM-FR-07 cada movimento muda a conta dele, igual em todas as telas", () => {
  const antes = { principal: saldo("2026-06", "principal"), nubank: saldo("2026-06", "nubank") };
  salvarItem("recorrentes", trocarContaHabitual(net(), "nubank", "2026-06"));
  salvarItem("lancamentos", { id: "pao", data: "2026-06-03", tipo: "saida", valor: 7, descricao: "Pão", contaId: "nubank" });
  salvarItem("faturas", fatura());
  salvarRegistro("transacoes", {
    id: "t", tipo: "transferencia", contaId: "nubank", contaDestinoId: "principal",
    data: "2026-06-04", valorCentavos: 300, descricao: "Pix", pilarId: null,
  });
  // De janeiro a maio, a internet saiu da principal.
  assert.equal(saldo("2026-06", "principal"), antes.principal - 25_000 + 300);
  assert.equal(saldo("2026-06", "nubank"), antes.nubank - 5_000 - 700 - 1_000 - 300);

  for (const mes of ["2026-05", "2026-06", "2026-09"]) {
    const visao = abrir(mes);
    const seguinte = saldosAntes(`${mes.slice(0, 5)}${String(Number(mes.slice(5)) + 1).padStart(2, "0")}-01`);
    assert.deepEqual(visao.contas.map((c) => [c.id, c.saldo]), [...seguinte], mes);
    assert.deepEqual(
      lerCalendario(mes, HOJE).dias.at(-1)!.saldos.map((s) => [s.id, s.saldo]),
      [...seguinte],
      mes,
    );
    for (const [id, valor] of seguinte) {
      const consulta = { ...CONSULTA_PADRAO, tipo: "fluxo", periodo: "intervalo", de: `${mes}-01`, ate: `${mes}-28`, contas: [id] } as const;
      const linhas = gerarRelatorio({ ...consulta, contas: [id] }, HOJE).relatorio.figuras;
      const noDia28 = lerCalendario(mes, HOJE).dias[27].saldos.find((s) => s.id === id)!.saldo;
      assert.equal(linhas.find((f) => f.rotulo === "Saldo no fim")!.valor, noDia28, `${mes} ${id} ${valor}`);
    }
    const total = [...seguinte.values()].reduce((s, v) => s + v, 0);
    const central = montarCentral(lerDados(), "Kauan", HOJE, lerContasDaLinha()).find((m) => m.id === mes)!;
    const linha = montarLinha(lerDados(), lerContasDaLinha(), "Kauan").meses.find((m) => m.id === mes)!;
    const fluxo = gerarRelatorio(
      { ...CONSULTA_PADRAO, tipo: "fluxo", periodo: "intervalo", de: `${mes}-01`, ate: `${mes}-${ultimoDia(mes)}` },
      HOJE,
    ).relatorio.figuras.find((f) => f.rotulo === "Saldo no fim")!.valor;
    assert.deepEqual(
      [visao.restou, central.restou, linha.restou, fluxo, lerCalendario(mes, HOJE).dias.at(-1)!.total],
      [total, total, total, total, total],
      mes,
    );
  }
});

test("STM-FR-07 o calendário mostra a conta de cada movimento", () => {
  salvarItem("faturas", fatura());
  const evento = lerCalendario("2026-06", HOJE).dias[9].eventos.find((e) => e.nome === "Fatura Nu")!;
  assert.deepEqual([evento.conta, evento.valor], ["nubank", -1_000]);
});

test("STM-FR-09 os orçamentos usam a conta real do movimento", () => {
  salvarItem("recorrentes", trocarContaHabitual(net(), "nubank", "2026-06"));
  salvarItem("lancamentos", { id: "pao", data: "2026-06-03", tipo: "saida", valor: 7, descricao: "Pão", contaId: "picpay" });
  const conta = (de: string, ref: string) => lerOrcaveis(`${de}-01`, `${de}-30`).find((t) => t.ref === ref)?.contaId;
  assert.equal(conta("2026-05", "recorrentes:net:2026-05"), "principal");
  assert.equal(conta("2026-06", "recorrentes:net:2026-06"), "nubank");
  assert.equal(conta("2026-06", "lancamentos:pao"), "picpay");
});

test("STM-FR-01 STM-FR-02 STM-EC-05 só o que foi pago entra no saldo confirmado", () => {
  const config = lerDados().config[0];
  salvarItem("config", { ...config, confirmarDesde: "2026-05-16" });
  const confirmado = () => saldosConfirmados(HOJE).get("nubank")!;
  // De janeiro a maio, as cinco vencem antes do corte: contam mesmo sem marcação.
  const r = net({ contas: [{ desde: "2026-01", contaId: "nubank" }] });
  salvarItem("recorrentes", r);
  assert.equal(confirmado(), 100_000 - 25_000);
  assert.equal(saldosAntes("2026-06-16").get("nubank"), 100_000 - 30_000);
  salvarItem("recorrentes", pagarMes(r, "2026-06", 50, "2026-06-12"));
  assert.equal(confirmado(), 100_000 - 30_000);
  // Pago antes da data, só entra no dia.
  salvarItem("recorrentes", pagarMes(r, "2026-06", 50, "2026-06-20"));
  assert.equal(confirmado(), 100_000 - 25_000);

  salvarItem("faturas", fatura());
  assert.equal(confirmado(), 100_000 - 25_000);
  salvarItem("faturas", fatura({ pagoPor: ["Kauan"] }));
  assert.equal(confirmado(), 100_000 - 26_000);
  salvarItem("faturas", fatura({ pagoPor: ["Kauan"], vencimento: "2026-06-16" }));
  assert.equal(confirmado(), 100_000 - 25_000);

  const pao = { id: "pao", tipo: "saida", valor: 7, descricao: "Pão", contaId: "nubank" };
  salvarItem("lancamentos", { ...pao, data: HOJE });
  assert.equal(confirmado(), 100_000 - 25_700);
  salvarItem("lancamentos", { ...pao, data: "2026-06-16" });
  assert.equal(confirmado(), 100_000 - 25_000);

  salvarRegistro("agendamentos", {
    id: "ipva", descricao: "IPVA", tipo: "saida", contaId: "nubank", contaDestinoId: null,
    valorCentavos: 900, inicio: "2026-06-01", fim: null, unidade: "unico", intervalo: 1,
  });
  assert.equal(confirmado(), 100_000 - 25_000);
  assert.equal(saldosAntes("2026-06-16").get("nubank"), 100_000 - 25_900);
});

test("STM-EC-03 uma conta que não existe é recusada na gravação", () => {
  const pao = { id: "pao", data: "2026-06-03", tipo: "saida", valor: 7, descricao: "Pão" } as const;
  assert.equal(gravarComConta("lancamentos", { ...pao, contaId: "nubank" }), null);
  assert.equal(gravarComConta("lancamentos", { ...pao, contaId: null }), null);
  assert.match(gravarComConta("lancamentos", { ...pao, contaId: "nada" })!, /não existe/);
  assert.match(gravarComConta("faturas", fatura({ contaId: "nada" }))!, /não existe/);
  assert.match(gravarComConta("recorrentes", net({ contas: [{ desde: "2026-01", contaId: "nada" }] }))!, /não existe/);
  assert.match(gravarComConta("recorrentes", net({ ajustes: { "2026-01": { contaId: "nada" } } }))!, /não existe/);
  assert.ok(!lerDados().recorrentes.some((r) => r.id === "net"));
  assert.equal(lerDados().lancamentos.find((l) => l.id === "pao")!.contaId, null);
});

test("STM-EC-02 uma conta em uso não é excluída, e a mensagem diz onde", () => {
  salvarItem("lancamentos", { id: "pao", data: "2026-06-03", tipo: "saida", valor: 7, descricao: "Pão", contaId: "nubank" });
  assert.match(excluirConta("nubank")!, /lançamentos/);
  salvarItem("recorrentes", net({ ajustes: { "2026-01": { contaId: "picpay" } } }));
  assert.match(excluirConta("picpay")!, /Internet/);
  salvarItem("recorrentes", net());
  salvarItem("faturas", fatura({ contaId: "picpay" }));
  assert.match(excluirConta("picpay")!, /Fatura Nu/);
  salvarItem("faturas", fatura({ contaId: null }));
  assert.equal(excluirConta("picpay"), null);
});

test("STM-FR-11 a conta principal entra sempre no total", () => {
  const principal = { id: "principal", nome: "Principal", tipo: "banco", moeda: "BRL", saldoInicialCentavos: 0 } as const;
  assert.match(gravarConta({ ...principal, somar: false }, true)!, /principal/i);
});

const linhaDoTempo = () => {
  const [dados, contas] = [lerDados(), lerContasDaLinha()];
  const linha = montarLinha(dados, contas, "Kauan");
  return {
    ...linha,
    dia: (data: string) => linha.meses.flatMap((m) => m.dias).find((d) => d.data === data)!,
    saldos: (data: string) => new Map(saldosNoDia(linha, contas.contas, data).map((s) => [s.id, s.saldo])),
    hoje: saldosDeHoje(linha, dados.config[0], HOJE),
  };
};
const reserva = () =>
  gravarConta({ id: "reserva", nome: "Reserva", tipo: "investimento", moeda: "BRL", somar: false, saldoInicialCentavos: 1_000_000 }, false);
const transferir = (contaId: string, contaDestinoId: string, valorCentavos = 700) =>
  salvarRegistro("transacoes", {
    id: `${contaId}-${contaDestinoId}`, tipo: "transferencia", contaId, contaDestinoId,
    data: "2026-06-04", valorCentavos, descricao: "Pix", pilarId: null,
  });

test("STM-US-01 STM-AC-01 STM-AC-02 o dia soma as contas disponíveis e mostra o saldo de todas", () => {
  reserva();
  const { dia, saldos } = linhaDoTempo();
  for (const data of ["2026-01-01", "2026-06-15", "2027-12-31"]) {
    const s = saldos(data);
    assert.equal(s.get("reserva"), 1_000_000);
    assert.equal(dia(data).saldo, s.get("principal")! + s.get("nubank")! + s.get("picpay")!, data);
  }
  assert.deepEqual([...saldos("2026-06-30")], abrir("2026-06").contas.map((c) => [c.id, c.saldo]));
});

test("STM-FR-06 a transferência só muda o total quando uma das contas está fora dele", () => {
  reserva();
  const antes = linhaDoTempo().dia("2026-06-04");
  const wizard = abrir("2026-06");
  const mudou = () => {
    const d = linhaDoTempo().dia("2026-06-04");
    return [d.entrada - antes.entrada, d.saida - antes.saida, d.saldo - antes.saldo];
  };
  transferir("principal", "nubank");
  assert.deepEqual(mudou(), [0, 0, 0]);
  transferir("nubank", "reserva");
  assert.deepEqual(mudou(), [0, 700, -700]);
  transferir("reserva", "picpay", 200);
  assert.deepEqual(mudou(), [200, 700, -500]);
  // Nunca é receita nem gasto.
  const depois = abrir("2026-06");
  assert.deepEqual([depois.entradas, depois.saidas, depois.restou], [wizard.entradas, wizard.saidas, wizard.restou - 500]);
  assert.equal(linhaDoTempo().caixa.filter((m) => m.tipo === "transferencia" && m.data === "2026-06-04").length, 3);
});

test("STM-FR-12 gasto pago por conta fora do total aparece no dia e não muda o saldo", () => {
  reserva();
  const antes = linhaDoTempo().dia("2026-06-03");
  salvarItem("lancamentos", { id: "pao", data: "2026-06-03", tipo: "saida", valor: 7, descricao: "Pão", contaId: "reserva" });
  const { dia, caixa, saldos } = linhaDoTempo();
  assert.deepEqual(dia("2026-06-03"), antes);
  assert.ok(caixa.some((m) => m.id === "pao"));
  assert.equal(saldos("2026-06-03").get("reserva"), 1_000_000 - 700);
  assert.ok(lerOrcaveis("2026-06-01", "2026-06-30").some((t) => t.ref === "lancamentos:pao"));
});

test("STM-US-03 STM-AC-04 STM-AC-05 a linha do tempo separa o confirmado do previsto de hoje", () => {
  salvarItem("config", { ...lerDados().config[0], confirmarDesde: "2026-05-16" });
  reserva();
  const daReserva = net({ id: "outro", contas: [{ desde: "2026-01", contaId: "reserva" }] });
  salvarItem("recorrentes", daReserva);
  const antes = linhaDoTempo().hoje!;
  salvarItem("recorrentes", net({ inicio: "2026-06", contas: [{ desde: "2026-01", contaId: "nubank" }] }));
  const { hoje, dia } = linhaDoTempo();
  assert.deepEqual([hoje!.previsto, hoje!.confirmado], [antes.previsto - 5_000, antes.confirmado]);
  // A conta vencida e não paga continua na coluna Saldo.
  assert.equal(dia(HOJE).saldo, hoje!.previsto);
  const confirmados = saldosConfirmados(HOJE);
  assert.equal(hoje!.confirmado, ["principal", "nubank", "picpay"].reduce((s, id) => s + confirmados.get(id)!, 0));

  const nubank = lerContas("2026-06", HOJE).contas.find((c) => c.id === "nubank")!;
  assert.deepEqual([nubank.confirmadoHoje, nubank.saldoHoje], [100_000, 95_000]);
  assert.equal(lerContas("2026-07", HOJE).contas[1].confirmadoHoje, null);
});

test("STM-FR-08 avisa o total negativo e, com o total positivo, a conta que fica negativa", () => {
  salvarItem("config", { ...lerDados().config[0], periodo: { ...lerDados().config[0].periodo, saldoInicial: 1_000_000 } });
  gravarConta({ id: "divida", nome: "Dívida", tipo: "emprestimo", moeda: "BRL", somar: false, saldoInicialCentavos: -5_000 }, false);
  const avisos = () => abrir("2026-06").avisos.filter((a) => /negativ/.test(a.texto));
  assert.deepEqual(avisos(), []);
  salvarItem("lancamentos", { id: "tv", data: "2026-06-20", tipo: "saida", valor: 1_500, descricao: "TV", contaId: "nubank" });
  assert.deepEqual(avisos().map((a) => a.nivel), ["atencao"]);
  assert.match(avisos()[0].texto, /nubank fica negativa em 20 de junho: R\$ -500,00/);
  salvarItem("lancamentos", { id: "casa", data: "2026-06-21", tipo: "saida", valor: 90_000_000, descricao: "Casa" });
  assert.deepEqual(avisos().map((a) => a.nivel), ["critico", "atencao"]);
});

test("STM-FR-11 STM-EC-09 mudar a opção refaz o total de todos os dias, e não o saldo da conta", () => {
  const antes = linhaDoTempo();
  gravarConta({ id: "nubank", nome: "nubank", tipo: "banco", moeda: "BRL", somar: false, saldoInicialCentavos: 100_000 }, true);
  const depois = linhaDoTempo();
  for (const data of ["2026-01-01", HOJE, "2027-12-31"]) {
    assert.equal(depois.dia(data).saldo, antes.dia(data).saldo - 100_000);
    assert.equal(depois.saldos(data).get("nubank"), 100_000);
  }
});

const aPagar = (id: string, mes = "2026-06") => lerContas(mes, HOJE).aPagar.find((c) => c.id === id)!;
const recorrente = (id: string) => lerDados().recorrentes.find((r) => r.id === id)!;

test("STM-US-02 STM-AC-06 mudar o começo de um recorrente leva junto a primeira conta habitual", () => {
  const r = net({ inicio: "2026-06", contas: [{ desde: "2026-06", contaId: "nubank" }, { desde: "2026-09", contaId: "picpay" }] });
  assert.equal(contaDoMes(moverInicio(r, "2026-03"), "2026-03"), "nubank");
  assert.equal(contaDoMes(moverInicio(r, "2026-03"), "2026-09"), "picpay");
  // Uma troca feita depois do começo não anda.
  const trocado = trocarContaHabitual(net(), "nubank", "2026-06");
  assert.equal(contaDoMes(moverInicio(trocado, "2025-12"), "2025-12"), "principal");
});

test("STM-AC-07 STM-EC-01 pagar um recorrente por outra conta vale só para aquele mês, e desfazer volta", () => {
  salvarItem("recorrentes", net({ contas: [{ desde: "2026-01", contaId: "nubank" }] }));
  const alvo = { tipo: "recorrente", id: "net", mes: "2026-06" } as const;
  assert.equal(aPagar("recorrentes:net:2026-06").contaId, "nubank");
  assert.equal(pagar(alvo, 5_500, "2026-06-11", "picpay"), null);
  assert.deepEqual([aPagar("recorrentes:net:2026-06").contaId, aPagar("recorrentes:net:2026-07", "2026-07").contaId], ["picpay", "nubank"]);
  assert.equal(saldosConfirmados(HOJE).get("picpay"), 100_000 - 5_500);
  // Pagar de novo, para corrigir, não perde o que havia antes.
  assert.equal(pagar(alvo, 5_600, "2026-06-12", "principal"), null);
  assert.equal(contaDoMes(recorrente("net"), "2026-06"), "principal");
  assert.equal(desfazerPagamento(alvo), null);
  const depois = aPagar("recorrentes:net:2026-06");
  assert.deepEqual([depois.contaId, depois.valor, depois.vencimento, depois.paga], ["nubank", 5_000, "2026-06-10", false]);
  assert.match(pagar(alvo, 5_000, HOJE, "sumiu")!, /não existe/);
  assert.equal(aPagar("recorrentes:net:2026-06").paga, false);
});

test("STM-AC-08 STM-EC-01 a fatura paga por outra conta mantém valor e data, e desfazer volta à conta anterior", () => {
  const alvo = { tipo: "fatura", id: "nu" } as const;
  const ver = () => { const c = aPagar("faturas:nu"); return [c.contaId, c.valor, c.vencimento, c.paga]; };
  for (const contaId of ["nubank", null]) {
    salvarItem("faturas", fatura({ contaId }));
    const antes = ver();
    assert.deepEqual(antes, [contaId ?? "principal", 1_000, "2026-06-10", false]);
    assert.equal(pagar(alvo, 1, HOJE, "picpay"), null);
    assert.equal(pagar(alvo, 1, HOJE, "picpay"), null);
    assert.deepEqual(ver(), ["picpay", 1_000, "2026-06-10", true]);
    // A conta guardada para desfazer também está em uso.
    if (contaId) assert.match(excluirConta(contaId)!, /Fatura Nu/);
    assert.equal(desfazerPagamento(alvo), null);
    assert.deepEqual(ver(), antes);
  }
  assert.match(pagar(alvo, 1, HOJE, "sumiu")!, /não existe/);
});

test("STM-AC-08 outra pessoa desmarcar a parte dela não mexe na conta do Kauan", () => {
  const paga = pagarParte(fatura({ pagoPor: ["Erick"] }), "Kauan", "picpay");
  const semErick = desfazerParte(paga, "Erick");
  assert.deepEqual([semErick.contaId, semErick.pagoPor], ["picpay", ["Kauan"]]);
  assert.equal(desfazerParte(semErick, "Kauan").contaId, "nubank");
  // Marcada na Casa, sem escolher a conta: desfazer mantém a cadastrada.
  assert.equal(desfazerParte(pagarParte(fatura(), "Kauan"), "Kauan").contaId, "nubank");
});

test("STM-AC-07 STM-EC-04 o agendamento é pago pela conta escolhida, que não pode ser a de destino", () => {
  salvarRegistro("agendamentos", {
    id: "guardar", descricao: "Guardar", tipo: "transferencia", contaId: "principal", contaDestinoId: "nubank",
    valorCentavos: 900, inicio: "2026-06-12", fim: null, unidade: "unico", intervalo: 1,
  });
  const alvo = { tipo: "agendamento", id: "guardar", vencimento: "2026-06-12" } as const;
  const id = "transacoes:guardar_2026-06-12";
  assert.deepEqual([aPagar(id).contaId, aPagar(id).contaDestinoId], ["principal", "nubank"]);
  assert.match(pagar(alvo, 900, "2026-06-12", "nubank")!, /diferentes/);
  assert.equal(pagar(alvo, 900, "2026-06-12", "picpay"), null);
  assert.equal(aPagar(id).contaId, "picpay");
  assert.equal(saldosConfirmados(HOJE).get("picpay"), 100_000 - 900);
  assert.equal(desfazerPagamento(alvo), null);
  assert.equal(aPagar(id).contaId, "principal");
});

test("STM-AC-09 STM-EC-06 a conta da parte do Kauan na casa não marca como paga, e pagar a mantém", () => {
  // A luz de maio foi antecipada para abril.
  const luz = () => aPagar("recorrentes:luz:2026-05", "2026-04");
  assert.deepEqual(luz().daCasa, { id: "luz", mes: "2026-05" });
  assert.equal(aPagar("faturas:f4", "2026-05").daCasa, null);
  assert.equal(escolherContaDoMes("luz", "2026-05", "nubank"), null);
  assert.deepEqual([luz().contaId, luz().paga, luz().valor], ["nubank", false, 3_000]);
  salvarItem("recorrentes", ajustarMes(recorrente("luz"), "2026-05", { pago: true }));
  assert.deepEqual([luz().contaId, luz().paga], ["nubank", true]);
  salvarItem("recorrentes", ajustarMes(recorrente("luz"), "2026-05", { pago: false }));
  assert.deepEqual([luz().contaId, luz().paga], ["nubank", false]);
  assert.match(escolherContaDoMes("luz", "2026-05", "sumiu")!, /não existe/);
  assert.match(escolherContaDoMes("luz", "2020-01", "nubank")!, /não existe/);
});

const extrato = (conta: string, mes = "2026-06") => lerExtrato(conta, mes, HOJE);
const pix = (mudanca = {}) => ({
  id: "pix", tipo: "transferencia", contaId: "nubank", contaDestinoId: "picpay",
  data: "2026-06-04", valorCentavos: 300, descricao: "Pix", pilarId: null, ...mudanca,
}) as Transacao;

test("STM-US-04 STM-AC-10 STM-AC-11 o extrato separa o confirmado do previsto e fecha com as outras telas", () => {
  salvarItem("config", { ...lerDados().config[0], confirmarDesde: "2026-05-16" });
  // Sai do nubank desde maio, e nenhum mês foi pago.
  salvarItem("recorrentes", net({ inicio: "2026-05", dia: 20, contas: [{ desde: "2026-05", contaId: "nubank" }] }));
  salvarItem("recorrentes", net({ id: "tv", descricao: "TV", inicio: "2026-06", contas: [{ desde: "2026-06", contaId: "nubank" }] }));
  salvarItem("lancamentos", { id: "pao", data: "2026-06-03", tipo: "saida", valor: 7, descricao: "Pão", contaId: "nubank" });
  salvarItem("lancamentos", { id: "bolo", data: "2026-06-28", tipo: "saida", valor: 9, descricao: "Bolo", contaId: "nubank" });
  assert.equal(gravarTransacao(pix(), false), null);
  const e = extrato("nubank");
  // A internet de maio venceu depois do corte e não foi paga: o confirmado não a desconta.
  assert.equal(e.anterior, 100_000);
  assert.deepEqual(e.confirmados.map((m) => [m.descricao, m.valor, m.saldo]), [["Pão", -700, 99_300], ["Pix", -300, 99_000]]);
  assert.equal(e.confirmado, 99_000);
  assert.equal(e.emAbertoAntes, -5_000);
  assert.deepEqual(
    e.previstos.map((m) => [m.descricao, m.saldo, m.vencida]),
    [["TV", 89_000, true], ["Internet", 84_000, false], ["Bolo", 83_100, false]],
  );
  assert.equal(e.fim, 83_100);
  assert.deepEqual(extrato("picpay").confirmados.map((m) => [m.valor, m.outraConta]), [[300, "nubank"]]);

  salvarItem("faturas", fatura());
  for (const mes of ["2026-01", "2026-05", "2026-06", "2026-07", "2027-12"])
    for (const c of abrir(mes).contas) {
      const x = extrato(c.id, mes);
      assert.equal(x.fim, c.saldo, `${mes} ${c.id}`);
      assert.equal(x.previstos.at(-1)?.saldo ?? x.fim, x.fim);
      if (mes === "2026-06") assert.equal(x.confirmado, saldosConfirmados(HOJE).get(c.id), c.id);
    }
  // Um mês que ainda não chegou é todo previsão e parte do saldo previsto.
  const julho = extrato("nubank", "2026-07");
  assert.deepEqual([julho.confirmado, julho.emAbertoAntes, julho.anterior], [null, 0, extrato("nubank").fim]);
});

test("STM-NFR-02 o extrato só traz movimentos do mês; STM-AC-10 conta desconhecida vira a principal", () => {
  const e = extrato("principal");
  assert.ok(e.confirmados.length > 0);
  assert.ok([...e.confirmados, ...e.previstos].every((m) => m.data.startsWith("2026-06")));
  assert.equal(extrato("sumiu").conta.id, "principal");
});

test("STM-AC-12 STM-AC-14 entrada e saída novas não vão para transações, e as antigas continuam editáveis", () => {
  assert.match(gravarTransacao(pix({ tipo: "entrada", contaDestinoId: null }), false)!, /lançamento/);
  salvarRegistro("transacoes", pix({ id: "velha", tipo: "saida", contaDestinoId: null }));
  assert.equal(gravarTransacao(pix({ id: "velha", tipo: "saida", contaDestinoId: null, contaId: "principal" }), true), null);
  assert.ok(extrato("principal").confirmados.some((m) => m.id === "velha"));
  assert.match(gravarTransacao(pix({ id: "velha" }), true)!, /transferência/);
});

test("STM-AC-13 trocar a conta leva o movimento de um extrato para o outro", () => {
  salvarItem("recorrentes", net());
  salvarItem("faturas", fatura({ pagoPor: ["Kauan"] }));
  salvarRegistro("agendamentos", {
    id: "guardar", descricao: "Guardar", tipo: "transferencia", contaId: "principal", contaDestinoId: "nubank",
    valorCentavos: 900, inicio: "2026-06-12", fim: null, unidade: "unico", intervalo: 1,
  });
  // Antes de pagar, o agendamento se resolve em Contas.
  const guardar = "transacoes:guardar_2026-06-12";
  const achar = (conta: string, ref: string) => {
    const e = extrato(conta);
    return [...e.confirmados, ...e.previstos].find((m) => m.ref === ref);
  };
  assert.equal(achar("principal", guardar)!.edicao, null);
  assert.equal(pagar({ tipo: "agendamento", id: "guardar", vencimento: "2026-06-12" }, 900, "2026-06-12"), null);

  for (const [ref, de] of [["recorrentes:net:2026-06", "principal"], ["faturas:nu", "nubank"], [guardar, "principal"]] as const) {
    const antes = achar(de, ref)!;
    assert.equal(antes.edicao?.tipo, "conta", ref);
    assert.equal(trocarConta(ref, "picpay"), null, ref);
    assert.equal(achar(de, ref), undefined, ref);
    assert.equal(achar("picpay", ref)!.valor, antes.valor, ref);
    assert.match(trocarConta(ref, "sumiu")!, /não existe/);
  }
  assert.match(trocarConta(guardar, "nubank")!, /diferentes/);
  // Corrigir a conta de uma fatura paga não perde o que desfazer.
  assert.equal(desfazerPagamento({ tipo: "fatura", id: "nu" }), null);
  assert.ok(achar("nubank", "faturas:nu"));
  // O lançamento muda no próprio formulário.
  salvarItem("lancamentos", { id: "pao", data: "2026-06-03", tipo: "saida", valor: 7, descricao: "Pão" });
  assert.equal(achar("principal", "lancamentos:pao")!.edicao?.tipo, "lancamento");
  assert.match(trocarConta("lancamentos:pao", "nubank")!, /não pode/);
});

test("STM-EC-07 compra de ativo aparece no extrato só para consulta", () => {
  salvarItem("instituicoes", { id: "ca", nome: "Corretora", moeda: "BRL", meta: 50, classes: [{ nome: "Ações", meta: 100 }] });
  salvarItem("ativos", { id: "bb", instituicao: "Corretora", moeda: "BRL", classe: "Ações", nome: "ACAO3", quantidade: 1, preco: 10 });
  salvarRegistro("operacoes", {
    id: "op", ativoId: "bb", tipo: "compra", data: "2026-06-02", quantidade: 100_000_000, preco: 1_000_000_000,
    valorCentavos: 1_000, contaId: "nubank", jaContada: true,
  });
  const [compra] = extrato("nubank").confirmados;
  assert.deepEqual([compra.valor, compra.edicao, compra.href], [-1_000, null, "/wizard/investimentos"]);
});

test("STM-NFR-01 o extrato de um mês abre em até 300 ms com 10 mil lançamentos", () => {
  semear();
  extrato("principal", "2027-12");
  const inicio = performance.now();
  extrato("principal", "2027-12");
  const ms = performance.now() - inicio;
  console.log(`extrato: ${ms.toFixed(0)} ms`);
  assert.ok(ms <= 300, `levou ${ms.toFixed(0)} ms`);
});

const lida = (mudanca = {}) => ({
  data: "2026-06-03", tipo: "saida", valor_centavos: -1_250, descricao_original: "PADARIA", estabelecimento: "", ...mudanca,
}) as TransacaoLida;
const grupoLido = (id: string, destino: "planejamento" | "faturas", transacoes = [lida()]) =>
  ({ id, destino, arquivo: "a.csv", nome: "Nu", transacoes }) as unknown as GrupoLido;
const doCartao = {
  nome: "Nu", mes: "2026-06", vencimento: "2026-06-20", pessoas: ["Kauan"], casa: false, categorias: [null],
};
const montarEnvio = (escolhas: EscolhaDeEnvio[], contas = lerTabela("contas")) =>
  montarItens(
    [grupoLido("ext-a", "planejamento", [lida(), lida({ tipo: "entrada", valor_centavos: 900 })]), grupoLido("ext-f", "faturas")],
    escolhas,
    { mesesCasa: [{ id: "2026-06" }], contas, descrever: (t) => t.descricao_original },
  );

test("STM-US-05 STM-AC-15 cada grupo importado vai para a conta escolhida", () => {
  const r = montarEnvio([{ id: "ext-a", contaId: "nubank" }, { id: "ext-f", contaId: "picpay", fatura: doCartao }]);
  assert.ok(typeof r !== "string", String(r));
  salvarItens(r);
  assert.deepEqual(
    extrato("nubank").confirmados.map((m) => [m.descricao, m.valor]),
    [["PADARIA", -1_250], ["PADARIA", 900]],
  );
  assert.deepEqual(extrato("picpay").previstos.map((m) => [m.descricao, m.valor]), [["Fatura Nu", -1_250]]);
});

test("STM-AC-15 com mais de uma conta, não envia sem escolher; com uma só, usa a única", () => {
  const escolhas = [{ id: "ext-a" }, { id: "ext-f", fatura: doCartao }];
  assert.match(String(montarEnvio(escolhas)), /Escolha a conta/);
  assert.match(String(montarEnvio([{ id: "ext-a", contaId: "nubank" }, escolhas[1]])), /Escolha a conta/);
  assert.match(String(montarEnvio([{ id: "ext-a", contaId: "sumiu" }])), /não existe/);
  const unica = montarEnvio(escolhas, lerTabela("contas").slice(0, 1));
  assert.ok(typeof unica !== "string");
  assert.deepEqual(unica.map(({ item }) => (item as { contaId?: string }).contaId), ["principal", "principal", "principal"]);
});

// O valor inicial do campo é conferido na tela; aqui, onde o lançamento gravado aparece.
test("STM-AC-03 o lançamento entra na conta escolhida e, sem escolha, na principal", () => {
  const novo = { data: "2026-06-04", tipo: "saida" as const, valor: 7 };
  assert.equal(gravarComConta("lancamentos", { ...novo, id: "la", descricao: "La", contaId: "nubank" }), null);
  assert.equal(gravarComConta("lancamentos", { ...novo, id: "aqui", descricao: "Aqui" }), null);
  const em = (conta: string) => extrato(conta).confirmados.map((m) => m.descricao).filter((d) => d === "La" || d === "Aqui");
  assert.deepEqual([em("nubank"), em("principal")], [["La"], ["Aqui"]]);
});
