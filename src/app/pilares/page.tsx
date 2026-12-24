import type { Metadata } from "next";

import { TelaPilares } from "@/components/pilares/tela-pilares";

export const metadata: Metadata = { title: "Pilares | Planejamento Linear" };

export default function Pagina() {
  return <TelaPilares />;
}
