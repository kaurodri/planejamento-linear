import type { NextRequest } from "next/server";
import { io } from "next/cache";

import { iniciar, lerEstado, receber } from "@/server/extrator";
import { responder } from "@/server/resposta-extrator";

export async function GET() {
  await io();
  return Response.json(await lerEstado());
}

/** Recebe PDFs (campo "arquivos") e lê tudo o que for novo na pasta de entrada. */
export function POST(request: NextRequest) {
  return responder(request, async () => {
    const enviados = (await request.formData()).getAll("arquivos");
    await receber(enviados.filter((a) => a instanceof File));
    iniciar();
  });
}
