import { useState } from "react";

/** Baixa um arquivo de uma rota do servidor. Se ela recusar, mostra o erro que veio na resposta. */
export function useBaixar() {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function baixar(endereco: string, nome: string) {
    setGerando(true);
    setErro(null);
    try {
      const resposta = await fetch(endereco);
      if (!resposta.ok) {
        setErro(((await resposta.json()) as { erro: string }).erro);
        return;
      }
      const url = URL.createObjectURL(await resposta.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = nome.replace(/[\\/:*?"<>|]/g, "-");
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setErro("Não foi possível gerar o arquivo.");
    } finally {
      setGerando(false);
    }
  }
  return { baixar, gerando, erro };
}
