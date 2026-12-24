"""Prévia, gravação e desfazer das importações de CSV, e os perfis de importação."""

import base64
import csv
import hashlib
import io
import json
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from .config import Config
from .importacao import Analise, Lida, Opcoes, amostra_da_coluna, analisar, conteudo_da_coluna, equivalencias_sugeridas
from .leitura_csv import ErroCsv, simplificar
from .modelos import Lote
from .saida import Pastas, exportar, gravar, ler_lotes, ler_normalizador, neutralizar, transacoes_gravadas

LINHAS_NA_PREVIA = 50
LINHAS_COM_PENDENCIA = 500


class Pedido(BaseModel):
    """O que a tela manda. Sem opções, o perfil do mesmo formato é aplicado sozinho."""

    model_config = ConfigDict(extra="forbid")

    acao: str
    arquivo: str = Field(min_length=1, max_length=255)
    conteudo: str  # base64
    opcoes: Opcoes | None = None
    # None procura pelo formato; "" não usa nenhum.
    perfil: str | None = None
    salvar_perfil: str = Field(default="", max_length=80)
    # Quantas linhas a prévia prometeu importar.
    esperadas: int | None = None


class Perfil(BaseModel):
    nome: str
    # Cabeçalhos do formato; vazio quando o arquivo não tem cabeçalho.
    colunas: list[str]
    opcoes: Opcoes


# --- perfis ------------------------------------------------------------------------------------


def _formato(a: Analise) -> list[str]:
    return [simplificar(c) for c in a.arquivo.colunas] if a.arquivo.cabecalho else []


def ler_perfis(pastas: Pastas) -> list[Perfil]:
    lidos = [Perfil.model_validate_json(p.read_text(encoding="utf-8")) for p in pastas.perfis.glob("*.json")]
    return sorted(lidos, key=lambda p: p.nome.casefold())


def _salvar_perfil(pastas: Pastas, nome: str, a: Analise) -> None:
    opcoes = a.opcoes.model_copy(
        update={
            "equivalencias": equivalencias_sugeridas(a.arquivo, a.opcoes),
            # Valem só para este arquivo.
            "tipos": {},
            "decisoes": {},
            "fatura": "",  # muda todo mês
            # Detectado de novo a cada arquivo, a não ser que o usuário tenha dito que não há.
            "cabecalho": 0 if a.opcoes.cabecalho == 0 else None,
        }
    )
    perfil = Perfil(nome=nome, colunas=_formato(a), opcoes=opcoes)
    arquivo = hashlib.sha256(nome.casefold().encode()).hexdigest()[:16]
    gravar(pastas.perfis / f"{arquivo}.json", perfil.model_dump_json(indent=1).encode())


# --- análise -----------------------------------------------------------------------------------


def _analisar(pastas: Pastas, p: Pedido, conteudo: bytes, lote: str = "") -> tuple[Analise, str | None]:
    gravadas, normalizador = transacoes_gravadas(pastas), ler_normalizador(pastas)

    def com(opcoes: Opcoes) -> Analise:
        return analisar(conteudo, opcoes, gravadas, p.arquivo, date.today(), lote, normalizador)

    if p.opcoes is not None:
        return com(p.opcoes), p.perfil or None
    perfis = ler_perfis(pastas)
    if p.perfil:
        escolhido = next((x for x in perfis if x.nome == p.perfil), None)
        if not escolhido:
            raise ErroCsv("Perfil não encontrado")
        return com(escolhido.opcoes), escolhido.nome
    a = com(Opcoes())
    if p.perfil is None and (formato := _formato(a)):
        if igual := next((x for x in perfis if x.colunas == formato), None):
            return com(igual.opcoes), igual.nome
    return a, None


def _linha_da_previa(x: Lida) -> dict:
    t = x.transacao
    return {
        "numero": x.linha.numero,
        "situacao": x.situacao,
        "igual_a": x.igual_a,
        "estabelecimento": t.estabelecimento if t else None,
        "problemas": x.problemas,
        "data": x.data.isoformat() if x.data else None,
        "descricao": x.descricao,
        "valor_centavos": t.valor_centavos if t else x.centavos,
        "tipo": x.tipo,
        "parcela": f"{t.parcela_atual}/{t.parcela_total}" if t and t.parcela_total else None,
        "original": x.linha.original[:500],
    }


def _previa(pastas: Pastas, a: Analise, perfil: str | None, hash_csv: str) -> dict:
    pendentes = normais = 0
    mostradas = []
    escolhidas = a.opcoes.tipos.keys() | a.opcoes.decisoes.keys()
    for x in a.lidas:
        if x.situacao in ("erro", "duplicada") or x.linha.numero in escolhidas:
            pendentes += 1
            mostrar = pendentes <= LINHAS_COM_PENDENCIA
        else:
            normais += 1
            mostrar = normais <= LINHAS_NA_PREVIA
        if mostrar:
            mostradas.append(_linha_da_previa(x))
    valores = [x.transacao.valor_centavos for x in a.lidas if x.situacao == "ok"]
    anterior = next((lote for lote in ler_lotes(pastas) if lote.hash == hash_csv), None)
    return {
        "opcoes": a.opcoes.model_dump(),
        "perfil": perfil,
        "perfis": [p.nome for p in ler_perfis(pastas)],
        "detectado": {
            "codificacao": a.arquivo.codificacao,
            "separador": a.arquivo.separador,
            "cabecalho": a.arquivo.cabecalho,
            "formato_data": a.formato_data,
            "decimal": a.decimal,
        },
        "colunas": [
            {"nome": nome, "conteudo": conteudo_da_coluna(amostra), "exemplos": list(dict.fromkeys(amostra))[:3]}
            for i, nome in enumerate(a.arquivo.colunas)
            for amostra in [amostra_da_coluna(a.arquivo, i)]
        ],
        "equivalencias": equivalencias_sugeridas(a.arquivo, a.opcoes),
        "faltam": a.faltam,
        "avisos": a.avisos,
        "contagens": a.contagens.model_dump(),
        "entradas_centavos": sum(v for v in valores if v > 0),
        "saidas_centavos": sum(v for v in valores if v < 0),
        "linhas": mostradas,
        "total_linhas": len(a.lidas),
        "ja_importado": {"nome": anterior.nome, "em": anterior.importado_em} if anterior else None,
    }


def _csv_das_invalidas(a: Analise) -> str:
    """As linhas com erro, nas colunas originais, para corrigir e enviar de novo."""
    texto = io.StringIO()
    escritor = csv.writer(texto, delimiter=a.arquivo.separador, lineterminator="\r\n")
    escritor.writerow([*a.arquivo.colunas, "motivo"])
    for x in a.lidas:
        if x.situacao == "erro":
            celulas = (x.linha.celulas + [""] * len(a.arquivo.colunas))[: max(len(x.linha.celulas), len(a.arquivo.colunas))]
            # Um valor negativo não é fórmula: com apóstrofo, não daria para enviar de novo.
            seguras = [c if conteudo_da_coluna([c]) == "número" else neutralizar(c) for c in celulas]
            escritor.writerow([*seguras, "; ".join(x.problemas.values())])
    return texto.getvalue()


# --- ações -------------------------------------------------------------------------------------


def atender(pastas: Pastas, config: Config, entrada: bytes) -> dict:
    p = Pedido.model_validate_json(entrada)
    conteudo = base64.b64decode(p.conteudo, validate=True)
    hash_csv = hashlib.sha256(conteudo).hexdigest()
    if p.acao == "prever":
        a, perfil = _analisar(pastas, p, conteudo)
        return _previa(pastas, a, perfil, hash_csv)
    if p.opcoes is None:
        raise ErroCsv("Confira a prévia antes de continuar")
    if p.acao == "invalidas":
        return {"csv": _csv_das_invalidas(_analisar(pastas, p, conteudo)[0])}
    if p.acao == "importar":
        return _importar(pastas, config, p, conteudo, hash_csv)
    raise ErroCsv("Ação desconhecida")


def _importar(pastas: Pastas, config: Config, p: Pedido, conteudo: bytes, hash_csv: str) -> dict:
    lotes = {lote.id for lote in ler_lotes(pastas)}
    numero = next(n for n in range(1, len(lotes) + 2) if f"{hash_csv[:12]}-{n}" not in lotes)
    ident = f"{hash_csv[:12]}-{numero}"
    a, perfil = _analisar(pastas, p, conteudo, ident)
    if a.faltam:
        raise ErroCsv(a.faltam[0])
    prontas = [x.transacao for x in a.lidas if x.situacao == "ok"]
    if not prontas:
        raise ErroCsv("Nenhuma linha para importar")
    if p.esperadas != len(prontas):
        raise ErroCsv("Os dados mudaram depois da prévia. Confira de novo antes de importar")
    salvar = " ".join(p.salvar_perfil.split())
    lote = Lote(
        id=ident,
        arquivo=p.arquivo,
        hash=hash_csv,
        importado_em=datetime.now().isoformat(timespec="seconds"),
        perfil=salvar or perfil,
        nome=" ".join(a.opcoes.nome.split()),
        modo_tipo=a.opcoes.modo_tipo,
        tipo=a.opcoes.tipo if a.opcoes.modo_tipo == "fixo" else None,
        contagens=a.contagens,
        transacoes=prontas,
    )
    if salvar:
        _salvar_perfil(pastas, salvar, a)
    # O original primeiro: um lote gravado sempre tem o arquivo dele.
    gravar(pastas.lotes / f"{ident}.csv", conteudo)
    gravar(pastas.lotes / f"{ident}.json", lote.model_dump_json(indent=1).encode())
    exportar(pastas, config)
    return {"lote": ident, "contagens": lote.contagens.model_dump()}


def desfazer(pastas: Pastas, config: Config, ident: str) -> dict:
    """Remove o lote inteiro e refaz o consolidado sem ele."""
    if ident not in {lote.id for lote in ler_lotes(pastas)}:
        raise ErroCsv("Importação não encontrada")
    (pastas.lotes / f"{ident}.json").unlink()
    (pastas.lotes / f"{ident}.csv").unlink(missing_ok=True)
    exportar(pastas, config)
    return {}


def responder(executar) -> str:
    try:
        resposta = executar()
    except ErroCsv as erro:
        resposta = {"erro": str(erro)}
    except PermissionError:
        resposta = {"erro": "O CSV consolidado não pôde ser atualizado. Feche-o no Excel e use “Ler pasta de entrada”."}
    return json.dumps(resposta, ensure_ascii=False)
