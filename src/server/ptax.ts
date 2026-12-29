import { paraEscala } from "@/lib/operacoes";
import { data as validarData, decimalPositivo, lista, numero, objeto, texto } from "./validar";

/* Cotações do Banco Central (PTAX), públicas e sem cadastro. Só o código da moeda e as datas saem do computador. */

const SERVICO =
  "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaPeriodo(moeda=@moeda,dataInicial=@de,dataFinalCotacao=@ate)";

export type Cotacao = { data: string; taxa: number };

/** A última cotação de venda publicada, ou nulo se não houver nenhuma. Lança erro se a resposta for inválida. */
export function lerPtax(resposta: unknown): Cotacao | null {
  const { value } = objeto({ value: lista(objeto({ cotacaoVenda: numero, dataHoraCotacao: texto })) })(resposta, "ptax");
  const ultima = (value as { cotacaoVenda: number; dataHoraCotacao: string }[])
    .toSorted((a, b) => a.dataHoraCotacao.localeCompare(b.dataHoraCotacao))
    .at(-1);
  if (!ultima) return null;
  return {
    data: validarData(ultima.dataHoraCotacao.slice(0, 10), "data") as string,
    taxa: decimalPositivo(paraEscala(ultima.cotacaoVenda), "taxa") as number,
  };
}

export async function buscarPtax(moeda: string, de: string, ate: string) {
  const dia = (d: string) => `'${d.slice(5, 7)}-${d.slice(8)}-${d.slice(0, 4)}'`;
  const url = `${SERVICO}?@moeda='${moeda}'&@de=${dia(de)}&@ate=${dia(ate)}&$format=json`;
  const resposta = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!resposta.ok) throw new Error(`Banco Central respondeu ${resposta.status}`);
  return lerPtax(await resposta.json());
}
