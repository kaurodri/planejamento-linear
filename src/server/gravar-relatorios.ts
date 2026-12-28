import { normalizar } from "@/lib/pilares";
import type { Favorito } from "@/lib/relatorios";
import { emTransacao, excluirRegistro, lerTabela, salvarRegistro } from "./banco";

/** Devolve o que impede de gravar, ou nulo se gravou. */
export function gravarFavorito(f: Favorito) {
  return emTransacao(() => {
    const nome = f.nome.trim();
    if (!nome) return "Dê um nome para o favorito.";
    if (f.periodo === "intervalo" && !(f.de && f.ate && f.de <= f.ate)) return "Escolha as duas datas do intervalo.";
    if (lerTabela("relatorios").some((x) => normalizar(x.nome) === normalizar(nome)))
      return "Um favorito com este nome já existe.";
    salvarRegistro("relatorios", { ...f, nome });
    return null;
  });
}

export const excluirFavorito = (id: string) => excluirRegistro("relatorios", id);
