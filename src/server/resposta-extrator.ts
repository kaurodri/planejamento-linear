import { ErroDoExtrator, lerEstado } from "./extrator";

/**
 * Executa uma mudança e devolve o estado novo. Só aceita pedidos da própria página: sem isso,
 * qualquer site aberto no navegador poderia mandar ou apagar arquivos aqui.
 */
export async function responder(request: Request, mudar: () => Promise<void>) {
  const origem = request.headers.get("origin");
  if (!origem || URL.parse(origem)?.host !== request.headers.get("host"))
    return Response.json({ erro: "Pedido recusado" }, { status: 403 });
  try {
    await mudar();
  } catch (erro) {
    if (!(erro instanceof ErroDoExtrator)) throw erro;
    return Response.json({ erro: erro.message }, { status: 400 });
  }
  return Response.json(await lerEstado());
}
