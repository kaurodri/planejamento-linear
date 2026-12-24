"""Compara a extração com um gabarito conferido à mão, célula por célula, modelo por modelo."""

import csv
import time
from collections import Counter
from dataclasses import replace
from pathlib import Path

from .config import Config, Emissor, sem_acento
from .modelos import Resultado
from .normalizar import ler_centavos, ler_data
from .processo import processar_pdf

CELULAS = ("data", "descricao", "valor")


def ler_gabarito(arquivo: Path) -> list[tuple[str, str, int]]:
    """CSV com ponto e vírgula e as colunas data (AAAA-MM-DD), descricao e valor (-1.234,56)."""
    with arquivo.open(encoding="utf-8-sig", newline="") as f:
        return [
            (_data(linha["data"]), _texto(linha["descricao"]), _centavos(linha["valor"]))
            for linha in csv.DictReader(f, delimiter=";")
        ]


def _data(texto: str) -> str:
    lida = ler_data(texto)
    if not lida or not lida.ano or not (data := lida.com_ano(lida.ano)):
        raise ValueError("O gabarito tem uma data inválida ou sem ano")
    return data.isoformat()


def _texto(texto: str) -> str:
    return " ".join(sem_acento(texto).split())


def _centavos(texto: str) -> int:
    limpo = texto.replace("R$", "").replace(" ", "")
    return -ler_centavos(limpo[1:]) if limpo.startswith("-") else ler_centavos(limpo)


def acertos(resultado: Resultado, gabarito: list[tuple[str, str, int]]) -> dict[str, tuple[int, int]]:
    """Por célula: (acertos, total). Linhas a mais também contam como erro."""
    lidas = [(t.data.isoformat(), _texto(t.descricao_original), t.valor_centavos) for t in resultado.transacoes]
    total = max(len(lidas), len(gabarito))
    return {
        celula: ((Counter(x[i] for x in lidas) & Counter(x[i] for x in gabarito)).total(), total)
        for i, celula in enumerate(CELULAS)
    }


def comparar(pasta: Path, modelos: list[str], emissores: list[Emissor], config: Config) -> list[dict]:
    pares = [(p, p.with_suffix(".csv")) for p in sorted(pasta.glob("*.pdf")) if p.with_suffix(".csv").exists()]
    linhas = []
    for modelo in modelos:
        inicio = time.monotonic()
        soma = {c: [0, 0] for c in CELULAS}
        aprovados = pelo_modelo = 0
        for pdf, gabarito in pares:
            r = processar_pdf(pdf, emissores, replace(config, modelo=modelo, modelo_maior=None))
            aprovados += r.situacao == "aprovado"
            pelo_modelo += r.situacao == "aprovado" and r.metodo == "llm"
            for celula, (certo, total) in acertos(r, ler_gabarito(gabarito)).items():
                soma[celula][0] += certo
                soma[celula][1] += total
        linhas.append(
            {
                "modelo": modelo,
                "documentos": len(pares),
                "aprovados": aprovados,
                "aprovados_pelo_modelo": pelo_modelo,
                **{c: f"{100 * certo / total:.1f}%" if total else "-" for c, (certo, total) in soma.items()},
                "segundos": round(time.monotonic() - inicio),
            }
        )
    return linhas
