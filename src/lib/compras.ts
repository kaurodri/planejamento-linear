export type Compra = {
  id: string;
  nome: string;
  grupo: string;
  /** Prioridade dentro da seção; a menor vem primeiro. Uma exclusão pode deixar buracos. */
  posicao: number;
  quantidade: number;
  /** De uma unidade. */
  preco: number | null;
  comprado: boolean;
};

/** Preço vezes quantidade; sem preço, zero. */
export const custoDaCompra = (c: Compra) => (c.preco ?? 0) * c.quantidade;

export const ordenarCompras = (compras: Compra[]) => compras.toSorted((a, b) => a.posicao - b.posicao);

/** A posição de um item novo: o fim da seção. */
export const proximaPosicao = (compras: Compra[], grupo: string) =>
  Math.max(0, ...compras.filter((c) => c.grupo === grupo).map((c) => c.posicao)) + 1;

/** Põe o item na posição pedida, a partir de 1, e numera de novo a seção dele. */
export function moverCompra(compras: Compra[], id: string, posicao: number): Compra[] {
  const item = compras.find((c) => c.id === id);
  if (!item) return compras;
  const secao = ordenarCompras(compras.filter((c) => c.grupo === item.grupo && c.id !== id));
  secao.splice(Math.max(0, posicao - 1), 0, item);
  const posicoes = new Map(secao.map((c, i) => [c.id, i + 1]));
  return compras.map((c) => ({ ...c, posicao: posicoes.get(c.id) ?? c.posicao }));
}

/** Se a seção nova já existir, os itens entram no fim dela, na ordem em que estavam. */
export function renomearSecao(compras: Compra[], de: string, para: string): Compra[] {
  if (de === para) return compras;
  const antes = proximaPosicao(compras, para) - 1;
  return compras.map((c) => (c.grupo === de ? { ...c, grupo: para, posicao: antes + c.posicao } : c));
}

/** As seções que têm itens: primeiro na ordem gravada, depois as novas, na ordem em que surgiram. */
export function ordenarSecoes(compras: Compra[], gravadas: string[] | null | undefined): string[] {
  const existentes = new Set(compras.map((c) => c.grupo));
  return [...new Set([...(gravadas ?? []).filter((s) => existentes.has(s)), ...existentes])];
}

export type MudancaDaLista = { colecao: "compras" } & (
  /** Muda a prioridade de um item na seção dele; os outros andam. */
  | { tipo: "mover"; id: string; posicao: number }
  /** Muda o lugar de uma seção; as outras andam. */
  | { tipo: "moverSecao"; nome: string; posicao: number }
  /** Leva um item para o fim de outra seção. */
  | { tipo: "trocarSecao"; id: string; para: string }
  /** Muda a seção de todos os itens de uma vez. */
  | { tipo: "renomearGrupo"; de: string; para: string }
);

/** Regra única da tela e do banco. Também fixa a ordem das seções, para ela não depender dos itens. */
export function mudarLista(
  { compras, secoes: gravadas }: { compras: Compra[]; secoes: string[] | null | undefined },
  m: MudancaDaLista,
): { compras: Compra[]; secoes: string[] } {
  const secoes = ordenarSecoes(compras, gravadas);
  switch (m.tipo) {
    case "mover":
      return { compras: moverCompra(compras, m.id, m.posicao), secoes };
    case "moverSecao": {
      if (!secoes.includes(m.nome)) return { compras, secoes };
      const outras = secoes.filter((s) => s !== m.nome);
      return { compras, secoes: outras.toSpliced(Math.max(0, m.posicao - 1), 0, m.nome) };
    }
    case "trocarSecao": {
      const posicao = proximaPosicao(compras, m.para);
      return {
        compras: compras.map((c) => (c.id === m.id && c.grupo !== m.para ? { ...c, grupo: m.para, posicao } : c)),
        secoes,
      };
    }
    case "renomearGrupo":
      return {
        compras: renomearSecao(compras, m.de, m.para),
        secoes:
          m.de !== m.para && secoes.includes(m.para)
            ? secoes.filter((s) => s !== m.de)
            : secoes.map((s) => (s === m.de ? m.para : s)),
      };
  }
}

/** Grupo do que acaba e volta para a lista. */
export const REPOSICAO = "Reposição";
