export type Compra = {
  id: string;
  nome: string;
  grupo: string;
  quantidade: number;
  /** De uma unidade. */
  preco: number | null;
  comprado: boolean;
};

/** Preço vezes quantidade; sem preço, zero. */
export const custoDaCompra = (c: Compra) => (c.preco ?? 0) * c.quantidade;

/** Grupo do que acaba e volta para a lista. */
export const REPOSICAO = "Reposição";
