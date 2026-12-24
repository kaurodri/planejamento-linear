"""Extração sem modelo: tabelas desenhadas, colunas indicadas pelo cabeçalho ou linhas de texto."""

import re
from collections import Counter
from collections.abc import Iterator
from dataclasses import dataclass, replace

from . import regras
from .config import sem_acento
from .documento import Documento
from .leitura import Linha, Pagina, Palavra
from .normalizar import DATA, SINAL

RE_NUMERO = re.compile(
    rf"[{SINAL}(]?(?:R\$)?[{SINAL}]?(?:\d{{1,3}}(?:\.\d{{3}})+|\d+),\d{{2}}\)?"
    rf"(?:\([+\-]\)|[{SINAL}]|CR|DB|C|D)?",
    re.IGNORECASE,
)
MOEDA_ESTRANGEIRA = re.compile(r"^(?:us\$|usd|u\$|eur|€|gbp|£)", re.IGNORECASE)
MARCA_DEPOIS = {"D", "C", "DB", "CR", "(+)", "(-)"}
PAPEIS_DE_VALOR = ("valor", "credito", "debito", "saldo")

Colunas = dict[str, tuple[float, float]]


@dataclass(frozen=True)
class Registro:
    """Uma linha do documento já separada em campos, ainda como texto."""

    pagina: int
    texto: str  # sem a data do começo, sem acento, para comparar com as regras
    data: str | None = None
    descricao: str = ""
    valor: str | None = None
    papel: str = "valor"
    saldo: str | None = None
    # Só nas linhas de texto: servem para juntar descrições quebradas.
    meio: float | None = None
    altura: float = 0
    x: float = 0


@dataclass(frozen=True)
class Bruta:
    """Transação com os campos literais do documento."""

    pagina: int
    data: str
    descricao: str
    valor: str
    papel: str = "valor"
    # Sinal da seção em que a linha está ("Total de saídas"), quando não há marcador próprio.
    secao: str | None = None
    saldo: str | None = None


@dataclass(frozen=True)
class Marca:
    """Saldo impresso entre as transações, usado para conferir."""

    saldo: str


Evento = Bruta | Marca


# --- linhas de texto ---------------------------------------------------------------------------


def _data_no_comeco(palavras: list[Palavra]) -> int:
    """Quantas palavras formam a data do começo da linha (0 se não houver)."""
    for n in range(min(5, len(palavras)), 0, -1):
        if re.fullmatch(DATA, sem_acento(" ".join(p.texto for p in palavras[:n]))):
            return n
    return 0


def _valores(palavras: list[Palavra]) -> list[tuple[int, int, str]]:
    """Trechos (início, fim, texto) que são valores em reais, com o sinal ao lado."""
    achados = []
    for i, p in enumerate(palavras):
        if not RE_NUMERO.fullmatch(p.texto):
            continue
        inicio, fim = i, i + 1
        if i and MOEDA_ESTRANGEIRA.match(palavras[i - 1].texto):
            continue
        if fim < len(palavras) and palavras[fim].texto.startswith("%"):
            continue
        while inicio and re.fullmatch(rf"[{SINAL}]?R\$|[{SINAL}]", palavras[inicio - 1].texto):
            anterior = palavras[inicio - 1]
            if "$" not in anterior.texto and inicio >= 2:
                # Um traço solto só é sinal se estiver mais perto do valor que da descrição.
                antes = anterior.x0 - palavras[inicio - 2].x1
                if antes <= palavras[inicio].x0 - anterior.x1:
                    break
            inicio -= 1
        if fim < len(palavras):
            proxima, distancia = palavras[fim], palavras[fim].x0 - p.x1
            if proxima.texto.upper() in MARCA_DEPOIS and distancia < 40:
                fim += 1
            elif proxima.texto in ("-", "+", "−") and distancia < 6:
                depois = palavras[fim + 1].x0 - proxima.x1 if fim + 1 < len(palavras) else 99
                if depois > distancia:
                    fim += 1
        achados.append((inicio, fim, " ".join(w.texto for w in palavras[inicio:fim])))
    return achados


def _colunas_do_cabecalho(linha: Linha) -> Colunas | None:
    colunas: Colunas = {}
    for p in linha.palavras:
        nome = sem_acento(p.texto).strip("():.*")
        for papel, expressao in regras.COLUNAS.items():
            if expressao.match(nome):
                colunas[papel] = (p.x0, p.x1)
    tem_valor = colunas.keys() & {"valor", "credito", "debito"}
    return colunas if tem_valor and colunas.keys() & {"data", "descricao"} else None


def _papel(x0: float, x1: float, colunas: Colunas) -> str:
    def distancia(papel: str) -> float:
        a, b = colunas[papel]
        return min(abs(x0 - a), abs(x1 - b), abs((x0 + x1) / 2 - (a + b) / 2))

    return min((p for p in PAPEIS_DE_VALOR if p in colunas), key=distancia)


def _ler_linha(linha: Linha, doc: Documento, colunas: Colunas | None) -> Registro:
    palavras = list(linha.palavras)
    n = _data_no_comeco(palavras)
    data = " ".join(p.texto for p in palavras[:n]) or None
    resto = palavras[n:]
    # Extratos costumam repetir a data (movimento e balancete).
    if n and doc.tipo == "extrato":
        resto = resto[_data_no_comeco(resto) :]

    valor, papel, saldo = None, "valor", None
    achados = _valores(resto)
    if colunas:
        for inicio, fim, texto in achados:
            coluna = _papel(resto[inicio].x0, resto[fim - 1].x1, colunas)
            if coluna == "saldo":
                saldo = texto
            else:
                valor, papel = texto, coluna
    elif doc.tipo == "extrato" and len(achados) >= 2:
        valor, saldo = achados[-2][2], achados[-1][2]
    elif achados:
        valor = achados[-1][2]

    de_valor = {i for inicio, fim, _ in achados for i in range(inicio, fim)}
    descricao = [p for i, p in enumerate(resto) if i not in de_valor]
    return Registro(
        pagina=linha.pagina,
        texto=sem_acento(" ".join(p.texto for p in resto)),
        data=data,
        descricao=" ".join(p.texto for p in descricao),
        valor=valor,
        papel=papel,
        saldo=saldo,
        meio=linha.meio,
        altura=linha.altura,
        x=descricao[0].x0 if descricao else 0,
    )


def _repetidas(paginas: list[Pagina]) -> set[tuple[str, int]]:
    """Cabeçalhos e rodapés: o mesmo texto, na mesma altura, em mais de uma página."""
    contagem = Counter(
        chave
        for p in paginas
        for chave in {_chave(linha) for linha in p.linhas if not _data_no_comeco(list(linha.palavras))}
    )
    return {chave for chave, n in contagem.items() if n > 1}


def _chave(linha: Linha) -> tuple[str, int]:
    return re.sub(r"\d", "#", linha.simples), round(linha.meio)


def _separar_lados(pagina: Pagina) -> list[Linha]:
    """Faturas com dois blocos lado a lado: lê o da esquerda inteiro e depois o da direita."""
    inicios = []
    for linha in pagina.linhas:
        palavras = list(linha.palavras)
        for _, fim, _ in _valores(palavras):
            if _data_no_comeco(palavras[fim:]):
                inicios.append(palavras[fim].x0)
    if len(inicios) < 3 or max(inicios) - min(inicios) > 8:
        return pagina.linhas
    corte = min(inicios) - 2
    lados: tuple[list[Linha], list[Linha]] = ([], [])
    for linha in pagina.linhas:
        esquerda = tuple(p for p in linha.palavras if p.x0 < corte)
        direita = tuple(p for p in linha.palavras if p.x0 >= corte)
        if esquerda:
            lados[0].append(replace(linha, palavras=esquerda))
        if direita:
            lados[1].append(replace(linha, palavras=direita))
    return lados[0] + lados[1]


def _por_linhas(doc: Documento, usar_colunas: bool) -> Iterator[Registro]:
    repetidas = _repetidas(doc.paginas)
    colunas = (doc.emissor.colunas or None) if usar_colunas else None
    for pagina in doc.paginas:
        linhas = _separar_lados(pagina) if doc.tipo == "fatura" else pagina.linhas
        for linha in linhas:
            if cabecalho := _colunas_do_cabecalho(linha):
                if usar_colunas and not doc.emissor.colunas:
                    colunas = cabecalho
                continue
            if _chave(linha) not in repetidas:
                yield _ler_linha(linha, doc, colunas)


# --- tabelas desenhadas ------------------------------------------------------------------------


def _papeis_da_linha(celulas: list[str]) -> dict[str, int] | None:
    papeis: dict[str, int] = {}
    for i, celula in enumerate(celulas):
        for palavra in sem_acento(celula).split()[:1]:
            for papel, expressao in regras.COLUNAS.items():
                if expressao.match(palavra.strip("():.*")):
                    papeis[papel] = i
    completa = {"data", "descricao"} <= papeis.keys() and papeis.keys() & {"valor", "credito", "debito"}
    return papeis if completa else None


def _por_tabelas(doc: Documento) -> Iterator[Registro]:
    papeis: dict[str, int] | None = None
    for pagina in doc.paginas:
        for tabela in pagina.tabelas:
            for celulas in tabela.linhas:
                if novos := _papeis_da_linha(celulas):
                    papeis = novos
                    continue
                if not papeis or max(papeis.values()) >= len(celulas):
                    continue
                campo = {p: re.sub(r"\s+", " ", celulas[i]).strip() for p, i in papeis.items()}
                papel = next((p for p in PAPEIS_DE_VALOR[:3] if campo.get(p)), "valor")
                yield Registro(
                    pagina=tabela.pagina,
                    texto=sem_acento(campo["descricao"]),
                    data=campo["data"] or None,
                    descricao=campo["descricao"],
                    valor=campo.get(papel) or None,
                    papel=papel,
                    saldo=campo.get("saldo") or None,
                )


# --- interpretação -----------------------------------------------------------------------------


def _interpretar(registros: Iterator[Registro], doc: Documento, herdar_data: bool) -> list[Evento]:
    """Separa transações de títulos, somas e saldos, guardando a data e a seção correntes."""
    e = doc.emissor
    eventos: list[Evento] = []
    data = secao = None
    pausado = False
    ultima: Registro | None = None  # última linha da transação que ainda aceita continuação
    for r in registros:
        anterior, ultima = ultima, None
        if r.data:
            data = r.data
        if regras.casa(regras.CREDITO + e.credito, r.texto):
            secao = "credito"
        elif regras.casa(regras.DEBITO + e.debito, r.texto):
            secao = "debito"
        elif regras.casa(regras.SALDO_DO_DIA, r.texto):
            if saldo := r.saldo or r.valor:
                eventos.append(Marca(saldo))
        elif regras.casa(regras.PAUSAR + e.pausar, r.texto):
            pausado = pausado or r.valor is None
        elif r.valor is None and r.data is None and regras.casa(regras.RETOMAR, r.texto):
            pausado, secao = False, None
        elif pausado or regras.casa(regras.IGNORAR + e.ignorar + e.ajustes, r.texto):
            continue
        elif r.valor is None:
            if anterior and r.data is None and _continua(anterior, r) and isinstance(eventos[-1], Bruta):
                eventos[-1] = replace(eventos[-1], descricao=f"{eventos[-1].descricao} {r.descricao}")
                ultima = r
        elif data and (r.data or (herdar_data and r.descricao)):
            eventos.append(Bruta(r.pagina, data, r.descricao, r.valor, r.papel, secao, r.saldo))
            ultima = r
    return eventos


def _continua(anterior: Registro, r: Registro) -> bool:
    if r.meio is None or anterior.meio is None or r.pagina != anterior.pagina or not r.descricao:
        return False
    return 0 < r.meio - anterior.meio <= 1.9 * anterior.altura and abs(r.x - anterior.x) <= 12


def _sem_repeticao_na_quebra(eventos: list[Evento], so_com_saldo: bool) -> list[Evento]:
    """
    Remove do começo de uma página as transações que repetem o fim da anterior. Com o mesmo saldo
    impresso, a repetição é certa; sem saldo, pode ser uma compra igual de verdade, e quem decide
    é a conciliação.
    """
    por_pagina: dict[int, list[int]] = {}
    for i, e in enumerate(eventos):
        if isinstance(e, Bruta):
            por_pagina.setdefault(e.pagina, []).append(i)
    fora: set[int] = set()
    paginas = sorted(por_pagina)
    for a, b in zip(paginas, paginas[1:]):
        fim, comeco = por_pagina[a], por_pagina[b]
        for n in range(min(len(fim), len(comeco)), 0, -1):
            pares = list(zip(fim[-n:], comeco[:n]))
            iguais = all(replace(eventos[i], pagina=0) == replace(eventos[j], pagina=0) for i, j in pares)
            if iguais and (not so_com_saldo or all(eventos[j].saldo for _, j in pares)):
                fora.update(j for _, j in pares)
                break
    return [e for i, e in enumerate(eventos) if i not in fora]


def tentativas(doc: Documento) -> Iterator[tuple[str, list[Evento]]]:
    """Leituras possíveis, da mais confiável para a menos. Fica a primeira que conciliar."""
    vistas: list[list[Evento]] = []
    # Em faturas, linha sem data costuma ser soma por cartão; em extratos, é do mesmo dia.
    heranca = (True, False) if doc.tipo == "extrato" else (False, True)
    for nome, ler in (
        ("tabela", lambda: _por_tabelas(doc)),
        ("colunas", lambda: _por_linhas(doc, True)),
        ("linhas", lambda: _por_linhas(doc, False)),
    ):
        for herdar in heranca:
            eventos = _interpretar(ler(), doc, herdar)
            for so_com_saldo in (True, False):
                limpos = _sem_repeticao_na_quebra(eventos, so_com_saldo)
                if any(isinstance(e, Bruta) for e in limpos) and limpos not in vistas:
                    vistas.append(limpos)
                    yield nome, limpos

