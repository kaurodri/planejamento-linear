import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { Carregando } from "@/components/carregando";
import { TelaNomes } from "@/components/extrator/tela-nomes";
import { ErroDoExtrator, lerEstado, lerNomes } from "@/server/extrator";

export const metadata: Metadata = { title: "Nomes | Planejamento Linear" };

export default function Pagina() {
  return (
    <Suspense fallback={<Carregando />}>
      <Nomes />
    </Suspense>
  );
}

async function Nomes() {
  await io();
  const [estado, lista] = await Promise.all([lerEstado(), ler()]);
  if (typeof lista === "string")
    return (
      <p role="alert" className="mx-auto w-full max-w-4xl px-4 py-6 text-sm lg:px-6">
        {lista}
      </p>
    );
  return <TelaNomes inicial={lista} andamentoInicial={estado.andamento} />;
}

async function ler() {
  try {
    return await lerNomes();
  } catch (erro) {
    if (erro instanceof ErroDoExtrator) return erro.message;
    throw erro;
  }
}
