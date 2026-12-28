import { diasEntre } from "@/lib/envelopes";
import { listarMeses, somarMeses, ultimoDia } from "@/lib/financas";
import { acharMoeda, valorDoAtivo } from "@/lib/investimentos";
import {
  calcularPosicao,
  cambioEm,
  deEscala,
  paraEscala,
  precoEm,
  quantidadeEm,
  quantidadeSemRegistro,
  valorEmCentavos,
} from "@/lib/operacoes";
import { montarWizard } from "@/lib/wizard";
import { lerTabela, naMesmaLeitura } from "./banco";
import { DONO } from "@/lib/perfis";
import { lerPeriodo } from "./periodo";

/** Depois de quantos dias um preço informado à mão é mostrado como antigo. */
const DIAS_DO_PRECO = 30;

/** Os ativos com as operações e os preços de cada um. */
export function lerCarteira() {
  const cambiosPorMoeda = Map.groupBy(lerTabela("cambios"), (c) => c.moeda);
  const moedas = lerTabela("moedas").map((m) => ({
    ...m,
    /** Do mais recente para o mais antigo. */
    cambios: (cambiosPorMoeda.get(m.id) ?? []).sort((a, b) => b.data.localeCompare(a.data)),
  }));
  const instituicoes = lerTabela("instituicoes").map(({ id, nome, moeda, classes }) => ({
    id,
    nome,
    moeda,
    classes: classes.map((c) => c.nome),
  }));
  const operacoes = lerTabela("operacoes").sort((a, b) => b.data.localeCompare(a.data));
  const operacoesPorAtivo = Map.groupBy(operacoes, (o) => o.ativoId);
  const precosPorAtivo = Map.groupBy(lerTabela("precos"), (p) => p.ativoId);

  // Um ativo de instituição excluída não aparece na carteira do Kauan; aqui também não.
  const itens = lerTabela("ativos").flatMap((ativo) => {
    const inst = instituicoes.find((i) => i.nome === ativo.instituicao && i.classes.includes(ativo.classe));
    return inst
      ? [
          {
            ativo,
            moeda: acharMoeda(moedas, ativo.moeda),
            suas: operacoesPorAtivo.get(ativo.id) ?? [],
            precos: (precosPorAtivo.get(ativo.id) ?? []).sort((a, b) => a.data.localeCompare(b.data)),
          },
        ]
      : [];
  });

  /** O valor da carteira no fim do dia, em centavos de real e pela cotação da data. */
  function valorEm(data: string, hoje: string) {
    const doDia = new Map(moedas.map((m) => [m.id, cambioEm(m.cambios, data, m.taxa)]));
    return itens.reduce((soma, { ativo, moeda, suas, precos }) => {
      if (data >= hoje) return soma + valorDoAtivo(ativo, moeda.taxa);
      const quantidade = Math.max(0, quantidadeEm(paraEscala(ativo.quantidade), suas, data));
      const preco = precoEm(precos, suas, data, paraEscala(ativo.preco));
      return soma + valorDoAtivo({ quantidade: deEscala(quantidade), preco: deEscala(preco) }, doDia.get(moeda.id) ?? moeda.taxa);
    }, 0);
  }
  return { moedas, instituicoes, operacoes, itens, valorEm };
}

/** Carteira, patrimônio e histórico. Valores em centavos de real; preços na moeda do ativo. */
export function lerInvestimentos(hoje: string) {
  return naMesmaLeitura(() => {
    const { moedas, instituicoes, operacoes, itens: daCarteira, valorEm } = lerCarteira();

    const ativos = daCarteira.map(({ ativo, moeda, suas, precos }) => {
      const quantidade = paraEscala(ativo.quantidade);
      const preco = paraEscala(ativo.preco);
      const { semCusto, comCusto, precoMedio, realizado } = calcularPosicao(quantidade, suas);
      const emReais = (centavos: number) => Math.round(centavos * moeda.taxa);
      const precoDe = precos.at(-1)?.data ?? null;
      return {
        id: ativo.id,
        nome: ativo.nome,
        instituicao: ativo.instituicao,
        classe: ativo.classe,
        tipo: ativo.tipo ?? null,
        vencimento: ativo.vencimento ?? null,
        moeda: moeda.id,
        simbolo: moeda.simbolo,
        quantidade,
        preco,
        /** Nula quando o preço nunca foi informado com data. */
        precoDe,
        precoAntigo: quantidade > 0 && (precoDe === null || diasEntre(precoDe, hoje) > DIAS_DO_PRECO),
        valor: valorDoAtivo(ativo, moeda.taxa),
        semCusto,
        precoMedio,
        /** Só da parte com preço de compra conhecido, pela cotação de hoje. */
        ganho:
          precoMedio === null
            ? null
            : emReais(valorEmCentavos(comCusto, preco) - valorEmCentavos(comCusto, precoMedio)),
        realizado: emReais(realizado),
        /** A quantidade foi reduzida à mão para menos do que as compras registradas. */
        divergente: quantidadeSemRegistro(quantidade, suas) < 0,
        temOperacoes: suas.length > 0,
      };
    });

    const mes = hoje.slice(0, 7);
    const contas = montarWizard(lerPeriodo(mes, hoje), DONO, hoje).contas.reduce((s, c) => s + c.saldoHoje!, 0);
    const carteira = ativos.reduce((s, a) => s + a.valor, 0);
    const primeira = daCarteira
      .flatMap(({ suas, precos }) => [...suas, ...precos].map((x) => x.data))
      .reduce((m, d) => (d < m ? d : m), hoje);

    return {
      hoje,
      moedas,
      instituicoes,
      contasDisponiveis: lerTabela("contas").map(({ id, nome }) => ({ id, nome })),
      ativos,
      operacoes: operacoes.filter((o) => ativos.some((a) => a.id === o.ativoId)),
      contas,
      carteira,
      patrimonio: contas + carteira,
      /** A carteira no fim de cada mês encerrado, calculada na hora e pela cotação da data. */
      historico: listarMeses(primeira.slice(0, 7), somarMeses(mes, -1)).map((m) => ({
        mes: m,
        valor: valorEm(`${m}-${ultimoDia(m)}`, hoje),
      })),
    };
  });
}

export type VisaoDosInvestimentos = ReturnType<typeof lerInvestimentos>;
export type AtivoDaCarteira = VisaoDosInvestimentos["ativos"][number];
