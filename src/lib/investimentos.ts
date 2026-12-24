import { emCentavos } from "./financas";

export type Ativo = {
  id: string;
  instituicao: string;
  classe: string;
  nome: string;
  quantidade: number;
  /** Na moeda da instituição. */
  preco: number;
};

export type Instituicao = {
  id: string;
  nome: string;
  moeda: "BRL" | "USD";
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

/** Valores em centavos de real. */
export function calcularCarteira(
  instituicoes: Instituicao[],
  ativos: Ativo[],
  cambio: number,
  aporte: number,
) {
  const valorDe = (a: Ativo, moeda: Instituicao["moeda"]) =>
    emCentavos(a.quantidade * a.preco * (moeda === "USD" ? cambio : 1));

  const comValores = instituicoes.map((inst) => {
    const classes = inst.classes.map((classe) => {
      const itens = ativos
        .filter((a) => a.instituicao === inst.nome && a.classe === classe.nome)
        .map((ativo) => ({ ativo, valor: valorDe(ativo, inst.moeda) }));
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
