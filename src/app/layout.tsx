import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { io } from "next/cache";
import { Suspense } from "react";
import { BarraTopo } from "@/components/barra-topo";
import { Carregando } from "@/components/carregando";
import { DadosProvider } from "@/components/dados-provider";
import { dataLocal } from "@/lib/financas";
import { lerDados } from "@/server/banco";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Planejamento Linear",
  description: "Organização e planejamento financeiro pessoal",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <BarraTopo />
        <Suspense fallback={<Carregando />}>
          <ComDados>{children}</ComDados>
        </Suspense>
      </body>
    </html>
  );
}

/** Lê o banco a cada acesso; nada dele entra no HTML gerado no build. */
async function ComDados({ children }: { children: React.ReactNode }) {
  await io();
  return (
    <DadosProvider dados={lerDados()} hoje={dataLocal()}>
      {children}
    </DadosProvider>
  );
}
