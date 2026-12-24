"""O fluxo de um PDF: triagem, parser, conciliação e, só se preciso, o modelo local."""

import hashlib
import json
from collections.abc import Callable
from datetime import datetime
from pathlib import Path

from . import VERSAO, llm
from .config import Config, Emissor
from .documento import Documento, triar
from .duplicatas import marcar
from .leitura import PdfRejeitado, ler_pdf
from .modelos import Motivo, Resultado
from .normalizador import Normalizador
from .parser import tentativas
from .saida import Pastas, exportar, gravar_registro, ler_lotes, ler_normalizador
from .validar import Avaliacao, avaliar

Progresso = Callable[[str], None]


def _melhor(avaliacoes: list[Avaliacao]) -> Avaliacao | None:
    """Para a revisão: a leitura que chegou mais perto de fechar."""

    def distancia(a: Avaliacao):
        return (a.diferenca is None, abs(a.diferenca or 0), len(a.motivos), -len(a.transacoes))

    return min(avaliacoes, key=distancia, default=None)


def _pelo_parser(doc: Documento, nome: str) -> tuple[Avaliacao | None, list[Avaliacao]]:
    feitas = []
    # Algumas faturas imprimem as compras com sinal negativo; a conciliação diz se é o caso.
    for inverter in (False, True) if doc.tipo == "fatura" else (False,):
        for estrategia, eventos in tentativas(doc):
            a = avaliar(doc, nome, estrategia, eventos, inverter=inverter)
            if a.aprovada:
                return a, feitas
            feitas.append(a)
    return None, feitas


def _pelo_modelo(doc: Documento, nome: str, modelo: str, config: Config, progresso: Progresso) -> Avaliacao:
    eventos, descartes = llm.extrair(doc, modelo, config, progresso)
    a = avaliar(doc, nome, modelo, eventos, metodo="llm")
    # O que o modelo inventou já ficou de fora; só importa se o documento não fechou.
    if not a.aprovada:
        a.motivos += descartes
    return a


def processar_pdf(
    arquivo: Path, emissores: list[Emissor], config: Config, progresso: Progresso = lambda _: None
) -> Resultado:
    resultado = Resultado(
        hash=calcular_hash(arquivo),
        documento=arquivo.name,
        situacao="rejeitado",
        versao=VERSAO,
        processado_em=datetime.now().isoformat(timespec="seconds"),
    )
    progresso("Lendo o PDF")
    try:
        paginas = ler_pdf(arquivo)
    except PdfRejeitado as erro:
        resultado.motivos = [Motivo(texto=str(erro))]
        return resultado

    doc = triar(paginas, emissores)
    resultado.situacao = "revisao"
    resultado.paginas = len(paginas)
    resultado.emissor = doc.emissor.nome
    resultado.tipo_documento = doc.tipo
    resultado.inicio, resultado.fim = doc.inicio, doc.fim
    so_imagem = [Motivo(pagina=p.numero, texto="Página sem texto (imagem)") for p in paginas if p.so_imagem]
    if doc.tipo is None:
        resultado.motivos = [Motivo(texto="Não foi possível saber se é fatura ou extrato"), *so_imagem]
        return resultado

    aprovada, feitas = _pelo_parser(doc, arquivo.name)
    extras: list[Motivo] = []
    total = doc.total_fatura if doc.tipo == "fatura" else doc.saldo_inicial
    # Sem o total impresso nada concilia, então o modelo só gastaria tempo.
    if not aprovada and total is not None:
        for modelo in filter(None, (config.modelo, config.modelo_maior)):
            resultado.modelo = modelo
            try:
                a = _pelo_modelo(doc, arquivo.name, modelo, config, progresso)
            except llm.OllamaIndisponivel as erro:
                extras.append(Motivo(texto=str(erro)))
                continue
            if a.aprovada:
                aprovada = a
                break
            feitas.append(a)

    if escolhida := aprovada or _melhor(feitas):
        resultado.metodo = escolhida.metodo
        resultado.estrategia = escolhida.estrategia
        resultado.transacoes = escolhida.transacoes
        resultado.diferenca_centavos = escolhida.diferenca
        resultado.motivos = escolhida.motivos
        # Um aviso de repetição só vale quando o total confere.
        resultado.avisos = escolhida.avisos if aprovada else []
    else:
        resultado.motivos = [Motivo(texto="Nenhuma transação encontrada")]
    if aprovada:
        resultado.situacao = "aprovado"
        resultado.avisos += [f"A página {m.pagina} é só imagem e não foi lida" for m in so_imagem]
    else:
        resultado.motivos = _sem_repetir([*resultado.motivos, *extras, *so_imagem])
    return resultado


def _avisar_repetidas(pastas: Pastas, resultado: Resultado, normalizador: Normalizador) -> None:
    """O PDF só fecha inteiro, então nada é removido: quem desfaz o lote repetido é o usuário."""
    dos_csvs = [t for lote in ler_lotes(pastas) for t in lote.transacoes]
    normalizador.nomear(dos_csvs)
    if n := sum(igual is not None for igual in marcar(resultado.transacoes, dos_csvs)):
        resultado.avisos.append(f"{n} transação(ões) também estão em um CSV importado e contam duas vezes")


def _sem_repetir(motivos: list[Motivo]) -> list[Motivo]:
    return list({(m.pagina, m.texto): m for m in motivos}.values())


def calcular_hash(arquivo: Path) -> str:
    return hashlib.sha256(arquivo.read_bytes()).hexdigest()


def _ja_lido(pastas: Pastas, hash_pdf: str) -> bool:
    registro = pastas.registros / f"{hash_pdf}.json"
    if not registro.exists():
        return False
    lido = json.loads(registro.read_text(encoding="utf-8"))
    # O que o usuário interrompeu só volta a ser lido se ele pedir.
    return lido["versao"] == VERSAO or lido["situacao"] == "interrompido"


def interromper(pastas: Pastas, nome: str) -> None:
    """Marca o PDF para não ser lido. Se a leitura dele já tinha terminado, vale o que foi lido."""
    for arquivo in pastas.entrada.iterdir():
        if arquivo.name == nome and not _ja_lido(pastas, hash_pdf := calcular_hash(arquivo)):
            gravar_registro(
                pastas,
                Resultado(
                    hash=hash_pdf,
                    documento=nome,
                    situacao="interrompido",
                    versao=VERSAO,
                    processado_em=datetime.now().isoformat(timespec="seconds"),
                    motivos=[Motivo(texto="Você interrompeu a leitura")],
                ),
            )


def processar_pasta(
    pastas: Pastas, emissores: list[Emissor], config: Config, progresso: Callable[[str, str], None]
) -> None:
    """Lê os PDFs novos da pasta de entrada. O hash evita ler duas vezes o mesmo arquivo."""
    for arquivo in sorted(a for a in pastas.entrada.iterdir() if a.suffix.lower() == ".pdf"):
        hash_pdf = calcular_hash(arquivo)
        if _ja_lido(pastas, hash_pdf):
            continue
        try:
            resultado = processar_pdf(arquivo, emissores, config, lambda e: progresso(arquivo.name, e))
        except Exception as erro:  # um PDF com problema não pode parar os outros
            resultado = Resultado(
                hash=hash_pdf,
                documento=arquivo.name,
                situacao="revisao",
                versao=VERSAO,
                processado_em=datetime.now().isoformat(timespec="seconds"),
                # Só o tipo: a mensagem do erro pode conter dados do documento.
                motivos=[Motivo(texto=f"Erro interno na leitura ({type(erro).__name__})")],
            )
        normalizador = ler_normalizador(pastas)
        normalizador.nomear(resultado.transacoes)
        if resultado.situacao == "aprovado":
            _avisar_repetidas(pastas, resultado, normalizador)
        gravar_registro(pastas, resultado)
        exportar(pastas, config)
    exportar(pastas, config)
