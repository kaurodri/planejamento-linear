import { useState } from "react";

import type { Opcao } from "@/components/extrator/escolha";
import { useAcao } from "@/components/wizard/use-acao";
import type { Agendamento, ContaAPagar } from "@/lib/agendamentos";
import { CONTA_PRINCIPAL, type Conta, type Transacao } from "@/lib/contas";
import { formatarCentavos, formatarData, lerCentavos } from "@/lib/financas";
import {
  excluirAgendamento,
  excluirConta,
  excluirTransacao,
  marcarComoPaga,
  salvarAgendamento,
  salvarConta,
  salvarTransacao,
} from "@/server/acoes-contas";
import { Campo, CampoData, CampoDinheiro, CampoEscolha, CamposDoMovimento, Rodape } from "./pecas";

const FORM = "flex flex-col gap-5 p-4";
const SEM_VALOR = "Informe um valor maior que zero, como 1.234,56.";
const emTexto = (centavos: number | null | undefined) => (centavos == null ? "" : formatarCentavos(centavos));

export function FormPagar({ conta, hoje, onFechar }: { conta: ContaAPagar; hoje: string; onFechar: () => void }) {
  const acao = useAcao();
  const [valor, setValor] = useState(emTexto(conta.valor));
  // Uma conta vencida costuma ter sido paga no dia dela; uma antecipada, hoje.
  const [data, setData] = useState(conta.vencimento < hoje ? conta.vencimento : hoje);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const lido = lerCentavos(valor);
    if (lido === null || lido <= 0) return acao.setErro(SEM_VALOR);
    acao.executar(() => marcarComoPaga(conta.alvo!, lido, data), onFechar);
  }
  return (
    <form className={FORM} onSubmit={salvar}>
      <CampoDinheiro rotulo="Valor (R$)" valor={valor} onMudar={setValor} />
      <CampoData rotulo="Data" required valor={data} onMudar={setData} />
      <Rodape acao={acao} salvar="Confirmar" />
    </form>
  );
}

export function FormConta({ conta, onFechar }: { conta: Conta | null; onFechar: () => void }) {
  const acao = useAcao();
  const principal = conta?.id === CONTA_PRINCIPAL;
  const [nome, setNome] = useState(conta?.nome ?? "");
  const [tipo, setTipo] = useState<Conta["tipo"]>(conta?.tipo ?? "banco");
  const [saldo, setSaldo] = useState(formatarCentavos(conta?.saldoInicialCentavos ?? 0));

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const saldoInicialCentavos = lerCentavos(saldo);
    if (saldoInicialCentavos === null) return acao.setErro("Informe um saldo, como 1.234,56 ou -50,00.");
    acao.executar(() => salvarConta({ nome, tipo, moeda: "BRL", saldoInicialCentavos }, conta?.id ?? null), onFechar);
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
        onEscolher={setTipo}
      />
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

export function FormTransacao({
  transacao: t,
  contas,
  dataPadrao,
  onFechar,
}: {
  transacao: Transacao | null;
  contas: Conta[];
  dataPadrao: string;
  onFechar: () => void;
}) {
  const acao = useAcao();
  const [dados, setDados] = useState<Omit<Transacao, "id" | "valorCentavos">>(
    t ?? {
      tipo: "transferencia",
      contaId: contas[0].id,
      contaDestinoId: contas[1].id,
      data: dataPadrao,
      descricao: "",
      pilarId: null,
    },
  );
  const [valor, setValor] = useState(emTexto(t?.valorCentavos));
  const mudar = (mudanca: Partial<typeof dados>) => setDados({ ...dados, ...mudanca });

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const valorCentavos = lerCentavos(valor);
    if (valorCentavos === null || valorCentavos <= 0) return acao.setErro(SEM_VALOR);
    acao.executar(() => salvarTransacao({ ...dados, valorCentavos }, t?.id ?? null), onFechar);
  }
  return (
    <form className={FORM} onSubmit={salvar}>
      <CamposDoMovimento dados={dados} onMudar={mudar} contas={contas} semPrincipal />
      <CampoDinheiro rotulo="Valor (R$)" valor={valor} onMudar={setValor} />
      <CampoData rotulo="Data" required valor={dados.data} onMudar={(data) => mudar({ data })} />
      {dados.tipo !== "transferencia" && (
        <p className="text-xs text-muted-foreground">
          Entradas e saídas da conta principal são lançadas no Planejamento do Kauan.
        </p>
      )}
      <Rodape
        acao={acao}
        onExcluir={t ? () => acao.executar(() => excluirTransacao(t.id), onFechar) : undefined}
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
