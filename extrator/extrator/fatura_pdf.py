"""PDF de uma fatura da casa. Os valores chegam prontos, já como texto."""

import base64
import io
from xml.sax.saxutils import escape

from pydantic import BaseModel, ConfigDict
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

MARGEM = 18 * mm
# Os 6 pontos de recuo de cada lado são os do SimpleDocTemplate, para alinhar com os parágrafos.
LARGURA = A4[0] - 2 * MARGEM - 12
CINZA = colors.HexColor("#666666")
LINHA = colors.HexColor("#dddddd")
NORMAL = ParagraphStyle("normal", fontName="Helvetica", fontSize=9, leading=12)
DIREITA = ParagraphStyle("direita", parent=NORMAL, alignment=2)
APAGADO = ParagraphStyle("apagado", parent=NORMAL, textColor=CINZA)
TITULO = ParagraphStyle("titulo", fontName="Helvetica-Bold", fontSize=16, leading=20)
FORTE = ParagraphStyle("forte", parent=NORMAL, fontName="Helvetica-Bold")
FORTE_DIREITA = ParagraphStyle("forte-direita", parent=FORTE, alignment=2)


class Item(BaseModel):
    data: str
    descricao: str
    quem: str
    valor: str


class FaturaPdf(BaseModel):
    model_config = ConfigDict(extra="forbid")

    titulo: str
    detalhes: str
    # Rótulo e valor: total, parte de cada pessoa e gasto da casa.
    resumo: list[tuple[str, str]]
    itens: list[Item]
    total: str


def _p(texto: str, estilo: ParagraphStyle = NORMAL) -> Paragraph:
    # As fontes padrão do PDF só têm os caracteres do Windows-1252.
    return Paragraph(escape(texto.encode("cp1252", errors="replace").decode("cp1252")), estilo)


def montar(titulo: str, partes: list) -> dict:
    """O documento em A4, com o número em cada página."""
    arquivo = io.BytesIO()
    documento = SimpleDocTemplate(
        arquivo,
        pagesize=A4,
        leftMargin=MARGEM,
        rightMargin=MARGEM,
        topMargin=MARGEM,
        bottomMargin=MARGEM,
        title=titulo,
    )

    def rodape(tela, _):
        tela.setFont("Helvetica", 8)
        tela.setFillColor(CINZA)
        tela.drawRightString(A4[0] - MARGEM, 10 * mm, f"Página {tela.getPageNumber()}")

    documento.build(partes, onFirstPage=rodape, onLaterPages=rodape)
    return {"pdf": base64.b64encode(arquivo.getvalue()).decode()}


def tabela(linhas: list, larguras: list, *estilo: tuple) -> Table:
    """Repete o cabeçalho em cada página."""
    return Table(
        linhas,
        colWidths=larguras,
        repeatRows=1,
        style=TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (0, -1), 0),
                ("RIGHTPADDING", (-1, 0), (-1, -1), 0),
                ("LINEBELOW", (0, 0), (-1, 0), 0.8, colors.black),
                ("LINEBELOW", (0, 1), (-1, -2), 0.4, LINHA),
                *estilo,
            ]
        ),
    )


def gerar(entrada: bytes) -> dict:
    f = FaturaPdf.model_validate_json(entrada)
    resumo = Table(
        [[_p(r, APAGADO) for r, _ in f.resumo], [_p(v, FORTE) for _, v in f.resumo]],
        colWidths=[LARGURA / len(f.resumo)] * len(f.resumo),
        style=[("LEFTPADDING", (0, 0), (-1, -1), 0), ("TOPPADDING", (0, 1), (-1, 1), 0)],
    )
    linhas = [[_p("Data", FORTE), _p("Item", FORTE), _p("Quem paga", FORTE), _p("Valor (R$)", FORTE_DIREITA)]]
    linhas += [[_p(i.data), _p(i.descricao), _p(i.quem), _p(i.valor, DIREITA)] for i in f.itens]
    linhas.append([_p("Total", FORTE), "", "", _p(f.total, FORTE_DIREITA)])
    larguras = [22 * mm, 0, 42 * mm, 26 * mm]
    larguras[1] = LARGURA - sum(larguras)
    itens = tabela(linhas, larguras, ("LINEABOVE", (0, -1), (-1, -1), 0.8, colors.black))
    return montar(
        f.titulo,
        [_p(f.titulo, TITULO), _p(f.detalhes, APAGADO), Spacer(1, 5 * mm), resumo, Spacer(1, 5 * mm), itens],
    )
