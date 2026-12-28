import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { Carregando } from "@/components/carregando";
import { TelaCalendario } from "@/components/wizard/calendario/tela";
import { dataLocal } from "@/lib/financas";
import { lerCalendario } from "@/server/calendario";
import { escolherMes } from "@/server/periodo";

export const metadata: Metadata = { title: "Calendário do Wizard | Planejamento Linear" };

export default function Pagina({ searchParams }: PageProps<"/wizard/calendario">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Calendario searchParams={searchParams} />
    </Suspense>
  );
}

async function Calendario({ searchParams }: Pick<PageProps<"/wizard/calendario">, "searchParams">) {
  const { mes: pedido, dia } = await searchParams;
  await io();
  const hoje = dataLocal();
  const { meses, mes } = escolherMes(pedido, hoje);
  const visao = lerCalendario(mes, hoje);
  // O dia vem do endereço: só vale se for deste mês.
  const inicial = [dia, hoje].find((d) => visao.dias.some((x) => x.data === d)) as string | undefined;
  return (
    <TelaCalendario key={`${mes}:${dia}`} meses={meses} visao={visao} diaInicial={inicial ?? `${mes}-01`} />
  );
}
