"""Abre um CSV de qualquer origem: codificação, separador, cabeçalho e linhas numeradas."""

import csv
import io
import re
from collections import Counter
from dataclasses import dataclass

from .config import sem_acento

TAMANHO_MAXIMO = 5 * 1024 * 1024
LINHAS_MAXIMO = 20_000
COLUNAS_MAXIMO = 60
CODIFICACOES = ("utf-8", "cp1252", "utf-16")
SEPARADORES = (";", "\t", "|", ",")
LINHAS_DE_AMOSTRA = 50

# Do mais específico para o mais genérico. Comparados com o cabeçalho por simplificar().
NOMES = {
    "data": ("data", "data da compra", "data lancamento", "data da transacao", "data do lancamento", "date", "dia", "dt"),
    "descricao": (
        "descricao", "historico", "estabelecimento", "lancamento", "nome", "title", "description", "titulo",
        "detalhes", "memo", "loja", "transacao", "movimentacao", "item",
    ),
    "valor": ("valor", "valor r$", "valor brl", "amount", "quantia", "preco", "total", "value", "montante"),
    "tipo": ("tipo", "natureza", "d/c", "c/d", "debito/credito", "credito/debito", "tipo de lancamento", "entrada/saida", "type"),
    "saldo": ("saldo", "saldo r$", "balance", "saldo final", "saldo apos"),
    "categoria": ("categoria", "category", "classificacao"),
    "observacoes": ("observacoes", "observacao", "obs", "notas", "nota", "comentario"),
    "parcela": ("parcela", "parcelas", "parcelamento", "installment"),
}  # fmt: skip


class ErroCsv(Exception):
    """O arquivo ou o pedido não serve; a mensagem vai para o usuário."""


@dataclass(frozen=True)
class LinhaCsv:
    numero: int  # linha do arquivo em que o registro começa
    celulas: list[str]
    original: str


@dataclass(frozen=True)
class ArquivoCsv:
    codificacao: str
    separador: str
    # Número da linha do cabeçalho; 0 quando não há.
    cabecalho: int
    colunas: list[str]
    linhas: list[LinhaCsv]
    antes_do_cabecalho: int


def simplificar(texto: str) -> str:
    return re.sub(r"[\s_]+", " ", re.sub(r"[()\[\]:.*]", "", sem_acento(texto))).strip()


def _decodificar(conteudo: bytes, codificacao: str | None) -> tuple[str, str]:
    if len(conteudo) > TAMANHO_MAXIMO:
        raise ErroCsv("O arquivo passa de 5 MB")
    if conteudo[:2] == b"PK":
        raise ErroCsv("Isto é uma planilha do Excel. Salve como CSV e envie de novo")
    if codificacao is None:
        if conteudo[:2] in (b"\xff\xfe", b"\xfe\xff"):
            codificacao = "utf-16"
        else:
            try:
                conteudo.decode("utf-8")
                codificacao = "utf-8"
            except UnicodeDecodeError:
                codificacao = "cp1252"
    if codificacao not in CODIFICACOES:
        raise ErroCsv("Codificação desconhecida")
    texto = conteudo.decode("utf-8-sig" if codificacao == "utf-8" else codificacao, errors="replace")
    if "\0" in texto:
        raise ErroCsv("O arquivo não é um texto CSV, ou a codificação escolhida está errada")
    if not texto.strip():
        raise ErroCsv("O arquivo está vazio")
    return texto, codificacao


def _dividir(texto: str, separador: str, limite: int | None = None) -> list[LinhaCsv]:
    fisicas = io.StringIO(texto, newline="").readlines()
    leitor = csv.reader(iter(fisicas), delimiter=separador)
    linhas: list[LinhaCsv] = []
    inicio = 0
    try:
        for celulas in leitor:
            original = "".join(fisicas[inicio : leitor.line_num]).rstrip("\r\n")
            linhas.append(LinhaCsv(inicio + 1, celulas, original))
            inicio = leitor.line_num
            if limite and len(linhas) >= limite:
                break
            if len(linhas) > LINHAS_MAXIMO:
                raise ErroCsv(f"O arquivo passa de {LINHAS_MAXIMO} linhas. Divida em partes")
    except csv.Error:
        raise ErroCsv(f"Não foi possível separar as colunas perto da linha {inicio + 1}") from None
    return linhas


def _detectar_separador(texto: str) -> str:
    """O que divide mais linhas na mesma quantidade de colunas."""

    def nota(separador: str):
        try:
            linhas = _dividir(texto, separador, LINHAS_DE_AMOSTRA)
        except ErroCsv:
            return (0, 0)
        tamanhos = Counter(len(linha.celulas) for linha in linhas if any(linha.celulas))
        uteis = {n: q for n, q in tamanhos.items() if n > 1}
        if not uteis:
            return (0, 0)
        colunas = max(uteis, key=lambda n: (uteis[n], n))
        return (round(uteis[colunas] / tamanhos.total(), 1), colunas)

    return max(SEPARADORES, key=nota)


def _parece_dado(celula: str) -> bool:
    return bool(re.fullmatch(r"[\s\d.,/:+\-−()R$TZ]*\d[\s\d.,/:+\-−()TZ]*", celula.strip()))


def _detectar_cabecalho(linhas: list[LinhaCsv]) -> int:
    conhecidos = {n for nomes in NOMES.values() for n in nomes}
    for linha in linhas[:15]:
        nomes = [simplificar(c) for c in linha.celulas]
        if sum(n in conhecidos for n in nomes) >= 2 and not any(map(_parece_dado, linha.celulas)):
            return linha.numero
    primeira = next((linha for linha in linhas if any(c.strip() for c in linha.celulas)), None)
    if not primeira or any(map(_parece_dado, primeira.celulas)):
        return 0
    # Sem nome conhecido: é cabeçalho se só as linhas de baixo têm números ou datas.
    seguintes = [linha for linha in linhas if linha.numero > primeira.numero][:5]
    mesma_largura = any(len(s.celulas) == len(primeira.celulas) for s in seguintes)
    return primeira.numero if mesma_largura and any(any(map(_parece_dado, s.celulas)) for s in seguintes) else 0


def ler_csv(
    conteudo: bytes, codificacao: str | None = None, separador: str | None = None, cabecalho: int | None = None
) -> ArquivoCsv:
    texto, codificacao = _decodificar(conteudo, codificacao)
    if separador is None:
        separador = _detectar_separador(texto)
    elif separador not in SEPARADORES:
        raise ErroCsv("Separador desconhecido")
    todas = _dividir(texto, separador)
    if cabecalho is None:
        cabecalho = _detectar_cabecalho(todas)

    titulo = next((linha for linha in todas if cabecalho and linha.numero == cabecalho), None)
    linhas = [linha for linha in todas if not titulo or linha.numero > titulo.numero]
    larguras = Counter(len(linha.celulas) for linha in linhas if any(c.strip() for c in linha.celulas))
    comum = larguras.most_common(1)[0][0] if larguras else 0
    largura = max(len(titulo.celulas) if titulo else 0, comum)
    if largura > COLUNAS_MAXIMO:
        raise ErroCsv(f"O arquivo tem mais de {COLUNAS_MAXIMO} colunas")
    nomes = titulo.celulas if titulo else []
    colunas = [
        nomes[i].strip() if i < len(nomes) and nomes[i].strip() else f"coluna {i + 1}" for i in range(largura)
    ]
    antes = sum(
        bool(titulo) and linha.numero < titulo.numero and any(c.strip() for c in linha.celulas) for linha in todas
    )
    return ArquivoCsv(codificacao, separador, titulo.numero if titulo else 0, colunas, linhas, antes)
