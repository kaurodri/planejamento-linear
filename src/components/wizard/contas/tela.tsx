"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeftRightIcon, CalendarPlusIcon, CheckIcon, PencilIcon, PlusIcon, SearchIcon } from "lucide-react";

import { CampoNumero } from "@/components/campo-numero";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NavegadorDoWizard } from "@/components/wizard/navegador";
import { useAcao } from "@/components/wizard/use-acao";
import type { Agendamento, ContaAPagar } from "@/lib/agendamentos";
import { CONTA_INVESTIMENTOS, NOME_INVESTIMENTOS, type Conta, type Transacao } from "@/lib/contas";
import { formatarCentavos, formatarData } from "@/lib/financas";
import { cn } from "@/lib/utils";
import { desfazerPagamento, excluirTransacao, marcarComoPaga, salvarAntecedencia } from "@/server/acoes-contas";
import type { VisaoDasContas } from "@/server/contas";
import { Encontrar } from "./encontrar";
import { descreverRepeticao, FormAgendamento, FormConta, FormPagar, FormTransacao } from "./formularios";
import { Painel } from "./pecas";

type Conteudo =
  | { tipo: "pagar"; conta: ContaAPagar }
  | { tipo: "conta"; conta: Conta | null }
  | { tipo: "transacao"; transacao: Transacao | null }
  | { tipo: "agendamento"; agendamento: Agendamento | null; sugestao?: Omit<Agendamento, "id"> }
  | { tipo: "encontrar" };

function textosDoPainel(p: Conteudo): [titulo: string, descricao: string] {
  if (p.tipo === "pagar") return [p.conta.nome, "O valor e a data entram na previsão como foram pagos."];
  if (p.tipo === "conta")
    return [p.conta ? "Editar conta" : "Nova conta", "Onde o dinheiro fica: outro banco, carteira, reserva ou dívida."];
  if (p.tipo === "transacao")
    return [
      p.transacao ? "Editar lançamento" : "Novo lançamento",
      "Transferir muda o saldo das duas contas e não conta como gasto.",
    ];
  if (p.tipo === "encontrar")
    return [
      "Encontrar contas",
      "Pagamentos que se repetem nos lançamentos. Compras no cartão ficam de fora: elas já entram pela fatura.",
    ];
  return [
    p.agendamento ? "Editar agendamento" : "Novo agendamento",
    "Entra na previsão no dia do vencimento, até ser marcado como pago.",
  ];
}

/** Os textos de "paga" conforme o tipo da conta. */
const PAGAR: Record<Transacao["tipo"], { botao: string; acao: string; feita: string }> = {
  saida: { botao: "Paguei", acao: "Marcar como paga", feita: "Paga" },
  entrada: { botao: "Recebi", acao: "Marcar como recebida", feita: "Recebida" },
  transferencia: { botao: "Transferi", acao: "Marcar como transferida", feita: "Transferida" },
};

const curta = (data: string) => formatarData(data, { day: "2-digit", month: "2-digit" });
const comSinal = (tipo: Transacao["tipo"], centavos: number) =>
  `${tipo === "entrada" ? "+" : tipo === "saida" ? "-" : ""}${formatarCentavos(centavos)}`;

export function TelaContas({ meses, visao }: { meses: string[]; visao: VisaoDasContas }) {
  // O conteúdo fica até o próximo, para o painel não se esvaziar enquanto fecha.
  const [painel, setPainel] = useState<Conteudo | null>(null);
  const [visivel, setVisivel] = useState(false);
  function abrir(conteudo: Conteudo) {
    setPainel(conteudo);
    setVisivel(true);
  }
  const fechar = () => setVisivel(false);
  const [titulo, descricao] = painel ? textosDoPainel(painel) : ["", ""];
  const { mes, hoje, aPagar, contas, transacoes, agendamentos } = visao;
  const dataPadrao = hoje.startsWith(mes) ? hoje : `${mes}-01`;
  const nomes = new Map([[CONTA_INVESTIMENTOS, NOME_INVESTIMENTOS], ...contas.map((c) => [c.id, c.nome] as const)]);
  const caminho = (t: Pick<Transacao, "contaId" | "contaDestinoId">) =>
    [t.contaId, t.contaDestinoId].flatMap((id) => (id ? [nomes.get(id)] : [])).join(" para ");

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Contas</h1>
        <div className="flex flex-wrap items-center gap-2">
          <NavegadorDoWizard meses={meses} mes={mes} />
          {contas.length > 1 && (
            <Button variant="outline" onClick={() => abrir({ tipo: "transacao", transacao: null })}>
              <ArrowLeftRightIcon data-icon="inline-start" />
              Lançar
            </Button>
          )}
          <Button onClick={() => abrir({ tipo: "agendamento", agendamento: null })}>
            <CalendarPlusIcon data-icon="inline-start" />
            Agendar
          </Button>
        </div>
      </header>

      <main className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
        <APagar
          itens={aPagar}
          hoje={hoje}
          diasDeAviso={visao.diasDeAviso}
          onPagar={(conta) => abrir({ tipo: "pagar", conta })}
        />

        <div className="flex min-w-0 flex-col gap-4">
          <Card className="pb-0">
            <CardHeader>
              <CardTitle>Saldos</CardTitle>
              <CardAction>
                <Button variant="ghost" size="sm" onClick={() => abrir({ tipo: "conta", conta: null })}>
                  <PlusIcon data-icon="inline-start" />
                  Nova conta
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="px-0">
              <ul className="divide-y border-t">
                {contas.map(({ saldoHoje, saldoNoFim, ...c }) => (
                  <li key={c.id} className="flex items-center gap-3 px-4 py-2 tabular-nums">
                    <span className="min-w-0 flex-1 wrap-break-word">{c.nome}</span>
                    <span className="text-right">
                      <span className={cn("font-medium", (saldoHoje ?? saldoNoFim) < 0 && "text-destructive")}>
                        {formatarCentavos(saldoHoje ?? saldoNoFim)}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {saldoHoje === null ? "no fim do mês" : `${formatarCentavos(saldoNoFim)} no fim do mês`}
                      </span>
                    </span>
                    <Editar nome={c.nome} onClick={() => abrir({ tipo: "conta", conta: c })} />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card className="pb-0">
            <CardHeader>
              <CardTitle>Agendamentos</CardTitle>
              <CardAction>
                <Button variant="ghost" size="sm" onClick={() => abrir({ tipo: "encontrar" })}>
                  <SearchIcon data-icon="inline-start" />
                  Encontrar contas
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="px-0">
              {agendamentos.length === 0 ? (
                <p className="px-4 pb-4 text-muted-foreground">
                  Nenhum agendamento. Use para contas semanais, anuais, com intervalo próprio ou de outra conta.
                </p>
              ) : (
                <ul className="divide-y border-t">
                  {agendamentos.map(({ agendamento: a, proximo }) => (
                    <li key={a.id} className="flex items-center gap-3 px-4 py-2 tabular-nums">
                      <span className="min-w-0 flex-1 wrap-break-word">
                        {a.descricao}
                        <span className="block text-xs text-muted-foreground">
                          {descreverRepeticao(a)} · {caminho(a)} ·{" "}
                          {proximo
                            ? `próximo em ${formatarData(proximo, { day: "2-digit", month: "2-digit", year: "numeric" })}`
                            : "terminou"}
                        </span>
                      </span>
                      <span>{a.valorCentavos === null ? "Sem valor" : comSinal(a.tipo, a.valorCentavos)}</span>
                      <Editar nome={a.descricao} onClick={() => abrir({ tipo: "agendamento", agendamento: a })} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {(contas.length > 1 || transacoes.length > 0) && (
            <Lancamentos
              itens={transacoes}
              caminho={caminho}
              onEditar={(transacao) => abrir({ tipo: "transacao", transacao })}
            />
          )}
        </div>
      </main>

      <Painel aberto={visivel} onFechar={fechar} titulo={titulo} descricao={descricao}>
        {painel?.tipo === "pagar" && <FormPagar conta={painel.conta} hoje={hoje} onFechar={fechar} />}
        {painel?.tipo === "encontrar" && (
          <Encontrar onAgendar={(sugestao) => abrir({ tipo: "agendamento", agendamento: null, sugestao })} />
        )}
        {painel?.tipo === "conta" && <FormConta conta={painel.conta} onFechar={fechar} />}
        {painel?.tipo === "transacao" && (
          <FormTransacao transacao={painel.transacao} contas={contas} dataPadrao={dataPadrao} onFechar={fechar} />
        )}
        {painel?.tipo === "agendamento" && (
          <FormAgendamento
            agendamento={painel.agendamento}
            sugestao={painel.sugestao}
            contas={contas}
            dataPadrao={dataPadrao}
            onFechar={fechar}
          />
        )}
      </Painel>
    </div>
  );
}

const Editar = ({ nome, onClick }: { nome: string; onClick: () => void }) => (
  <Button variant="ghost" size="icon-sm" aria-label={`Editar ${nome}`} title="Editar" onClick={onClick}>
    <PencilIcon />
  </Button>
);

function APagar({
  itens,
  hoje,
  diasDeAviso,
  onPagar,
}: {
  itens: ContaAPagar[];
  hoje: string;
  diasDeAviso: number;
  onPagar: (conta: ContaAPagar) => void;
}) {
  const { executar, pendente, erro } = useAcao();
  const falta = itens
    .filter((c) => c.tipo === "saida" && !c.paga)
    .reduce((soma, c) => soma + (c.valor ?? 0), 0);

  return (
    <Card className="min-w-0 pb-0">
      <CardHeader>
        <CardTitle>A pagar e a receber</CardTitle>
        <CardAction className="text-muted-foreground tabular-nums">Falta pagar {formatarCentavos(falta)}</CardAction>
      </CardHeader>
      <CardContent className="px-0">
        {erro && (
          <p role="alert" className="px-4 pb-3 text-destructive">
            {erro}
          </p>
        )}
        {itens.length === 0 ? (
          <p className="px-4 pb-4 text-muted-foreground">Nada vence neste mês.</p>
        ) : (
          <ul className="divide-y border-t">
            {itens.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-2 tabular-nums">
                <span className="shrink-0 text-muted-foreground">{c.semData ? "--/--" : curta(c.vencimento)}</span>
                <span className="min-w-0 flex-1 wrap-break-word">
                  {c.nome}
                  <Estado conta={c} hoje={hoje} />
                </span>
                <span>{c.valor === null ? "Sem valor" : comSinal(c.tipo, c.valor)}</span>
                <Acao
                  conta={c}
                  desativado={pendente}
                  // A fatura é paga inteira, no vencimento: não há o que perguntar.
                  onPagar={() =>
                    c.alvo?.tipo === "fatura"
                      ? executar(() => marcarComoPaga(c.alvo!, c.valor!, c.vencimento))
                      : onPagar(c)
                  }
                  onDesfazer={() => executar(() => desfazerPagamento(c.alvo!))}
                />
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2 border-t px-4 py-2 text-muted-foreground">
          Avisar com
          <CampoNumero
            rotulo="Dias de antecedência do aviso"
            valor={diasDeAviso}
            onValorChange={(dias) => executar(() => salvarAntecedencia(Math.round(dias)))}
            className="w-14 text-foreground"
          />
          dias de antecedência
        </div>
      </CardContent>
    </Card>
  );
}

function Estado({ conta: c, hoje }: { conta: ContaAPagar; hoje: string }) {
  const [texto, cor] = c.paga
    ? [PAGAR[c.tipo].feita, "text-positivo-foreground"]
    : c.semData
      ? ["Sem dia certo", "text-muted-foreground"]
      : c.vencimento < hoje
        ? // Uma entrada que passou da data não é uma dívida.
          c.tipo === "saida"
          ? ["Vencida", "text-destructive"]
          : ["Não confirmada", "text-muted-foreground"]
        : c.vencimento === hoje
          ? ["Hoje", "text-atencao-foreground"]
          : ["Em aberto", "text-muted-foreground"];
  return (
    <span className={cn("block text-xs", cor)}>
      {texto}
      {c.alvo === null && " · sua parte na casa"}
      {c.tipo === "transferencia" && " · transferência"}
    </span>
  );
}

function Acao({
  conta: c,
  desativado,
  onPagar,
  onDesfazer,
}: {
  conta: ContaAPagar;
  desativado: boolean;
  onPagar: () => void;
  onDesfazer: () => void;
}) {
  if (c.alvo === null)
    return (
      <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={c.href} />}>
        Ver na Casa
      </Button>
    );
  if (c.paga)
    return (
      <Button
        variant="ghost"
        size="sm"
        disabled={desativado}
        aria-label={`Desfazer o pagamento de ${c.nome}`}
        onClick={onDesfazer}
      >
        Desfazer
      </Button>
    );
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={desativado}
      aria-label={`${PAGAR[c.tipo].acao}: ${c.nome}`}
      onClick={onPagar}
    >
      <CheckIcon data-icon="inline-start" />
      {PAGAR[c.tipo].botao}
    </Button>
  );
}

function Lancamentos({
  itens,
  caminho,
  onEditar,
}: {
  itens: VisaoDasContas["transacoes"];
  caminho: (t: Transacao) => string;
  onEditar: (t: Transacao) => void;
}) {
  const { executar, pendente, erro } = useAcao();
  return (
    <Card className="pb-0">
      <CardHeader>
        <CardTitle>Lançamentos</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        {erro && (
          <p role="alert" className="px-4 pb-3 text-destructive">
            {erro}
          </p>
        )}
        {itens.length === 0 ? (
          <p className="px-4 pb-4 text-muted-foreground">
            Nenhuma transferência ou movimento de outra conta neste mês.
          </p>
        ) : (
          <ul className="divide-y border-t">
            {itens.map(({ origem, ...t }) => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-2 tabular-nums">
                <span className="shrink-0 text-muted-foreground">{curta(t.data)}</span>
                <span className="min-w-0 flex-1 wrap-break-word">
                  {t.descricao}
                  <span className="block text-xs text-muted-foreground">
                    {caminho(t)}
                    {origem === "pagamento" && " · pagamento de outro mês ou de agendamento excluído"}
                  </span>
                </span>
                <span>{comSinal(t.tipo, t.valorCentavos)}</span>
                {origem === "investimento" ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    nativeButton={false}
                    render={<Link href="/wizard/investimentos" />}
                  >
                    Ver ativo
                  </Button>
                ) : origem === "pagamento" ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={pendente}
                    aria-label={`Desfazer o pagamento de ${t.descricao}`}
                    onClick={() => executar(() => excluirTransacao(t.id))}
                  >
                    Desfazer
                  </Button>
                ) : (
                  <Editar nome={t.descricao} onClick={() => onEditar(t)} />
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
