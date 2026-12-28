import { proximoVencimento, type Agendamento } from "./agendamentos";
import { diasEntre } from "./envelopes";
import { deslocar } from "./orcamentos";
import { normalizar } from "./pilares";

export type Pagamento = {
  nome: string;
  data: string;
  /** Em centavos, sempre positivo. */
  valor: number;
  tipo: "entrada" | "saida";
  contaId: string;
};

export type Sugestao = {
  agendamento: Omit<Agendamento, "id">;
  vezes: number;
  ultimo: string;
  confianca: "alta" | "media";
};

const MINIMO = 3;
/** O maior valor de um grupo pode passar do menor em até 25%. */
const VARIACAO = 1.25;

/** Intervalos reconhecidos, em dias, com a folga para atrasos e fins de semana. */
const RITMOS: { dias: number; folga: number; unidade: "semana" | "mes" | "ano"; intervalo: number }[] = [
  { dias: 7, folga: 1, unidade: "semana", intervalo: 1 },
  { dias: 14, folga: 2, unidade: "semana", intervalo: 2 },
  { dias: 30, folga: 4, unidade: "mes", intervalo: 1 },
  { dias: 61, folga: 5, unidade: "mes", intervalo: 2 },
  { dias: 91, folga: 6, unidade: "mes", intervalo: 3 },
  { dias: 182, folga: 8, unidade: "mes", intervalo: 6 },
  { dias: 365, folga: 10, unidade: "ano", intervalo: 1 },
];

/**
 * Procura pagamentos com o mesmo nome, valor parecido e intervalo regular. Todos os intervalos
 * precisam caber no mesmo ritmo; a confiança é alta com 4 vezes ou mais e valor quase igual.
 */
export function encontrarContas(pagamentos: Pagamento[], hoje: string): Sugestao[] {
  const grupos = Map.groupBy(pagamentos, (p) => `${p.tipo}|${p.contaId}|${normalizar(p.nome)}`);
  return [...grupos.values()]
    .flatMap(separarPorValor)
    .flatMap((grupo): Sugestao[] => {
      // Dois pagamentos no mesmo dia não dizem nada sobre o intervalo.
      const porDia = [...new Map(grupo.map((p) => [p.data, p])).values()].sort((a, b) => a.data.localeCompare(b.data));
      if (porDia.length < MINIMO) return [];
      const intervalos = porDia.slice(1).map((p, i) => diasEntre(porDia[i].data, p.data));
      const ritmo = RITMOS.find((r) => intervalos.every((n) => Math.abs(n - r.dias) <= r.folga));
      const ultimo = porDia.at(-1)!;
      // Sem pagamento há mais de um intervalo e meio, a conta deve ter acabado.
      if (!ritmo || diasEntre(ultimo.data, hoje) > ritmo.dias * 1.5) return [];

      const agendamento = {
        descricao: ultimo.nome.trim(),
        tipo: ultimo.tipo,
        contaId: ultimo.contaId,
        contaDestinoId: null,
        valorCentavos: ultimo.valor,
        inicio: ultimo.data,
        fim: null,
        unidade: ritmo.unidade,
        intervalo: ritmo.intervalo,
      };
      const depois = hoje > ultimo.data ? hoje : deslocar(ultimo.data, 1);
      const valores = porDia.map((p) => p.valor);
      return [
        {
          agendamento: { ...agendamento, inicio: proximoVencimento({ ...agendamento, id: "" }, depois)! },
          vezes: porDia.length,
          ultimo: ultimo.data,
          confianca: porDia.length > MINIMO && Math.max(...valores) <= Math.min(...valores) * 1.05 ? "alta" : "media",
        },
      ];
    })
    .sort((a, b) => a.confianca.localeCompare(b.confianca) || b.vezes - a.vezes);
}

function separarPorValor(pagamentos: Pagamento[]) {
  const grupos: Pagamento[][] = [];
  for (const p of pagamentos.toSorted((a, b) => a.valor - b.valor)) {
    const atual = grupos.at(-1);
    if (atual && p.valor <= atual[0].valor * VARIACAO) atual.push(p);
    else grupos.push([p]);
  }
  return grupos;
}
