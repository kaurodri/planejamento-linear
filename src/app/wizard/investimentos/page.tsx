import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { Carregando } from "@/components/carregando";
import { TelaInvestimentosDoWizard } from "@/components/wizard/investimentos/tela";
import { dataLocal } from "@/lib/financas";
import { lerInvestimentos } from "@/server/investimentos";

export const metadata: Metadata = { title: "Investimentos do Wizard | Planejamento Linear" };

export default function Pagina() {
  return (
    <Suspense fallback={<Carregando />}>
      <Investimentos />
    </Suspense>
  );
}

async function Investimentos() {
  await io();
  return <TelaInvestimentosDoWizard visao={lerInvestimentos(dataLocal())} />;
}
