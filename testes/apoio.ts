import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { fecharBanco, salvarItens } from "@/server/banco";
import { listarMeses } from "@/lib/financas";

/** Aponta o app para um banco vazio, longe dos dados reais. Devolve o caminho e a limpeza. */
export function bancoDeTeste() {
  const pasta = mkdtempSync(path.join(tmpdir(), "planejamento-"));
  const arquivo = path.join(pasta, "teste.db");
  process.env.PLANEJAMENTO_DB = arquivo;
  return {
    pasta,
    arquivo,
    limpar: () => {
      fecharBanco();
      rmSync(pasta, { recursive: true });
    },
  };
}

type Itens = Parameters<typeof salvarItens>[0];

export const PERIODO = { inicio: "2026-01", fim: "2027-12" };
export const MESES = listarMeses(PERIODO.inicio, PERIODO.fim);

/** Sempre a mesma sequência, para o teste dar o mesmo resultado. */
function sorteador() {
  let semente = 42;
  return (maximo: number) => {
    semente = (semente + 0x6d2b79f5) | 0;
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % maximo;
  };
}

/** Dados inventados de dois anos, com 10 mil lançamentos por padrão. */
export function semear(lancamentos = 10_000) {
  const sortear = sorteador();
  const dia = () => String(1 + sortear(28)).padStart(2, "0");
  const valor = () => (100 + sortear(50_000)) / 100;
  const itens: Itens = [
    {
      colecao: "config",
      item: {
        id: "geral",
        cambio: 5,
        diasDeAviso: 7,
        confirmarDesde: "2026-01-01",
        periodo: { saldoInicial: 1234.56, ...PERIODO, exibir: { de: PERIODO.inicio, ate: PERIODO.fim } },
      },
    },
    {
      colecao: "planos",
      item: {
        id: "2026-01",
        renda: 5000,
        fixas: [],
        pilares: [
          { id: "essencial", nome: "Essencial", percentual: 60 },
          { id: "livre", nome: "Livre", percentual: 40 },
        ],
      },
    },
    {
      colecao: "recorrentes",
      item: {
        id: "salario", perfil: "kauan", descricao: "Salário", tipo: "entrada", valor: 5000.01, dia: 5,
        mesSeguinte: false, inicio: "2026-01", fim: null, pessoas: ["Kauan"], ajustes: {},
      },
    },
    {
      colecao: "recorrentes",
      item: {
        id: "luz", perfil: "casa", descricao: "Luz", tipo: "saida", valor: 100, dia: 31, mesSeguinte: true,
        inicio: "2026-02", fim: null, pessoas: ["Erick", "Kauan", "Victor"],
        // Antecipada: a conta de maio sai em abril.
        ajustes: { "2026-05": { data: "2026-04-20", valor: 90.01 } },
      },
    },
  ];
  for (let i = 0; i < lancamentos; i++)
    itens.push({
      colecao: "lancamentos",
      item: {
        id: `l${i}`,
        data: `${MESES[sortear(MESES.length)]}-${dia()}`,
        tipo: (["entrada", "saida", "diario"] as const)[sortear(3)],
        valor: valor(),
        descricao: `Lançamento ${i}`,
      },
    });
  MESES.forEach((mes, n) => {
    itens.push({
      colecao: "faturas",
      item: {
        id: `f${n}`,
        nome: `Banco ${n}`,
        mes,
        // Vence no mês seguinte ao da compra em metade delas.
        vencimento: `${MESES[Math.min(n + (n % 2), MESES.length - 1)]}-10`,
        pagoPor: [],
        itens: Array.from({ length: 100 }, (_, k) => ({
          id: `f${n}-${k}`,
          descricao: `Compra ${k}`,
          valor: valor(),
          pilarId: k % 4 === 0 ? undefined : k % 2 ? "livre" : "essencial",
          pessoas: k % 3 ? ["Kauan"] : ["Kauan", "Erick", "Victor"],
          casa: k % 3 === 0,
        })),
      },
    });
  });
  salvarItens(itens);
}
