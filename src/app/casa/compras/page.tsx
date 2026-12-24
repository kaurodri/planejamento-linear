import type { Metadata } from "next";

import { TelaCompras } from "@/components/compras/tela-compras";

export const metadata: Metadata = { title: "Compras da casa | Planejamento Linear" };

export default function Pagina() {
  return <TelaCompras />;
}
