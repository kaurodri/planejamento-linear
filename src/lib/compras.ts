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

/** Grupo do que acaba e volta para a lista. */
export const REPOSICAO = "Reposição";
