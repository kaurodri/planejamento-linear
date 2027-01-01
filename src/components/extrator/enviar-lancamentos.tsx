"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { SendIcon } from "lucide-react";

import { useDados, useMesesDaCasa } from "@/components/dados-provider";
import { CategoriasDoEnvio } from "@/components/extrator/categorias-do-envio";
import { EscolhaPessoas } from "@/components/faturas/escolha-pessoas";
import { SelectMes } from "@/components/filtro-meses";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { CampoEscolha } from "@/components/wizard/contas/pecas";
import {
  contarLancamentos,
  type EscolhaDeEnvio,
  type GrupoDeEnvio,
  type PlanoDeEnvio,
} from "@/lib/extrator";
import { formatarCentavos, formatarData } from "@/lib/financas";
import { cn } from "@/lib/utils";
import { enviarLancamentos, prepararEnvio } from "@/server/envio";

type Campos = NonNullable<EscolhaDeEnvio["fatura"]>;
type Destinos = Record<GrupoDeEnvio["destino"], boolean>;

const FALHA = "Não foi possível falar com o servidor.";

/** Leva os lançamentos de um arquivo para a tela do tipo deles. */
export function EnviarLancamentos({
  origem,
  nome,
  bloqueado,
}: {
  /** Id do lote ou origemDoPdf. */
  origem: string;
  nome: string;
  bloqueado: boolean;
}) {
  const meses = useMesesDaCasa();
  const { contas } = useDados().contasDaLinha;
  const [aberto, setAberto] = useState(false);
  const [plano, setPlano] = useState<PlanoDeEnvio | null>(null);
  const [campos, setCampos] = useState<Record<string, Campos>>({});
  /** A conta de cada grupo; nenhuma vem escolhida. */
  const [contaDe, setContaDe] = useState<Record<string, string>>({});
  const [tentou, setTentou] = useState(false);
  const [fora, setFora] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [enviados, setEnviados] = useState<Destinos | null>(null);
  const [ocupado, comecar] = useTransition();

  function abrir() {
    setAberto(true);
    setPlano(null);
    setErro(null);
    setEnviados(null);
    setFora([]);
    setContaDe({});
    setTentou(false);
    comecar(async () => {
      try {
        const novo = await prepararEnvio(origem);
        setPlano(novo);
        setCampos(
          Object.fromEntries(
            novo.grupos
              .filter((g) => g.destino === "faturas")
              .map((g) => {
                const ultimo = g.ate.slice(0, 7);
                const mes = meses.includes(ultimo) ? ultimo : meses[0];
                const categorias = g.itens.map((i) => i.categoria);
                return [g.id, { nome: g.nome, mes, vencimento: "", pessoas: [], casa: false, categorias }];
              }),
          ),
        );
      } catch {
        setErro(FALHA);
      }
    });
  }

  const escolhidos = plano?.grupos.filter((g) => !fora.includes(g.id)) ?? [];

  function enviar() {
    setTentou(true);
    if (contas.length > 1 && escolhidos.some((g) => !contaDe[g.id])) {
      setErro("Escolha a conta de cada grupo.");
      return;
    }
    if (escolhidos.some((g) => campos[g.id]?.pessoas.length === 0)) {
      setErro("Escolha de quem é o gasto em cada fatura.");
      return;
    }
    setErro(null);
    comecar(async () => {
      try {
        const falha = await enviarLancamentos(
          origem,
          escolhidos.map((g) => ({ id: g.id, contaId: contaDe[g.id] || undefined, fatura: campos[g.id] })),
        );
        if (falha) setErro(falha);
        else
          setEnviados({
            faturas: escolhidos.some((g) => g.destino === "faturas"),
            planejamento: escolhidos.some((g) => g.destino === "planejamento"),
          });
      } catch {
        setErro(FALHA);
      }
    });
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        disabled={bloqueado}
        aria-label={`Enviar ${nome}`}
        onClick={abrir}
      >
        <SendIcon data-icon="inline-start" />
        Enviar
      </Button>
      <Sheet open={aberto} onOpenChange={setAberto}>
        <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full">
          <SheetHeader className="border-b pr-12">
            <SheetTitle className="wrap-anywhere">Enviar {nome}</SheetTitle>
            <SheetDescription>
              Faturas vão para a Casa. Entradas e saídas vão para o Planejamento do Kauan.
            </SheetDescription>
          </SheetHeader>

          <div className="flex flex-col gap-5 p-4 text-sm">
            {!plano && !erro && <p role="status">Conferindo o que falta enviar...</p>}

            {enviados ? (
              <div role="status" className="flex flex-col items-start gap-3">
                <p>Lançamentos enviados.</p>
                {enviados.faturas && (
                  <Link href="/casa/faturas" className={cn(buttonVariants({ variant: "outline" }))}>
                    Ver Faturas da casa
                  </Link>
                )}
                {enviados.planejamento && (
                  <Link href="/" className={cn(buttonVariants({ variant: "outline" }))}>
                    Ver Planejamento do Kauan
                  </Link>
                )}
              </div>
            ) : (
              plano && (
                <form
                  className="flex flex-col gap-5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    enviar();
                  }}
                >
                  {plano.grupos.length === 0 && <p>Não há nada novo para enviar deste arquivo.</p>}
                  {plano.grupos.map((g) => (
                    <Grupo
                      key={g.id}
                      grupo={g}
                      incluido={!fora.includes(g.id)}
                      onIncluir={
                        plano.grupos.length > 1
                          ? (sim) => setFora(sim ? fora.filter((x) => x !== g.id) : [...fora, g.id])
                          : undefined
                      }
                      contas={contas}
                      contaId={contaDe[g.id] ?? ""}
                      semConta={tentou && !contaDe[g.id]}
                      onConta={(id) => setContaDe({ ...contaDe, [g.id]: id })}
                      campos={campos[g.id]}
                      meses={meses}
                      onMudar={(m) => setCampos({ ...campos, [g.id]: { ...campos[g.id], ...m } })}
                    />
                  ))}
                  {plano.creditos > 0 && (
                    <p className="text-muted-foreground">
                      Fora do envio: {contarLancamentos(plano.creditos)} de estorno ou pagamento de
                      fatura. A tela Faturas só aceita gastos.
                    </p>
                  )}
                  {plano.grupos.length > 0 && (
                    <Button type="submit" disabled={ocupado || bloqueado || escolhidos.length === 0}>
                      {ocupado
                        ? "Enviando..."
                        : `Enviar ${contarLancamentos(escolhidos.reduce((n, g) => n + g.lancamentos, 0))}`}
                    </Button>
                  )}
                </form>
              )
            )}
            {erro && (
              <p role="alert" className="text-destructive">
                {erro}
              </p>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function Grupo({
  grupo: g,
  incluido,
  onIncluir,
  contas,
  contaId,
  semConta,
  onConta,
  campos,
  meses,
  onMudar,
}: {
  grupo: GrupoDeEnvio;
  incluido: boolean;
  /** Falta quando só há um grupo: não há o que escolher. */
  onIncluir?: (incluido: boolean) => void;
  contas: { id: string; nome: string }[];
  contaId: string;
  /** Tentou enviar sem escolher a conta. */
  semConta: boolean;
  onConta: (id: string) => void;
  campos: Campos | undefined;
  meses: string[];
  onMudar: (mudanca: Partial<Campos>) => void;
}) {
  const titulo = g.destino === "faturas" ? "Fatura da casa" : "Entradas e saídas";
  const data = (d: string) => formatarData(d, { dateStyle: "short" });

  return (
    <section aria-label={`${titulo}, ${g.arquivo}`} className="flex flex-col gap-4 border-b pb-5">
      <label className="flex items-start gap-3">
        {onIncluir && (
          <Checkbox className="mt-0.5" checked={incluido} onCheckedChange={onIncluir} />
        )}
        <span className="min-w-0">
          <span className="font-medium">{titulo}</span>
          <span className="block text-muted-foreground wrap-anywhere">{g.arquivo}</span>
          <span className="block text-muted-foreground tabular-nums">
            {contarLancamentos(g.lancamentos)}, de {data(g.de)} a {data(g.ate)}
          </span>
          <span className="block text-muted-foreground tabular-nums">
            {g.destino === "faturas"
              ? `Total ${formatarCentavos(Math.abs(g.saidas_centavos))}`
              : `Entradas ${formatarCentavos(g.entradas_centavos)}, saídas ${formatarCentavos(Math.abs(g.saidas_centavos))}`}
          </span>
        </span>
      </label>
      {g.destino === "planejamento" && g.fora_do_periodo > 0 && (
        <p className="text-muted-foreground">
          Fora do período do Planejamento, sem aparecer lá: {contarLancamentos(g.fora_do_periodo)}.
        </p>
      )}

      {contas.length > 1 && incluido && (
        <CampoEscolha
          rotulo={g.destino === "faturas" ? "Conta da parte do Kauan" : "Conta"}
          opcoes={[{ value: "", label: "Escolha a conta" }, ...contas.map((c) => ({ value: c.id, label: c.nome }))]}
          valor={contaId}
          onEscolher={onConta}
          invalido={semConta}
        />
      )}

      {campos && incluido && (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${g.id}-nome`}>Nome do cartão</Label>
            <Input
              id={`${g.id}-nome`}
              required
              pattern=".*\S.*"
              maxLength={200}
              autoComplete="off"
              placeholder="Ex.: Nubank"
              value={campos.nome}
              onChange={(e) => onMudar({ nome: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="leading-none font-medium">Mês</span>
              <SelectMes
                rotulo="Mês da fatura"
                className="w-full"
                meses={meses}
                valor={campos.mes}
                onEscolher={(mes) => onMudar({ mes })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${g.id}-vencimento`}>Vencimento</Label>
              <Input
                id={`${g.id}-vencimento`}
                type="date"
                required
                min="2020-01-01"
                max="2099-12-31"
                value={campos.vencimento}
                onChange={(e) => onMudar({ vencimento: e.target.value })}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="leading-none font-medium">Quem paga</span>
            <EscolhaPessoas
              pessoas={campos.pessoas}
              casa={campos.casa}
              onEscolher={(pessoas, casa) => onMudar({ pessoas, casa })}
            />
            <p className="text-muted-foreground">Vale para todos os itens. Depois dá para mudar um a um.</p>
          </div>
          <CategoriasDoEnvio
            itens={g.itens}
            mes={campos.mes}
            categorias={campos.categorias}
            onMudar={(categorias) => onMudar({ categorias })}
          />
        </>
      )}
    </section>
  );
}
