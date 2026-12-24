import type { NextRequest } from "next/server";

import { atenderCsv, ErroDoExtrator } from "@/server/extrator";
import { responder } from "@/server/resposta-extrator";

/** Prévia ou importação de um CSV: campos "arquivo" e "pedido" (PedidoCsv, em JSON). */
export function POST(request: NextRequest) {
  return responder(request, async () => {
    const campos = await request.formData();
    const arquivo = campos.get("arquivo");
    const pedido = campos.get("pedido");
    if (!(arquivo instanceof File) || typeof pedido !== "string")
      throw new ErroDoExtrator("Pedido incompleto");
    return atenderCsv(arquivo, JSON.parse(pedido));
  });
}
