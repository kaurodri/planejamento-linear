import { useId, useState } from "react";
import Link from "next/link";

import type { Opcao } from "@/components/extrator/escolha";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useAcao } from "@/components/wizard/use-acao";
import type { Agendamento, ContaAPagar } from "@/lib/agendamentos";
import { CONTA_PRINCIPAL, type Conta, type Transacao } from "@/lib/contas";
import { emCentavos, formatarCentavos, formatarData, lerCentavos } from "@/lib/financas";
import { gravarMudanca } from "@/server/acoes";
import {
  escolherContaDoMes,
  excluirAgendamento,
  excluirConta,
  excluirTransacao,
  marcarComoPaga,
  salvarAgendamento,
  salvarConta,
  salvarTransacao,
  trocarConta,
} from "@/server/acoes-contas";
import type { Edicao, LinhaDoExtrato } from "@/server/extrato";
import { Campo, CampoConta, CampoData, CampoDinheiro, CampoEscolha, CamposDoMovimento, Rodape } from "./pecas";

const FORM = "flex flex-col gap-5 p-4";
const SEM_VALOR = "Informe um valor maior que zero, como 1.234,56.";
const emTexto = (centavos: number | null | undefined) => (centavos == null ? "" : formatarCentavos(centavos));

/** "Entrou em" só quando o dinheiro chega: na transferência, a escolha é a origem. */
const rotuloDaConta = (tipo: Transacao["tipo"]) => (tipo === "entrada" ? "Entrou em" : "Saiu de");

export function FormPagar({
  conta,
  contas,
  hoje,
  onFechar,
}: {
  conta: ContaAPagar;
  contas: Conta[];
  hoje: string;
  onFechar: () => void;
}) {
  // A fatura conta inteira, no vencimento: só a conta pode mudar.
  const fatura = conta.alvo?.tipo === "fatura";
  const acao = useAcao();
  const [valor, setValor] = useState(emTexto(conta.valor));
  // Uma conta vencida costuma ter sido paga no dia dela; uma antecipada, hoje.
  const [data, setData] = useState(conta.vencimento < hoje ? conta.vencimento : hoje);

  const [contaId, setContaId] = useState(conta.contaId);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const lido = lerCentavos(valor);
    if (lido === null || lido <= 0) return acao.setErro(SEM_VALOR);
    acao.executar(() => marcarComoPaga(conta.alvo!, lido, data, contaId), onFechar);
  }
  return (
    <form className={FORM} onSubmit={salvar}>
      {fatura ? (
        <dl className="flex flex-col gap-2 tabular-nums">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Sua parte</dt>
            <dd className="font-medium">{valor}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Vencimento</dt>
            <dd>{formatarData(conta.vencimento, { dateStyle: "short" })}</dd>
          </div>
        </dl>
      ) : (
        <>
          <CampoDinheiro rotulo="Valor (R$)" valor={valor} onMudar={setValor} />
          <CampoData rotulo="Data" required valor={data} onMudar={setData} />
        </>
      )}
      <CampoConta
        rotulo={rotuloDaConta(conta.tipo)}
        contas={contas.filter((c) => c.id !== conta.contaDestinoId)}
        valor={contaId}
        onEscolher={setContaId}
      />
      <Rodape acao={acao} salvar="Confirmar" />
    </form>
  );
}

/** De onde sai a parte do Kauan em uma conta da casa. Marcar como paga continua no perfil Casa. */
export function FormContaDaCasa({
  conta,
  contas,
  onFechar,
}: {
  conta: ContaAPagar;
  contas: Conta[];
  onFechar: () => void;
}) {
  const acao = useAcao();
  const [contaId, setContaId] = useState(conta.contaId);
  return (
    <form
      className={FORM}
      onSubmit={(e) => {
        e.preventDefault();
        acao.executar(() => escolherContaDoMes(conta.daCasa!.id, conta.daCasa!.mes, contaId), onFechar);
      }}
    >
      <CampoConta rotulo="Sai de" contas={contas} valor={contaId} onEscolher={setContaId} />
      <Rodape acao={acao} />
    </form>
  );
}

export function FormConta({ conta, onFechar }: { conta: Conta | null; onFechar: () => void }) {
  const acao = useAcao();
  const id = useId();
  const principal = conta?.id === CONTA_PRINCIPAL;
  const [nome, setNome] = useState(conta?.nome ?? "");
  const [tipo, setTipo] = useState<Conta["tipo"]>(conta?.tipo ?? "banco");
  const [somar, setSomar] = useState(conta?.somar ?? true);
  const [saldo, setSaldo] = useState(formatarCentavos(conta?.saldoInicialCentavos ?? 0));

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const saldoInicialCentavos = lerCentavos(saldo);
    if (saldoInicialCentavos === null) return acao.setErro("Informe um saldo, como 1.234,56 ou -50,00.");
    acao.executar(() => salvarConta({ nome, tipo, moeda: "BRL", somar, saldoInicialCentavos }, conta?.id ?? null), onFechar);
  }
  return (
    <form className={FORM} onSubmit={salvar}>
      <Campo rotulo="Nome" required pattern=".*\S.*" maxLength={300} valor={nome} onMudar={setNome} />
      <CampoEscolha
        rotulo="Tipo"
        opcoes={[
          { value: "banco", label: "Banco ou dinheiro" },
          { value: "investimento", label: "Investimento" },
          { value: "cartao", label: "Cartão" },
          { value: "emprestimo", label: "Empréstimo" },
        ]}
        valor={tipo}
        onEscolher={(novo) => {
          setTipo(novo);
          if (!principal) setSomar(novo === "banco");
        }}
      />
      <div className="flex flex-col gap-1.5">
        <Label>
          <Checkbox
            checked={somar}
            disabled={principal}
            aria-describedby={`${id}-somar`}
            onCheckedChange={setSomar}
          />
          Somar na linha do tempo
        </Label>
        <p id={`${id}-somar`} className="text-xs text-muted-foreground">
          {principal
            ? "A conta principal sempre entra no total."
            : "Desligue em reservas e dívidas: o total mostra só o dinheiro disponível. Mudar refaz também os dias passados."}
        </p>
      </div>
      {principal ? (
        <p className="text-muted-foreground">
          O saldo desta conta vem do Planejamento do Kauan, com o saldo inicial do período.
        </p>
      ) : (
        <CampoDinheiro
          rotulo="Saldo inicial (R$)"
          ajuda="Quanto havia antes do primeiro lançamento. Uma dívida é negativa."
          valor={saldo}
          onMudar={setSaldo}
        />
      )}
      <Rodape
        acao={acao}
        onExcluir={conta && !principal ? () => acao.executar(() => excluirConta(conta.id), onFechar) : undefined}
      />
    </form>
  );
}

/** Lança ou edita um movimento avulso. Transferência vai para transacoes; entrada e saída, para lancamentos. */
export function FormMovimento({
  edicao,
  soTransferir = false,
  contas,
  contaId,
  dataPadrao,
  min,
  max,
  onFechar,
}: {
  /** Nulo para lançar um novo. */
  edicao: Exclude<Edicao, { tipo: "conta" }> | null;
  soTransferir?: boolean;
  contas: Conta[];
  /** A conta que já vem escolhida. */
  contaId: string;
  dataPadrao: string;
  /** Fora do período do planejamento, o movimento não apareceria. */
  min: string;
  max: string;
  onFechar: () => void;
}) {
  const acao = useAcao();
  const l = edicao?.tipo === "lancamento" ? edicao.lancamento : null;
  const t = edicao?.tipo === "transacao" ? edicao.transacao : null;
  const [dados, setDados] = useState<Pick<Transacao, "tipo" | "contaId" | "contaDestinoId" | "descricao" | "data">>(() =>
    l
      ? {
          tipo: l.tipo === "saida" ? "saida" : "entrada",
          contaId: l.contaId ?? CONTA_PRINCIPAL,
          contaDestinoId: null,
          descricao: l.descricao,
          data: l.data,
        }
      : (t ?? {
          tipo: soTransferir ? "transferencia" : "saida",
          contaId,
          contaDestinoId: soTransferir ? contas.find((c) => c.id !== contaId)!.id : null,
          descricao: "",
          data: dataPadrao,
        }),
  );
  const [valor, setValor] = useState(emTexto(l ? emCentavos(l.valor) : t?.valorCentavos));
  const mudar = (mudanca: Partial<typeof dados>) => setDados({ ...dados, ...mudanca });
  const tipos: Transacao["tipo"][] | undefined =
    soTransferir || t?.tipo === "transferencia" ? ["transferencia"] : edicao ? ["saida", "entrada"] : undefined;

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const valorCentavos = lerCentavos(valor);
    if (valorCentavos === null || valorCentavos <= 0) return acao.setErro(SEM_VALOR);
    const { tipo, contaId, contaDestinoId, data } = dados;
    const descricao = dados.descricao.trim();
    acao.executar(
      () =>
        t || tipo === "transferencia"
          ? salvarTransacao(
              { tipo, contaId, contaDestinoId, descricao, data, valorCentavos, pilarId: t?.pilarId ?? null },
              t?.id ?? null,
            )
          : gravarMudanca({
              tipo: "salvar",
              colecao: "lancamentos",
              item: {
                id: l?.id ?? crypto.randomUUID(),
                data,
                // O diário também é uma entrada; editar não o transforma em outra coisa.
                tipo: l?.tipo === "diario" && tipo === "entrada" ? "diario" : tipo,
                valor: valorCentavos / 100,
                descricao,
                contaId,
              },
            }),
      onFechar,
    );
  }
  return (
    <form className={FORM} onSubmit={salvar}>
      <CamposDoMovimento dados={dados} onMudar={mudar} contas={contas} tipos={tipos} nomeOpcional={l !== null} />
      <CampoDinheiro rotulo="Valor (R$)" valor={valor} onMudar={setValor} />
      <CampoData rotulo="Data" required min={min} max={max} valor={dados.data} onMudar={(data) => mudar({ data })} />
      <Rodape
        acao={acao}
        onExcluir={
          edicao
            ? () =>
                acao.executar(
                  () =>
                    l
                      ? gravarMudanca({ tipo: "excluir", colecao: "lancamentos", id: l.id })
                      : excluirTransacao(t!.id),
                  onFechar,
                )
            : undefined
        }
      />
    </form>
  );
}

/** Corrige só a conta: o resto do movimento se muda na tela dele. */
export function FormTrocarConta({
  linha,
  edicao,
  contas,
  onFechar,
}: {
  linha: LinhaDoExtrato;
  edicao: Extract<Edicao, { tipo: "conta" }>;
  contas: Conta[];
  onFechar: () => void;
}) {
  const acao = useAcao();
  const [contaId, setContaId] = useState(edicao.contaId);
  return (
    <form
      className={FORM}
      onSubmit={(e) => {
        e.preventDefault();
        acao.executar(() => trocarConta(linha.ref, contaId), onFechar);
      }}
    >
      <CampoConta
        rotulo={edicao.contaDestinoId ? "Da conta" : "Conta"}
        contas={contas.filter((c) => c.id !== edicao.contaDestinoId)}
        valor={contaId}
        onEscolher={setContaId}
      />
      {!edicao.pagamento && (
        <Link href={linha.href} className="w-fit underline underline-offset-4">
          Abrir a tela dele para mudar o resto
        </Link>
      )}
      <Rodape
        acao={acao}
        excluir="Desfazer pagamento"
        avisoAoExcluir="O vencimento volta a ficar em aberto, se o agendamento ainda existir."
        onExcluir={edicao.pagamento ? () => acao.executar(() => excluirTransacao(linha.id), onFechar) : undefined}
      />
    </form>
  );
}

const UNIDADES: Opcao<Agendamento["unidade"]>[] = [
  { value: "unico", label: "Não repete" },
  { value: "dia", label: "Por dia" },
  { value: "semana", label: "Por semana" },
  { value: "mes", label: "Por mês" },
  { value: "ano", label: "Por ano" },
];

export function FormAgendamento({
  agendamento: a,
  sugestao,
  contas,
  dataPadrao,
  onFechar,
}: {
  agendamento: Agendamento | null;
  /** Preenche um agendamento novo. */
  sugestao?: Omit<Agendamento, "id">;
  contas: Conta[];
  dataPadrao: string;
  onFechar: () => void;
}) {
  const acao = useAcao();
  const inicial = a ?? sugestao;
  const [dados, setDados] = useState<Omit<Agendamento, "id" | "valorCentavos" | "intervalo">>(
    inicial ?? {
      tipo: "saida",
      contaId: contas[0].id,
      contaDestinoId: null,
      descricao: "",
      inicio: dataPadrao,
      fim: null,
      unidade: "mes",
    },
  );
  const [valor, setValor] = useState(emTexto(inicial?.valorCentavos));
  const [intervalo, setIntervalo] = useState(String(inicial?.intervalo ?? 1));
  const mudar = (mudanca: Partial<typeof dados>) => setDados({ ...dados, ...mudanca });
  const repete = dados.unidade !== "unico";

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const valorCentavos = valor.trim() === "" ? null : lerCentavos(valor);
    if (valor.trim() !== "" && (valorCentavos === null || valorCentavos <= 0)) return acao.setErro(SEM_VALOR);
    acao.executar(
      () =>
        salvarAgendamento(
          { ...dados, valorCentavos, intervalo: repete ? Number(intervalo) : 1, fim: repete ? dados.fim : null },
          a?.id ?? null,
        ),
      onFechar,
    );
  }
  return (
    <form className={FORM} onSubmit={salvar}>
      <CamposDoMovimento dados={dados} onMudar={mudar} contas={contas} />
      <CampoDinheiro
        rotulo="Valor (R$)"
        placeholder="Ainda não sei"
        ajuda="Sem valor, aparece na lista e fica fora da previsão."
        valor={valor}
        onMudar={setValor}
      />
      <CampoData
        rotulo={repete ? "Primeiro vencimento" : "Vencimento"}
        required
        valor={dados.inicio}
        onMudar={(inicio) => mudar({ inicio })}
      />
      <div className="grid grid-cols-2 gap-3">
        <CampoEscolha
          rotulo="Repetição"
          opcoes={UNIDADES}
          valor={dados.unidade}
          onEscolher={(unidade) => mudar({ unidade })}
        />
        {repete && (
          <Campo
            rotulo={`A cada quantos ${PLURAL[dados.unidade as keyof typeof PLURAL]}`}
            type="number"
            required
            min={1}
            max={365}
            step={1}
            valor={intervalo}
            onMudar={setIntervalo}
          />
        )}
      </div>
      {repete && (
        <CampoData
          rotulo="Último dia (opcional)"
          min={dados.inicio}
          valor={dados.fim ?? ""}
          onMudar={(fim) => mudar({ fim: fim || null })}
        />
      )}
      <Rodape
        acao={acao}
        onExcluir={a ? () => acao.executar(() => excluirAgendamento(a.id), onFechar) : undefined}
        avisoAoExcluir="O que já foi pago continua. O que está em aberto sai da previsão, inclusive o vencido."
      />
    </form>
  );
}

const PLURAL = { dia: "dias", semana: "semanas", mes: "meses", ano: "anos" };
const SINGULAR = { dia: "Todo dia", semana: "Toda semana", mes: "Todo mês", ano: "Todo ano" };

export function descreverRepeticao({ unidade, intervalo, fim }: Omit<Agendamento, "id">) {
  if (unidade === "unico") return "Uma vez";
  const ate = fim ? `, até ${formatarData(fim, { day: "numeric", month: "short", year: "numeric" })}` : "";
  return `${intervalo === 1 ? SINGULAR[unidade] : `A cada ${intervalo} ${PLURAL[unidade]}`}${ate}`;
}
