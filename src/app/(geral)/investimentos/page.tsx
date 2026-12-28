import type { Metadata } from "next";

import { TelaInvestimentos } from "@/components/investimentos/tela-investimentos";

export const metadata: Metadata = { title: "Investimentos | Planejamento Linear" };

export default function Pagina() {
  return <TelaInvestimentos />;
}
