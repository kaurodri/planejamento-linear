import type { Metadata } from "next";

import { PlanejamentoCasa } from "@/components/casa/planejamento-casa";

export const metadata: Metadata = { title: "Casa | Planejamento Linear" };

export default function Pagina() {
  return <PlanejamentoCasa />;
}
