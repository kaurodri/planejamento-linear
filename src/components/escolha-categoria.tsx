"use client";

import { useDados } from "@/components/dados-provider";
import { EscolhaLeve } from "@/components/extrator/escolha";
import { nomeDoPilar, planoDoMes } from "@/lib/pilares";

/** Pilar de um gasto, entre os do plano do mês. Com `subId`, oferece também as subgavetas. */
export function EscolhaCategoria({
  rotulo,
  mes,
  valor,
  subId,
  onEscolher,
  varias = false,
  desativado,
  obrigatoria = false,
  className,
}: {
  rotulo: string;
  mes: string;
  valor: string | null;
  subId?: string | null;
  onEscolher: (pilarId: string | null, subId?: string) => void;
  /** Os itens que esta escolha muda têm categorias diferentes. */
  varias?: boolean;
  desativado?: boolean;
  /** Sem a opção de ficar sem categoria. */
  obrigatoria?: boolean;
  className?: string;
}) {
  const planos = useDados().planos.itens;
  const { pilares } = planoDoMes(planos, mes);
  const opcoes = [
    ...(varias ? [{ value: "varias", label: "Várias" }] : []),
    ...(obrigatoria ? [] : [{ value: "", label: "Sem categoria" }]),
    ...pilares.flatMap((p) => [
      { value: p.id, label: p.nome },
      ...(subId === undefined ? [] : (p.subs ?? [])).map((s) => ({
        value: `${p.id}/${s.id}`,
        label: `${p.nome} › ${s.nome}`,
      })),
    ]),
  ];
  // Uma subgaveta excluída do plano deixa o item só no pilar.
  const comSub = `${valor}/${subId}`;
  const atual = opcoes.some((o) => o.value === comSub) ? comSub : (valor ?? "");
  if (valor && !varias && !pilares.some((p) => p.id === valor)) {
    opcoes.push({ value: valor, label: `${nomeDoPilar(planos, valor)} (fora do plano)` });
  }

  return (
    <EscolhaLeve
      rotulo={rotulo}
      opcoes={opcoes}
      valor={varias ? "varias" : atual}
      onEscolher={(v) => {
        if (v === "varias") return;
        const [pilarId, sub] = v.split("/");
        onEscolher(pilarId || null, sub);
      }}
      desativado={desativado}
      className={className}
    />
  );
}
