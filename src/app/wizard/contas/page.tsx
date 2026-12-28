import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { Carregando } from "@/components/carregando";
import { TelaContas } from "@/components/wizard/contas/tela";
import { dataLocal } from "@/lib/financas";
import { lerContas } from "@/server/contas";
import { escolherMes } from "@/server/periodo";

export const metadata: Metadata = { title: "Contas do Wizard | Planejamento Linear" };

export default function Pagina({ searchParams }: PageProps<"/wizard/contas">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Contas searchParams={searchParams} />
    </Suspense>
  );
}

async function Contas({ searchParams }: Pick<PageProps<"/wizard/contas">, "searchParams">) {
  const { mes: pedido } = await searchParams;
  await io();
  const hoje = dataLocal();
  const { meses, mes } = escolherMes(pedido, hoje);
  return <TelaContas meses={meses} visao={lerContas(mes, hoje)} />;
}
