import { partesDaFatura, type Fatura } from "./faturas";
import { ultimoDia, type Lancamento, type Periodo } from "./financas";
import { partePorPessoa, todasOcorrencias, type Recorrente } from "./recorrentes";

/** Lançamentos que vêm de outras telas: recorrentes próprios e a parte da pessoa na casa. */
export function lancamentosDeOutrasTelas(
  pessoa: string,
  recorrentes: Recorrente[],
  faturas: Fatura[],
  { inicio, fim }: Periodo,
): Lancamento[] {
  // Um gasto da casa pode vencer depois do mês dele, então começa pelo recorrente mais antigo.
  const primeiroMes = recorrentes.reduce((m, r) => (r.inicio < m ? r.inicio : m), inicio);

  const dosRecorrentes = todasOcorrencias(recorrentes, primeiroMes, fim).flatMap(
    ({ recorrente: r, mes, pessoas, valor, data, contaId, pago, alterada }): Lancamento[] => {
      if (valor === null) return [];
      const comum = {
        id: `${r.id}:${mes}`,
        // Sem data certa, conta no último dia do mês.
        data: data ?? `${mes}-${ultimoDia(mes)}`,
        tipo: r.tipo,
        descricao: r.descricao,
        contaId,
        pendente: !pago,
      };
      if (r.perfil !== "casa")
        return [
          { ...comum, valor, origem: { tipo: "recorrente", id: r.id, mes, alterada } },
        ];
      const parte = partePorPessoa(valor, pessoas).find(([p]) => p === pessoa)?.[1];
      return parte
        ? [{ ...comum, valor: parte / 100, origem: { tipo: "casa", href: "/casa/recorrentes" } }]
        : [];
    },
  );

  const dasFaturas = faturas.flatMap((f): Lancamento[] => {
    const parte = partesDaFatura(f).get(pessoa);
    return parte
      ? [
          {
            id: f.id,
            data: f.vencimento,
            tipo: "saida",
            valor: parte / 100,
            descricao: `Fatura ${f.nome}`,
            contaId: f.contaId,
            pendente: !f.pagoPor.includes(pessoa),
            origem: { tipo: "casa", href: "/casa/faturas" },
          },
        ]
      : [];
  });

  return [...dosRecorrentes, ...dasFaturas];
}
