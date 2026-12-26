"""Triagem: emissor, tipo, período e os totais impressos que servem para conciliar."""

import re
from dataclasses import dataclass, field
from datetime import date

from . import regras
from .config import DESCONHECIDO, Emissor, sem_acento
from .leitura import Linha, Pagina
from .normalizar import DATA, RE_DATA, RE_VALOR, ler_data, ler_valor, resolver_data

TOLERANCIA_FATURA_DIAS = 120


@dataclass
class Documento:
    emissor: Emissor
    tipo: str | None
    paginas: list[Pagina]
    inicio: date | None = None
    fim: date | None = None
    saldo_inicial: int | None = None
    saldo_final: int | None = None
    total_fatura: int | None = None
    fatura_anterior: int | None = None
    ajustes: list[int] = field(default_factory=list)


def valores(texto: str) -> list[int]:
    """Valores em centavos, com o sinal impresso (sem marcador é positivo)."""
    lidos = [ler_valor(m.group().strip()) for m in RE_VALOR.finditer(texto)]
    return [-centavos if marca in ("-", "D") else centavos for centavos, marca in filter(None, lidos)]


def rotulo(linha: Linha) -> str:
    """Texto da linha sem a data do começo: "01/03 SALDO ANTERIOR 10,00" vira "saldo anterior 10,00"."""
    return re.sub(rf"^(?:{DATA}\s+)+", "", linha.simples)


def _embaixo(linhas: list[Linha], i: int, inicio: int, fim: int) -> str:
    """Texto que fica nas duas linhas de baixo, na mesma faixa horizontal do rótulo."""
    posicao, x = 0, []
    for p in linhas[i].palavras:
        if posicao < fim and posicao + len(sem_acento(p.texto)) > inicio:
            x += [p.x0, p.x1]
        posicao += len(sem_acento(p.texto)) + 1
    for abaixo in linhas[i + 1 : i + 3]:
        dentro = [p.texto for p in abaixo.palavras if p.x1 > min(x) - 15 and p.x0 < max(x) + 40]
        if any(c.isdigit() for t in dentro for c in t):
            return sem_acento(" ".join(dentro))
    return ""


def _valor_do_rotulo(paginas: list[Pagina], expressoes) -> int | None:
    for e in expressoes:
        for pagina in paginas:
            for i, linha in enumerate(pagina.linhas):
                simples = rotulo(linha)
                if not (m := e.search(simples)):
                    continue
                recuo = len(linha.simples) - len(simples)
                achados = valores(simples[m.end() :]) or valores(
                    _embaixo(pagina.linhas, i, m.start() + recuo, m.end() + recuo)
                )
                if achados:
                    return achados[0]
    return None


def _identificar_emissor(paginas: list[Pagina], emissores: list[Emissor]) -> Emissor:
    """O nome que aparece primeiro, fora das linhas de transação (um Pix cita outros bancos)."""
    texto = "\n".join(
        linha.simples
        for p in paginas
        for linha in p.linhas
        if not (RE_DATA.match(linha.simples) or valores(linha.simples))
    )
    achados = [
        (m.start(), e)
        for e in emissores
        for palavra in e.palavras
        if (m := re.search(rf"\b{re.escape(palavra)}", texto))
    ]
    return min(achados, key=lambda a: a[0])[1] if achados else DESCONHECIDO


def _periodo_impresso(texto: str) -> tuple[date, date] | None:
    for m in re.finditer(rf"({DATA})\s*(?:a|ate|-|–|e)\s*({DATA})", texto):
        fim = ler_data(m[2])
        if not fim or fim.ano is None:
            continue
        data_fim = fim.com_ano(fim.ano)
        inicio = ler_data(m[1])
        data_inicio = resolver_data(inicio, None, data_fim) if inicio else None
        if data_inicio and data_inicio <= data_fim:
            return data_inicio, data_fim
    return None


def _datas_completas(texto: str) -> list[date]:
    lidas = [ler_data(m.group()) for m in RE_DATA.finditer(texto)]
    return [d for lida in lidas if lida and lida.ano and (d := lida.com_ano(lida.ano))]


def _vencimento(paginas: list[Pagina]) -> date | None:
    for pagina in paginas:
        for i, linha in enumerate(pagina.linhas):
            for m in regras.VENCIMENTO.finditer(linha.simples):
                datas = _datas_completas(linha.simples[m.end() :]) or _datas_completas(
                    _embaixo(pagina.linhas, i, m.start(), m.end())
                )
                if datas:
                    return datas[0]
    return None


def _saldos(doc: Documento) -> None:
    linhas = [(linha, rotulo(linha)) for p in doc.paginas for linha in p.linhas]
    doc.saldo_inicial = _valor_do_rotulo(doc.paginas, regras.SALDO_INICIAL)
    finais = [v[-1] for _, t in linhas if regras.casa(regras.SALDO_FINAL, t) and (v := valores(t))]
    doc.saldo_final = finais[-1] if finais else _valor_do_rotulo(doc.paginas, regras.SALDO_FINAL)

    # "Saldo em 28/02/2026" e "Saldo em 31/03/2026": o mais antigo é o inicial.
    datados = sorted(
        (datas[0], v[-1])
        for _, t in linhas
        if regras.SALDO_EM.search(t) and (datas := _datas_completas(t)) and (v := valores(t))
    )
    if len({d for d, _ in datados}) >= 2:
        if doc.saldo_inicial is None:
            doc.saldo_inicial = datados[0][1]
        if doc.saldo_final is None:
            doc.saldo_final = datados[-1][1]
    elif datados and doc.saldo_final is None:
        doc.saldo_final = datados[0][1]


def triar(paginas: list[Pagina], emissores: list[Emissor]) -> Documento:
    texto = "\n".join(linha.simples for p in paginas for linha in p.linhas)
    doc = Documento(_identificar_emissor(paginas, emissores), None, paginas)
    doc.total_fatura = _valor_do_rotulo(paginas, regras.TOTAL_FATURA)
    vencimento = _vencimento(paginas)

    if doc.total_fatura is not None and (vencimento or "extrato" not in texto):
        doc.tipo = "fatura"
        doc.fatura_anterior = _valor_do_rotulo(paginas, regras.FATURA_ANTERIOR)
        doc.fim = vencimento or max(_datas_completas(texto), default=None)
        return doc

    _saldos(doc)
    if doc.saldo_inicial is not None or doc.saldo_final is not None or "extrato" in texto:
        doc.tipo = "extrato"
        if periodo := _periodo_impresso(texto):
            doc.inicio, doc.fim = periodo
        else:
            doc.fim = max(_datas_completas(texto), default=None)
        for p in paginas:
            for linha in p.linhas:
                if regras.casa(doc.emissor.ajustes, linha.simples) and (v := valores(linha.simples)):
                    doc.ajustes.append(v[-1])
    return doc
