import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { Carregando } from "@/components/carregando";
import { TelaWizard } from "@/components/wizard/tela-wizard";
import { dataLocal } from "@/lib/financas";
import { montarWizard } from "@/lib/wizard";
import { lerOrcamentos } from "@/server/orcamentos";
import { DONO } from "@/lib/perfis";
import { escolherMes, lerPeriodo } from "@/server/periodo";

export const metadata: Metadata = { title: "Wizard | Planejamento Linear" };

export default function Pagina({ searchParams }: PageProps<"/wizard">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Wizard searchParams={searchParams} />
    </Suspense>
  );
}

async function Wizard({ searchParams }: Pick<PageProps<"/wizard">, "searchParams">) {
  const { mes: pedido } = await searchParams;
  await io();
  const hoje = dataLocal();
  const { meses, mes } = escolherMes(pedido, hoje);
  const { resumos } = lerOrcamentos(mes, hoje);
  return <TelaWizard meses={meses} visao={montarWizard(lerPeriodo(mes, hoje), DONO, hoje, resumos)} />;
}
