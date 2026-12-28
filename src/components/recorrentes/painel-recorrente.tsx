"use client";

import { useState } from "react";

import { SelectMes } from "@/components/filtro-meses";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CampoConta } from "@/components/wizard/contas/pecas";
import { CONTA_PRINCIPAL } from "@/lib/contas";
import {
  emCentavos,
  formatarCentavos,
  lerValor,
  NOME_TIPO,
  type Tipo,
} from "@/lib/financas";
import { DONO, MORADORES, type DonoId } from "@/lib/perfis";
import { dividir, moverInicio, trocarContaHabitual, type Recorrente } from "@/lib/recorrentes";

type FormProps = {
  perfilId: DonoId;
  meses: string[];
  mesInicial: string;
  contas: { id: string; nome: string }[];
  /** Nulo para criar um novo. */
  recorrente: Recorrente | null;
  onSalvar: (recorrente: Recorrente) => void;
};

export function PainelRecorrente({
  aberto,
  onAbertoChange,
  ...form
}: FormProps & { aberto: boolean; onAbertoChange: (aberto: boolean) => void }) {
  return (
    <Sheet open={aberto} onOpenChange={onAbertoChange}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>
            {form.recorrente ? "Editar recorrente" : "Novo recorrente"}
          </SheetTitle>
          <SheetDescription>
            {form.perfilId === "casa"
              ? "Entra nas despesas fixas da casa em cada mês."
              : "Entra na sua linha do tempo em cada mês."}
          </SheetDescription>
        </SheetHeader>
        <FormRecorrente {...form} />
      </SheetContent>
    </Sheet>
  );
}

function FormRecorrente({ perfilId, meses, mesInicial, contas, recorrente, onSalvar }: FormProps) {
  const casa = perfilId === "casa";
  const [tipo, setTipo] = useState<Tipo>(recorrente?.tipo ?? "saida");
  const [descricao, setDescricao] = useState(recorrente?.descricao ?? "");
  const [valor, setValor] = useState(
    recorrente ? formatarCentavos(emCentavos(recorrente.valor)) : "",
  );
  const [dia, setDia] = useState(recorrente?.dia?.toString() ?? "");
  const [mesSeguinte, setMesSeguinte] = useState(recorrente?.mesSeguinte ?? false);
  const [inicio, setInicio] = useState(recorrente?.inicio ?? mesInicial);
  const [fim, setFim] = useState(recorrente?.fim ?? "");
  const [pessoas, setPessoas] = useState(recorrente?.pessoas ?? (casa ? MORADORES : [DONO]));
  // A última troca é a que se edita: ela pode ainda estar por vir.
  const ultima = recorrente?.contas?.at(-1);
  const contaAtual = ultima?.contaId ?? CONTA_PRINCIPAL;
  const desdeAtual = ultima && ultima.desde > mesInicial ? ultima.desde : mesInicial;
  const [contaId, setContaId] = useState(contaAtual);
  const [desde, setDesde] = useState(desdeAtual);
  const [tentou, setTentou] = useState(false);

  const numero = lerValor(valor);
  const erroValor = tentou && numero === null;
  const erroPessoas = tentou && pessoas.length === 0;

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setTentou(true);
    if (numero === null || pessoas.length === 0) return;
    const base: Recorrente = {
      ajustes: recorrente?.ajustes,
      contas: recorrente?.contas,
      id: recorrente?.id ?? crypto.randomUUID(),
      perfil: perfilId,
      descricao: descricao.trim(),
      tipo,
      valor: numero,
      dia: dia === "" ? null : Number(dia),
      mesSeguinte: mesSeguinte && dia !== "",
      inicio: recorrente?.inicio ?? inicio,
      fim: fim || null,
      pessoas,
    };
    const movido = moverInicio(base, inicio);
    const trocou = contaId !== contaAtual || (recorrente !== null && desde !== desdeAtual);
    const aPartirDe = recorrente === null || desde < inicio ? inicio : fim && desde > fim ? fim : desde;
    onSalvar(trocou ? trocarContaHabitual(movido, contaId, aPartirDe) : movido);
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-5 p-4">
      {!casa && (
        <ToggleGroup
          aria-label="Tipo"
          variant="outline"
          spacing={0}
          className="w-full"
          value={[tipo]}
          onValueChange={([novo]) => novo && setTipo(novo as Tipo)}
        >
          {(Object.keys(NOME_TIPO) as Tipo[]).map((t) => (
            <ToggleGroupItem key={t} value={t} className="flex-1">
              {NOME_TIPO[t]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="rec-descricao">Descrição</Label>
        <Input
          id="rec-descricao"
          required
          pattern=".*\S.*"
          autoComplete="off"
          placeholder={casa ? "Ex.: Streaming" : "Ex.: Salário"}
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rec-valor">Valor por mês (R$)</Label>
          <Input
            id="rec-valor"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={valor}
            aria-invalid={erroValor}
            aria-describedby={erroValor ? "rec-valor-erro" : undefined}
            onChange={(e) => setValor(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rec-dia">{casa ? "Dia (opcional)" : "Dia do mês"}</Label>
          <Input
            id="rec-dia"
            type="number"
            min={1}
            max={31}
            required={!casa}
            value={dia}
            onChange={(e) => setDia(e.target.value)}
          />
        </div>
        {erroValor && (
          <p id="rec-valor-erro" role="alert" className="col-span-2 text-destructive">
            Informe um valor maior que zero, como 1.234,56.
          </p>
        )}
        {casa && (
          <Label className="col-span-2 font-normal">
            <Checkbox
              checked={mesSeguinte}
              disabled={dia === ""}
              onCheckedChange={setMesSeguinte}
            />
            Vence no mês seguinte
          </Label>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="leading-none font-medium">Começa em</span>
          <SelectMes
            rotulo="Começa em"
            className="w-full"
            meses={meses}
            valor={inicio}
            onEscolher={(m) => {
              setInicio(m);
              if (fim && fim < m) setFim(m);
            }}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="leading-none font-medium">Termina em</span>
          <SelectMes
            rotulo="Termina em"
            className="w-full"
            meses={meses.filter((m) => m >= inicio)}
            vazio="Sem fim"
            valor={fim}
            onEscolher={setFim}
          />
        </div>
      </div>

      {casa && (
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2.5 font-medium">Quem paga</legend>
          {MORADORES.map((p) => {
            const paga = pessoas.includes(p);
            return (
              <Label key={p} className="font-normal">
                <Checkbox
                  checked={paga}
                  onCheckedChange={(marcado) =>
                    // Filtra a lista completa para manter sempre a mesma ordem.
                    setPessoas(
                      MORADORES.filter((x) => (x === p ? marcado : pessoas.includes(x))),
                    )
                  }
                />
                {p}
                {paga && numero !== null && (
                  <span className="ml-auto text-muted-foreground tabular-nums">
                    {formatarCentavos(
                      dividir(emCentavos(numero), pessoas.length)[pessoas.indexOf(p)],
                    )}
                  </span>
                )}
              </Label>
            );
          })}
          {erroPessoas && (
            <p role="alert" className="text-destructive">
              Escolha pelo menos uma pessoa.
            </p>
          )}
        </fieldset>
      )}

      {pessoas.includes(DONO) && (
        <CampoConta
          rotulo={casa ? "Conta da parte do Kauan" : "Conta habitual"}
          contas={contas}
          valor={contaId}
          onEscolher={setContaId}
        />
      )}
      {recorrente && (contaId !== contaAtual || desdeAtual > mesInicial) && (
        <div className="flex flex-col gap-1.5">
          <span className="leading-none font-medium">Vale a partir de</span>
          <SelectMes
            rotulo="Conta vale a partir de"
            className="w-full"
            meses={meses.filter((m) => m >= inicio && (!fim || m <= fim))}
            valor={desde < inicio ? inicio : fim && desde > fim ? fim : desde}
            onEscolher={setDesde}
          />
          <p className="text-xs text-muted-foreground">Os meses anteriores e os já pagos ficam na conta em que estavam.</p>
        </div>
      )}

      <Button type="submit">Salvar</Button>
    </form>
  );
}
