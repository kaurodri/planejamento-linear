import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { Carregando } from "@/components/carregando";
import { TelaExtrato } from "@/components/wizard/contas/extrato";
import { dataLocal } from "@/lib/financas";
import { lerExtrato } from "@/server/extrato";
import { escolherMes } from "@/server/periodo";

export const metadata: Metadata = { title: "Extrato | Planejamento Linear" };

export default function Pagina({ searchParams }: PageProps<"/wizard/contas/extrato">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Extrato searchParams={searchParams} />
    </Suspense>
  );
}

async function Extrato({ searchParams }: Pick<PageProps<"/wizard/contas/extrato">, "searchParams">) {
  const { conta, mes: pedido } = await searchParams;
  await io();
  const hoje = dataLocal();
  const { meses, mes } = escolherMes(pedido, hoje);
  return <TelaExtrato meses={meses} visao={lerExtrato(conta, mes, hoje)} />;
}
