"""Lê config.json (preferências) e emissores.json (o que muda em cada banco)."""

import json
import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class Config:
    modelo: str = "llama3.2:1b"
    # Opcional: tenta de novo com este modelo antes de mandar para a revisão.
    modelo_maior: str | None = None
    separador: str = ";"
    codificacao: str = "utf-8-sig"
    contexto_maximo: int = 8192
    semente: int = 7
    tempo_limite_s: int = 900


def ler_config() -> Config:
    return Config(**json.loads((RAIZ / "config.json").read_text(encoding="utf-8")))


def sem_acento(texto: str) -> str:
    decomposto = unicodedata.normalize("NFKD", texto)
    return "".join(c for c in decomposto if not unicodedata.combining(c)).lower()


@dataclass(frozen=True)
class Emissor:
    id: str
    nome: str
    palavras: tuple[str, ...]
    # Expressões que somam às regras gerais de regras.py, comparadas sem acento e em minúsculas.
    ignorar: tuple[re.Pattern, ...] = ()
    pausar: tuple[re.Pattern, ...] = ()
    credito: tuple[re.Pattern, ...] = ()
    debito: tuple[re.Pattern, ...] = ()
    # Valores do resumo que mudam o saldo sem aparecer como transação (ex.: rendimento).
    ajustes: tuple[re.Pattern, ...] = ()
    # Posições fixas (x0, x1) por papel, quando o PDF não tem cabeçalho de colunas.
    colunas: dict[str, tuple[float, float]] = field(default_factory=dict)


DESCONHECIDO = Emissor("desconhecido", "Desconhecido", ())


def ler_emissores() -> list[Emissor]:
    lista = json.loads((RAIZ / "emissores.json").read_text(encoding="utf-8"))
    regras = ("ignorar", "pausar", "credito", "debito", "ajustes")
    return [
        Emissor(
            id=e["id"],
            nome=e["nome"],
            palavras=tuple(e["palavras"]),
            colunas={papel: tuple(x) for papel, x in e.get("colunas", {}).items()},
            **{r: tuple(re.compile(p) for p in e.get(r, [])) for r in regras},
        )
        for e in lista
    ]
