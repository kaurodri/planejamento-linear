"""PDFs de mentira, com os casos de borda dos bancos brasileiros. Nenhum dado é real."""

from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas

ALTURA = A4[1]


def pdf(arquivo: Path, paginas: list[list[tuple]], grade=None, senha: str | None = None) -> Path:
    """Cada item é (x, y do topo, texto). x negativo alinha pela direita em -x."""
    c = Canvas(str(arquivo), pagesize=A4, invariant=1, encrypt=senha)
    for itens in paginas:
        c.setFont("Helvetica", 9)
        for x, y, texto in itens:
            (c.drawRightString if x < 0 else c.drawString)(abs(x), ALTURA - y, texto)
        for x0, y0, x1, y1 in grade or []:
            c.line(x0, ALTURA - y0, x1, ALTURA - y1)
        c.showPage()
    c.save()
    return arquivo


def linhas(y: int, *textos, passo: int = 14) -> list[tuple]:
    """Cada texto é uma tupla de (x, texto) na mesma altura."""
    return [(x, y + i * passo, t) for i, linha in enumerate(textos) for x, t in linha]


def extrato_colunas(arquivo: Path, final: str = "2.349,50") -> Path:
    """Crédito, débito e saldo em colunas; descrição quebrada; repetição na quebra de página."""
    cabecalho = linhas(
        40,
        [(40, "Bradesco"), (300, "Extrato de conta corrente")],
        [(40, "Período: 01/03/2026 a 31/03/2026")],
        [(40, "Data"), (100, "Histórico"), (-380, "Crédito (R$)"), (-460, "Débito (R$)"), (-550, "Saldo (R$)")],
    )
    repetida = [(40, "10/03/2026"), (100, "CONTA DE LUZ"), (-460, "150,50"), (-550, "2.549,50")]
    um = cabecalho + linhas(
        90,
        [(100, "SALDO ANTERIOR"), (-550, "1.000,00")],
        [(40, "05/03/2026"), (100, "TRANSF RECEBIDA PIX"), (-380, "2.000,00"), (-550, "3.000,00")],
        [(100, "FULANO DE TAL NUBANK")],
        [(100, "COMPRA CARTAO MERCADO"), (-460, "300,00"), (-550, "2.700,00")],
        repetida,
    )
    dois = cabecalho + linhas(
        90,
        repetida,
        [(40, "20/03/2026"), (100, "TARIFA MENSAL"), (-460, "200,00"), (-550, "2.349,50")],
        [(100, "SALDO FINAL"), (-550, final)],
    )
    return pdf(arquivo, [um, dois])


def extrato_secoes(arquivo: Path) -> Path:
    """Agrupado por dia, com o sinal dado pela seção (entradas e saídas)."""
    return pdf(
        arquivo,
        [
            linhas(
                40,
                [(40, "Nu Pagamentos S.A.")],
                [(40, "01 DE MARÇO DE 2026 a 31 DE MARÇO DE 2026")],
                [(40, "Saldo inicial"), (-550, "100,00")],
                [(40, "Rendimento líquido"), (-550, "+0,50")],
                [(40, "Saldo final do período"), (-550, "1.270,50")],
                [(40, "Movimentações")],
                [(40, "02 MAR 2026"), (110, "Total de entradas"), (-550, "+ 1.500,00")],
                [(110, "Transferência recebida pelo Pix"), (-550, "1.500,00")],
                [(110, "Total de saídas"), (-550, "- 330,00")],
                [(110, "Compra no débito"), (260, "PADARIA"), (-550, "30,00")],
                [(110, "Pagamento de fatura"), (-550, "300,00")],
            )
        ],
    )


def extrato_recentes_primeiro(arquivo: Path) -> Path:
    return pdf(
        arquivo,
        [
            linhas(
                40,
                [(40, "Banco Inter - Extrato")],
                [(40, "Período: 01/12/2025 a 31/01/2026")],
                [(40, "Saldo inicial R$ 500,00")],
                [(40, "15/01"), (100, "Pix enviado"), (-450, "-R$ 100,00"), (-550, "R$ 600,00")],
                [(40, "28/12"), (100, "Salário"), (-450, "R$ 200,00"), (-550, "R$ 700,00")],
                [(40, "Saldo final R$ 600,00")],
            )
        ],
    )


def fatura(arquivo: Path, total: str = "R$ 1.153,48") -> Path:
    """Virada de ano, parcela, estorno, compra internacional, pagamento e próximas faturas."""
    um = linhas(
        40,
        [(40, "Nubank"), (300, "Olá, esta é a sua fatura")],
        [(40, "Total da fatura"), (200, "Data de vencimento"), (400, "Limite total")],
        [(40, total), (200, "10 JAN 2026"), (400, "R$ 9.000,00")],
        [(40, "Fatura anterior"), (-550, "R$ 800,00")],
        [(40, "TRANSAÇÕES")],
        [(40, "15 DEZ"), (100, "Pagamento em 15 DEZ"), (-550, "−R$ 800,00")],
        [(40, "20 DEZ"), (100, "Supermercado Bom Dia"), (-550, "R$ 1.000,00")],
        [(40, "20 DEZ"), (100, "Metrô"), (-550, "R$ 5,20")],
        [(40, "20 DEZ"), (100, "Metrô"), (-550, "R$ 5,20")],
        [(40, "22 DEZ"), (100, "Loja de Móveis - Parcela 3/10"), (-550, "R$ 120,00")],
        [(40, "02 JAN"), (100, "Software Inc"), (300, "US$ 10,00"), (-550, "R$ 55,00")],
        [(40, "02 JAN"), (100, "IOF de compra internacional"), (-550, "R$ 1,93")],
        [(40, "03 JAN"), (100, "Estorno Supermercado Bom Dia"), (-550, "−R$ 33,85")],
        [(40, "Compras parceladas - próximas faturas")],
        [(40, "22 JAN"), (100, "Loja de Móveis - Parcela 4/10"), (-550, "R$ 120,00")],
    )
    return pdf(arquivo, [um, [(40, 60, "Informações sobre juros e encargos do rotativo.")]])


def fatura_dois_lados(arquivo: Path) -> Path:
    esquerda = [("01/03", "ACADEMIA", "99,90"), ("02/03", "FARMACIA", "40,10"), ("03/03", "POSTO", "150,00")]
    direita = [("04/03", "LIVRARIA", "60,00"), ("05/03", "CINEMA", "50,00"), ("06/03", "PIZZARIA", "80,00")]
    corpo = [
        [(40, d), (80, n), (-280, v), (310, d2), (350, n2), (-550, v2)]
        for (d, n, v), (d2, n2, v2) in zip(esquerda, direita)
    ]
    return pdf(
        arquivo,
        [
            linhas(
                40,
                [(40, "Banco Itaú"), (300, "Vencimento: 15/03/2026")],
                [(40, "Total desta fatura"), (-550, "480,00")],
                *corpo,
                [(80, "UNIDADE CENTRO"), (350, "FORNO E MASSA")],
            )
        ],
    )


def extrato_tabela(arquivo: Path) -> Path:
    """Tabela com linhas desenhadas e descrição em duas linhas dentro da célula."""
    ys = [100, 120, 150, 170, 190]
    xs = [40, 110, 350, 450, 550]
    grade = [(xs[0], y, xs[-1], y) for y in ys] + [(x, ys[0], x, ys[-1]) for x in xs]
    itens = linhas(40, [(40, "Santander - Extrato")], [(40, "Período: 01/03/2026 a 31/03/2026")], [(40, "Saldo anterior R$ 10,00")])
    itens += [(45, 113, "Data"), (115, 113, "Descrição"), (355, 113, "Valor"), (455, 113, "Saldo")]
    itens += [(45, 133, "02/03/2026"), (115, 133, "PIX RECEBIDO"), (115, 144, "DE CICLANO"), (355, 133, "90,00"), (455, 133, "100,00")]
    itens += [(45, 163, "03/03/2026"), (115, 163, "=PADARIA"), (355, 163, "-25,00"), (455, 163, "75,00")]
    itens += [(45, 183, "04/03/2026"), (115, 183, "ONIBUS"), (355, 183, "-5,00"), (455, 183, "70,00")]
    return pdf(arquivo, [itens + [(40, 220, "Saldo final R$ 70,00")]], grade)


def fatura_blocos(arquivo: Path) -> Path:
    """Layout que o parser não lê: cada campo da compra fica em uma linha."""
    compras = [("PADARIA ESTRELA", "03/03/2026", "R$ 25,00"), ("CINEMA CENTRAL", "05/03/2026", "R$ 60,00"), ("POSTO AVENIDA", "08/03/2026", "R$ 115,00")]
    corpo = [[(40, campo)] for compra in compras for campo in compra]
    return pdf(
        arquivo,
        [linhas(40, [(40, "Cartão Exemplo")], [(40, "Vencimento 20/03/2026")], [(40, "Total da fatura R$ 200,00")], [(40, "Compras")], *corpo)],
    )


def sem_texto(arquivo: Path) -> Path:
    return pdf(arquivo, [[]], grade=[(40, 40, 200, 200)])
