import { useState, useTransition } from "react";

/** Executa uma ação do servidor que devolve a mensagem de erro, ou nulo se deu certo. */
export function useAcao() {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  function executar(acao: () => Promise<string | null>, aoConcluir?: () => void) {
    setErro(null);
    iniciar(async () => {
      let resposta: string | null;
      try {
        resposta = await acao();
      } catch {
        resposta = "Não foi possível salvar. Nada foi alterado.";
      }
      // Depois de um await, o React só trata como transição o que é iniciado de novo.
      iniciar(() => {
        setErro(resposta);
        if (resposta === null) aoConcluir?.();
      });
    });
  }
  return { executar, pendente, erro, setErro };
}
