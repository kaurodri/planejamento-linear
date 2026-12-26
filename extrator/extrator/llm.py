"""Modelo local (Ollama) para layouts que o parser não resolve. Ele só copia texto; não calcula."""

import json
import re
import urllib.error
import urllib.request
from collections import Counter
from collections.abc import Callable
from typing import TypeVar

from pydantic import BaseModel, ValidationError

from . import regras
from .config import Config, sem_acento
from .documento import Documento
from .modelos import LinhaLLM, Motivo, RespostaLLM
from .normalizar import RE_VALOR, ler_data
from .parser import Bruta

Esquema = TypeVar("Esquema", bound=BaseModel)

ENDERECO = "http://127.0.0.1:11434"
LINHAS_POR_BLOCO = 40
INSTRUCAO = (
    "Você copia transações de extratos e faturas. Extraia apenas as linhas de transação. "
    "Não calcule, não corrija, não invente. Copie data, descrição e valor exatamente como aparecem. "
    "Não inclua saldos, totais, limites nem cabeçalhos. "
    'Em "indicador", use "debito" para compra, saída ou pagamento feito, "credito" para entrada, '
    'estorno ou recebimento, e "nenhum" se não souber.'
)

# Sem proxy: nem por configuração do sistema o texto sai deste computador.
_abrir = urllib.request.build_opener(urllib.request.ProxyHandler({})).open


class OllamaIndisponivel(Exception):
    pass


def _pedir(caminho: str, corpo: dict | None, limite: float) -> dict:
    dados = json.dumps(corpo).encode() if corpo else None
    pedido = urllib.request.Request(ENDERECO + caminho, dados, {"Content-Type": "application/json"})
    try:
        with _abrir(pedido, timeout=limite) as resposta:
            return json.load(resposta)
    except urllib.error.HTTPError:
        raise OllamaIndisponivel("O Ollama recusou o pedido") from None
    except (urllib.error.URLError, TimeoutError, ConnectionError):
        raise OllamaIndisponivel("O Ollama não respondeu. Abra o Ollama e reprocesse") from None


def conferir_modelo(modelo: str) -> None:
    """O modelo precisa estar baixado e rodar aqui: os "cloud" do Ollama mandam o texto para fora."""
    completo = modelo if ":" in modelo else f"{modelo}:latest"
    for m in _pedir("/api/tags", None, 5).get("models", []):
        if m["name"] == completo:
            if m.get("remote_host") or m.get("remote_model") or "cloud" in m["name"]:
                raise OllamaIndisponivel(f"O modelo {modelo} roda na nuvem e não pode ser usado")
            return
    raise OllamaIndisponivel(f"O modelo {modelo} não está instalado no Ollama")


def conversar(instrucao: str, texto: str, esquema: type[Esquema], modelo: str, config: Config, previstos: int) -> Esquema:
    """Resposta no esquema pedido, sempre igual para a mesma entrada."""
    necessario = len(instrucao + texto) // 2 + previstos
    contexto = 4096 if necessario <= 4096 else config.contexto_maximo
    resposta = _pedir(
        "/api/chat",
        {
            "model": modelo,
            "stream": False,
            "format": esquema.model_json_schema(),
            "messages": [{"role": "system", "content": instrucao}, {"role": "user", "content": texto}],
            "options": {
                "temperature": 0,
                "seed": config.semente,
                "num_ctx": contexto,
                "num_predict": min(previstos, contexto // 2),
            },
        },
        config.tempo_limite_s,
    )
    return esquema.model_validate_json(resposta["message"]["content"])


def vetores(textos: list[str], modelo: str, config: Config) -> list[list[float]]:
    """Um vetor de comprimento 1 por texto."""
    return _pedir("/api/embed", {"model": modelo, "input": textos}, config.tempo_limite_s)["embeddings"]


def _perguntar(bloco: str, modelo: str, config: Config) -> RespostaLLM:
    previstos = 80 * len(RE_VALOR.findall(bloco)) + 200
    return conversar(INSTRUCAO, f"Texto da página:\n\n{bloco}", RespostaLLM, modelo, config, previstos)


def _so_letras(texto: str) -> str:
    return re.sub(r"[^a-z0-9]", "", sem_acento(texto))


def _conferir(t: LinhaLLM, bloco: str, restantes: Counter) -> tuple[str, str] | None:
    """Devolve (valor, papel) se data, descrição e valor existem no texto; senão, None."""
    m = RE_VALOR.search(t.valor)
    if not m or restantes[m["numero"]] <= 0:
        return None
    if ler_data(t.data) is None or sem_acento(t.data).strip() not in sem_acento(bloco):
        return None
    texto = _so_letras(bloco)
    palavras = [_so_letras(p) for p in t.descricao.split()]
    if not any(palavras) or not all(p in texto for p in palavras):
        return None
    restantes[m["numero"]] -= 1
    # O sinal impresso vale mais que o palpite do modelo.
    for impresso in RE_VALOR.finditer(bloco):
        if impresso["numero"] == m["numero"]:
            if impresso["antes"] or impresso["meio"] or impresso["depois"]:
                return impresso.group().strip(), "valor"
            break
    return m["numero"], {"nenhum": "valor"}.get(t.indicador, t.indicador)


def extrair(
    doc: Documento, modelo: str, config: Config, progresso: Callable[[str], None]
) -> tuple[list[Bruta], list[Motivo]]:
    conferir_modelo(modelo)
    eventos: list[Bruta] = []
    motivos: list[Motivo] = []
    for pagina in doc.paginas:
        linhas = [linha.texto for linha in pagina.linhas]
        for i in range(0, len(linhas), LINHAS_POR_BLOCO):
            bloco = "\n".join(linhas[i : i + LINHAS_POR_BLOCO])
            if not RE_VALOR.search(bloco):
                continue
            progresso(f"Ollama lendo a página {pagina.numero} de {len(doc.paginas)}")
            try:
                resposta = _perguntar(bloco, modelo, config)
            except ValidationError:
                motivos.append(Motivo(pagina=pagina.numero, texto="O modelo não terminou a resposta"))
                continue
            restantes = Counter(m["numero"] for m in RE_VALOR.finditer(bloco))
            inventadas = 0
            for t in resposta.transacoes:
                if regras.casa(regras.IGNORAR, sem_acento(t.descricao).strip()):
                    continue
                if conferida := _conferir(t, bloco, restantes):
                    valor, papel = conferida
                    eventos.append(Bruta(pagina.numero, t.data, t.descricao, valor, papel))
                else:
                    inventadas += 1
            if inventadas:
                motivos.append(
                    Motivo(pagina=pagina.numero, texto=f"{inventadas} linha(s) do modelo não existem no texto do PDF")
                )
    return eventos, motivos
