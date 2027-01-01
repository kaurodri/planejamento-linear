"""
Descrição do banco -> nome do estabelecimento. "Uber" e "UBER *TRIP" geram a mesma chave.

Só a limpeza e o dicionário confirmado definem a chave usada nas duplicatas: são rápidos e sempre dão
o mesmo resultado. Similaridade e modelo (sugestoes.py) apenas propõem nomes ao usuário.
"""

import hashlib
import json
import re
from dataclasses import dataclass, field
from functools import cached_property
from typing import Literal

from pydantic import BaseModel

from .config import RAIZ, sem_acento
from .modelos import Transacao
from .normalizar import RE_PARCELA, ler_parcela

UFS = frozenset(
    "ac al ap am ba ce df es go ma mt ms mg pa pb pr pe pi rj rn rs ro rr sc sp se to".split()
)
# CPF, CNPJ, cartão e os trechos já mascarados pelo banco ("•••.123.456-••", "****1234").
RE_SENSIVEL = re.compile(
    r"\d{2}\.?\d{3}\.?\d{3}/\d{4}-?\d{2}"
    r"|\d{3}\.?\d{3}\.?\d{3}-\d{2}"
    r"|(?:\d[ .-]?){10,18}\d"
    r"|[*•x.]*[*•x]{2,}[\d*•x.\-/]*\d[\d*•x.\-/]*"
)
RE_DOMINIO = re.compile(
    r"\b(?:https?://)?(?:[a-z0-9-]+\.)*?([a-z0-9-]+)\.(?:(?:com|net|org|app|io)(?:\.br)?|br)(?:/\S*)?(?=\s|$)"
)
# Marca o lugar de um número de loja durante a limpeza.
CODIGO = "#"
RE_HORA = re.compile(r"\b\d{2}:\d{2}(?::\d{2})?\b")


class Dicionario(BaseModel):
    """O que o usuário confirmou. Tem prioridade sobre os nomes conhecidos de normalizador.json."""

    # Chave limpa -> nome.
    chaves: dict[str, str] = {}
    # Descrição simplificada -> nome: exceções que não seguem o grupo.
    descricoes: dict[str, str] = {}
    # Sugestões recusadas, para não voltarem: chave limpa -> nomes.
    recusados: dict[str, list[str]] = {}
    # Chave do nome (Nome.chave) -> "pilar" ou "pilar/subgaveta", em ids.
    categorias: dict[str, str] = {}


@dataclass(frozen=True)
class Nome:
    canonico: str
    chave: str
    camada: Literal["limpeza", "dicionario"]
    confianca: float
    revisar: bool
    # Resultado da limpeza, antes do dicionário.
    limpa: str
    transferencia: bool


@dataclass(frozen=True)
class Regras:
    prefixos: list[str]
    transferencias: list[str]
    genericas: list[str]
    ramos: list[str]
    locais: list[str]
    conhecidos: dict[str, list[str]]
    limiares: dict[str, float]
    modelo_vetores: str
    maximo_ao_modelo: int

    @cached_property
    def finais(self) -> list[list[str]]:
        """Trechos que saem do fim, dos mais longos para os mais curtos."""
        return sorted((t.split() for t in [*self.genericas, *self.locais, *UFS]), key=len, reverse=True)

    @cached_property
    def de_ramo(self) -> frozenset[str]:
        return frozenset(p for ramo in self.ramos for p in ramo.split())


def ler_regras() -> Regras:
    return Regras(**json.loads((RAIZ / "normalizador.json").read_text(encoding="utf-8")))


def simplificar(texto: str) -> str:
    return re.sub(r"\s+", " ", sem_acento(texto)).strip()


def titulo(chave: str) -> str:
    pequenas = {"de", "da", "do", "das", "dos", "e"}
    return " ".join(p if p in pequenas and i else p[:1].upper() + p[1:] for i, p in enumerate(chave.split()))


@dataclass
class Normalizador:
    regras: Regras = field(default_factory=ler_regras)
    dicionario: Dicionario = field(default_factory=Dicionario)
    _feitos: dict[str, Nome] = field(default_factory=dict)

    def __post_init__(self):
        # Pela mesma limpeza, para a lista poder ser escrita como o nome aparece no banco.
        self._conhecidos: dict[str, str] = {}
        self._conhecidos = {
            self.limpar(alias)[0]: nome for nome, lista in self.regras.conhecidos.items() for alias in lista
        }

    def nome(self, descricao: str) -> Nome:
        if descricao not in self._feitos:
            self._feitos[descricao] = self._resolver(descricao)
        return self._feitos[descricao]

    def nomear(self, transacoes: list[Transacao]) -> int:
        """Preenche estabelecimento e chave. Devolve quantas transações mudaram."""
        mudaram = 0
        for t in transacoes:
            n = self.nome(t.descricao_original)
            mudaram += (t.estabelecimento, t.chave) != (n.canonico, n.chave)
            t.estabelecimento, t.chave = n.canonico, n.chave
        return mudaram

    def _resolver(self, descricao: str) -> Nome:
        limpa, transferencia = self.limpar(descricao)
        d = self.dicionario
        nome = d.descricoes.get(simplificar(descricao)) or d.chaves.get(limpa) or self._conhecido(limpa)
        if nome:
            return Nome(nome, simplificar(nome), "dicionario", 1.0, False, limpa, transferencia)
        # Transferência fica com o nome da pessoa; não há estabelecimento para procurar.
        return Nome(titulo(limpa), limpa, "limpeza", 0.5, not transferencia, limpa, transferencia)

    def _conhecido(self, limpa: str) -> str | None:
        """Nome de normalizador.json ou, se o usuário mudou esse nome, o que ele escolheu."""
        nome = self._conhecidos.get(limpa)
        return self.dicionario.chaves.get(simplificar(nome), nome) if nome else None

    def limpar(self, descricao: str) -> tuple[str, bool]:
        """Chave sem ruído e se é uma transferência."""
        simples = simplificar(descricao)
        texto = RE_SENSIVEL.sub(" ", RE_HORA.sub(" ", simples)).strip()
        if ler_parcela(texto):
            texto = RE_PARCELA.sub(" ", texto).strip()
        texto = self._sem_prefixos(texto, self.regras.prefixos)
        sem_transferencia = self._sem_prefixos(texto, self.regras.transferencias)
        transferencia = sem_transferencia != texto
        # "help.uber.com" depois do nome é ruído; sozinho, é o nome.
        texto = RE_DOMINIO.sub(lambda m: "" if m.start() else m[1], sem_transferencia)
        palavras = re.findall(r"[a-z0-9]+(?:[&'][a-z0-9]+)*", texto)
        # "iFood *IFOOD"
        palavras = [p for i, p in enumerate(palavras) if i == 0 or p != palavras[i - 1]]
        if not transferencia:
            palavras = self._sem_finais(self._sem_codigos(palavras))
        if palavras:
            return " ".join(palavras), transferencia
        # Nunca apaga tudo, mas também não devolve um documento que estava na descrição.
        resto = " ".join(re.findall(r"[a-z0-9]+", RE_SENSIVEL.sub(" ", simples)))
        # O código impede que descrições sem nome virem todas o mesmo estabelecimento.
        return resto or f"sem nome {hashlib.sha256(simples.encode()).hexdigest()[:6]}", transferencia

    @staticmethod
    def _sem_prefixos(texto: str, prefixos: list[str]) -> str:
        """Tira os prefixos do começo, mesmo em sequência, se sobrar algum nome depois."""
        ordenados = sorted(prefixos, key=len, reverse=True)
        while True:
            for prefixo in ordenados:
                if prefixo.endswith("*"):
                    m = re.match(rf"{re.escape(prefixo[:-1].strip())}\s*\*\s*", texto)
                else:
                    m = re.match(rf"{re.escape(prefixo)}\b[\s\-:*]*", texto)
                if m and re.search(r"[a-z0-9]", texto[m.end() :]):
                    texto = texto[m.end() :]
                    break
            else:
                return texto

    def _identifica(self, palavras: list[str]) -> bool:
        """ "Posto" ou "drogaria" sozinhos juntariam lojas diferentes."""
        return any(p != CODIGO and p not in self.regras.de_ramo for p in palavras)

    def _sem_codigos(self, palavras: list[str]) -> list[str]:
        """
        Troca números de loja e códigos por CODIGO. Números curtos ficam: "Posto 7" não é "Posto 9".
        """

        def codigo(p: str) -> bool:
            digitos = sum(c.isdigit() for c in p)
            return digitos >= 3 if p.isdigit() else digitos >= 2 and len(p) >= 5

        restantes = palavras[:1] + [CODIGO if codigo(p) else p for p in palavras[1:]]
        return restantes if self._identifica(restantes) else palavras

    def _sem_finais(self, palavras: list[str]) -> list[str]:
        final_de_endereco = False
        while True:
            for final in self.regras.finais:
                n = len(final)
                resto = palavras[:-n]
                if palavras[-n:] != final or not self._identifica(resto):
                    continue
                if " ".join(final) in self.regras.locais and not self._e_endereco(resto, final_de_endereco):
                    continue
                final_de_endereco = final_de_endereco or final[0] in UFS or final[0] in ("br", "bra", "brasil")
                palavras = resto
                break
            else:
                if not palavras or palavras[-1] != CODIGO:
                    return [p for p in palavras if p != CODIGO]
                palavras = palavras[:-1]

    def _e_endereco(self, resto: list[str], depois_vem_uf: bool) -> bool:
        """
        A cidade só é ruído depois de um número de loja, ou antes da UF se já houver um nome completo.
        Nos outros casos pode ser parte do nome, como em "Colégio Santos".
        """
        if resto[-1] == CODIGO:
            return True
        nome = [p for p in resto if p != CODIGO]
        return depois_vem_uf and (len(nome) > 1 or " ".join(nome) in self._conhecidos)
