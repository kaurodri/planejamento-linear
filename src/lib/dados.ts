import type { MesCasa, VencimentoDaCasa } from "./casa";
import { moverCompra, renomearSecao, type Compra } from "./compras";
import type { Fatura } from "./faturas";
import type { Lancamento, Periodo } from "./financas";
import type { Ativo, Instituicao, Milhas, Moeda } from "./investimentos";
import type { Orcamento } from "./orcamentos";
import type { Parcela } from "./parcelas";
import type { Gasto, Plano } from "./pilares";
import { comAusencias, type Recorrente } from "./recorrentes";

export type Config = {
  id: "geral";
  /** Com quantos dias de antecedência o Wizard avisa um vencimento. */
  diasDeAviso: number;
  /** AAAA-MM-DD. O que venceu antes conta como confirmado, mesmo sem estar marcado como pago. */
  confirmarDesde: string;
  /** O dia em que cada morador deve pagar a contribuição, e desde quando. Quem não está na lista não tem prazo. */
  vencimentosDaCasa?: VencimentoDaCasa[] | null;
  periodo: Periodo & { exibir: { de: string; ate: string } };
};

/** Tudo o que a plataforma guarda. Cada chave é uma tabela do banco. */
export type Dados = {
  /** Só os avulsos; os que vêm de outras telas são calculados. */
  lancamentos: Lancamento[];
  recorrentes: Recorrente[];
  faturas: Fatura[];
  planos: Plano[];
  orcamentos: Orcamento[];
  /** Um gasto pode estar em um pilar, em um orçamento ou nos dois. */
  gastos: Gasto[];
  parcelas: Parcela[];
  mesesCasa: MesCasa[];
  compras: Compra[];
  /** Todas menos o real. */
  moedas: Moeda[];
  instituicoes: Instituicao[];
  ativos: Ativo[];
  milhas: Milhas[];
  config: Config[];
};

export type NomeColecao = keyof Dados;

export type Mudanca =
  | { [C in NomeColecao]: { tipo: "salvar"; colecao: C; item: Dados[C][number] } }[NomeColecao]
  | { tipo: "excluir"; colecao: NomeColecao; id: string }
  /** Muda a prioridade de um item na seção dele; os outros andam. */
  | { tipo: "mover"; colecao: "compras"; id: string; posicao: number }
  /** Muda a seção de todos os itens de uma vez. */
  | { tipo: "renomearGrupo"; colecao: "compras"; de: string; para: string };

/** Aplica a mudança na tela antes da resposta do servidor, com as mesmas regras do banco. */
export function aplicarMudanca(dados: Dados, m: Mudanca): Dados {
  if (m.tipo === "renomearGrupo")
    return { ...dados, compras: renomearSecao(dados.compras, m.de, m.para) };
  if (m.tipo === "mover") return { ...dados, compras: moverCompra(dados.compras, m.id, m.posicao) };
  const lista: { id: string }[] = dados[m.colecao];
  if (m.tipo === "salvar") {
    const existe = lista.some((x) => x.id === m.item.id);
    const novos: Dados = {
      ...dados,
      [m.colecao]: existe
        ? lista.map((x) => (x.id === m.item.id ? m.item : x))
        : [...lista, m.item],
    };
    return m.colecao === "mesesCasa" || m.colecao === "recorrentes"
      ? { ...novos, recorrentes: comAusencias(novos.recorrentes, novos.mesesCasa) }
      : novos;
  }
  const novos = { ...dados, [m.colecao]: lista.filter((x) => x.id !== m.id) };
  // Sem o orçamento, o gasto continua no pilar dele; sem pilar, vai embora junto.
  if (m.colecao === "orcamentos")
    novos.gastos = dados.gastos
      .filter((g) => g.orcamentoId !== m.id || g.pilarId !== null)
      .map((g) => (g.orcamentoId === m.id ? { ...g, orcamentoId: null } : g));
  return novos;
}
