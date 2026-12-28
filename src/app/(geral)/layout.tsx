import { io } from "next/cache";
import { Suspense } from "react";

import { Carregando } from "@/components/carregando";
import { DadosProvider } from "@/components/dados-provider";
import { dataLocal } from "@/lib/financas";
import { lerDados } from "@/server/banco";
import { lerLancamentosDoWizard } from "@/server/transacoes";

/** Telas que editam os dados e precisam de todos eles. O Wizard fica fora: ele lê um mês por vez. */
export default function LayoutGeral({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Carregando />}>
      <ComDados>{children}</ComDados>
    </Suspense>
  );
}

/** Lê o banco a cada acesso; nada dele entra no HTML gerado no build. */
async function ComDados({ children }: { children: React.ReactNode }) {
  await io();
  return (
    <DadosProvider dados={lerDados()} doWizard={lerLancamentosDoWizard()} hoje={dataLocal()}>
      {children}
    </DadosProvider>
  );
}
