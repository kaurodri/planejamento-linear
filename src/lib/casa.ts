import { partesDaFatura, type Fatura } from "./faturas";
import { emCentavos } from "./financas";
import { MORADORES } from "./perfis";
import type { Ocorrencia } from "./recorrentes";

/** Valor de cartão lançado direto no mês, sem detalhar os itens (histórico da planilha). */
type CartaoAvulso = { id: string; pessoa: string; valor: number | null; pago: boolean };
type DespesaFixa = {
  nome: string;
  vencimento: string | null;
  valor: number | null;
  pago?: boolean;
};
type Contribuicao = { pessoa: string; valor: number | null; pago: boolean };

export type MesCasa = {
  /** AAAA-MM */
  id: string;
  cartao: CartaoAvulso[];
  despesasFixas: DespesaFixa[];
  contribuicoes: Contribuicao[];
  financiamento: number | null;
};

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
 * Quanto cada morador paga das despesas fixas, em centavos: o total em partes iguais. Quando a conta
 * não é exata, arredonda para cima, para os três pagarem o mesmo e o total ficar coberto.
 */
export const parteDasDespesas = (total: number) => Math.ceil(total / MORADORES.length);

/** Totais em centavos. O cartão é pago à parte e não entra no "restou", como na planilha. */
export function totaisDaCasa(mes: MesCasa, recorrentes: Ocorrencia[]) {
  const contribuicoes = somar(mes.contribuicoes);
  const despesasFixas = somar(mes.despesasFixas) + somar(recorrentes);
  return {
    contribuicoes,
    despesasFixas,
    restou: contribuicoes - emCentavos(mes.financiamento ?? 0) - despesasFixas,
  };
}
