import type { Metadata } from "next";

import { TelaRecorrentes } from "@/components/recorrentes/tela-recorrentes";

export const metadata: Metadata = { title: "Recorrentes | Planejamento Linear" };

export default function Pagina() {
  return <TelaRecorrentes perfilId="kauan" />;
}
