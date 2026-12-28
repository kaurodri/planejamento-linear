"""PDF de um relatório do Wizard. A tabela chega como texto; o gráfico, em centavos."""

import math
from typing import Literal

from pydantic import BaseModel, ConfigDict
from reportlab.graphics.shapes import Circle, Drawing, Line, PolyLine, Rect, String
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import Spacer, Table

from .fatura_pdf import APAGADO, CINZA, DIREITA, FORTE, FORTE_DIREITA, LARGURA, LINHA, TITULO, _p, montar, tabela

# As mesmas cores da tela: a segunda série é a de saídas.
CORES = [colors.HexColor("#257de0"), colors.HexColor("#c2410c")]
ALTURA = 60 * mm
FONTE = 8


class Ponto(BaseModel):
    rotulo: str
    valores: list[int]


class Grafico(BaseModel):
    tipo: Literal["colunas", "linha", "barras"]
    series: list[str]
    pontos: list[Ponto]


class Coluna(BaseModel):
    nome: str
    direita: bool


class RelatorioPdf(BaseModel):
    model_config = ConfigDict(extra="forbid")

    titulo: str
    detalhes: str
    figuras: list[tuple[str, str]]
    grafico: Grafico
    colunas: list[Coluna]
    linhas: list[list[str]]
    nota: str


def _reais(centavos: float) -> str:
    return f"{centavos / 100:,.0f}".replace(",", ".")


def _escala(valores: list[int]) -> list[float]:
    """Marcas redondas (1, 2 ou 5 vezes uma potência de 10) que cobrem os valores e o zero, como na tela."""
    menor, maior = min([0, *valores]), max([0, *valores])
    bruto = max(maior - menor, 400) / 4
    potencia = 10 ** math.floor(math.log10(bruto))
    passo = next(n * potencia for n in (1, 2, 5, 10) if n * potencia >= bruto)
    primeira = math.floor(menor / passo)
    ultima = max(math.ceil(maior / passo), primeira + 1)
    return [i * passo for i in range(primeira, ultima + 1)]


def _texto(x: float, y: float, texto: str, ancora: str = "start") -> String:
    seguro = texto.encode("cp1252", errors="replace").decode("cp1252")
    return String(x, y, seguro, fontName="Helvetica", fontSize=FONTE, fillColor=CINZA, textAnchor=ancora)


def _cortar(texto: str, largura: float) -> str:
    if stringWidth(texto, "Helvetica", FONTE) <= largura:
        return texto
    while texto and stringWidth(texto + "…", "Helvetica", FONTE) > largura:
        texto = texto[:-1]
    return texto.rstrip() + "…"


def _barras(g: Grafico) -> Drawing:
    passo, nomes, valores = 7 * mm, 55 * mm, 25 * mm
    desenho = Drawing(LARGURA, passo * len(g.pontos))
    maior = max([1, *(p.valores[0] for p in g.pontos)])
    for i, p in enumerate(g.pontos):
        y = desenho.height - (i + 1) * passo
        largura = max(0, p.valores[0]) / maior * (LARGURA - nomes - valores)
        desenho.add(_texto(0, y + 6, _cortar(p.rotulo, nomes - 6)))
        desenho.add(Rect(nomes, y + 3, largura, passo - 7, fillColor=CORES[0], strokeColor=None))
        desenho.add(_texto(nomes + largura + 4, y + 6, _reais(p.valores[0])))
    return desenho


def _no_tempo(g: Grafico) -> Drawing:
    """Colunas ou linha, com a escala à esquerda e as datas embaixo."""
    esquerda, base, topo = 20 * mm, 6 * mm, ALTURA - 8 * mm
    desenho = Drawing(LARGURA, ALTURA)
    marcas = _escala([v for p in g.pontos for v in p.valores])
    menor, maior = marcas[0], marcas[-1]
    altura = lambda v: base + (v - menor) / (maior - menor) * (topo - base)  # noqa: E731
    for v in marcas:
        desenho.add(Line(esquerda, altura(v), LARGURA, altura(v), strokeColor=LINHA, strokeWidth=0.5))
        desenho.add(_texto(esquerda - 4, altura(v) - 3, _reais(v), "end"))
    passo = (LARGURA - esquerda) / len(g.pontos)
    pulo = -(-len(g.pontos) // 12)
    meio = lambda i: esquerda + passo * (i + 0.5)  # noqa: E731
    for i, p in enumerate(g.pontos):
        if i % pulo == 0:
            desenho.add(_texto(meio(i), 0, p.rotulo, "middle"))
        if g.tipo == "colunas":
            grossura = min(18, passo * 0.8 / len(p.valores))
            for s, v in enumerate(p.valores):
                x = meio(i) + (s - len(p.valores) / 2) * grossura
                desenho.add(
                    Rect(x, altura(0), max(grossura - 1, 0.5), altura(v) - altura(0), fillColor=CORES[s], strokeColor=None)
                )
    if g.tipo == "linha":
        cantos = [c for i, p in enumerate(g.pontos) for c in (meio(i), altura(p.valores[0]))]
        if len(g.pontos) > 1:
            desenho.add(PolyLine(cantos, strokeColor=CORES[0], strokeWidth=1.5))
        desenho.add(Circle(cantos[-2], cantos[-1], 3, fillColor=CORES[0], strokeColor=None))
    if len(g.series) > 1:
        x = esquerda
        for cor, nome in zip(CORES, g.series):
            desenho.add(Rect(x, ALTURA - 9, 8, 8, fillColor=cor, strokeColor=None))
            desenho.add(_texto(x + 12, ALTURA - 8, nome))
            x += 24 + stringWidth(nome, "Helvetica", FONTE)
    return desenho


def gerar(entrada: bytes) -> dict:
    r = RelatorioPdf.model_validate_json(entrada)
    partes = [_p(r.titulo, TITULO), _p(r.detalhes, APAGADO), Spacer(1, 5 * mm)]
    if r.figuras:
        partes.append(
            Table(
                [[_p(f, APAGADO) for f, _ in r.figuras], [_p(v, FORTE) for _, v in r.figuras]],
                colWidths=[LARGURA / len(r.figuras)] * len(r.figuras),
                style=[("LEFTPADDING", (0, 0), (-1, -1), 0), ("TOPPADDING", (0, 1), (-1, 1), 0)],
            )
        )
        partes.append(Spacer(1, 5 * mm))
    if r.grafico.pontos:
        partes += [_barras(r.grafico) if r.grafico.tipo == "barras" else _no_tempo(r.grafico), Spacer(1, 6 * mm)]
    if r.linhas:
        demais = 28 * mm
        larguras = [LARGURA - demais * (len(r.colunas) - 1), *[demais] * (len(r.colunas) - 1)]
        linhas = [[_p(c.nome, FORTE_DIREITA if c.direita else FORTE) for c in r.colunas]]
        linhas += [[_p(v, DIREITA) if c.direita else _p(v) for v, c in zip(linha, r.colunas)] for linha in r.linhas]
        partes += [tabela(linhas, larguras), Spacer(1, 4 * mm)]
    partes.append(_p(r.nota, APAGADO))
    return montar(r.titulo, partes)
