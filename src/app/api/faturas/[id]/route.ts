import type { NextRequest } from "next/server";
import { io } from "next/cache";

import { resumoDaFatura, totalDosItens } from "@/lib/faturas";
import { emCentavos, formatarCentavos, formatarData } from "@/lib/financas";
import { lerDados } from "@/server/banco";
import { ErroDoExtrator, gerarPdfDaFatura } from "@/server/extrator";

/** PDF da fatura como está no banco, com as correções do usuário. */
export async function GET(_: NextRequest, { params }: RouteContext<"/api/faturas/[id]">) {
  await io();
  const { id } = await params;
  const fatura = lerDados().faturas.find((f) => f.id === id);
  if (!fatura) return Response.json({ erro: "Fatura não encontrada" }, { status: 404 });

  const mes = formatarData(`${fatura.mes}-01`, { month: "long", year: "numeric" });
  const vencimento = formatarData(fatura.vencimento, { dateStyle: "short" });
  try {
    const pdf = await gerarPdfDaFatura({
      titulo: fatura.nome,
      detalhes: `Fatura de ${mes}, vence em ${vencimento}`,
      resumo: resumoDaFatura(fatura).map(([rotulo, valor]) => [rotulo, formatarCentavos(valor)]),
      itens: fatura.itens.map((i) => ({
        data: i.data ? formatarData(i.data, { dateStyle: "short" }) : "",
        descricao: i.descricao,
        quem: i.casa ? "Gasto da casa" : i.pessoas.join(", "),
        valor: formatarCentavos(emCentavos(i.valor)),
      })),
      total: formatarCentavos(totalDosItens(fatura.itens)),
    });
    return new Response(new Uint8Array(pdf), {
      headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" },
    });
  } catch (erro) {
    if (!(erro instanceof ErroDoExtrator)) throw erro;
    return Response.json({ erro: erro.message }, { status: 500 });
  }
}
