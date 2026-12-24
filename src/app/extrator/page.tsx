import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { Carregando } from "@/components/carregando";
import { TelaExtrator } from "@/components/extrator/tela-extrator";
import { lerEstado } from "@/server/extrator";

export const metadata: Metadata = { title: "Extrator | Planejamento Linear" };

export default function Pagina() {
  return (
    <Suspense fallback={<Carregando />}>
      <Extrator />
    </Suspense>
  );
}

async function Extrator() {
  await io();
  return <TelaExtrator inicial={await lerEstado()} />;
}
