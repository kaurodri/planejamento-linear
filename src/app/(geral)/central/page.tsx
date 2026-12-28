import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { TelaCentral } from "@/components/central/tela-central";
import { Carregando } from "@/components/carregando";
import { montarCentral } from "@/lib/central";
import { dataLocal } from "@/lib/financas";
import { lerDados } from "@/server/banco";
import { lerLancamentosDoWizard } from "@/server/transacoes";

export const metadata: Metadata = { title: "Central | Planejamento Linear" };

export default function Pagina() {
  return (
    <Suspense fallback={<Carregando />}>
      <Central />
    </Suspense>
  );
}

async function Central() {
  await io();
  return <TelaCentral meses={montarCentral(lerDados(), "Kauan", dataLocal(), lerLancamentosDoWizard())} />;
}
