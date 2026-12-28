"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";

import { NavegadorMes } from "@/components/navegador-mes";

/** O mês fica no endereço: é ele que diz ao servidor o que ler. */
export function NavegadorDoWizard({
  meses,
  mes,
  conta,
}: {
  meses: string[];
  mes: string;
  /** No extrato, a conta também fica no endereço. */
  conta?: string;
}) {
  const router = useRouter();
  const tela = usePathname();
  const [carregando, iniciar] = useTransition();
  return (
    <div aria-busy={carregando} className={carregando ? "opacity-60" : undefined}>
      <NavegadorMes
        meses={meses}
        mes={mes}
        onMesChange={(novo) => iniciar(() => router.push(`${tela}?${conta ? `conta=${conta}&` : ""}mes=${novo}`))}
      />
    </div>
  );
}
