import { useSyncExternalStore } from "react";

import { MORADORES } from "@/lib/perfis";

/** Fica no navegador, e não no banco, porque só muda o que a tela mostra. */
const CHAVE = "casa.aluguel.ocultos";

const ouvir = (avisar: () => void) => {
  window.addEventListener("storage", avisar);
  return () => window.removeEventListener("storage", avisar);
};

/**
 * Quem não aparece na visualização simples do Aluguel, em qualquer mês. `lido` é falso na página que vem do servidor,
 * que não conhece a escolha.
 */
export function useOcultosDoAluguel() {
  const salvo = useSyncExternalStore(ouvir, () => localStorage.getItem(CHAVE) ?? "", () => null);
  const nomes = salvo?.split(",") ?? [];
  const ocultos: string[] = MORADORES.filter((p) => nomes.includes(p));

  const mostrar = (pessoa: string, visivel: boolean) => {
    const novos = ocultos.filter((p) => p !== pessoa);
    localStorage.setItem(CHAVE, (visivel ? novos : [...novos, pessoa]).join(","));
    // O navegador só avisa as outras abas.
    window.dispatchEvent(new StorageEvent("storage", { key: CHAVE }));
  };

  return { ocultos, mostrar, lido: salvo !== null };
}
