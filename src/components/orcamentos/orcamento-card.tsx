import { PencilIcon, RepeatIcon, Trash2Icon } from "lucide-react";

import { useDados } from "@/components/dados-provider";
import { Figuras } from "@/components/figuras";
import { ListaGastos } from "@/components/lista-gastos";
import { Medidor } from "@/components/medidor";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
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
import { emCentavos, formatarCentavos, formatarData } from "@/lib/financas";
import { calcularSemanas, fimDoCiclo, type Orcamento } from "@/lib/orcamentos";
import { planoDoMes, somarValores, sugerirPilar, type Gasto } from "@/lib/pilares";
import { cn } from "@/lib/utils";

const diaMes = (data: string) => formatarData(data, { day: "2-digit", month: "2-digit" });

export function OrcamentoCard({
  orcamento: o,
  gastos: doOrcamento,
  hoje,
  onEditar,
  onExcluir,
  onRepetir,
}: {
  orcamento: Orcamento;
  gastos: Gasto[];
  hoje: string;
  onEditar: () => void;
  onExcluir: () => void;
  onRepetir: () => void;
}) {
  const { gastos, planos } = useDados();
  const pilaresDe = (mes: string) => planoDoMes(planos.itens, mes).pilares;
  const fim = fimDoCiclo(o.inicio);
  const limite = emCentavos(o.limite);
  const gasto = somarValores(doOrcamento);
  const restou = limite - gasto;

  return (
    <Card className="pb-0">
      <CardHeader>
        <CardTitle>{o.nome}</CardTitle>
        <CardDescription>
          {formatarData(o.inicio, { day: "numeric", month: "short" })} a{" "}
          {formatarData(fim, { day: "numeric", month: "short", year: "numeric" })}
        </CardDescription>
        <CardAction>
          <Button variant="ghost" size="icon-sm" aria-label={`Repetir ${o.nome} no próximo ciclo`} title="Repetir no próximo ciclo" onClick={onRepetir}>
            <RepeatIcon />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Editar orçamento ${o.nome}`} onClick={onEditar}>
            <PencilIcon />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Excluir orçamento ${o.nome}`} onClick={onExcluir}>
            <Trash2Icon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-0">
        <div className="flex flex-col gap-3 px-4">
          <Medidor rotulo={`Usado de ${o.nome}`} valor={gasto} limite={limite} />
          <Figuras
            itens={[
              { rotulo: "Limite", valor: formatarCentavos(limite) },
              { rotulo: "Gasto", valor: formatarCentavos(gasto) },
              {
                rotulo: restou < 0 ? "Passou" : "Restou",
                valor: formatarCentavos(Math.abs(restou)),
                negativo: restou < 0,
              },
            ]}
          />
        </div>
        {o.semanal && (
          <Table className="tabular-nums">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Semana</TableHead>
                <TableHead className="px-1 text-right sm:px-2">Disponível</TableHead>
                <TableHead className="px-1 text-right sm:px-2">Gasto</TableHead>
                <TableHead className="pr-4 text-right">Restou</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {calcularSemanas(o, doOrcamento).map((s, i) => {
                const atual = hoje >= s.de && hoje <= s.ate;
                return (
                  <TableRow key={s.de} aria-current={atual ? "date" : undefined} className={cn(atual && "bg-muted")}>
                    <TableCell className="pl-4">
                      {i + 1}
                      <span className="ml-2 text-xs text-muted-foreground max-sm:block max-sm:ml-0">
                        {diaMes(s.de)} a {diaMes(s.ate)}
                      </span>
                    </TableCell>
                    <TableCell className="px-1 text-right sm:px-2">{formatarCentavos(s.disponivel)}</TableCell>
                    <TableCell className="px-1 text-right sm:px-2">{formatarCentavos(s.gasto)}</TableCell>
                    <TableCell className={cn("pr-4 text-right font-medium", s.restou < 0 && "text-destructive")}>
                      {formatarCentavos(s.restou)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        <ListaGastos
          itens={doOrcamento}
          dataInicial={hoje >= o.inicio && hoje <= fim ? hoje : o.inicio}
          min={o.inicio}
          max={fim}
          vinculo={{
            rotulo: "Pilar",
            opcoes: (data) =>
              pilaresDe(data.slice(0, 7)).map((p) => ({ value: p.id, label: p.nome })),
            atual: (id) => doOrcamento.find((g) => g.id === id)?.pilarId ?? null,
            nome: (id) => {
              const g = doOrcamento.find((x) => x.id === id);
              return g && pilaresDe(g.mes).find((p) => p.id === g.pilarId)?.nome;
            },
            sugerir: (descricao, data) =>
              sugerirPilar(descricao, gastos.itens, planoDoMes(planos.itens, data.slice(0, 7))),
          }}
          onSalvar={(id, { vinculo, ...valores }) =>
            gastos.salvar({
              id: id ?? crypto.randomUUID(),
              // O pilar conta no mês da compra.
              mes: valores.data.slice(0, 7),
              pilarId: vinculo,
              orcamentoId: o.id,
              subId: doOrcamento.find((g) => g.id === id)?.subId,
              ...valores,
            })
          }
          onExcluir={gastos.excluir}
        />
      </CardContent>
    </Card>
  );
}
