import type { ContaAPagar } from "./agendamentos";
import { acertoDaCasa } from "./casa";
import type { Aviso } from "./central";
import { CONTA_PRINCIPAL, efeitoNaConta, telaDaTransacao, type Conta, type Transacao } from "./contas";
import type { Dados } from "./dados";
import type { ResumoDeEnvelope } from "./envelopes";
import { emCentavos, formatarCentavos, formatarData, type Periodo } from "./financas";
import { lancamentosDeOutrasTelas } from "./linha-do-tempo";
import { orcamentosDoMes } from "./orcamentos";
import { calcularPilares, gastosDoMes, planoDoMes } from "./pilares";
import { partePorPessoa } from "./recorrentes";

/** Até quantos dias depois do vencimento uma conta sem pagamento continua nos avisos. */
export const DIAS_DE_ATRASO = 30;

/** O que o banco entrega para um mês. Veja lerPeriodo, em server/periodo.ts. */
export type DadosDoPeriodo = Pick<
  Dados,
  "lancamentos" | "recorrentes" | "faturas" | "gastos" | "orcamentos" | "planos" | "mesesCasa"
> & {
  mes: string;
  periodo: Periodo;
  /** Conta principal, sem as transações dela, em centavos. */
  saldoAnterior: number;
  /** O que vence perto de hoje, qualquer que seja o mês aberto. */
  vencimentos: ContaAPagar[];
  contas: (Conta & { saldoAnterior: number })[];
  /** As feitas e as que ainda vão vencer. */
  transacoes: Transacao[];
};

export type Movimento = {
  id: string;
  data: string;
  descricao: string;
  /** Em centavos; negativo quando sai. */
  valor: number;
  /** Tela em que o movimento é editado. */
  href: string;
};

const dinheiro = (centavos: number) => `R$ ${formatarCentavos(centavos)}`;
const dia = (data: string) => formatarData(data, { day: "numeric", month: "long" });
const somar = (itens: { valor: number }[]) => itens.reduce((s, i) => s + i.valor, 0);

/** Tudo o que o Wizard mostra em um mês, em centavos. */
export function montarWizard(
  p: DadosDoPeriodo,
  pessoa: string,
  hoje: string,
  envelopes: ResumoDeEnvelope[] = [],
) {
  // Caixa: o que passa pela conta principal.
  const doMes = [
    ...p.lancamentos,
    ...lancamentosDeOutrasTelas(pessoa, p.recorrentes, p.faturas, p.periodo),
  ].filter((l) => l.data.startsWith(p.mes));
  const comuns = doMes.map((l): Movimento => ({
    id: l.id,
    data: l.data,
    descricao: l.descricao,
    valor: emCentavos(l.valor) * (l.tipo === "saida" ? -1 : 1),
    href: !l.origem ? "/" : "href" in l.origem ? l.origem.href : "/recorrentes",
  }));
  const naPrincipal = p.transacoes.filter((t) => efeitoNaConta(t, CONTA_PRINCIPAL) !== 0);
  const paraMovimento = (t: Transacao): Movimento => ({
    id: t.id,
    data: t.data,
    descricao: t.descricao,
    valor: efeitoNaConta(t, CONTA_PRINCIPAL),
    href: telaDaTransacao(t),
  });
  const movimentos = [...comuns, ...naPrincipal.map(paraMovimento)].sort((a, b) =>
    a.data.localeCompare(b.data),
  );
  // Transferência muda o saldo, mas não é entrada nem saída.
  const reais = [...comuns, ...naPrincipal.filter((t) => t.tipo !== "transferencia").map(paraMovimento)];

  const principal = p.contas.find((c) => c.id === CONTA_PRINCIPAL);
  const saldoAnterior = p.saldoAnterior + (principal?.saldoAnterior ?? 0);
  const restou = saldoAnterior + somar(movimentos);
  const saldoEm = (c: (typeof p.contas)[number], ate: string) =>
    c.id === CONTA_PRINCIPAL
      ? saldoAnterior + somar(movimentos.filter((m) => m.data <= ate))
      : c.saldoAnterior +
        p.transacoes.filter((t) => t.data <= ate).reduce((s, t) => s + efeitoNaConta(t, c.id), 0);
  const contas = p.contas.map((c) => ({
    id: c.id,
    nome: c.nome,
    /** Nulo quando o mês aberto não é o de hoje. */
    saldoHoje: hoje.startsWith(p.mes) ? saldoEm(c, hoje) : null,
    saldo: saldoEm(c, `${p.mes}-31`),
  }));

  // Consumo: em que o dinheiro foi gasto.
  const pilares = calcularPilares(
    planoDoMes(p.planos, p.mes),
    gastosDoMes(p.gastos, p.faturas, p.mes, pessoa),
  );
  const orcamentos = orcamentosDoMes(p.orcamentos, p.gastos, p.mes);
  const semCategoria = p.faturas
    .filter((f) => f.mes === p.mes)
    .flatMap((f) => f.itens.filter((i) => !i.pilarId))
    .flatMap((i) => partePorPessoa(i.valor, i.pessoas).filter(([quem]) => quem === pessoa))
    .map(([, valor]) => ({ valor }));

  const mesCasa = p.mesesCasa.find((m) => m.id === p.mes);
  const casa = mesCasa
    ? (acertoDaCasa(
        mesCasa,
        p.faturas.filter((f) => f.mes === p.mes),
      ).find((c) => c.pessoa === pessoa) ?? null)
    : null;

  const avisos = avisosDeVencimento(p.vencimentos, hoje);
  const primeiroNegativo = diaNegativo(saldoAnterior, movimentos, hoje);
  if (primeiroNegativo)
    avisos.unshift({
      nivel: "critico",
      texto: `O saldo fica negativo em ${dia(primeiroNegativo.data)}: ${dinheiro(primeiroNegativo.saldo)}.`,
      href: "/",
    });
  for (const { pilar, restou: sobra } of pilares.pilares)
    if (sobra < 0)
      avisos.push({
        nivel: "atencao",
        texto: `O pilar ${pilar.nome} passou ${dinheiro(-sobra)} do planejado.`,
        href: "/pilares",
      });
  for (const o of orcamentos)
    if (o.gasto > o.limite)
      avisos.push({
        nivel: "atencao",
        texto: `O orçamento ${o.nome} passou ${dinheiro(o.gasto - o.limite)} do limite.`,
        href: "/orcamentos",
      });
  for (const { envelope: e, saude, restou: sobra } of envelopes) {
    const texto =
      saude === "estourou"
        ? `O orçamento ${e.nome} passou ${dinheiro(-sobra)} do limite.`
        : saude === "acelerado"
          ? `O orçamento ${e.nome} está sendo gasto mais rápido que o esperado: restam ${dinheiro(sobra)}.`
          : saude === "limite-zero"
            ? `O orçamento ${e.nome} está com limite zero.`
            : null;
    if (texto) avisos.push({ nivel: "atencao", texto, href: "/wizard/orcamentos" });
  }
  if (semCategoria.length > 0)
    avisos.push({
      nivel: "info",
      texto: `${semCategoria.length} ${semCategoria.length === 1 ? "item de fatura está" : "itens de fatura estão"} sem categoria e fora dos pilares: ${dinheiro(somar(semCategoria))}.`,
      href: "/casa/faturas",
    });
  const ordem = { critico: 0, atencao: 1, info: 2 };

  return {
    mes: p.mes,
    saldoAnterior,
    entradas: somar(reais.filter((m) => m.valor > 0)),
    // 0 - x, e não -x, para um mês sem saídas não virar -0.
    saidas: 0 - somar(reais.filter((m) => m.valor < 0)),
    restou,
    contas,
    pilares: pilares.pilares.map(({ pilar, planejado, gasto }) => ({
      id: pilar.id,
      nome: pilar.nome,
      limite: planejado,
      gasto,
    })),
    orcamentos,
    envelopes: envelopes
      .filter((r) => !r.semLimite)
      .map((r) => ({
        id: r.envelope.id,
        nome: r.envelope.nome,
        limite: r.orcado,
        gasto: r.usado,
        meta: r.envelope.tipo === "receita",
      })),
    semCategoria: { quantidade: semCategoria.length, valor: somar(semCategoria) },
    casa,
    movimentos,
    avisos: avisos.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]),
  };
}

export type VisaoDoWizard = ReturnType<typeof montarWizard>;

/** O primeiro dia, de hoje em diante, que fecha abaixo de zero. Os movimentos vêm em ordem de data. */
function diaNegativo(saldoAnterior: number, movimentos: Movimento[], hoje: string) {
  const saldos = new Map<string, number>();
  let saldo = saldoAnterior;
  for (const m of movimentos) saldos.set(m.data, (saldo += m.valor));
  for (const [data, valor] of saldos) if (data >= hoje && valor < 0) return { data, saldo: valor };
  return null;
}

/** Contas perto do vencimento e as vencidas sem pagamento. Dependem só de hoje, não do mês aberto. */
const avisosDeVencimento = (vencimentos: ContaAPagar[], hoje: string) =>
  vencimentos
    .filter((c) => c.tipo === "saida" && !c.paga && !c.semData && c.valor !== 0)
    // Um recorrente sem valor no mês pode não ter cobrança; um agendamento sem valor só espera o valor.
    .filter((c) => c.valor !== null || c.alvo?.tipo === "agendamento")
    .map((c): Aviso => {
      const conta = `${c.nome} (${c.valor === null ? "sem valor" : dinheiro(c.valor)})`;
      if (c.vencimento < hoje)
        return {
          nivel: "critico",
          texto: `${conta} venceu em ${dia(c.vencimento)} e não está marcada como paga.`,
          href: c.href,
        };
      return {
        nivel: "atencao",
        texto: `${conta} vence ${c.vencimento === hoje ? "hoje" : `em ${dia(c.vencimento)}`}.`,
        href: c.href,
      };
    });
