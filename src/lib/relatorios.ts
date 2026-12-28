import { formatarCentavos, formatarData, listarMeses, somarMeses, ultimoDia, type Periodo } from "./financas";
import { CONTA_FATURAS, diasEntre, limparLista } from "./envelopes";
import { deslocar } from "./orcamentos";
import { normalizar } from "./pilares";

export const TIPOS_DE_RELATORIO = ["fluxo", "categoria", "beneficiario", "tag", "patrimonio"] as const;
export type TipoDeRelatorio = (typeof TIPOS_DE_RELATORIO)[number];
export const PERIODOS = ["mes", "30dias", "6meses", "intervalo"] as const;

export const NOME_DO_RELATORIO: Record<TipoDeRelatorio, string> = {
  fluxo: "Fluxo de caixa",
  categoria: "Gastos por categoria",
  beneficiario: "Gastos por beneficiário",
  tag: "Gastos por tag",
  patrimonio: "Patrimônio",
};

export const NOME_DO_PERIODO: Record<(typeof PERIODOS)[number], string> = {
  mes: "Mês atual",
  "30dias": "Últimos 30 dias",
  "6meses": "Últimos 6 meses",
  intervalo: "Escolher datas",
};

type Filtro = "contas" | "categorias" | "tags" | "nomes";
/** Os filtros que fazem sentido em cada relatório. Os outros são ignorados. */
export const FILTROS: Record<TipoDeRelatorio, Filtro[]> = {
  fluxo: ["contas", "tags", "nomes"],
  categoria: ["categorias", "tags", "nomes"],
  beneficiario: ["contas", "categorias", "tags", "nomes"],
  tag: ["contas", "categorias", "tags", "nomes"],
  patrimonio: [],
};

/** O que define um relatório. O período relativo, como "mes", acompanha o dia em que é aberto. */
export type Consulta = {
  tipo: TipoDeRelatorio;
  periodo: (typeof PERIODOS)[number];
  /** Só no período "intervalo". */
  de: string | null;
  ate: string | null;
} & Record<Filtro, string[]>;

export type Favorito = Consulta & { id: string; nome: string };

export const CONSULTA_PADRAO: Consulta = {
  tipo: "fluxo",
  periodo: "mes",
  de: null,
  ate: null,
  contas: [],
  categorias: [],
  tags: [],
  nomes: [],
};

export const SEM_CATEGORIA = "sem-categoria";

const PARAMETROS: Record<Filtro, string> = { contas: "conta", categorias: "categoria", tags: "tag", nomes: "nome" };
export const ehData = (v: string) =>
  /^20\d{2}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(Date.parse(v)).toISOString().startsWith(v);

/** Lê a consulta do endereço. O que for inválido vira o padrão. */
export function lerConsulta(params: Record<string, string | string[] | undefined>): Consulta {
  const todos = (nome: string) => [params[nome] ?? []].flat().slice(0, 100);
  const escolher = <V extends string>(opcoes: readonly V[], nome: string, padrao: V) =>
    opcoes.find((o) => o === todos(nome)[0]) ?? padrao;
  const ids = (nome: string) => todos(nome).filter((v) => /^[\w-]{1,64}$/.test(v));
  const textos = (nome: string) => todos(nome).filter((v) => v.trim() && v.length <= 300);
  const datas = [...todos("de").slice(0, 1), ...todos("ate").slice(0, 1)].filter(ehData).sort();
  const pedido = escolher(PERIODOS, "periodo", "mes");
  const periodo = pedido === "intervalo" && datas.length < 2 ? "mes" : pedido;
  const tipo = escolher(TIPOS_DE_RELATORIO, "tipo", "fluxo");
  return {
    tipo,
    periodo,
    de: periodo === "intervalo" ? datas[0] : null,
    ate: periodo === "intervalo" ? datas[1] : null,
    // No fluxo, a fatura sai da conta principal: não é uma conta para filtrar.
    contas: ids("conta").filter((id) => tipo !== "fluxo" || id !== CONTA_FATURAS),
    categorias: ids("categoria"),
    tags: textos("tag"),
    nomes: textos("nome"),
  };
}

export function paraQuery(c: Consulta) {
  const q = new URLSearchParams({ tipo: c.tipo, periodo: c.periodo });
  if (c.periodo === "intervalo") {
    q.set("de", c.de!);
    q.set("ate", c.ate!);
  }
  for (const [filtro, nome] of Object.entries(PARAMETROS)) for (const v of c[filtro as Filtro]) q.append(nome, v);
  return q.toString();
}

/** Os nomes no campo do filtro. Separados por ponto e vírgula, porque um nome pode ter vírgula. */
export const lerNomes = (texto: string) => limparLista(texto.split(";"));
export const escreverNomes = (nomes: string[]) => nomes.join("; ");

export const filtrosAtivos = (c: Consulta) => FILTROS[c.tipo].reduce((n, f) => n + c[f].length, 0);

type Nomeado = { id: string; nome: string };

/** Os filtros em uso, por extenso; vazio sem filtros. */
export function descreverFiltros(
  c: Consulta,
  opcoes: { contas: Nomeado[]; faturas: Nomeado; categorias: Nomeado[] },
) {
  const nomear = (ids: string[], lista: Nomeado[]) =>
    ids.map((id) => lista.find((o) => o.id === id)?.nome ?? "um item excluído");
  const nomes: Record<Filtro, string[]> = {
    contas: nomear(c.contas, [...opcoes.contas, opcoes.faturas]),
    categorias: nomear(c.categorias, opcoes.categorias),
    tags: c.tags.map((t) => `tag ${t}`),
    nomes: c.nomes,
  };
  return FILTROS[c.tipo].flatMap((f) => nomes[f]).join(", ");
}

export type Intervalo = { de: string; ate: string };

/** As datas da consulta, limitadas ao período do planejamento. Nulo se ficar de fora. */
export function intervaloDa(c: Consulta, hoje: string, { inicio, fim }: Pick<Periodo, "inicio" | "fim">): Intervalo | null {
  const mes = hoje.slice(0, 7);
  const [de, ate] = {
    mes: [`${mes}-01`, `${mes}-${ultimoDia(mes)}`],
    "30dias": [deslocar(hoje, -29), hoje],
    "6meses": [`${somarMeses(mes, -5)}-01`, hoje],
    intervalo: [c.de ?? hoje, c.ate ?? hoje],
  }[c.periodo];
  const limitado = {
    de: de < `${inicio}-01` ? `${inicio}-01` : de,
    ate: ate > `${fim}-${ultimoDia(fim)}` ? `${fim}-${ultimoDia(fim)}` : ate,
  };
  return limitado.de <= limitado.ate ? limitado : null;
}

/** Até 31 dias, um ponto por dia; acima disso, um por mês. */
export function dividir({ de, ate }: Intervalo): (Intervalo & { nome: string; curto: string })[] {
  if (diasEntre(de, ate) < 31)
    return Array.from({ length: diasEntre(de, ate) + 1 }, (_, i) => {
      const data = deslocar(de, i);
      return {
        de: data,
        ate: data,
        nome: formatarData(data, { day: "2-digit", month: "2-digit", year: "numeric" }),
        curto: formatarData(data, { day: "2-digit", month: "2-digit" }),
      };
    });
  return listarMeses(de.slice(0, 7), ate.slice(0, 7)).map((m) => {
    const [primeiro, ultimo] = [`${m}-01`, `${m}-${ultimoDia(m)}`];
    return {
      de: de > primeiro ? de : primeiro,
      ate: ate < ultimo ? ate : ultimo,
      nome: formatarData(primeiro, { month: "long", year: "numeric" }),
      curto: `${formatarData(primeiro, { month: "short" }).slice(0, 3)}/${m.slice(2, 4)}`,
    };
  });
}

/** Os números são dinheiro, em centavos, a não ser onde a coluna diz outra coisa. */
export type Coluna = { nome: string; formato: "texto" | "dinheiro" | "inteiro" | "percentual" };
export type Celula = string | number;

export type Grafico = {
  tipo: "colunas" | "linha" | "barras";
  series: string[];
  pontos: { nome: string; curto: string; valores: number[] }[];
};

export type Relatorio = {
  titulo: string;
  /** Nulo quando o pedido fica fora do período do planejamento. */
  intervalo: Intervalo | null;
  vazio: boolean;
  figuras: { rotulo: string; valor: number }[];
  grafico: Grafico;
  colunas: Coluna[];
  linhas: Celula[][];
  nota: string;
  /** O que ficou de fora e o usuário pode não esperar; nulo se nada ficou. */
  aviso: string | null;
};

/** Uma linha por transação, para o CSV. Os números são dinheiro. */
export type Detalhes = { colunas: string[]; linhas: Celula[][] };

export const formatarCelula = (v: Celula, { formato }: Coluna) =>
  typeof v === "string"
    ? v
    : formato === "dinheiro"
      ? formatarCentavos(v)
      : formato === "percentual"
        ? `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`
        : v.toLocaleString("pt-BR");

const dataCurta = (data: string) => formatarData(data, { day: "2-digit", month: "2-digit", year: "numeric" });
export const descreverIntervalo = ({ de, ate }: Intervalo) =>
  de === ate ? dataCurta(de) : `${dataCurta(de)} a ${dataCurta(ate)}`;

/** A quem se pagou: a descrição sem o número da parcela ("Notebook 2/3", "NOTEBOOK PARC 02/03"). */
export const beneficiarioDe = (descricao: string) =>
  descricao.replace(/\s+(parc(ela)?\.?\s*\d{1,2}\/\d{1,2}(?=\s|$)|\d{1,2}\/\d{1,2}\s*$)/i, "");

export type Gasto = {
  /** O dia em que conta. */
  data: string;
  /** O dia da compra; vazio se não foi informado. */
  compra: string;
  descricao: string;
  conta: string;
  /** Nome da categoria; nulo sem categoria. */
  categoria: string | null;
  tags: string[];
  valor: number;
};

const LINHAS_NA_TELA = 100;
const BARRAS = 10;

/** Soma os gastos por grupo, do maior para o menor. Um gasto pode estar em mais de um. */
export function agrupar(gastos: Gasto[], gruposDe: (g: Gasto) => string[], coluna: string) {
  const total = gastos.reduce((s, g) => s + g.valor, 0);
  const grupos = new Map<string, { nome: string; vezes: number; valor: number }>();
  for (const gasto of gastos)
    for (const nome of gruposDe(gasto)) {
      const chave = normalizar(nome);
      const grupo = grupos.get(chave) ?? { nome: nome.trim(), vezes: 0, valor: 0 };
      grupo.vezes++;
      grupo.valor += gasto.valor;
      grupos.set(chave, grupo);
    }
  const ordenados = [...grupos.values()].sort((a, b) => b.valor - a.valor);
  const resto = ordenados.splice(LINHAS_NA_TELA);
  if (resto.length > 0)
    ordenados.push({
      nome: `Outros ${resto.length}`,
      vezes: resto.reduce((s, g) => s + g.vezes, 0),
      valor: resto.reduce((s, g) => s + g.valor, 0),
    });
  return {
    figuras: [{ rotulo: "Total", valor: total }],
    grafico: {
      tipo: "barras" as const,
      series: ["Total"],
      pontos: ordenados.slice(0, BARRAS).map((g) => ({ nome: g.nome, curto: g.nome, valores: [g.valor] })),
    },
    colunas: [
      { nome: coluna, formato: "texto" },
      { nome: "Vezes", formato: "inteiro" },
      { nome: "Total (R$)", formato: "dinheiro" },
      { nome: "Do total", formato: "percentual" },
    ] satisfies Coluna[],
    linhas: ordenados.map((g) => [g.nome, g.vezes, g.valor, total === 0 ? 0 : (g.valor / total) * 100]),
  };
}

/** Separado por ponto e vírgula, com vírgula decimal e a marca UTF-8, como o Excel em português espera. */
export function paraCsv({ colunas, linhas }: Detalhes) {
  const campo = (v: Celula) => {
    if (typeof v === "number") return (v / 100).toFixed(2).replace(".", ",");
    if (ehData(v)) return dataCurta(v);
    // Um texto que começa assim seria executado como fórmula. O nome pode ter vindo de um arquivo de fora.
    const seguro = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[;"\r\n]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro;
  };
  return `\ufeff${[colunas, ...linhas].map((l) => `${l.map(campo).join(";")}\r\n`).join("")}`;
}
