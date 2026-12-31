import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { MesDoHistorico } from "@/lib/casa";
import { formatarCentavos, formatarData } from "@/lib/financas";

const COLUNAS = ["Despesas fixas", "Cartão"];

/** Os gastos de cada mês, do atual ao mais antigo. */
export function HistoricoCasa({ meses }: { meses: MesDoHistorico[] }) {
  return (
    <Card className="gap-2 pb-0">
      <CardHeader>
        <CardTitle>Histórico</CardTitle>
        <p className="text-sm text-muted-foreground">
          Os valores são recalculados: mudar um gasto antigo muda também o mês dele aqui.
        </p>
      </CardHeader>
      <CardContent className="px-0">
        <Table rotulo="Histórico" className="tabular-nums">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-8 pl-4 text-foreground/70">Mês</TableHead>
              {COLUNAS.map((nome) => (
                <TableHead key={nome} className="h-8 text-right text-foreground/70 last:pr-6.5">
                  {nome}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {meses.map((m) => (
              <TableRow key={m.mes}>
                <TableHead scope="row" className="pl-4 font-normal">
                  {formatarData(`${m.mes}-01`, { month: "short", year: "numeric" })}
                </TableHead>
                <TableCell className="text-right">{formatarCentavos(m.despesasFixas)}</TableCell>
                <TableCell className="pr-6.5 text-right">{formatarCentavos(m.cartao)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
