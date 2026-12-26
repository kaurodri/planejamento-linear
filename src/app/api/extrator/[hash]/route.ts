import type { NextRequest } from "next/server";

import { excluir, lerCsv, reprocessar } from "@/server/extrator";
import { responder } from "@/server/resposta-extrator";

type Contexto = RouteContext<"/api/extrator/[hash]">;

/** Baixa o CSV de um PDF ou de uma importação, ou o relatório "revisao". */
export async function GET(_: NextRequest, { params }: Contexto) {
  const csv = await lerCsv((await params).hash);
  if (!csv) return new Response("CSV não encontrado", { status: 404 });
  return new Response(new Uint8Array(csv.conteudo), {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(csv.nome)}`,
      "Cache-Control": "no-store",
    },
  });
}

/** Lê o documento de novo. */
export function POST(request: NextRequest, { params }: Contexto) {
  return responder(request, async () => reprocessar((await params).hash));
}

export function DELETE(request: NextRequest, { params }: Contexto) {
  return responder(request, async () => excluir((await params).hash));
}
