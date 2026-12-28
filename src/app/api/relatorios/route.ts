import type { NextRequest } from "next/server";
import { io } from "next/cache";

import { dataLocal } from "@/lib/financas";
import { descreverFiltros, descreverIntervalo, formatarCelula, lerConsulta, paraCsv } from "@/lib/relatorios";
import { ErroDoExtrator, gerarPdfDoRelatorio } from "@/server/extrator";
import { gerarRelatorio, lerOpcoes } from "@/server/relatorios";

const arquivo = (corpo: BodyInit, tipo: string) =>
  new Response(corpo, { headers: { "Content-Type": tipo, "Cache-Control": "no-store" } });

/** O relatório do endereço, em CSV (uma linha por transação) ou, com formato=pdf, em PDF. */
export async function GET(request: NextRequest) {
  await io();
  const { searchParams } = request.nextUrl;
  const consulta = lerConsulta(
    Object.fromEntries([...new Set(searchParams.keys())].map((nome) => [nome, searchParams.getAll(nome)])),
  );
  const { relatorio: r, detalhes } = gerarRelatorio(consulta, dataLocal());
  if (!r.intervalo || r.vazio) return Response.json({ erro: "Não há movimentos no período." }, { status: 404 });
  if (searchParams.get("formato") !== "pdf") return arquivo(paraCsv(detalhes), "text/csv; charset=utf-8");

  const filtros = descreverFiltros(consulta, lerOpcoes());
  try {
    const pdf = await gerarPdfDoRelatorio({
      titulo: r.titulo,
      detalhes: [descreverIntervalo(r.intervalo), filtros && `Filtros: ${filtros}`].filter(Boolean).join(". "),
      figuras: r.figuras.map((f) => [f.rotulo, formatarCelula(f.valor, { nome: f.rotulo, formato: "dinheiro" })]),
      grafico: {
        ...r.grafico,
        pontos: r.grafico.pontos.map((p) => ({ rotulo: p.curto, valores: p.valores })),
      },
      colunas: r.colunas.map((c) => ({ nome: c.nome, direita: c.formato !== "texto" })),
      linhas: r.linhas.map((linha) => linha.map((v, i) => formatarCelula(v, r.colunas[i]))),
      nota: [r.aviso, r.nota].filter(Boolean).join(" "),
    });
    return arquivo(new Uint8Array(pdf), "application/pdf");
  } catch (erro) {
    if (!(erro instanceof ErroDoExtrator)) throw erro;
    return Response.json({ erro: erro.message }, { status: 500 });
  }
}
