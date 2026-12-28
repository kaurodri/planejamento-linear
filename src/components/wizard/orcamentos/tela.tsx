"use client";

import { useState } from "react";
import { ArrowLeftRightIcon, PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NavegadorDoWizard } from "@/components/wizard/navegador";
import { agrupar, type ResumoDeEnvelope } from "@/lib/envelopes";
import { formatarCentavos, formatarData } from "@/lib/financas";
import { desfazerTransferencia } from "@/server/acoes-orcamentos";
import type { VisaoDosOrcamentos } from "@/server/orcamentos";
import { CartaoDeOrcamento } from "./cartao";
import { ListaTransacoes } from "./lista-transacoes";
import { PainelExcluir } from "./painel-excluir";
import { PainelOrcamento } from "./painel-orcamento";
import { PainelTransferencia } from "./painel-transferencia";
import { useAcao } from "@/components/wizard/use-acao";

type Painel =
  | { tipo: "novo" }
  | { tipo: "editar" | "excluir"; resumo: ResumoDeEnvelope }
  | { tipo: "transferir"; deId: string | null };

export function TelaOrcamentosDoWizard({ meses, visao }: { meses: string[]; visao: VisaoDosOrcamentos }) {
  const [painel, setPainel] = useState<Painel | null>(null);
  const { mes, hoje, resumos, transacoes, transferencias, opcoes } = visao;
  const grupos = agrupar(resumos);
  const porEnvelope = Map.groupBy(transacoes, (t) => t.envelopeId ?? "");
  const semOrcamento = porEnvelope.get("") ?? [];
  // A transferência vale no período de hoje, então só aparece no mês atual.
  const podeTransferir = mes === hoje.slice(0, 7) && resumos.length > 1;
  const orcamentos = resumos.map((r) => ({ id: r.envelope.id, nome: r.envelope.nome, tipo: r.envelope.tipo }));
  const fechar = () => setPainel(null);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Orçamentos</h1>
        <div className="flex flex-wrap items-center gap-2">
          <NavegadorDoWizard meses={meses} mes={mes} />
          {podeTransferir && (
            <Button variant="outline" onClick={() => setPainel({ tipo: "transferir", deId: null })}>
              <ArrowLeftRightIcon data-icon="inline-start" />
              Transferir
            </Button>
          )}
          <Button onClick={() => setPainel({ tipo: "novo" })}>
            <PlusIcon data-icon="inline-start" />
            Novo orçamento
          </Button>
        </div>
      </header>

      {resumos.length === 0 && (
        <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          Nenhum orçamento neste mês. Crie um para somar sozinho os gastos de uma categoria, conta, tag ou nome.
        </p>
      )}

      {grupos.map((g) => (
        <section key={g.nome} aria-label={g.nome || "Sem grupo"} className="flex flex-col gap-3">
          {(g.nome || grupos.length > 1) && (
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
              <h2 className="text-base font-medium">{g.nome || "Sem grupo"}</h2>
              <p className="text-muted-foreground tabular-nums">
                {[
                  g.despesa && `Gasto ${formatarCentavos(g.despesa.usado)} de ${formatarCentavos(g.despesa.orcado)}`,
                  g.receita && `Salvo ${formatarCentavos(g.receita.usado)} de ${formatarCentavos(g.receita.orcado)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          )}
          {g.itens.map((r) => (
            // Com centenas de orçamentos, o navegador só desenha os que estão à vista.
            <div key={r.envelope.id} className="-m-px p-px [contain-intrinsic-size:auto_12rem] [content-visibility:auto]">
              <CartaoDeOrcamento
                resumo={r}
                transacoes={porEnvelope.get(r.envelope.id) ?? []}
                orcamentos={orcamentos}
                onEditar={() => setPainel({ tipo: "editar", resumo: r })}
                onExcluir={() => setPainel({ tipo: "excluir", resumo: r })}
                onTransferir={
                  podeTransferir && r.disponivel > 0
                    ? () => setPainel({ tipo: "transferir", deId: r.envelope.id })
                    : undefined
                }
              />
            </div>
          ))}
        </section>
      ))}

      {transferencias.length > 0 && <Transferencias itens={transferencias} />}

      <Card className="pb-0">
        <CardHeader>
          <CardTitle>Sem orçamento</CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          <ListaTransacoes itens={semOrcamento} orcamentos={orcamentos} vazio="Nenhuma transação sem orçamento." />
        </CardContent>
      </Card>

      <datalist id="orcamento-tags">
        {opcoes.tags.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <datalist id="orcamento-grupos">
        {grupos.map((g) => g.nome && <option key={g.nome} value={g.nome} />)}
      </datalist>

      <PainelOrcamento
        aberto={painel?.tipo === "novo" || painel?.tipo === "editar"}
        onFechar={fechar}
        resumo={painel?.tipo === "editar" ? painel.resumo : null}
        opcoes={opcoes}
        inicioPadrao={`${mes}-01`}
      />
      <PainelTransferencia
        aberto={painel?.tipo === "transferir"}
        onFechar={fechar}
        resumos={resumos}
        deId={painel?.tipo === "transferir" ? painel.deId : null}
      />
      <PainelExcluir
        envelope={painel?.tipo === "excluir" ? painel.resumo.envelope : null}
        onFechar={fechar}
        afetados={painel?.tipo === "excluir" ? (visao.ligados[painel.resumo.envelope.id] ?? []) : []}
      />
    </div>
  );
}

function Transferencias({ itens }: { itens: VisaoDosOrcamentos["transferencias"] }) {
  const { executar, pendente, erro } = useAcao();
  return (
    <Card className="pb-0">
      <CardHeader>
        <CardTitle>Transferências</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        {erro && (
          <p role="alert" className="px-4 pb-3 text-destructive">
            {erro}
          </p>
        )}
        <ul className="divide-y border-t">
          {itens.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-4 py-2 tabular-nums">
              <span className="text-muted-foreground">
                {formatarData(t.data, { day: "2-digit", month: "2-digit" })}
              </span>
              <span className="min-w-0 flex-1 wrap-break-word">
                De {t.de} para {t.para}
              </span>
              <span>{formatarCentavos(t.valorCentavos)}</span>
              <Button
                variant="ghost"
                size="sm"
                disabled={pendente}
                aria-label={`Desfazer a transferência de ${t.de} para ${t.para}`}
                onClick={() => executar(() => desfazerTransferencia(t.id))}
              >
                Desfazer
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
