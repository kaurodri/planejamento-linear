import type { Metadata } from "next";

import { TelaFaturas } from "@/components/faturas/tela-faturas";

export const metadata: Metadata = { title: "Faturas da casa | Planejamento Linear" };

export default function Pagina() {
  return <TelaFaturas />;
}
