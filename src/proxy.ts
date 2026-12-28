import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { ehDesteComputador } from "@/lib/host";

/**
 * O app não tem login. Um site malicioso pode apontar o próprio domínio para este computador e, sem
 * esta conferência, ler as telas pelo navegador do usuário (DNS rebinding).
 */
export function proxy(request: NextRequest) {
  return ehDesteComputador(request.headers.get("host"))
    ? NextResponse.next()
    : new Response("Endereço recusado. Abra o app em http://localhost.", { status: 403 });
}
