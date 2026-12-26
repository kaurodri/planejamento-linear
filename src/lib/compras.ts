export type Compra = {
  id: string;
  nome: string;
  grupo: string;
  preco: number | null;
  comprado: boolean;
};

/** Grupo do que acaba e volta para a lista. */
export const REPOSICAO = "Reposição";
