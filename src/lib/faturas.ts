import { CONTA_PRINCIPAL } from "./contas";
import { emCentavos } from "./financas";
import { DONO, MORADORES } from "./perfis";
import { partePorPessoa } from "./recorrentes";

export type ItemFatura = {
  id: string;
  /** Dia da compra (AAAA-MM-DD); pode faltar nos itens digitados. */
  data?: string;
  descricao: string;
  /** Texto original da fatura do banco. */
  identificador?: string;
  valor: number;
  /** Categoria: um pilar do plano. Só conta a parte do Kauan. */
  pilarId?: string;
  /** Subgaveta dentro do pilar. */
  subId?: string;
  /** Quem paga, em partes iguais. */
  pessoas: string[];
  /** Gasto da casa: sempre dividido entre todos os moradores. */
  casa: boolean;
};

export type Fatura = {
  id: string;
  nome: string;
  /** Mês do planejamento em que a fatura entra (AAAA-MM) */
  mes: string;
  /** AAAA-MM-DD */
  vencimento: string;
  itens: ItemFatura[];
  /** Quem já pagou a sua parte. */
  pagoPor: string[];
  /** De onde sai a parte do Kauan; sem ela, da conta principal. */
  contaId?: string | null;
  /** A conta de antes do pagamento, para poder desfazer. Só existe se o pagamento a trocou. */
  contaAntes?: string | null;
};

/** Marca a parte de uma pessoa como paga. A conta só existe para a parte do dono. */
export function pagarParte(f: Fatura, pessoa: string, contaId?: string): Fatura {
  const paga = { ...f, pagoPor: [...f.pagoPor.filter((p) => p !== pessoa), pessoa] };
  const atual = f.contaId ?? CONTA_PRINCIPAL;
  if (pessoa !== DONO || contaId === undefined || contaId === atual) return paga;
  return { ...paga, contaId, contaAntes: f.contaAntes ?? atual };
}

/** Volta a parte da pessoa ao que era antes de pagar. */
export function desfazerParte(f: Fatura, pessoa: string): Fatura {
  const aberta = { ...f, pagoPor: f.pagoPor.filter((p) => p !== pessoa) };
  return pessoa === DONO ? { ...aberta, contaId: f.contaAntes ?? f.contaId, contaAntes: null } : aberta;
}

/** Soma dos itens de uma fatura por pessoa, em centavos. */
export function partesDaFatura(fatura: Pick<Fatura, "itens">): Map<string, number> {
  const partes = new Map<string, number>();
  for (const item of fatura.itens)
    for (const [pessoa, parte] of partePorPessoa(item.valor, item.pessoas))
      partes.set(pessoa, (partes.get(pessoa) ?? 0) + parte);
  return partes;
}

/** Itens reunidos por categoria, na ordem dos pilares; as de fora do plano e os sem categoria no fim. */
export function categoriasDaFatura(fatura: Fatura, ordem: string[]) {
  const grupos = new Map<string | null, ItemFatura[]>();
  for (const item of fatura.itens) {
    const pilarId = item.pilarId ?? null;
    grupos.set(pilarId, [...(grupos.get(pilarId) ?? []), item]);
  }
  const posicao = (id: string | null) =>
    id === null ? Infinity : ordem.includes(id) ? ordem.indexOf(id) : ordem.length;
  return [...grupos]
    .map(([pilarId, itens]) => ({ pilarId, itens }))
    .sort((a, b) => posicao(a.pilarId) - posicao(b.pilarId));
}

/** Total, parte de cada morador e gasto da casa, em centavos. */
export function resumoDaFatura(fatura: Fatura): [string, number][] {
  const partes = partesDaFatura(fatura);
  return [
    ["Total", totalDosItens(fatura.itens)],
    ...MORADORES.map((p): [string, number] => [p, partes.get(p) ?? 0]),
    ["Gasto da casa", totalDosItens(fatura.itens.filter((i) => i.casa))],
  ];
}

export const totalDosItens = (itens: ItemFatura[]) =>
  itens.reduce((total, i) => total + emCentavos(i.valor), 0);
