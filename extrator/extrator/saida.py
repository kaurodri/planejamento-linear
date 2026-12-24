"""Grava os registros e monta os CSVs. Tudo é refeito a partir dos registros, sempre igual."""

import csv
import io
import os
from pathlib import Path

from .config import Config
from .modelos import Resultado, Transacao

CAMPOS = list(Transacao.model_fields)


class Pastas:
    def __init__(self, base: Path):
        self.entrada = base / "entrada"
        self.registros = base / "registros"
        self.saida = base / "saida"
        for pasta in (base, self.entrada, self.registros, self.saida):
            # No Windows vale a permissão herdada da pasta do usuário.
            pasta.mkdir(mode=0o700, parents=True, exist_ok=True)


def _gravar(arquivo: Path, conteudo: bytes) -> None:
    """Troca o arquivo de uma vez: quem lê nunca vê um CSV pela metade."""
    temporario = arquivo.with_suffix(".tmp")
    temporario.write_bytes(conteudo)
    os.replace(temporario, arquivo)


def _celula(valor) -> str:
    texto = "" if valor is None else str(valor)
    # O texto vem do PDF: sem o apóstrofo, o Excel executaria uma descrição como "=...".
    return f"'{texto}" if isinstance(valor, str) and texto[:1] in ("=", "+", "-", "@", "\t") else texto


def _csv(campos: list[str], linhas: list[list], config: Config) -> bytes:
    texto = io.StringIO()
    escritor = csv.writer(texto, delimiter=config.separador, lineterminator="\r\n")
    escritor.writerow(campos)
    escritor.writerows([_celula(v) for v in linha] for linha in linhas)
    return texto.getvalue().encode(config.codificacao, errors="replace")


def _linhas(transacoes: list[Transacao]) -> list[list]:
    return [[getattr(t, c) for c in CAMPOS] for t in transacoes]


def ler_registros(pastas: Pastas) -> list[Resultado]:
    lidos = [
        Resultado.model_validate_json(a.read_text(encoding="utf-8")) for a in pastas.registros.glob("*.json")
    ]
    return sorted(lidos, key=lambda r: (r.documento, r.hash))


def gravar_registro(pastas: Pastas, r: Resultado) -> None:
    _gravar(pastas.registros / f"{r.hash}.json", r.model_dump_json(indent=1).encode())


def exportar(pastas: Pastas, config: Config) -> None:
    registros = ler_registros(pastas)
    aprovados = [r for r in registros if r.situacao == "aprovado"]
    arquivos = {
        f"{r.hash}.csv": _csv(CAMPOS, _linhas(r.transacoes), config) for r in aprovados
    }
    arquivos["consolidado.csv"] = _csv(
        CAMPOS, [linha for r in aprovados for linha in _linhas(r.transacoes)], config
    )
    arquivos["revisao.csv"] = _csv(
        ["documento", "pagina", "situacao", "motivo", "diferenca_centavos"],
        [
            [r.documento, m.pagina, r.situacao, m.texto, r.diferenca_centavos]
            for r in registros
            if r.situacao != "aprovado"
            for m in r.motivos
        ],
        config,
    )
    for nome, conteudo in arquivos.items():
        _gravar(pastas.saida / nome, conteudo)
    for sobra in pastas.saida.glob("*.csv"):
        if sobra.name not in arquivos:
            sobra.unlink()
