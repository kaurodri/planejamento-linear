import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { BarraTopo } from "@/components/barra-topo";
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
        <main className="flex flex-1 flex-col">{children}</main>
      </body>
    </html>
  );
}
