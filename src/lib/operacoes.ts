import { CONTA_INVESTIMENTOS, type Transacao } from "./contas";

/*
 * Compra e venda de ativos. Quantidade e preço são inteiros com oito casas decimais, porque centavos
 * não bastam para cripto e cotas de fundo. Só os totais são arredondados para centavos.
 */

export type Operacao = {
  id: string;
  ativoId: string;
  tipo: "compra" | "venda";
  data: string;
  quantidade: number;
  /** Por unidade, na moeda do ativo. */
  preco: number;
  /** De onde saiu, ou para onde foi, o dinheiro. Nula quando a operação não mexe em nenhuma conta. */
  contaId: string | null;
  /** O total em reais, com taxas. Só existe junto da conta. */
  valorCentavos: number | null;
  /** A quantidade informada à mão no ativo já incluía esta operação. */
  jaContada: boolean;
};

/** Quantos reais valia uma unidade da moeda, com oito casas. O id é "moeda:data". */
export type Cambio = { id: string; moeda: string; data: string; taxa: number };

export type Preco = { id: string; ativoId: string; data: string; preco: number };

const CASAS = 8;
const ESCALA = 10 ** CASAS;
/** Ainda cabe em um número inteiro exato: 90 milhões de unidades. */
export const MAXIMO = 9e15;

export const paraEscala = (valor: number) => Math.round(valor * ESCALA);
export const deEscala = (escala: number) => escala / ESCALA;

/** Aceita "1.234,56", "17.13" e "0,00000001". Nulo se não for positivo ou tiver mais de oito casas. */
export function lerDecimal(texto: string): number | null {
  let t = texto.trim();
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replaceAll(".", "");
  const [, inteiro, fracao = ""] = /^(\d+)(?:[.,](\d{1,8}))?$/.exec(t) ?? [];
  if (inteiro === undefined) return null;
  const valor = Number(inteiro + fracao.padEnd(CASAS, "0"));
  return valor > 0 && valor <= MAXIMO ? valor : null;
}

export const formatarDecimal = (escala: number, minimo = 0) =>
  deEscala(escala).toLocaleString("pt-BR", { minimumFractionDigits: minimo, maximumFractionDigits: CASAS });

// O produto passa do que um number guarda com exatidão.
const dividir = (a: bigint, b: bigint) => Number((a + b / BigInt(2)) / b);
export const valorEmCentavos = (quantidade: number, preco: number) =>
  dividir(BigInt(quantidade) * BigInt(preco), BigInt(ESCALA) * BigInt(ESCALA / 100));

const comSinal = (o: Operacao) => (o.tipo === "compra" ? o.quantidade : -o.quantidade);
/** Quanto a operação mudou a quantidade gravada no ativo. */
export const efeitoNaQuantidade = (o: Operacao) => (o.jaContada ? 0 : comSinal(o));

/** Por data; no mesmo dia, as compras vêm antes das vendas. */
const emOrdem = (operacoes: Operacao[]) =>
  operacoes.toSorted((a, b) => a.data.localeCompare(b.data) || a.tipo.localeCompare(b.tipo));

/** Quanto havia antes da primeira operação. Negativo quando a quantidade foi reduzida à mão. */
export const quantidadeSemRegistro = (quantidade: number, operacoes: Operacao[]) =>
  quantidade - operacoes.reduce((s, o) => s + comSinal(o), 0);

export const quantidadeEm = (quantidade: number, operacoes: Operacao[], data: string) =>
  quantidade - operacoes.filter((o) => o.data > data).reduce((s, o) => s + comSinal(o), 0);

/** Verdadeiro se alguma venda, na data dela, passa do que havia. */
export function vendeuSemTer(quantidade: number, operacoes: Operacao[]) {
  let havia = quantidadeSemRegistro(quantidade, operacoes);
  return emOrdem(operacoes).some((o) => (havia += comSinal(o)) < 0);
}

/**
 * Preço médio das compras registradas e resultado das vendas, em centavos da moeda do ativo. O que já
 * existia sem registro não tem preço de compra: sai primeiro na venda e não conta como ganho nem perda.
 */
export function calcularPosicao(quantidade: number, operacoes: Operacao[]) {
  let semCusto = Math.max(0, quantidadeSemRegistro(quantidade, operacoes));
  let comCusto = 0;
  let precoMedio = 0;
  let realizado = 0;
  for (const o of emOrdem(operacoes)) {
    if (o.tipo === "compra") {
      const custo = BigInt(comCusto) * BigInt(precoMedio) + BigInt(o.quantidade) * BigInt(o.preco);
      comCusto += o.quantidade;
      precoMedio = dividir(custo, BigInt(comCusto));
    } else {
      const daParteSemCusto = Math.min(semCusto, o.quantidade);
      const vendida = Math.min(comCusto, o.quantidade - daParteSemCusto);
      semCusto -= daParteSemCusto;
      comCusto -= vendida;
      realizado += valorEmCentavos(vendida, o.preco) - valorEmCentavos(vendida, precoMedio);
    }
  }
  return { semCusto, comCusto, precoMedio: comCusto > 0 ? precoMedio : null, realizado };
}

/** O preço que valia na data. Antes do primeiro conhecido, usa o primeiro; sem nenhum, o atual. */
export function precoEm(precos: Preco[], operacoes: Operacao[], data: string, atual: number) {
  // No mesmo dia, o preço informado vale mais que o da operação, por vir depois na lista.
  const conhecidos = [...operacoes, ...precos].sort((a, b) => a.data.localeCompare(b.data));
  return (conhecidos.findLast((p) => p.data <= data) ?? conhecidos.at(0))?.preco ?? atual;
}

/** A cotação de uma moeda que valia na data. Antes do primeiro conhecido, usa o primeiro; sem nenhum, o atual. */
export function cambioEm(cambios: Cambio[], data: string, atual: number) {
  const emOrdemDeData = cambios.toSorted((a, b) => a.data.localeCompare(b.data));
  const conhecido = emOrdemDeData.findLast((c) => c.data <= data) ?? emOrdemDeData.at(0);
  return conhecido ? deEscala(conhecido.taxa) : atual;
}

/** Comprar troca dinheiro por ativo. Para as contas, é uma transferência, não um gasto. */
export function comoTransacao(o: Operacao, nome: string): Transacao[] {
  if (o.contaId === null || o.valorCentavos === null) return [];
  const compra = o.tipo === "compra";
  return [
    {
      id: o.id,
      data: o.data,
      tipo: "transferencia",
      descricao: `${compra ? "Compra" : "Venda"} de ${nome}`,
      valorCentavos: o.valorCentavos,
      contaId: compra ? o.contaId : CONTA_INVESTIMENTOS,
      contaDestinoId: compra ? CONTA_INVESTIMENTOS : o.contaId,
      pilarId: null,
    },
  ];
}
