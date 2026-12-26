import type { NomeColecao } from "@/lib/dados";
import { MORADORES } from "@/lib/perfis";
import {
  data,
  id,
  inteiro,
  lista,
  logico,
  mes,
  nulo,
  numero,
  objeto,
  opcional,
  porMes,
  texto,
  um,
  type Validador,
} from "./validar";

/** json: listas e objetos que só fazem sentido junto da linha. */
type Formato = "texto" | "numero" | "logico" | "json";
export type Coluna = { formato: Formato; validar: Validador; extra?: string };

const t = (validar: Validador, extra?: string): Coluna => ({ formato: "texto", validar, extra });
const n = (validar: Validador, extra?: string): Coluna => ({ formato: "numero", validar, extra });
const l: Coluna = { formato: "logico", validar: logico };
const j = (validar: Validador): Coluna => ({ formato: "json", validar });

const pessoa = um(...MORADORES);
const pessoas = lista(pessoa, 1);
const perfil = um("kauan", "casa");
const chave = t(id, "PRIMARY KEY");
const percentuais = lista(objeto({ nome: texto, meta: numero }));

/**
 * Definição única de cada tabela: cria o banco, lê, grava e valida.
 * A ordem importa: gastos apontam para orcamentos.
 */
export const TABELAS: Record<NomeColecao, Record<string, Coluna>> = {
  lancamentos: {
    id: chave,
    data: t(data),
    tipo: t(um("entrada", "saida", "diario")),
    valor: n(numero),
    descricao: t(texto),
  },
  recorrentes: {
    id: chave,
    perfil: t(perfil),
    descricao: t(texto),
    tipo: t(um("entrada", "saida", "diario")),
    valor: n(numero),
    dia: n(nulo(inteiro)),
    mesSeguinte: l,
    inicio: t(mes),
    fim: t(nulo(mes)),
    pessoas: j(pessoas),
    ajustes: j(
      opcional(porMes(objeto({ valor: opcional(nulo(numero)), data: opcional(nulo(data)), pago: opcional(logico) }))),
    ),
  },
  faturas: {
    id: chave,
    nome: t(texto),
    mes: t(mes),
    vencimento: t(data),
    itens: j(
      lista(
        objeto({
          id,
          data: opcional(data),
          descricao: texto,
          identificador: opcional(texto),
          valor: numero,
          pilarId: opcional(id),
          pessoas,
          casa: logico,
        }),
      ),
    ),
    pagoPor: j(lista(pessoa)),
  },
  planos: {
    id: t(mes, "PRIMARY KEY"),
    renda: n(numero),
    fixas: j(lista(objeto({ id, descricao: texto, valor: numero }))),
    pilares: j(lista(objeto({ id, nome: texto, percentual: numero }))),
  },
  orcamentos: {
    id: chave,
    nome: t(texto),
    limite: n(numero),
    inicio: t(data),
    semanal: l,
  },
  gastos: {
    id: chave,
    mes: t(mes),
    data: t(nulo(data)),
    descricao: t(texto),
    valor: n(numero),
    pilarId: t(nulo(id)),
    orcamentoId: t(nulo(id), "REFERENCES orcamentos(id)"),
  },
  parcelas: {
    id: chave,
    perfil: t(perfil),
    descricao: t(texto),
    valor: n(numero),
    total: n(inteiro),
    inicio: t(mes),
    pessoas: j(pessoas),
  },
  mesesCasa: {
    id: t(mes, "PRIMARY KEY"),
    cartao: j(lista(objeto({ id, pessoa, valor: nulo(numero), pago: logico }))),
    despesasFixas: j(
      lista(objeto({ nome: texto, vencimento: nulo(data), valor: nulo(numero), pago: opcional(logico) })),
    ),
    contribuicoes: j(lista(objeto({ pessoa, valor: nulo(numero), pago: logico }))),
    financiamento: n(nulo(numero)),
  },
  compras: {
    id: chave,
    nome: t(texto),
    grupo: t(texto),
    quantidade: n(numero, "NOT NULL DEFAULT 1"),
    preco: n(nulo(numero)),
    comprado: l,
  },
  instituicoes: {
    id: chave,
    nome: t(texto),
    moeda: t(um("BRL", "USD")),
    meta: n(numero),
    classes: j(percentuais),
  },
  ativos: {
    id: chave,
    instituicao: t(texto),
    classe: t(texto),
    nome: t(texto),
    quantidade: n(numero),
    preco: n(numero),
  },
  milhas: { id: chave, nome: t(texto), pontos: n(numero) },
  config: {
    id: t(um("geral"), "PRIMARY KEY"),
    cambio: n(numero),
    periodo: j(
      objeto({ saldoInicial: numero, inicio: mes, fim: mes, exibir: objeto({ de: mes, ate: mes }) }),
    ),
  },
};

export const COLECOES = Object.keys(TABELAS) as NomeColecao[];
