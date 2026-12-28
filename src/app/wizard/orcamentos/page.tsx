import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { Carregando } from "@/components/carregando";
import { TelaOrcamentosDoWizard } from "@/components/wizard/orcamentos/tela";
import { dataLocal } from "@/lib/financas";
import { lerOrcamentos } from "@/server/orcamentos";
import { escolherMes } from "@/server/periodo";

export const metadata: Metadata = { title: "Orçamentos do Wizard | Planejamento Linear" };

export default function Pagina({ searchParams }: PageProps<"/wizard/orcamentos">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Orcamentos searchParams={searchParams} />
    </Suspense>
  );
}

async function Orcamentos({ searchParams }: Pick<PageProps<"/wizard/orcamentos">, "searchParams">) {
  const { mes: pedido } = await searchParams;
  await io();
  const hoje = dataLocal();
  const { meses, mes } = escolherMes(pedido, hoje);
  return <TelaOrcamentosDoWizard meses={meses} visao={lerOrcamentos(mes, hoje)} />;
}
