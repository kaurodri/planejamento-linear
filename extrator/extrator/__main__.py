import argparse
import json
import logging
import sys
from pathlib import Path

from .rede import bloquear_rede

bloquear_rede()
# O pdfminer escreve trechos do PDF nos avisos; nada disso pode ir para o terminal.
logging.disable(logging.CRITICAL)

from .config import RAIZ, ler_config, ler_emissores  # noqa: E402
from .saida import Pastas  # noqa: E402

DADOS = RAIZ.parent / "dados" / "extrator"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    leitor = argparse.ArgumentParser(prog="extrator", description="Faturas e extratos em PDF para CSV, offline")
    comandos = leitor.add_subparsers(dest="comando", required=True)
    processar = comandos.add_parser("processar", help="lê os PDFs novos da pasta de entrada")
    processar.add_argument("--dados", type=Path, default=DADOS)
    processar.add_argument("--interromper", metavar="PDF", help="não lê este arquivo da pasta de entrada")
    medir = comandos.add_parser("comparar", help="mede modelos contra PDFs com gabarito")
    medir.add_argument("--gabarito", type=Path, default=DADOS / "gabarito")
    medir.add_argument("--modelos", help="nomes separados por vírgula; o padrão é o de config.json")
    importar = comandos.add_parser("csv", help="prévia e importação de um CSV; o pedido vem pela entrada padrão")
    importar.add_argument("--dados", type=Path, default=DADOS)
    voltar = comandos.add_parser("desfazer", help="remove um lote importado de CSV")
    voltar.add_argument("lote")
    voltar.add_argument("--dados", type=Path, default=DADOS)
    revisar = comandos.add_parser("nomes", help="lista e corrige nomes; o pedido vem pela entrada padrão")
    revisar.add_argument("--dados", type=Path, default=DADOS)
    procurar = comandos.add_parser("sugerir", help="procura nomes parecidos para juntar")
    procurar.add_argument("--dados", type=Path, default=DADOS)
    fatura = comandos.add_parser("fatura", help="PDF de uma fatura da casa; os dados vêm pela entrada padrão")
    fatura.add_argument("--dados", type=Path, default=DADOS)
    relatorio = comandos.add_parser("relatorio", help="PDF de um relatório; os dados vêm pela entrada padrão")
    relatorio.add_argument("--dados", type=Path, default=DADOS)
    opcoes = leitor.parse_args()
    config, emissores = ler_config(), ler_emissores()

    def informar(**evento) -> None:
        print(json.dumps(evento, ensure_ascii=False), flush=True)

    # O pdfplumber demora a carregar; a prévia do CSV não precisa dele.
    if opcoes.comando in ("csv", "desfazer"):
        from .lotes import atender, desfazer, responder

        pastas = Pastas(opcoes.dados)
        if opcoes.comando == "csv":
            print(responder(lambda: atender(pastas, config, sys.stdin.buffer.read())))
        else:
            print(responder(lambda: desfazer(pastas, config, opcoes.lote)))
    elif opcoes.comando == "nomes":
        from .lotes import responder
        from .nomes import atender_nomes

        print(responder(lambda: atender_nomes(Pastas(opcoes.dados), config, sys.stdin.buffer.read())))
    elif opcoes.comando == "fatura":
        from .fatura_pdf import gerar

        print(json.dumps(gerar(sys.stdin.buffer.read())))
    elif opcoes.comando == "relatorio":
        from .relatorio_pdf import gerar as gerar_relatorio

        print(json.dumps(gerar_relatorio(sys.stdin.buffer.read())))
    elif opcoes.comando == "sugerir":
        from .nomes import sugerir

        sugerir(Pastas(opcoes.dados), config, lambda etapa: informar(etapa=etapa))
    elif opcoes.comando == "processar":
        from .processo import interromper, processar_pasta

        pastas = Pastas(opcoes.dados)
        try:
            if opcoes.interromper:
                interromper(pastas, opcoes.interromper)
            processar_pasta(
                pastas, emissores, config, lambda doc, etapa: informar(documento=doc, etapa=etapa)
            )
        except PermissionError:
            informar(erro="Não foi possível gravar os CSVs. Feche o arquivo se ele estiver aberto no Excel.")
            sys.exit(1)
    else:
        from .avaliacao import comparar

        modelos = opcoes.modelos.split(",") if opcoes.modelos else [config.modelo]
        for linha in comparar(opcoes.gabarito, modelos, emissores, config):
            informar(**linha)


main()
