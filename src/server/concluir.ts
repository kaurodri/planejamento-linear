import { refresh } from "next/cache";

/** Fim de uma ação: manda os dados novos para a tela, se gravou. Devolve o erro, ou nulo. */
export function concluir(erro: string | null) {
  if (erro === null) refresh();
  return erro;
}
