import type { Fatura } from "./faturas";
import { emCentavos, mesesEntre, somarMeses } from "./financas";
import type { DonoId } from "./perfis";
import { partePorPessoa } from "./recorrentes";

export type Parcela = {
  id: string;
  perfil: DonoId;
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

/** Parcelas que caem no mês, das que terminam antes para as que terminam depois. Com pessoa, inclui a parte dela nas compras da casa. */
export function parcelasDoMes(
  parcelas: Parcela[],
  mes: string,
  pessoa: string | null,
): ParcelaDoMes[] {
  const doMes = parcelas.flatMap((parcela) => {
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
  return doMes.sort((a, b) => a.ultimoMes.localeCompare(b.ultimoMes));
}

/** Diferença aceita entre a parcela e o item: o banco arredonda uma das parcelas. */
const TOLERANCIA_CENTAVOS = 10;

/** "Notebook 2/3", "LOJA *XPARC02/03" */
const numeroNoTexto = (texto = "") => {
  const achado = /(\d{1,2})\/(\d{1,2})(?!\d)/.exec(texto);
  return achado && { numero: Number(achado[1]), total: Number(achado[2]) };
};

/** Nome da fatura que tem a parcela, achada pelo valor e pelo número no item; nulo se não houver. */
export function faturaDaParcela(faturas: Fatura[], { valor, total, inicio }: Parcela): string | null {
  const achada = faturas.find((f) => {
    const numero = mesesEntre(inicio, f.mes) + 1;
    return f.itens.some((i) => {
      const lido = numeroNoTexto(i.descricao) ?? numeroNoTexto(i.identificador);
      return (
        lido?.numero === numero &&
        lido.total === total &&
        Math.abs(emCentavos(i.valor) - emCentavos(valor)) <= TOLERANCIA_CENTAVOS
      );
    });
  });
  return achada?.nome ?? null;
}
