"""
Propõe juntar nomes que a limpeza não juntou: por texto, por vetores e, em último caso, pelo modelo.
Nada aqui muda um lançamento. Cada proposta espera o usuário aceitar ou recusar.
"""

import hashlib
import re
from collections import Counter
from collections.abc import Callable
from functools import lru_cache
from typing import Literal

from pydantic import BaseModel, ValidationError

from . import llm
from .config import Config
from .modelos import Transacao
from .normalizador import Normalizador, simplificar, titulo

INSTRUCAO = (
    "Você identifica o estabelecimento em descrições abreviadas de cartão e banco. "
    "Devolva só o nome do estabelecimento, sem número de loja, cidade nem código. "
    "Se não tiver certeza, devolva nome vazio e incerto verdadeiro. Não invente nomes. "
    "Se um dos nomes já conhecidos for o mesmo estabelecimento, copie esse nome."
)
EXEMPLOS = "Exemplos:\nburg king jk = Burger King\nmerc livre = Mercado Livre\nxkz tr = (vazio)\n"
CANDIDATOS = 3


class Sugestao(BaseModel):
    chave: str
    nome: str
    camada: Literal["texto", "vetores", "modelo"]
    confianca: float


class RespostaNome(BaseModel):
    nome: str
    incerto: bool
    motivo: str


class Cache(BaseModel):
    """Respostas do Ollama. A chave inclui o modelo e a instrução: mudar um deles pergunta de novo."""

    vetores: dict[str, list[float]] = {}
    nomes: dict[str, RespostaNome] = {}


class Busca(BaseModel):
    sugestoes: list[Sugestao] = []
    avisos: list[str] = []


@lru_cache(maxsize=None)
def _letras(texto: str) -> Counter[str]:
    return Counter(texto)


def semelhanca(a: str, b: str, minima: float = 0.0) -> float:
    """1 menos a distância de edição dividida pelo tamanho do maior; 0 se não alcança a mínima."""
    if a == b:
        return 1.0
    maior = max(len(a), len(b))
    if not a or not b or abs(len(a) - len(b)) > maior * 0.5:
        return 0.0
    # As letras em comum já limitam a nota, e contá-las é bem mais rápido.
    if minima and (_letras(a) & _letras(b)).total() < minima * maior:
        return 0.0
    anterior = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        atual = [i]
        for j, y in enumerate(b, 1):
            atual.append(min(anterior[j] + 1, atual[-1] + 1, anterior[j - 1] + (x != y)))
        anterior = atual
    nota = 1 - anterior[-1] / maior
    return nota if nota >= minima else 0.0


@lru_cache(maxsize=None)
def _numeros(texto: str) -> tuple[str, ...]:
    """ "Posto 7" e "Posto 9" são parecidos no texto, mas são lojas diferentes."""
    return tuple(re.findall(r"\d+", texto))


def _uma_contem_a_outra(a: str, b: str, n: Normalizador) -> bool:
    menor, maior = sorted((a.split(), b.split()), key=len)
    return maior[: len(menor)] == menor and any(p not in n.regras.de_ramo for p in menor)


def _abreviada(chave: str) -> bool:
    """Palavras sem vogal, como em "blue btl cof"."""
    return any(len(p) >= 3 and p.isalpha() and not re.search(r"[aeiouy]", p) for p in chave.split())


def tem_relacao(nome: str, chave: str, minima: float, n: Normalizador) -> bool:
    """O nome devolvido precisa vir da descrição, e não da memória do modelo."""
    limpo = simplificar(nome)
    palavras = limpo.split()
    if not any(p not in n.regras.de_ramo for p in palavras):
        return False
    return set(palavras) <= set(chave.split()) or semelhanca(limpo, chave) >= minima


def buscar(
    transacoes: list[Transacao], n: Normalizador, config: Config, cache: Cache, progresso: Callable[[str], None]
) -> Busca:
    busca = Busca()
    limiares = n.regras.limiares
    vezes: Counter[str] = Counter()
    pendentes: set[str] = set()
    alvos: dict[str, str] = {simplificar(nome): nome for nome in n.regras.conhecidos}
    for t in transacoes:
        nome = n.nome(t.descricao_original)
        # O nome de uma pessoa não é agrupado nem enviado ao modelo.
        if nome.transferencia:
            continue
        vezes[nome.chave] += 1
        alvos[nome.chave] = nome.canonico
        if nome.revisar:
            pendentes.add(nome.chave)
    # Os mais repetidos primeiro. A ordem não depende da ordem dos arquivos.
    fila = sorted(pendentes, key=lambda c: (-vezes[c], c))

    ordenados = sorted(alvos)

    def candidatos(chave: str) -> list[str]:
        """Só nomes confirmados ou mais frequentes: assim um par não é proposto nos dois sentidos."""
        return [
            a
            for a in ordenados
            if a != chave
            and (a not in pendentes or (-vezes[a], a) < (-vezes[chave], chave))
            and alvos[a] not in n.dicionario.recusados.get(chave, [])
            and _numeros(a) == _numeros(chave)
        ]

    def propor(chave: str, nome: str, camada, confianca: float) -> None:
        busca.sugestoes.append(Sugestao(chave=chave, nome=nome, camada=camada, confianca=round(confianca, 2)))

    progresso("Comparando os nomes")
    duvidas: dict[str, list[str]] = {}
    sem_par: list[str] = []
    for chave in fila:
        notas = sorted(((semelhanca(chave, a, limiares["texto_medio"]), a) for a in candidatos(chave)), key=lambda x: (-x[0], x[1]))
        if notas and notas[0][0] >= limiares["texto_alto"]:
            propor(chave, alvos[notas[0][1]], "texto", notas[0][0])
            continue
        proximos = [a for nota, a in notas if nota >= limiares["texto_medio"]]
        proximos += [a for _, a in notas if a not in proximos and _uma_contem_a_outra(chave, a, n)]
        if proximos:
            duvidas[chave] = proximos[:CANDIDATOS]
        else:
            sem_par.append(chave)

    try:
        _por_vetores(n, config, cache, [*duvidas, *sem_par], alvos, candidatos, propor, duvidas, progresso)
    except llm.OllamaIndisponivel as erro:
        busca.avisos.append(f"Sem comparação por significado: {erro}")
    resolvidas = {s.chave for s in busca.sugestoes}
    restantes = [c for c in fila if c not in resolvidas and (c in duvidas or _abreviada(c))]
    try:
        _pelo_modelo(n, config, cache, restantes, alvos, duvidas, propor, busca, progresso)
    except llm.OllamaIndisponivel as erro:
        busca.avisos.append(f"Sem ajuda do modelo: {erro}")
    return busca


def _por_vetores(n, config, cache, chaves, alvos, candidatos, propor, duvidas, progresso) -> None:
    if not chaves:
        return
    modelo = n.regras.modelo_vetores
    llm.conferir_modelo(modelo)
    progresso("Comparando os nomes por significado")
    todos = sorted({*chaves, *alvos})
    faltam = [c for c in todos if f"{modelo}|{c}" not in cache.vetores]
    for i in range(0, len(faltam), 64):
        bloco = faltam[i : i + 64]
        for c, vetor in zip(bloco, llm.vetores(bloco, modelo, config), strict=True):
            cache.vetores[f"{modelo}|{c}"] = vetor
    for chave in chaves:
        v = cache.vetores[f"{modelo}|{chave}"]
        notas = [
            (sum(x * y for x, y in zip(v, cache.vetores[f"{modelo}|{a}"], strict=True)), a) for a in candidatos(chave)
        ]
        notas.sort(key=lambda x: (-x[0], x[1]))
        if notas and notas[0][0] >= n.regras.limiares["vetor_alto"]:
            propor(chave, alvos[notas[0][1]], "vetores", notas[0][0])
        elif proximos := [a for nota, a in notas if nota >= n.regras.limiares["vetor_medio"]]:
            duvidas[chave] = list(dict.fromkeys([*duvidas.get(chave, []), *proximos]))[:CANDIDATOS]


def _pelo_modelo(n, config, cache, chaves, alvos, duvidas, propor, busca, progresso) -> None:
    if not chaves:
        return
    versao = hashlib.sha256(f"{config.modelo}|{INSTRUCAO}|{EXEMPLOS}".encode()).hexdigest()[:12]
    llm.conferir_modelo(config.modelo)
    perguntas = 0
    adiadas = 0
    for chave in chaves:
        nomes = [alvos[a] for a in duvidas.get(chave, [])]
        texto = f"{EXEMPLOS}\nNomes já conhecidos: {', '.join(nomes) or 'nenhum'}\nDescrição: {chave}"
        guardada = f"{versao}|{texto}"
        if guardada not in cache.nomes:
            if perguntas >= n.regras.maximo_ao_modelo:
                adiadas += 1
                continue
            perguntas += 1
            progresso(f"Ollama vendo o nome {perguntas} de até {min(len(chaves), n.regras.maximo_ao_modelo)}")
            try:
                cache.nomes[guardada] = llm.conversar(INSTRUCAO, texto, RespostaNome, config.modelo, config, 120)
            except ValidationError:
                # Resposta cortada: vale como "não sei".
                cache.nomes[guardada] = RespostaNome(nome="", incerto=True, motivo="")
        resposta = cache.nomes[guardada]
        nome = " ".join(resposta.nome.split())[:80]
        if resposta.incerto or not nome or nome in n.dicionario.recusados.get(chave, []):
            continue
        conhecido = simplificar(nome) in {simplificar(x) for x in nomes}
        if simplificar(nome) == chave or not (
            conhecido or tem_relacao(nome, chave, n.regras.limiares["relacao_minima"], n)
        ):
            continue
        if not conhecido and nome == nome.lower():
            nome = titulo(nome)
        propor(chave, alvos.get(simplificar(nome), nome), "modelo", 0.5)
    if adiadas:
        busca.avisos.append(f"{adiadas} nome(s) ficaram para a próxima busca, para não ocupar o computador")
