import argparse
import json
import logging
import sys
from pathlib import Path

from .rede import bloquear_rede

bloquear_rede()
# O pdfminer escreve trechos do PDF nos avisos; nada disso pode ir para o terminal.
logging.disable(logging.CRITICAL)

from .avaliacao import comparar  # noqa: E402
from .config import RAIZ, ler_config, ler_emissores  # noqa: E402
from .processo import processar_pasta  # noqa: E402
from .saida import Pastas  # noqa: E402

DADOS = RAIZ.parent / "dados" / "extrator"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    leitor = argparse.ArgumentParser(prog="extrator", description="Faturas e extratos em PDF para CSV, offline")
    comandos = leitor.add_subparsers(dest="comando", required=True)
    processar = comandos.add_parser("processar", help="lê os PDFs novos da pasta de entrada")
    processar.add_argument("--dados", type=Path, default=DADOS)
    medir = comandos.add_parser("comparar", help="mede modelos contra PDFs com gabarito")
    medir.add_argument("--gabarito", type=Path, default=DADOS / "gabarito")
    medir.add_argument("--modelos", help="nomes separados por vírgula; o padrão é o de config.json")
    opcoes = leitor.parse_args()
    config, emissores = ler_config(), ler_emissores()

    def informar(**evento) -> None:
        print(json.dumps(evento, ensure_ascii=False), flush=True)

    if opcoes.comando == "processar":
        try:
            processar_pasta(
                Pastas(opcoes.dados), emissores, config, lambda doc, etapa: informar(documento=doc, etapa=etapa)
            )
        except PermissionError:
            informar(erro="Não foi possível gravar os CSVs. Feche o arquivo se ele estiver aberto no Excel.")
            sys.exit(1)
    else:
        modelos = opcoes.modelos.split(",") if opcoes.modelos else [config.modelo]
        for linha in comparar(opcoes.gabarito, modelos, emissores, config):
            informar(**linha)


main()
