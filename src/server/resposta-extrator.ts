import { ErroDoExtrator, lerEstado } from "./extrator";

/**
 * Executa um pedido e devolve a resposta dele ou, se não houver, o estado novo. Só aceita pedidos da própria página: sem isso,
 * qualquer site aberto no navegador poderia mandar ou apagar arquivos aqui.
 */
export async function responder(request: Request, executar: () => Promise<unknown>) {
  const origem = request.headers.get("origin");
  if (!origem || URL.parse(origem)?.host !== request.headers.get("host"))
    return Response.json({ erro: "Pedido recusado" }, { status: 403 });
  try {
    const resposta = await executar();
    return Response.json(resposta ?? (await lerEstado()));
  } catch (erro) {
    if (!(erro instanceof ErroDoExtrator)) throw erro;
    return Response.json({ erro: erro.message }, { status: 400 });
  }
}
