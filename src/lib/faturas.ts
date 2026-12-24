import { emCentavos } from "./financas";
import { partePorPessoa } from "./recorrentes";

export type ItemFatura = {
  id: string;
  /** Dia da compra (AAAA-MM-DD); pode faltar nos itens digitados. */
  data?: string;
  descricao: string;
  valor: number;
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
};

/** Soma dos itens de uma fatura por pessoa, em centavos. */
export function partesDaFatura(fatura: Fatura): Map<string, number> {
  const partes = new Map<string, number>();
  for (const item of fatura.itens)
    for (const [pessoa, parte] of partePorPessoa(item.valor, item.pessoas))
      partes.set(pessoa, (partes.get(pessoa) ?? 0) + parte);
  return partes;
}

export const totalDosItens = (itens: ItemFatura[]) =>
  itens.reduce((total, i) => total + emCentavos(i.valor), 0);
