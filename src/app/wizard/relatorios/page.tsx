import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { Carregando } from "@/components/carregando";
import { TelaRelatorios } from "@/components/wizard/relatorios/tela";
import { dataLocal } from "@/lib/financas";
import { lerConsulta } from "@/lib/relatorios";
import { gerarRelatorio, lerOpcoes } from "@/server/relatorios";

export const metadata: Metadata = { title: "Relatórios do Wizard | Planejamento Linear" };

export default function Pagina({ searchParams }: PageProps<"/wizard/relatorios">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Relatorios searchParams={searchParams} />
    </Suspense>
  );
}

async function Relatorios({ searchParams }: Pick<PageProps<"/wizard/relatorios">, "searchParams">) {
  const consulta = lerConsulta(await searchParams);
  await io();
  const hoje = dataLocal();
  return (
    <TelaRelatorios
      consulta={consulta}
      relatorio={gerarRelatorio(consulta, hoje).relatorio}
      opcoes={lerOpcoes()}
      hoje={hoje}
    />
  );
}
