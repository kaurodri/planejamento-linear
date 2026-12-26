import { corDoSaldo } from "@/components/cor-do-saldo";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatarCentavos, formatarData, type Mes } from "@/lib/financas";
import { cn } from "@/lib/utils";

const valorOuVazio = (centavos: number) =>
  centavos === 0 ? "" : formatarCentavos(centavos);

export function MesCard({
  mes,
  hoje,
  onAbrirDia,
}: {
  mes: Mes;
  hoje: string;
  onAbrirDia: (data: string) => void;
}) {
  const resumo = [
    ["Saldo anterior", mes.saldoAnterior],
    ["Entradas", mes.totais.entrada],
    ["Saídas", mes.totais.saida],
    ["Diário", mes.totais.diario],
  ] as const;

  return (
    <Card className="w-[calc(100vw-2rem)] max-w-md shrink-0 snap-start gap-2 pb-0 sm:w-96 2xl:w-auto 2xl:max-w-none 2xl:min-w-96 2xl:flex-1">
      <CardHeader>
        <CardTitle className="first-letter:uppercase">{mes.nome}</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        <Table className="table-fixed tabular-nums">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-8 w-10 text-center sm:w-12">Dia</TableHead>
              <TableHead className="h-8 px-1 text-right sm:px-2">Entrada</TableHead>
              <TableHead className="h-8 px-1 text-right sm:px-2">Saída</TableHead>
              <TableHead className="h-8 px-1 text-right sm:px-2">Diário</TableHead>
              <TableHead className="h-8 w-22 pr-4 text-right sm:w-28">Saldo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {mes.dias.map((d) => (
              <TableRow
                key={d.data}
                className="cursor-pointer"
                onClick={() => onAbrirDia(d.data)}
              >
                <TableCell className="p-0 text-center">
                  {/* O clique sobe para a linha; o botão dá acesso pelo teclado. */}
                  <button
                    type="button"
                    aria-label={`Abrir ${formatarData(d.data, { day: "numeric", month: "long" })}`}
                    aria-current={d.data === hoje ? "date" : undefined}
                    className={cn(
                      "size-6 cursor-pointer rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      d.data === hoje
                        ? "bg-primary font-medium text-primary-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {d.dia}
                  </button>
                </TableCell>
                <TableCell className="px-1 py-1 text-right sm:px-2">{valorOuVazio(d.entrada)}</TableCell>
                <TableCell className="px-1 py-1 text-right sm:px-2">{valorOuVazio(d.saida)}</TableCell>
                <TableCell className="px-1 py-1 text-right sm:px-2">{valorOuVazio(d.diario)}</TableCell>
                <TableCell className={cn("py-1 pr-4 pl-1 text-right font-medium", corDoSaldo(d.saldo))}>
                  {formatarCentavos(d.saldo)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
      <CardFooter className="p-4">
        <dl className="grid w-full grid-cols-[1fr_auto] gap-y-1 tabular-nums">
          {resumo.map(([rotulo, valor]) => (
            <div key={rotulo} className="col-span-2 grid grid-cols-subgrid">
              <dt className="text-muted-foreground">{rotulo}</dt>
              <dd className="text-right">{formatarCentavos(valor)}</dd>
            </div>
          ))}
          <div className="col-span-2 mt-1 grid grid-cols-subgrid items-center font-medium">
            <dt>Restou</dt>
            <dd className={cn("-mr-2 rounded-md px-2 py-0.5 text-right", corDoSaldo(mes.restou))}>
              {formatarCentavos(mes.restou)}
            </dd>
          </div>
        </dl>
      </CardFooter>
    </Card>
  );
}
