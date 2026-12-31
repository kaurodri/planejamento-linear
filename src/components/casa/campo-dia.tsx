import { Input } from "@/components/ui/input";

/** Campo de dia do mês que confirma ao sair ou no Enter. Vazio tira o dia; texto inválido volta ao valor anterior. */
export function CampoDia({
  rotulo,
  dia,
  onDiaChange,
}: {
  rotulo: string;
  dia: number | null;
  onDiaChange: (dia: number | null) => void;
}) {
  return (
    <Input
      key={dia}
      aria-label={rotulo}
      inputMode="numeric"
      autoComplete="off"
      maxLength={2}
      placeholder="–"
      defaultValue={dia ?? ""}
      className="mx-auto block h-7 w-12 px-1 text-center tabular-nums"
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const texto = e.target.value.trim();
        const lido = /^\d+$/.test(texto) ? Number(texto) : null;
        const valido = texto === "" || (lido !== null && lido >= 1 && lido <= 31);
        const novo = valido ? lido : dia;
        e.target.value = String(novo ?? "");
        if (novo !== dia) onDiaChange(novo);
      }}
    />
  );
}
