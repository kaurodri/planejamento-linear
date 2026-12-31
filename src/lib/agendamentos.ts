import { CONTA_PRINCIPAL, type Transacao } from "./contas";
import { diasEntre } from "./envelopes";
import { partesDaFatura, type Fatura } from "./faturas";
import { emCentavos, mesesEntre, somarMeses, ultimoDia } from "./financas";
import { deslocar, mesmoDia } from "./orcamentos";
import { partePorPessoa, todasOcorrencias, type Recorrente } from "./recorrentes";

/** Conta, receita ou transferência futura que a tabela recorrentes não representa. */
export type Agendamento = {
  id: string;
  descricao: string;
  tipo: Transacao["tipo"];
  contaId: string;
  /** Só nas transferências. */
  contaDestinoId: string | null;
  /** Nulo quando ainda não se sabe: aparece na lista e fica fora da previsão. */
  valorCentavos: number | null;
  /** Primeiro vencimento (AAAA-MM-DD). */
  inicio: string;
  /** Último dia em que ainda pode vencer; nulo quando não termina. */
  fim: string | null;
  unidade: "unico" | "dia" | "semana" | "mes" | "ano";
  /** Repete a cada tantas unidades. */
  intervalo: number;
};

/** Os vencimentos de uma data em diante, um por vez. Fim de semana não muda a data. */
function* aPartirDe(a: Agendamento, de: string) {
  if (a.unidade === "unico") {
    if (a.inicio >= de) yield a.inicio;
    return;
  }

  const emDias = a.unidade === "dia" || a.unidade === "semana";
  const passo = a.intervalo * { dia: 1, semana: 7, mes: 1, ano: 12 }[a.unidade];
  // Sempre a partir do primeiro: o dia 31 volta a ser 31 depois de um mês curto.
  const data = (n: number) => (emDias ? deslocar : mesmoDia)(a.inicio, n * passo);
  let n = 0;
  if (de > a.inicio) {
    n = Math.floor((emDias ? diasEntre(a.inicio, de) : mesesEntre(a.inicio.slice(0, 7), de.slice(0, 7))) / passo);
    if (data(n) < de) n++;
  }
  for (let d = data(n); a.fim === null || d <= a.fim; d = data(++n)) yield d;
}

/** Os vencimentos entre as duas datas, inclusive. */
export function vencimentos(a: Agendamento, de: string, ate: string) {
  const datas: string[] = [];
  for (const data of aPartirDe(a, de)) {
    if (data > ate) break;
    datas.push(data);
  }
  return datas;
}

/** O primeiro vencimento de uma data em diante; nulo se já terminou. */
export const proximoVencimento = (a: Agendamento, de: string) => aPartirDe(a, de).next().value ?? null;

/**
 * Pagar um vencimento cria uma transação com este id. Assim ela não se repete, e as tags e o
 * orçamento escolhidos antes de pagar continuam valendo.
 */
export const idDaOcorrencia = (agendamentoId: string, vencimento: string) => `${agendamentoId}_${vencimento}`;
/** Se a transação veio de um agendamento. As lançadas à mão não têm data no id. */
export const ehPagamento = (transacaoId: string) => /_\d{4}-\d{2}-\d{2}$/.test(transacaoId);

export type OcorrenciaAgendada = {
  id: string;
  agendamento: Agendamento;
  vencimento: string;
  /** A transação que a pagou. */
  paga: Transacao | null;
};

/** O que ainda não foi pago conta na previsão como uma transação no dia do vencimento. */
export const previstas = (ocorrencias: OcorrenciaAgendada[]) =>
  ocorrencias.flatMap(({ id, agendamento: a, vencimento, paga }): Transacao[] =>
    paga || a.valorCentavos === null
      ? []
      : [
          {
            id,
            contaId: a.contaId,
            contaDestinoId: a.contaDestinoId,
            data: vencimento,
            tipo: a.tipo,
            valorCentavos: a.valorCentavos,
            descricao: a.descricao,
            pilarId: null,
            prevista: true,
          },
        ],
  );

export type AlvoDePagamento =
  | { tipo: "agendamento"; id: string; vencimento: string }
  | { tipo: "recorrente"; id: string; mes: string }
  | { tipo: "fatura"; id: string };

export type ContaAPagar = {
  id: string;
  nome: string;
  vencimento: string;
  /** Verdadeiro quando a conta não tem dia certo: vai para o fim do mês. */
  semData: boolean;
  /** Em centavos; nulo quando ainda não tem valor. */
  valor: number | null;
  tipo: Transacao["tipo"];
  paga: boolean;
  /** Como marcar como paga; nulo quando isso se faz na tela de href. */
  alvo: AlvoDePagamento | null;
  /** O recorrente e o mês, quando é a parte da pessoa em uma conta da casa. */
  daCasa: { id: string; mes: string } | null;
  /** De onde sai ou onde entra. Depois de paga, a conta usada no pagamento. */
  contaId: string;
  /** Só nas transferências. */
  contaDestinoId: string | null;
  /** Tela em que a conta se resolve. */
  href: string;
};

/** Tudo o que vence entre as duas datas, de todas as origens, com a parte da pessoa. */
export function contasAPagar(
  recorrentes: Recorrente[],
  faturas: Fatura[],
  ocorrencias: OcorrenciaAgendada[],
  pessoa: string,
  de: string,
  ate: string,
): ContaAPagar[] {
  const tela = (vencimento: string) => `/wizard/contas?mes=${vencimento.slice(0, 7)}`;
  const dosRecorrentes = todasOcorrencias(
    recorrentes,
    recorrentes.reduce((m, r) => (r.inicio < m ? r.inicio : m), de.slice(0, 7)),
    // Um mês a mais: uma conta pode ser antecipada para o mês anterior ao dela.
    somarMeses(ate.slice(0, 7), 1),
  ).flatMap(({ recorrente: r, mes, pessoas, valor, data, pago, contaId }): ContaAPagar[] => {
    const daCasa = r.perfil === "casa";
    if (daCasa && !pessoas.includes(pessoa)) return [];
    const vencimento = data ?? `${mes}-${ultimoDia(mes)}`;
    return [
      {
        id: `recorrentes:${r.id}:${mes}`,
        nome: r.descricao,
        vencimento,
        semData: data === null,
        valor:
          valor === null
            ? null
            : daCasa
              ? partePorPessoa(valor, pessoas).find(([p]) => p === pessoa)![1]
              : emCentavos(valor),
        tipo: r.tipo === "saida" ? "saida" : "entrada",
        paga: pago,
        // O pagamento de uma conta da casa vale para todos os moradores, então fica no perfil dela.
        alvo: daCasa ? null : { tipo: "recorrente", id: r.id, mes },
        daCasa: daCasa ? { id: r.id, mes } : null,
        contaId,
        contaDestinoId: null,
        href: daCasa ? "/casa" : tela(vencimento),
      },
    ];
  });
  const dasFaturas = faturas.flatMap((f): ContaAPagar[] => {
    const valor = partesDaFatura(f).get(pessoa);
    return valor
      ? [
          {
            id: `faturas:${f.id}`,
            nome: `Fatura ${f.nome}`,
            vencimento: f.vencimento,
            semData: false,
            valor,
            tipo: "saida",
            paga: f.pagoPor.includes(pessoa),
            alvo: { tipo: "fatura", id: f.id },
            daCasa: null,
            contaId: f.contaId ?? CONTA_PRINCIPAL,
            contaDestinoId: null,
            href: tela(f.vencimento),
          },
        ]
      : [];
  });
  const dosAgendamentos = ocorrencias.map(({ id, agendamento: a, vencimento, paga }): ContaAPagar => ({
    id: `transacoes:${id}`,
    nome: a.descricao,
    vencimento,
    semData: false,
    valor: paga?.valorCentavos ?? a.valorCentavos,
    tipo: a.tipo,
    paga: paga !== null,
    alvo: { tipo: "agendamento", id: a.id, vencimento },
    daCasa: null,
    contaId: paga?.contaId ?? a.contaId,
    contaDestinoId: a.contaDestinoId,
    href: tela(vencimento),
  }));

  return [...dosRecorrentes, ...dasFaturas, ...dosAgendamentos]
    .filter((c) => c.vencimento >= de && c.vencimento <= ate)
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}

/** Devolve o que impede de gravar, ou nulo. */
export function erroDoAgendamento(a: Agendamento) {
  if (!a.descricao) return "Dê um nome.";
  if (a.intervalo < 1 || a.intervalo > 365) return "O intervalo vai de 1 a 365.";
  if (a.inicio < "2000-01-01") return "O primeiro vencimento precisa ser de 2000 em diante.";
  if (a.fim !== null && a.fim < a.inicio) return "O último dia não pode vir antes do primeiro vencimento.";
  if (a.valorCentavos !== null && a.valorCentavos <= 0) return "O valor precisa ser maior que zero.";
  return null;
}
