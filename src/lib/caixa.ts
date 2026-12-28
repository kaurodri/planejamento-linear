import {
  CONTA_PRINCIPAL,
  contasDoTotal,
  efeitoNaConta,
  efeitoNoTotal,
  telaDaTransacao,
  type Conta,
  type Transacao,
} from "./contas";
import type { Config, Dados } from "./dados";
import { calcularMeses, emCentavos, type Lancamento, type Periodo } from "./financas";
import { lancamentosDeOutrasTelas } from "./linha-do-tempo";

/** O que passa pelas contas, de qualquer origem, no mesmo formato. */
export type MovimentoDeCaixa = Transacao & {
  /** Tabela e id de origem, como "lancamentos:l1". */
  ref: string;
  /** Tela em que o movimento é editado. */
  href: string;
  /** Vence no dia, mas não foi marcado como pago. */
  pendente: boolean;
  /** O registro de origem; nulo no que vem das contas do Wizard. */
  lancamento: Lancamento | null;
};

type Fontes = Pick<Dados, "lancamentos" | "recorrentes" | "faturas"> & {
  periodo: Periodo;
  transacoes: Transacao[];
};

const telaDoLancamento = ({ origem }: Lancamento) =>
  !origem ? "/" : "href" in origem ? origem.href : "/recorrentes";

/**
 * Fonte única do caixa. Os recorrentes vêm de todo o período e as outras origens, como foram lidas:
 * quem chama escolhe as datas.
 */
export function montarCaixa(f: Fontes, pessoa: string): MovimentoDeCaixa[] {
  const converter = (tabela: string, lancamentos: Lancamento[]) =>
    lancamentos.map((l): MovimentoDeCaixa => ({
      id: l.id,
      ref: `${tabela}:${l.id}`,
      data: l.data,
      descricao: l.descricao,
      tipo: l.tipo === "saida" ? "saida" : "entrada",
      valorCentavos: emCentavos(l.valor),
      contaId: l.contaId ?? CONTA_PRINCIPAL,
      contaDestinoId: null,
      pilarId: null,
      href: telaDoLancamento(l),
      pendente: l.pendente ?? false,
      lancamento: l,
    }));
  return [
    ...converter("lancamentos", f.lancamentos),
    ...converter("recorrentes", lancamentosDeOutrasTelas(pessoa, f.recorrentes, [], f.periodo)),
    ...converter("faturas", lancamentosDeOutrasTelas(pessoa, [], f.faturas, f.periodo)),
    ...f.transacoes.map((t) => ({
      ...t,
      ref: `transacoes:${t.id}`,
      href: telaDaTransacao(t),
      pendente: t.prevista ?? false,
      lancamento: null,
    })),
  ];
}

/** Se o movimento já aconteceu. O que venceu antes do corte conta, mesmo sem marcação (STM-FR-02). */
export const estaConfirmado = (m: MovimentoDeCaixa, hoje: string, confirmarDesde: string) =>
  m.data <= hoje && (!m.pendente || m.data < confirmarDesde);

/** O que venceu até hoje e não foi pago, na conta. A principal não conta o que vem antes do período. */
export const emAberto = (
  caixa: MovimentoDeCaixa[],
  contaId: string,
  hoje: string,
  { periodo, confirmarDesde }: Pick<Config, "periodo" | "confirmarDesde">,
) =>
  caixa
    .filter((m) => m.data <= hoje && !estaConfirmado(m, hoje, confirmarDesde))
    .filter((m) => contaId !== CONTA_PRINCIPAL || m.data >= `${periodo.inicio}-01`)
    .reduce((s, m) => s + efeitoNaConta(m, contaId), 0);

/** O que a linha do tempo precisa além de Dados. Veja lerContasDaLinha, em server/periodo.ts. */
export type ContasDaLinha = {
  /** Com o saldo na véspera do período. */
  contas: (Pick<Conta, "id" | "nome" | "somar"> & { saldoDePartida: number })[];
  transacoes: Transacao[];
};

/** A linha do tempo: os movimentos de todas as contas e os meses com o total das que são somadas. */
export function montarLinha(
  { lancamentos, recorrentes, faturas, config }: Pick<Dados, "lancamentos" | "recorrentes" | "faturas" | "config">,
  { contas, transacoes }: ContasDaLinha,
  pessoa: string,
) {
  const { periodo } = config[0];
  const caixa = montarCaixa({ lancamentos, recorrentes, faturas, periodo, transacoes }, pessoa);
  const somadas = contasDoTotal(contas);
  const noTotal = caixa.flatMap((m): Lancamento[] => {
    const efeito = efeitoNoTotal(m, somadas);
    if (efeito === 0) return [];
    return [
      {
        id: m.id,
        data: m.data,
        descricao: m.descricao,
        tipo: efeito < 0 ? "saida" : m.lancamento?.tipo === "diario" ? "diario" : "entrada",
        valor: Math.abs(efeito) / 100,
      },
    ];
  });
  const partida = contas.filter((c) => c.somar).reduce((s, c) => s + c.saldoDePartida, 0);
  return { caixa, somadas, meses: calcularMeses(noTotal, { ...periodo, saldoInicial: partida / 100 }) };
}

/** O saldo de cada conta no fim do dia. */
export function saldosNoDia(
  { caixa, meses }: ReturnType<typeof montarLinha>,
  contas: ContasDaLinha["contas"],
  data: string,
) {
  const inicio = `${meses[0].id}-01`;
  const ate = caixa.filter((m) => m.data >= inicio && m.data <= data);
  return contas.map(({ id, nome, somar, saldoDePartida }) => ({
    id,
    nome,
    somar,
    saldo: ate.reduce((s, m) => s + efeitoNaConta(m, id), saldoDePartida),
  }));
}

/** O total de hoje, com e sem o que venceu e não foi pago. Nulo quando hoje está fora do período. */
export function saldosDeHoje(
  { caixa, somadas, meses }: ReturnType<typeof montarLinha>,
  config: Pick<Config, "periodo" | "confirmarDesde">,
  hoje: string,
) {
  const previsto = meses.find((m) => hoje.startsWith(m.id))?.dias.find((d) => d.data === hoje)?.saldo;
  if (previsto === undefined) return null;
  return { previsto, confirmado: somadas.reduce((s, id) => s - emAberto(caixa, id, hoje, config), previsto) };
}
