import type { Conta } from "@/lib/contas";
import type { EscolhaDeEnvio, GrupoDeEnvio, TransacaoLida } from "@/lib/extrator";
import type { Fatura } from "@/lib/faturas";
import type { Lancamento } from "@/lib/financas";
import type { salvarItens } from "./banco";

/** Limite de itens de uma fatura, em validar.ts. */
const ITENS_MAXIMO = 1000;
const MUDARAM = "Os dados mudaram. Feche o painel e abra de novo.";

export type GrupoLido = Omit<GrupoDeEnvio, "itens"> & { transacoes: TransacaoLida[] };

export const identificadorDe = (t: TransacaoLida) => t.descricao_original.slice(0, 300);

/** O que gravar para os grupos escolhidos, ou a mensagem do que impede. */
export function montarItens(
  novos: GrupoLido[],
  escolhas: EscolhaDeEnvio[],
  {
    mesesCasa,
    contas,
    descrever,
  }: { mesesCasa: { id: string }[]; contas: Pick<Conta, "id">[]; descrever: (t: TransacaoLida) => string },
) {
  const itens: Parameters<typeof salvarItens>[0] = [];
  const valor = (t: TransacaoLida) => Math.abs(t.valor_centavos) / 100;

  for (const { id: escolhido, contaId: pedida, fatura } of escolhas) {
    const grupo = novos.find((g) => g.id === escolhido);
    if (!grupo) return MUDARAM;
    // Com uma conta só, não há o que perguntar.
    const contaId = pedida ?? (contas.length === 1 ? contas[0].id : null);
    if (contaId === null) return "Escolha a conta de cada grupo.";
    if (!contas.some((c) => c.id === contaId)) return "Esta conta não existe mais.";

    if (grupo.destino === "planejamento") {
      grupo.transacoes.forEach((t, i) =>
        itens.push({
          colecao: "lancamentos",
          item: {
            id: `${grupo.id}-${i}`,
            data: t.data,
            tipo: t.tipo === "entrada" ? "entrada" : "saida",
            valor: valor(t),
            descricao: descrever(t),
            contaId,
          } satisfies Lancamento,
        }),
      );
      continue;
    }
    if (!fatura?.nome.trim()) return "Informe o nome, o mês, o vencimento e quem paga cada fatura.";
    if (!mesesCasa.some((m) => m.id === fatura.mes)) return "Escolha um mês do planejamento da casa.";
    if (grupo.transacoes.length > ITENS_MAXIMO)
      return `A fatura ${fatura.nome} passa de ${ITENS_MAXIMO} itens. Divida o arquivo em partes.`;
    if (fatura.pilares.length !== grupo.transacoes.length) return MUDARAM;
    itens.push({
      colecao: "faturas",
      item: {
        id: grupo.id,
        nome: fatura.nome.trim(),
        mes: fatura.mes,
        vencimento: fatura.vencimento,
        pagoPor: [],
        contaId,
        itens: grupo.transacoes.map((t, i) => ({
          id: `${grupo.id}-${i}`,
          data: t.data,
          descricao: descrever(t),
          identificador: identificadorDe(t),
          valor: valor(t),
          pilarId: fatura.pilares[i] ?? undefined,
          pessoas: fatura.pessoas,
          casa: fatura.casa,
        })),
      } satisfies Fatura,
    });
  }
  return itens;
}
