"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { PERFIS } from "@/lib/perfis";
import { cn } from "@/lib/utils";

const foco = "rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function BarraTopo() {
  const pathname = usePathname();
  const perfil =
    PERFIS.find((p) => p.telas.some((t) => t.href === pathname)) ?? PERFIS[0];
  const tela = perfil.telas.find((t) => t.href === pathname) ?? perfil.telas[0];

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-2 text-sm lg:px-6">
      <nav aria-label="Telas" className="flex flex-wrap gap-x-4 gap-y-2 font-medium">
        {perfil.telas.map((t) => (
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
      <nav aria-label="Perfil" className="ml-auto flex items-center gap-2">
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
  );
}
