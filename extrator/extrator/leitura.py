"""Lê o PDF e devolve palavras agrupadas em linhas, com as coordenadas de cada uma."""

import re
from dataclasses import dataclass, field
from pathlib import Path

import pdfplumber
from pdfminer.pdfdocument import PDFPasswordIncorrect
from pdfplumber.utils.exceptions import PdfminerException

from .config import sem_acento

MINIMO_DE_LETRAS = 40


class PdfRejeitado(Exception):
    """O arquivo não pode ser lido; a mensagem vai para o usuário."""


@dataclass(frozen=True)
class Palavra:
    texto: str
    x0: float
    x1: float
    meio: float  # posição vertical
    altura: float


@dataclass(frozen=True)
class Linha:
    pagina: int
    palavras: tuple[Palavra, ...]

    @property
    def texto(self) -> str:
        return " ".join(p.texto for p in self.palavras)

    @property
    def simples(self) -> str:
        return sem_acento(self.texto)

    @property
    def meio(self) -> float:
        return self.palavras[0].meio

    @property
    def altura(self) -> float:
        return max(p.altura for p in self.palavras)


@dataclass(frozen=True)
class Tabela:
    """Tabela com linhas desenhadas: células de texto, linha a linha."""

    pagina: int
    linhas: list[list[str]]


@dataclass
class Pagina:
    numero: int
    linhas: list[Linha]
    tabelas: list[Tabela] = field(default_factory=list)
    so_imagem: bool = False

    @property
    def texto(self) -> str:
        return "\n".join(linha.texto for linha in self.linhas)


def agrupar(palavras: list[Palavra], pagina: int) -> list[Linha]:
    grupos: list[list[Palavra]] = []
    for p in sorted(palavras, key=lambda p: (p.meio, p.x0)):
        if grupos and abs(grupos[-1][0].meio - p.meio) <= min(p.altura, grupos[-1][0].altura) * 0.4:
            grupos[-1].append(p)
        else:
            grupos.append([p])
    return [Linha(pagina, tuple(sorted(g, key=lambda p: p.x0))) for g in grupos]


def ler_pdf(arquivo: Path) -> list[Pagina]:
    try:
        with pdfplumber.open(arquivo) as pdf:
            paginas = [_ler_pagina(p) for p in pdf.pages]
    except PdfminerException as erro:
        if isinstance(erro.args[0] if erro.args else None, PDFPasswordIncorrect):
            raise PdfRejeitado("PDF protegido por senha. Salve uma cópia sem senha e envie de novo.") from None
        raise PdfRejeitado("O arquivo está danificado ou não é um PDF.") from None
    texto = "".join(p.texto for p in paginas)
    if sum(c.isalnum() for c in texto) < MINIMO_DE_LETRAS:
        raise PdfRejeitado("O PDF não tem camada de texto (parece escaneado). Só PDFs de texto são aceitos.")
    if len(re.findall(r"\(cid:\d+\)", texto)) > 20:
        raise PdfRejeitado("A fonte do PDF não permite ler o texto. Baixe o arquivo de novo no site do banco.")
    return paginas


def _ler_pagina(pagina) -> Pagina:
    pagina = pagina.dedupe_chars()
    palavras = [
        Palavra(p["text"], p["x0"], p["x1"], (p["top"] + p["bottom"]) / 2, p["bottom"] - p["top"])
        for p in pagina.extract_words(x_tolerance=1.5, y_tolerance=2)
    ]
    tabelas = [
        Tabela(pagina.page_number, [[(c or "").strip() for c in linha] for linha in t.extract()])
        for t in pagina.find_tables()
    ]
    return Pagina(
        numero=pagina.page_number,
        linhas=agrupar(palavras, pagina.page_number),
        tabelas=[t for t in tabelas if t.linhas and len(t.linhas[0]) >= 3],
        so_imagem=not palavras and bool(pagina.images),
    )
