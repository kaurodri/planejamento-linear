import type { NextRequest } from "next/server";
import { io } from "next/cache";

import { buscarNomes, lerNomes, mudarNomes } from "@/server/extrator";
import { responder } from "@/server/resposta-extrator";

export async function GET() {
  await io();
  return Response.json(await lerNomes());
}

/** Prévia ou gravação de uma mudança (PedidoNomes, em JSON). */
export function POST(request: NextRequest) {
  return responder(request, async () => mudarNomes(await request.json()));
}

/** Começa a busca por nomes parecidos e devolve o estado do extrator. */
export function PUT(request: NextRequest) {
  return responder(request, async () => buscarNomes());
}
