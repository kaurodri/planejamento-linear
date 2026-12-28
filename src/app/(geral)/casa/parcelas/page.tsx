import type { Metadata } from "next";

import { TelaParcelas } from "@/components/parcelas/tela-parcelas";

export const metadata: Metadata = { title: "Parcelas da casa | Planejamento Linear" };

export default function Pagina() {
  return <TelaParcelas perfil="casa" />;
}
