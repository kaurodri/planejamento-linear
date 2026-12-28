import { diasEntre } from "@/lib/envelopes";
import { listarMeses, somarMeses, ultimoDia } from "@/lib/financas";
import { valorDoAtivo } from "@/lib/investimentos";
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
  const { cambio } = lerTabela("config")[0];
  const cambios = lerTabela("cambios");
  const instituicoes = lerTabela("instituicoes").map(({ nome, moeda, classes }) => ({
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
            moeda: inst.moeda,
            suas: operacoesPorAtivo.get(ativo.id) ?? [],
            precos: (precosPorAtivo.get(ativo.id) ?? []).sort((a, b) => a.data.localeCompare(b.data)),
          },
        ]
      : [];
  });

  /** O valor da carteira no fim do dia, em centavos de real e pelo dólar da data. */
  function valorEm(data: string, hoje: string) {
    const doDia = cambioEm(cambios, data, cambio);
    return itens.reduce((soma, { ativo, moeda, suas, precos }) => {
      if (data >= hoje) return soma + valorDoAtivo(ativo, moeda, cambio);
      const quantidade = Math.max(0, quantidadeEm(paraEscala(ativo.quantidade), suas, data));
      const preco = precoEm(precos, suas, data, paraEscala(ativo.preco));
      return soma + valorDoAtivo({ quantidade: deEscala(quantidade), preco: deEscala(preco) }, moeda, doDia);
    }, 0);
  }
  return { cambio, cambios, instituicoes, operacoes, itens, valorEm };
}

/** Carteira, patrimônio e histórico. Valores em centavos de real; preços na moeda da instituição. */
export function lerInvestimentos(hoje: string) {
  return naMesmaLeitura(() => {
    const { cambio, cambios, instituicoes, operacoes, itens: daCarteira, valorEm } = lerCarteira();

    const ativos = daCarteira.map(({ ativo, moeda, suas, precos }) => {
      const quantidade = paraEscala(ativo.quantidade);
      const preco = paraEscala(ativo.preco);
      const { semCusto, comCusto, precoMedio, realizado } = calcularPosicao(quantidade, suas);
      const emReais = (centavos: number) => Math.round(centavos * (moeda === "USD" ? cambio : 1));
      const precoDe = precos.at(-1)?.data ?? null;
      return {
        id: ativo.id,
        nome: ativo.nome,
        instituicao: ativo.instituicao,
        classe: ativo.classe,
        tipo: ativo.tipo ?? null,
        vencimento: ativo.vencimento ?? null,
        moeda,
        quantidade,
        preco,
        /** Nula quando o preço nunca foi informado com data. */
        precoDe,
        precoAntigo: quantidade > 0 && (precoDe === null || diasEntre(precoDe, hoje) > DIAS_DO_PRECO),
        valor: valorDoAtivo(ativo, moeda, cambio),
        semCusto,
        precoMedio,
        /** Só da parte com preço de compra conhecido, pelo dólar de hoje. */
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
      cambio,
      /** Do mais recente para o mais antigo. */
      cambios: cambios.toSorted((a, b) => b.id.localeCompare(a.id)),
      instituicoes,
      contasDisponiveis: lerTabela("contas").map(({ id, nome }) => ({ id, nome })),
      ativos,
      operacoes: operacoes.filter((o) => ativos.some((a) => a.id === o.ativoId)),
      contas,
      carteira,
      patrimonio: contas + carteira,
      /** A carteira no fim de cada mês encerrado, calculada na hora e pelo dólar da data. */
      historico: listarMeses(primeira.slice(0, 7), somarMeses(mes, -1)).map((m) => ({
        mes: m,
        valor: valorEm(`${m}-${ultimoDia(m)}`, hoje),
      })),
    };
  });
}

export type VisaoDosInvestimentos = ReturnType<typeof lerInvestimentos>;
export type AtivoDaCarteira = VisaoDosInvestimentos["ativos"][number];
