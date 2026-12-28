"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRightIcon, PencilIcon, PlusIcon } from "lucide-react";

import { EscolhaLeve } from "@/components/extrator/escolha";
import { Figuras } from "@/components/figuras";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NavegadorDoWizard } from "@/components/wizard/navegador";
import { enderecoDoExtrato } from "@/lib/contas";
import { formatarCentavos, formatarData, ultimoDia } from "@/lib/financas";
import { cn } from "@/lib/utils";
import type { Edicao, LinhaDoExtrato, VisaoDoExtrato } from "@/server/extrato";
import { FormMovimento, FormTrocarConta } from "./formularios";
import { Painel } from "./pecas";

type Conteudo = { linha: LinhaDoExtrato; edicao: Edicao } | { linha: null; edicao: null };

export function TelaExtrato({ meses, visao }: { meses: string[]; visao: VisaoDoExtrato }) {
  const { mes, hoje, conta, contas, confirmado } = visao;
  const router = useRouter();
  const [carregando, iniciar] = useTransition();
  // O conteúdo fica até o próximo, para o painel não se esvaziar enquanto fecha.
  const [painel, setPainel] = useState<Conteudo | null>(null);
  const [visivel, setVisivel] = useState(false);
  function abrir(conteudo: Conteudo) {
    setPainel(conteudo);
    setVisivel(true);
  }
  const fechar = () => setVisivel(false);
  const edicao = painel?.edicao ?? null;
  const ultimoMes = meses[meses.length - 1];
  const daLinha = (linha: LinhaDoExtrato) => {
    const { edicao } = linha;
    // Com uma conta só, não há para onde trocar.
    const semTroca = edicao?.tipo === "conta" && !edicao.pagamento && contas.length < 2;
    return (
      <Linha key={linha.ref} linha={linha} onEditar={edicao && !semTroca ? () => abrir({ linha, edicao }) : null} />
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href={`/wizard/contas?mes=${mes}`} className="text-sm text-muted-foreground underline underline-offset-4">
            Contas
          </Link>
          <h1 className="text-xl font-semibold tracking-tight">Extrato: {conta.nome}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {contas.length > 1 && (
            <EscolhaLeve
              rotulo="Conta do extrato"
              className="w-44"
              opcoes={contas.map((c) => ({ value: c.id, label: c.nome }))}
              valor={conta.id}
              desativado={carregando}
              onEscolher={(id) => iniciar(() => router.push(enderecoDoExtrato(id, mes)))}
            />
          )}
          <NavegadorDoWizard meses={meses} mes={mes} conta={conta.id} />
          <Button onClick={() => abrir({ linha: null, edicao: null })}>
            <PlusIcon data-icon="inline-start" />
            Lançar
          </Button>
        </div>
      </header>

      <Figuras
        itens={[
          { rotulo: "Saldo anterior", valor: formatarCentavos(visao.anterior), negativo: visao.anterior < 0 },
          ...(confirmado === null
            ? []
            : [{ rotulo: "Confirmado", valor: formatarCentavos(confirmado), negativo: confirmado < 0 }]),
          { rotulo: "Previsto no fim do mês", valor: formatarCentavos(visao.fim), negativo: visao.fim < 0 },
        ]}
      />

      {confirmado !== null && (
        <Lista titulo="Confirmados" vazio="Nenhum movimento confirmado neste mês.">
          {visao.confirmados.map(daLinha)}
        </Lista>
      )}
      <Lista titulo="Previstos" vazio="Nada previsto nem em aberto neste mês.">
        {[
          visao.emAbertoAntes !== 0 && (
            <li key="antes" className="flex items-center gap-3 px-4 py-2 tabular-nums">
              <span className="min-w-0 flex-1">
                Em aberto de meses anteriores
                <span className="block text-xs text-muted-foreground">Venceu e não foi marcado como pago</span>
              </span>
              <Valores valor={visao.emAbertoAntes} saldo={confirmado! + visao.emAbertoAntes} />
              <span className="w-7" />
            </li>
          ),
          ...visao.previstos.map(daLinha),
        ].filter(Boolean)}
      </Lista>

      <Painel
        aberto={visivel}
        onFechar={fechar}
        titulo={painel?.linha ? painel.linha.descricao || "Sem descrição" : "Novo lançamento"}
        descricao={
          edicao?.tipo === "conta"
            ? "Troca a conta só deste movimento."
            : edicao?.tipo === "lancamento"
              ? "A mudança aparece também na linha do tempo."
              : "Transferir muda o saldo das duas contas e não conta como gasto."
        }
      >
        {painel?.linha && edicao?.tipo === "conta" ? (
          <FormTrocarConta linha={painel.linha} edicao={edicao} contas={contas} onFechar={fechar} />
        ) : (
          painel &&
          edicao?.tipo !== "conta" && (
            <FormMovimento
              edicao={edicao}
              contas={contas}
              contaId={conta.id}
              dataPadrao={hoje.startsWith(mes) ? hoje : `${mes}-01`}
              min={`${meses[0]}-01`}
              max={`${ultimoMes}-${ultimoDia(ultimoMes)}`}
              onFechar={fechar}
            />
          )
        )}
      </Painel>
    </div>
  );
}

function Lista({ titulo, vazio, children }: { titulo: string; vazio: string; children: React.ReactNode[] }) {
  return (
    <Card className="pb-0">
      <CardHeader>
        <CardTitle>{titulo}</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        {children.length === 0 ? (
          <p className="px-4 pb-4 text-muted-foreground">{vazio}</p>
        ) : (
          <ul className="divide-y border-t">{children}</ul>
        )}
      </CardContent>
    </Card>
  );
}

const Valores = ({ valor, saldo }: { valor: number; saldo: number }) => (
  <span className="text-right">
    {valor > 0 && "+"}
    {formatarCentavos(valor)}
    <span className={cn("block text-xs text-muted-foreground", saldo < 0 && "text-destructive")}>
      saldo {formatarCentavos(saldo)}
    </span>
  </span>
);

function Linha({ linha: l, onEditar }: { linha: LinhaDoExtrato; onEditar: (() => void) | null }) {
  const nome = l.descricao || "Sem descrição";
  const saiu = l.valor < 0;
  return (
    <li className="flex items-center gap-3 px-4 py-2 tabular-nums">
      <span className="shrink-0 text-muted-foreground">{formatarData(l.data, { day: "2-digit", month: "2-digit" })}</span>
      <span className="min-w-0 flex-1 wrap-break-word">
        {nome}
        {l.outraConta && (
          <span className="block text-xs text-muted-foreground">
            Transferência {saiu ? "para" : "de"} {l.outraConta}
          </span>
        )}
        {l.vencida && (
          // Uma entrada que passou da data não é uma dívida.
          <span className={cn("block text-xs", saiu ? "text-destructive" : "text-muted-foreground")}>
            {saiu ? "Vencida" : "Não confirmada"}
          </span>
        )}
      </span>
      <Valores valor={l.valor} saldo={l.saldo} />
      {onEditar ? (
        <Button variant="ghost" size="icon-sm" aria-label={`Editar ${nome}`} title="Editar" onClick={onEditar}>
          <PencilIcon />
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Abrir a tela de ${nome}`}
          title="Abrir a tela dele"
          nativeButton={false}
          render={<Link href={l.href} />}
        >
          <ArrowUpRightIcon />
        </Button>
      )}
    </li>
  );
}
