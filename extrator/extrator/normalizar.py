"""Conversão de datas, valores e descrições. É a única parte que transforma texto em número."""

import re
from dataclasses import dataclass
from datetime import date

from .config import sem_acento

MESES = {m: i for i, m in enumerate("jan fev mar abr mai jun jul ago set out nov dez".split(), 1)}
NOME_MES = (
    "jan(?:eiro)?|fev(?:ereiro)?|mar(?:co)?|abr(?:il)?|mai(?:o)?|jun(?:ho)?|jul(?:ho)?|"
    "ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?"
)
# Sempre comparadas com o texto sem acento e em minúsculas.
DATA = (
    r"(?:\d{4}-\d{2}-\d{2}"
    r"|\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2})"
    r"|\d{2}/\d{2}"
    rf"|\d{{1,2}}(?: de | ?/ ?| )(?:{NOME_MES})\b\.?(?:(?: de |/| )(?:\d{{4}}|\d{{2}}(?= |$)))?)"
)
RE_DATA = re.compile(rf"(?<![\d/]){DATA}(?![\d/])")

SINAL = "+\\-−–"
RE_VALOR = re.compile(
    rf"(?P<antes>[{SINAL}(]?)\s?(?:R\$)?\s?(?P<meio>[{SINAL}]?)\s?"
    rf"(?P<numero>(?:\d{{1,3}}(?:\.\d{{3}})+|\d+),\d{{2}})\)?\s?"
    rf"(?P<depois>\([+\-]\)|(?:CR|DB|C|D)(?![A-Za-z])|(?<=\d)[{SINAL}]|[{SINAL}](?=\s*$))?",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class DataLida:
    dia: int
    mes: int
    ano: int | None

    def com_ano(self, ano: int) -> date | None:
        try:
            return date(ano, self.mes, self.dia)
        except ValueError:
            return None


def ler_data(texto: str) -> DataLida | None:
    t = sem_acento(texto).strip().rstrip(".")
    if m := re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", t):
        ano, mes, dia = map(int, m.groups())
    elif m := re.fullmatch(r"(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?", t):
        dia, mes, ano = int(m[1]), int(m[2]), int(m[3]) if m[3] else None
    elif m := re.fullmatch(rf"(\d{{1,2}})[ /]*(?:de )?({NOME_MES})\.?(?:[ /]*(?:de )?(\d{{4}}|\d{{2}}))?", t):
        dia, mes, ano = int(m[1]), MESES[m[2][:3]], int(m[3]) if m[3] else None
    else:
        return None
    if ano is not None and ano < 100:
        ano += 2000
    # 2024 é bissexto: aceita 29/02 enquanto o ano não é conhecido.
    lida = DataLida(dia, mes, ano)
    return lida if lida.com_ano(ano or 2024) else None


def resolver_data(lida: DataLida, inicio: date | None, fim: date | None) -> date | None:
    """Completa o ano com o período do documento: a data mais recente que não passa do fim."""
    if lida.ano is not None:
        return lida.com_ano(lida.ano)
    if fim is None:
        return None
    for ano in (fim.year, fim.year - 1):
        data = lida.com_ano(ano)
        if data and data <= fim:
            return data
    return None


def ler_centavos(numero: str) -> int:
    """ "1.234,56" vira 123456, sem passar por ponto flutuante."""
    inteiro, decimais = numero.split(",")
    return int(inteiro.replace(".", "")) * 100 + int(decimais)


def ler_valor(texto: str) -> tuple[int, str | None] | None:
    """Centavos sem sinal e o marcador impresso: "-", "+", "D", "C" ou None."""
    m = RE_VALOR.fullmatch(texto.strip())
    if not m:
        return None
    marcas = {m["antes"], m["meio"], (m["depois"] or "").upper()}
    if marcas & {"-", "−", "–", "(", "(-)"}:
        marca = "-"
    elif marcas & {"D", "DB"}:
        marca = "D"
    elif marcas & {"C", "CR"}:
        marca = "C"
    else:
        marca = "+" if marcas & {"+", "(+)"} else None
    return ler_centavos(m["numero"]), marca


RE_PARCELA = re.compile(
    r"(?:\bparc(?:ela)?\.?\s*)?\(?\b(\d{1,2})\s*(?:/|\bde\b)\s*(\d{1,2})\b\)?", re.IGNORECASE
)


def ler_parcela(descricao: str) -> tuple[int, int] | None:
    for m in reversed(list(RE_PARCELA.finditer(descricao))):
        atual, total = int(m[1]), int(m[2])
        if 1 <= atual <= total and total >= 2:
            return atual, total
    return None


def normalizar_descricao(original: str, fatura: bool) -> str:
    texto = original
    if fatura and ler_parcela(texto):
        texto = RE_PARCELA.sub(" ", texto)
    texto = re.sub(r"^\s*\d{2}:\d{2}(:\d{2})?\s+", "", texto)
    texto = re.sub(r"\s\d{6,}\s*$", "", texto)  # número do documento no fim
    texto = re.sub(r"\s+", " ", sem_acento(texto).upper()).strip(" -–.*")
    return texto or original.strip().upper()
