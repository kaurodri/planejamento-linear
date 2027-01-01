import type { Aviso } from "./central";
import { diasEntre } from "./envelopes";
import { partesDaFatura, totalDosItens, type Fatura } from "./faturas";
import { emCentavos, formatarCentavos, formatarData, somarMeses, ultimoDia } from "./financas";
import { deslocar } from "./orcamentos";
import { MORADORES } from "./perfis";
import { dividir, ocorrenciasDoMes, type Ocorrencia, type Recorrente } from "./recorrentes";

/** Valor de cartão lançado direto no mês, sem detalhar os itens (histórico da planilha). */
type CartaoAvulso = { id: string; pessoa: string; valor: number | null; pago: boolean };
type DespesaFixa = {
  nome: string;
  vencimento: string | null;
  valor: number | null;
  pago?: boolean;
};
/** Com `fora`, a pessoa não conta no mês; o valor e o pago ficam guardados, para ela poder voltar. */
type Contribuicao = { pessoa: string; valor: number | null; pago: boolean; fora?: boolean };

/**
 * Dia do mês, de 1 a 31, no próprio mês da contribuição; nulo tira o prazo. Vale de `desde` (AAAA-MM)
 * até a próxima mudança da pessoa. Sem `desde`, vale desde o começo.
 */
export type VencimentoDaCasa = { pessoa: string; dia: number | null; desde?: string };

export type MesCasa = {
  /** AAAA-MM */
  id: string;
  cartao: CartaoAvulso[];
  despesasFixas: DespesaFixa[];
  contribuicoes: Contribuicao[];
  financiamento: number | null;
};

const presentes = (mes: MesCasa) => mes.contribuicoes.filter((c) => !c.fora);

/** Quem está na casa no mês. */
const moradoresDoMes = (mes: MesCasa) =>
  MORADORES.filter((p) => !mes.contribuicoes.some((c) => c.pessoa === p && c.fora));

/** Uma linha por pessoa e fatura, agrupada por pessoa. Valores em centavos. */
export function cartaoDasFaturas(faturas: Fatura[]) {
  return MORADORES.flatMap((pessoa) =>
    faturas.flatMap((fatura) => {
      const valor = partesDaFatura(fatura).get(pessoa);
      return valor ? [{ pessoa, fatura, valor, pago: fatura.pagoPor.includes(pessoa) }] : [];
    }),
  );
}

const somar = (itens: { valor: number | null }[]) =>
  itens.reduce((total, { valor }) => total + emCentavos(valor ?? 0), 0);

/**
 * Quem paga o quê das despesas fixas, em centavos. Quem divide as mesmas despesas fica junto, com um
 * só valor: o de cada despesa sem os centavos que sobram, que no caixa vão para os primeiros da lista.
 * As despesas digitadas no mês não guardam quem participa, então são de todos.
 */
export function pagamDasFixas(mes: MesCasa, recorrentes: Ocorrencia[]) {
  const moradores = moradoresDoMes(mes);
  const despesas = [
    ...mes.despesasFixas.map((d) => ({ valor: d.valor, pessoas: moradores })),
    ...recorrentes,
  ];
  const grupos = new Map<number, string[]>();
  for (const pessoa of MORADORES) {
    const valor = despesas
      .filter((d) => d.pessoas.includes(pessoa))
      .reduce((s, d) => s + Math.floor(emCentavos(d.valor ?? 0) / d.pessoas.length), 0);
    if (valor > 0) grupos.set(valor, [...(grupos.get(valor) ?? []), pessoa]);
  }
  return [...grupos].map(([valor, pessoas]) => ({ pessoas, valor }));
}

/** Do vencimento mais próximo ao mais distante; as sem data ficam no fim. */
export const porVencimento = (a: { data: string | null }, b: { data: string | null }) =>
  (a.data ?? "9999").localeCompare(b.data ?? "9999");

/** O que é despesa fixa em Saídas fixas, pelo nome. O restante é variável. */
const NOMES_DAS_FIXAS = ["Internet", "Claude"];
const ehFixa = (nome: string) => NOMES_DAS_FIXAS.includes(nome);

/** Separa as saídas fixas em despesas fixas e variáveis, com o subtotal em centavos. Grupo vazio não aparece. */
export function separarSaidas<T extends { nome: string; valor: number | null }>(saidas: T[]) {
  return [
    { titulo: "Despesas fixas", saidas: saidas.filter((s) => ehFixa(s.nome)) },
    { titulo: "Despesas variáveis", saidas: saidas.filter((s) => !ehFixa(s.nome)) },
  ]
    .filter((g) => g.saidas.length > 0)
    .map((g) => ({ ...g, total: somar(g.saidas) }));
}

/** O cartão de cada pessoa e cada despesa variável, pelo nome, do mês antes de `mesId`, em centavos. Nulo se ele não existe. */
export function gastosDoMesAnterior(meses: MesCasa[], recorrentes: Recorrente[], faturas: Fatura[], mesId: string) {
  const id = somarMeses(mesId, -1);
  const mes = meses.find((m) => m.id === id);
  if (!mes) return null;
  const dasFaturas = cartaoDasFaturas(faturas.filter((f) => f.mes === id));
  const daPessoa = (pessoa: string) =>
    somar(mes.cartao.filter((c) => c.pessoa === pessoa)) +
    dasFaturas.filter((l) => l.pessoa === pessoa).reduce((s, l) => s + l.valor, 0);
  const despesasVariaveis = new Map<string, number>();
  for (const { nome, valor } of [
    ...mes.despesasFixas,
    ...ocorrenciasDoMes(recorrentes, id).map((o) => ({ nome: o.recorrente.descricao, valor: o.valor })),
  ])
    if (!ehFixa(nome)) despesasVariaveis.set(nome, (despesasVariaveis.get(nome) ?? 0) + emCentavos(valor ?? 0));
  return {
    cartao: new Map<string, number>(MORADORES.map((pessoa) => [pessoa, daPessoa(pessoa)])),
    despesasVariaveis,
  };
}

export type GastosDoMesAnterior = ReturnType<typeof gastosDoMesAnterior>;

/** Quanto mudou, em centavos. Nulo sem diferença ou quando um dos meses está zerado, que costuma ser falta de lançamento. */
export function variacao(atual: number, anterior: number | undefined) {
  if (!atual || !anterior || atual === anterior) return null;
  return { subiu: atual > anterior, diferenca: Math.abs(atual - anterior) };
}

/** Nulo quando não há o que destacar, ou quando a despesa é antiga e não guardou se foi paga. */
export function situacaoDaFixa(
  { data, pago }: { data: string | null; pago?: boolean },
  hoje: string,
  diasDeAviso: number,
) {
  if (pago) return { tipo: "paga" as const, texto: "Despesa paga" };
  if (pago === undefined || data === null) return null;
  if (data < hoje) return { tipo: "atrasada" as const, texto: "Atrasada" };
  const dias = diasEntre(hoje, data);
  if (dias > diasDeAviso) return null;
  const quando = dias === 0 ? "hoje" : dias === 1 ? "amanhã" : `em ${dias} dias`;
  return { tipo: "perto" as const, texto: `Vence ${quando}` };
}

/** Acompanha o resultado de acertoDaCasa nas telas. */
export const O_QUE_O_ACERTO_INCLUI = "Contribuição e cartão. As despesas fixas ficam fora.";

/** Quanto cada morador tem no mês e quanto falta pagar, em centavos. Quem saiu só aparece se tiver cartão. */
export const acertoDaCasa = (mes: MesCasa, faturas: Fatura[]) =>
  MORADORES.flatMap((pessoa) => {
    const contas = [
      ...[...presentes(mes), ...mes.cartao]
        .filter((c) => c.pessoa === pessoa)
        .map((c) => ({ valor: emCentavos(c.valor ?? 0), pago: c.pago })),
      ...faturas.map((f) => ({
        valor: partesDaFatura(f).get(pessoa) ?? 0,
        pago: f.pagoPor.includes(pessoa),
      })),
    ];
    const total = (lista: typeof contas) => lista.reduce((s, c) => s + c.valor, 0);
    if (total(contas) === 0 && !moradoresDoMes(mes).includes(pessoa)) return [];
    return [{ pessoa, total: total(contas), falta: total(contas.filter((c) => !c.pago)) }];
  });

/** Totais em centavos. As contribuições pagam só o financiamento: as despesas fixas e o cartão são pagos à parte. */
export function totaisDaCasa(mes: MesCasa, recorrentes: Ocorrencia[]) {
  const contribuicoes = somar(presentes(mes));
  const recebido = somar(presentes(mes).filter((c) => c.pago));
  const financiamento = emCentavos(mes.financiamento ?? 0);
  const despesasFixas = somar(mes.despesasFixas) + somar(recorrentes);
  return {
    contribuicoes,
    recebido,
    faltaReceber: contribuicoes - recebido,
    /** Quanto ainda precisa entrar para pagar o financiamento; nulo quando ele não foi informado. */
    faltaCobrir: financiamento > 0 ? Math.max(0, financiamento - recebido) : null,
    despesasFixas,
    restou: contribuicoes - financiamento,
  };
}

/** O que fazer com o "restou": guardar a sobra ou completar a falta, em partes iguais. Nunca é gravado. */
export function sugestaoDoFechamento(mes: MesCasa, { restou, faltaCobrir }: ReturnType<typeof totaisDaCasa>) {
  if (restou === 0 || faltaCobrir === null) return null;
  if (restou > 0) return { tipo: "sobra" as const, valor: restou };
  const moradores = moradoresDoMes(mes);
  const partes = dividir(-restou, moradores.length);
  return { tipo: "falta" as const, partes: moradores.map((pessoa, i): [string, number] => [pessoa, partes[i]]) };
}

/**
 * As despesas fixas e o cartão de cada mês, do atual ao mais antigo, em centavos. É recalculado a
 * cada leitura, então mudar um dado antigo muda o passado.
 */
export const historicoDaCasa = (meses: MesCasa[], recorrentes: Recorrente[], faturas: Fatura[], mesAtual: string) =>
  meses
    .filter((mes) => mes.id <= mesAtual)
    .sort((a, b) => b.id.localeCompare(a.id))
    .map((mes) => {
      const dasFaturas = faturas.filter((f) => f.mes === mes.id).reduce((s, f) => s + totalDosItens(f.itens), 0);
      return {
        mes: mes.id,
        despesasFixas: totaisDaCasa(mes, ocorrenciasDoMes(recorrentes, mes.id)).despesasFixas,
        cartao: somar(mes.cartao) + dasFaturas,
      };
    });

export type MesDoHistorico = ReturnType<typeof historicoDaCasa>[number];

export const diaDeVencimento = (
  vencimentos: VencimentoDaCasa[] | null | undefined,
  pessoa: string,
  mes: string,
) =>
  (vencimentos ?? [])
    .filter((v) => v.pessoa === pessoa && (v.desde ?? "") <= mes)
    .sort((a, b) => (a.desde ?? "").localeCompare(b.desde ?? ""))
    .at(-1)?.dia ?? null;

/** A data em que a contribuição do mês vence. Um dia que o mês não tem vira o último dele. */
export function dataDoVencimento(
  vencimentos: VencimentoDaCasa[] | null | undefined,
  pessoa: string,
  mes: string,
) {
  const dia = diaDeVencimento(vencimentos, pessoa, mes);
  return dia === null ? null : `${mes}-${String(Math.min(dia, ultimoDia(mes))).padStart(2, "0")}`;
}

/** Muda o dia da pessoa do mês em diante. Os meses anteriores ficam como estavam. */
export function mudarDiaDeVencimento(
  vencimentos: VencimentoDaCasa[],
  pessoa: string,
  mes: string,
  dia: number | null,
): VencimentoDaCasa[] {
  const mantidos = vencimentos.filter((v) => v.pessoa !== pessoa || (v.desde ?? "") < mes);
  return diaDeVencimento(mantidos, pessoa, mes) === dia ? mantidos : [...mantidos, { pessoa, dia, desde: mes }];
}

type Atraso = { mes: string; pessoa: string; valor: number; data: string };

/** As contribuições que venceram e não foram pagas, por até tantos dias depois do vencimento. Em centavos. */
export function contribuicoesAtrasadas(
  meses: MesCasa[],
  vencimentos: VencimentoDaCasa[] | null | undefined,
  hoje: string,
  diasDeAtraso: number,
): Atraso[] {
  const desde = deslocar(hoje, -diasDeAtraso);
  return meses.flatMap((mes) =>
    presentes(mes).flatMap(({ pessoa, valor, pago }) => {
      const data = dataDoVencimento(vencimentos, pessoa, mes.id);
      if (pago || !valor || !data) return [];
      return data < hoje && data >= desde ? [{ mes: mes.id, pessoa, valor: emCentavos(valor), data }] : [];
    }),
  );
}

export const avisoDeAtraso = ({ pessoa, valor, data }: Atraso): Aviso => ({
  nivel: "critico",
  texto: `A contribuição de ${pessoa} (R$ ${formatarCentavos(valor)}) venceu em ${formatarData(data, { day: "numeric", month: "long" })} e não está marcada como paga.`,
  href: "/casa",
});
