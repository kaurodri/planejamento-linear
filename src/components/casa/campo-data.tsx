import { Input } from "@/components/ui/input";

/** Campo de data que confirma ao sair. Data incompleta volta ao valor anterior. */
export function CampoData({
  rotulo,
  data,
  onDataChange,
}: {
  rotulo: string;
  data: string | null;
  onDataChange: (data: string | null) => void;
}) {
  return (
    <Input
      key={data}
      type="date"
      aria-label={rotulo}
      min="2020-01-01"
      max="2099-12-31"
      defaultValue={data ?? ""}
      // No celular, tocar no campo já abre o calendário; sem o ícone, a data cabe inteira.
      className="h-7 px-1.5 text-sm tabular-nums max-sm:px-1 max-sm:tracking-tighter max-sm:[&::-webkit-calendar-picker-indicator]:hidden"
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        if (!e.target.validity.valid) {
          e.target.value = data ?? "";
          return;
        }
        const nova = e.target.value || null;
        if (nova !== data) onDataChange(nova);
      }}
    />
  );
}
