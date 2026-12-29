import { emCentavos } from "./financas";

export const TIPOS_DE_ATIVO = ["acao", "etf", "fundo", "titulo", "opcao", "cripto", "cambio"] as const;
export type TipoDeAtivo = (typeof TIPOS_DE_ATIVO)[number];
export const NOME_DO_TIPO: Record<TipoDeAtivo, string> = {
  acao: "Ação",
  etf: "ETF",
  fundo: "Fundo",
  titulo: "Título",
  opcao: "Opção",
  cripto: "Cripto",
  cambio: "Câmbio",
};
/** Um título sem prazo, como um CDB de liquidez diária, pode ficar sem vencimento. */
export const PODE_VENCER: TipoDeAtivo[] = ["titulo", "opcao"];
export const EXIGE_VENCIMENTO: TipoDeAtivo[] = ["opcao"];

export type Ativo = {
  id: string;
  instituicao: string;
  classe: string;
  nome: string;
  quantidade: number;
  /** O código da moeda do preço. Uma corretora pode ter ativos em várias. */
  moeda: string;
  preco: number;
  /** Escolhido no Wizard; nulo enquanto não for. */
  tipo?: TipoDeAtivo | null;
  /** AAAA-MM-DD */
  vencimento?: string | null;
};

export type Moeda = {
  /** Código de três letras, como USD. */
  id: string;
  nome: string;
  simbolo: string;
  /** Reais por unidade. É sempre a cotação de data mais recente. */
  taxa: number;
};
/** A moeda base não fica no banco. */
export const REAL: Moeda = { id: "BRL", nome: "Real", simbolo: "R$", taxa: 1 };

export function acharMoeda(moedas: Moeda[], id: string) {
  const moeda = id === REAL.id ? REAL : moedas.find((m) => m.id === id);
  if (!moeda) throw new Error(`Moeda sem cadastro: ${id}`);
  return moeda;
}

export type Instituicao = {
  id: string;
  nome: string;
  /** A sugerida para um ativo novo; a que vale é a de cada ativo. */
  moeda: string;
  /** % da carteira */
  meta: number;
  /** meta: % dentro da instituição */
  classes: { nome: string; meta: number }[];
};

export type Milhas = { id: string; nome: string; pontos: number };

/** Reparte o aporte pelo que falta em cada parte para chegar à meta. */
function repartir(aporte: number, atuais: number[], metas: number[]) {
  const total = atuais.reduce((s, v) => s + v, 0) + aporte;
  const faltas = atuais.map((v, i) => Math.max(0, (total * metas[i]) / 100 - v));
  const soma = faltas.reduce((s, v) => s + v, 0);
  if (aporte <= 0 || soma === 0) return atuais.map(() => 0);
  const partes = faltas.map((f) => Math.floor((aporte * f) / soma));
  // Os centavos do arredondamento vão para a parte que mais precisa.
  partes[faltas.indexOf(Math.max(...faltas))] += aporte - partes.reduce((s, v) => s + v, 0);
  return partes;
}

/** Em centavos de real. */
export const valorDoAtivo = (
  { quantidade, preco }: Pick<Ativo, "quantidade" | "preco">,
  taxa: number,
) => emCentavos(quantidade * preco * taxa);

/** Valores em centavos de real. */
export function calcularCarteira(
  instituicoes: Instituicao[],
  ativos: Ativo[],
  moedas: Moeda[],
  aporte: number,
) {
  const comValores = instituicoes.map((inst) => {
    const classes = inst.classes.map((classe) => {
      const itens = ativos
        .filter((a) => a.instituicao === inst.nome && a.classe === classe.nome)
        .map((ativo) => ({ ativo, valor: valorDoAtivo(ativo, acharMoeda(moedas, ativo.moeda).taxa) }));
      return { classe, itens, valor: itens.reduce((s, i) => s + i.valor, 0) };
    });
    return { inst, classes, valor: classes.reduce((s, c) => s + c.valor, 0) };
  });

  const total = comValores.reduce((s, i) => s + i.valor, 0);
  const aportes = repartir(
    aporte,
    comValores.map((i) => i.valor),
    instituicoes.map((i) => i.meta),
  );
  return {
    total,
    instituicoes: comValores.map((i, n) => {
      const porClasse = repartir(
        aportes[n],
        i.classes.map((c) => c.valor),
        i.inst.classes.map((c) => c.meta),
      );
      return {
        ...i,
        atual: total === 0 ? 0 : (i.valor / total) * 100,
        aporte: aportes[n],
        classes: i.classes.map((c, k) => ({
          ...c,
          atual: i.valor === 0 ? 0 : (c.valor / i.valor) * 100,
          aporte: porClasse[k],
        })),
      };
    }),
  };
}
