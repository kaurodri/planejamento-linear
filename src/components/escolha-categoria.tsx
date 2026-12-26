"use client";

import { useDados } from "@/components/dados-provider";
import { EscolhaLeve } from "@/components/extrator/escolha";
import { planoDoMes } from "@/lib/pilares";

/** Pilar de um gasto, entre os do plano do mês. */
export function EscolhaCategoria({
  rotulo,
  mes,
  valor,
  onEscolher,
  varias = false,
  desativado,
  className,
}: {
  rotulo: string;
  mes: string;
  valor: string | null;
  onEscolher: (pilarId: string | null) => void;
  /** Os itens que esta escolha muda têm categorias diferentes. */
  varias?: boolean;
  desativado?: boolean;
  className?: string;
}) {
  const planos = useDados().planos.itens;
  const { pilares } = planoDoMes(planos, mes);
  const opcoes = [
    ...(varias ? [{ value: "varias", label: "Várias" }] : []),
    { value: "", label: "Sem categoria" },
    ...pilares.map((p) => ({ value: p.id, label: p.nome })),
  ];
  if (valor && !varias && !pilares.some((p) => p.id === valor)) {
    const nome = planos.flatMap((p) => p.pilares).find((p) => p.id === valor)?.nome;
    opcoes.push({ value: valor, label: `${nome ?? "Pilar excluído"} (fora do plano)` });
  }

  return (
    <EscolhaLeve
      rotulo={rotulo}
      opcoes={opcoes}
      valor={varias ? "varias" : (valor ?? "")}
      onEscolher={(v) => v !== "varias" && onEscolher(v || null)}
      desativado={desativado}
      className={className}
    />
  );
}
