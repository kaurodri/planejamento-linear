import { Medidor } from "@/components/medidor";
import { formatarCentavos } from "@/lib/financas";

/** Quanto de um limite foi usado, em números e em barra. */
export function Limite({
  nome,
  gasto,
  limite,
  meta = false,
}: {
  nome: string;
  gasto: number;
  limite: number;
  /** Em uma meta de poupança, passar do valor é bom: a barra não fica vermelha. */
  meta?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="flex justify-between gap-4 tabular-nums">
        <span>{nome}</span>
        <span className="text-muted-foreground">
          {formatarCentavos(gasto)} de {formatarCentavos(limite)}
        </span>
      </p>
      <Medidor
        rotulo={`${meta ? "Salvo" : "Usado"} em ${nome}`}
        valor={meta ? Math.min(gasto, limite) : gasto}
        limite={limite}
      />
    </div>
  );
}
