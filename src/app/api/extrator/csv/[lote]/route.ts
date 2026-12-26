import type { NextRequest } from "next/server";

import { desfazerLote } from "@/server/extrator";
import { responder } from "@/server/resposta-extrator";

export function DELETE(request: NextRequest, { params }: RouteContext<"/api/extrator/csv/[lote]">) {
  return responder(request, async () => desfazerLote((await params).lote));
}
