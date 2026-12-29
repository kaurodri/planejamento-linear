import type { Dados } from "@/lib/dados";
import { dataLocal, listarMeses, somarMeses } from "@/lib/financas";
import { deslocar } from "@/lib/orcamentos";
import { MORADORES } from "@/lib/perfis";
import { DIAS_DE_ATRASO } from "@/lib/wizard";

/** O mínimo para as telas funcionarem. Só entra quando o banco ainda não existe. */
export function cargaInicial(): Dados {
  const inicio = dataLocal().slice(0, 7);
  const fim = somarMeses(inicio, 14);
  return {
    lancamentos: [],
    recorrentes: [],
    faturas: [],
    planos: [
      {
        id: inicio,
        renda: 0,
        fixas: [],
        pilares: [
          { id: "essencial", nome: "Essencial", percentual: 50 },
          { id: "livre", nome: "Livre", percentual: 30 },
          { id: "investimentos", nome: "Investimentos", percentual: 20 },
        ],
      },
    ],
    orcamentos: [],
    gastos: [],
    parcelas: [],
    mesesCasa: listarMeses(inicio, fim).map((id) => ({
      id,
      cartao: [],
      despesasFixas: [],
      contribuicoes: MORADORES.map((pessoa) => ({ pessoa, valor: null, pago: false })),
      financiamento: null,
    })),
    compras: [],
    moedas: [
      { id: "USD", nome: "Dólar", simbolo: "US$", taxa: 5 },
      { id: "EUR", nome: "Euro", simbolo: "€", taxa: 6 },
    ],
    instituicoes: [
      {
        id: "corretora",
        nome: "Corretora",
        moeda: "BRL",
        meta: 100,
        classes: [
          { nome: "Renda fixa", meta: 50 },
          { nome: "Renda variável", meta: 50 },
        ],
      },
    ],
    ativos: [],
    milhas: [],
    config: [
      {
        id: "geral",
        diasDeAviso: 7,
        confirmarDesde: deslocar(dataLocal(), -DIAS_DE_ATRASO),
        periodo: { saldoInicial: 0, inicio, fim, exibir: { de: inicio, ate: somarMeses(inicio, 3) } },
      },
    ],
  };
}
