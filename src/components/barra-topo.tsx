"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileTextIcon } from "lucide-react";

import { EXTRATOR, PERFIS, TELAS_EXTRATOR } from "@/lib/perfis";
import { cn } from "@/lib/utils";

const foco = "rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function BarraTopo() {
  const endereco = usePathname();
  // O extrato fica dentro de Contas.
  const pathname = endereco.startsWith("/wizard/contas/") ? "/wizard/contas" : endereco;
  // O extrator é de todos os perfis: nele, nenhum fica marcado.
  const noExtrator = pathname.startsWith(EXTRATOR.href);
  const perfil = noExtrator
    ? null
    : (PERFIS.find((p) => p.telas.some((t) => t.href === pathname)) ?? PERFIS[0]);
  const telas = perfil?.telas ?? TELAS_EXTRATOR;
  const tela = telas.find((t) => t.href === pathname) ?? telas[0];

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-2 text-sm lg:px-6">
      <nav aria-label="Telas" className="flex flex-wrap gap-x-4 gap-y-2 font-medium">
        {telas.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            aria-current={t === tela ? "page" : undefined}
            className={cn(
              foco,
              t !== tela && "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.nome}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-2">
        <Link
          href={EXTRATOR.href}
          aria-current={noExtrator ? "page" : undefined}
          className={cn(
            foco,
            "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium",
            noExtrator ? "bg-muted" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <FileTextIcon aria-hidden className="size-4" />
          {EXTRATOR.nome}
        </Link>
        <nav aria-label="Perfil" className="flex items-center gap-2">
          <span className="hidden text-muted-foreground sm:inline">Perfil</span>
          <div className="flex rounded-lg bg-muted p-0.75">
            {PERFIS.map((p) => (
              // Mantém a tela atual ao trocar de perfil, se o outro perfil também a tiver.
              <Link
                key={p.id}
                href={(p.telas.find((t) => t.id === tela.id) ?? p.telas[0]).href}
                aria-current={p === perfil ? "true" : undefined}
                className={cn(
                  foco,
                  "px-3 py-1 font-medium",
                  p === perfil
                    ? "bg-background shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {p.nome}
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </header>
  );
}
