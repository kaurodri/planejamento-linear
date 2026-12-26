import { mesesEntre, somarMeses } from "./financas";
import type { PerfilId } from "./perfis";
import { partePorPessoa } from "./recorrentes";

export type Parcela = {
  id: string;
  perfil: PerfilId;
  descricao: string;
  /** Valor de cada parcela. */
  valor: number;
  total: number;
  /** Mês da primeira parcela (AAAA-MM). */
  inicio: string;
  pessoas: string[];
};

export type ParcelaDoMes = {
  parcela: Parcela;
  numero: number;
  /** Em centavos: tudo no perfil Casa, só a parte da pessoa no perfil dela. */
  valor: number;
  ultimoMes: string;
};

/** Parcelas que caem no mês. Com pessoa, inclui a parte dela nas compras da casa. */
export function parcelasDoMes(
  parcelas: Parcela[],
  mes: string,
  pessoa: string | null,
): ParcelaDoMes[] {
  return parcelas.flatMap((parcela) => {
    if (pessoa === null && parcela.perfil !== "casa") return [];
    const numero = mesesEntre(parcela.inicio, mes) + 1;
    if (numero < 1 || numero > parcela.total) return [];
    const valor = partePorPessoa(parcela.valor, parcela.pessoas)
      .filter(([p]) => pessoa === null || p === pessoa)
      .reduce((soma, [, parte]) => soma + parte, 0);
    if (valor === 0) return [];
    return [
      { parcela, numero, valor, ultimoMes: somarMeses(parcela.inicio, parcela.total - 1) },
    ];
  });
}
