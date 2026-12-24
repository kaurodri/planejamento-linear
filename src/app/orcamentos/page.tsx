import type { Metadata } from "next";

import { TelaOrcamentos } from "@/components/orcamentos/tela-orcamentos";

export const metadata: Metadata = { title: "Orçamentos | Planejamento Linear" };

export default function Pagina() {
  return <TelaOrcamentos />;
}
