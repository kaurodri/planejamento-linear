"""Reconhece o mesmo lançamento vindo de arquivos diferentes, PDF ou CSV."""

from collections import Counter
from collections.abc import Iterable

from .modelos import Transacao
from .normalizar import ler_parcela, normalizar_descricao

Digital = tuple


def digital(t: Transacao) -> Digital:
    """
    Data, valor com sinal, descrição e parcela. O sinal já separa entrada de saída. "Fatura" e
    "saída" contam como iguais: a mesma compra pode vir do PDF da fatura e de um CSV de gastos.
    """
    parcela = ler_parcela(t.descricao_original)
    if t.parcela_atual and t.parcela_total:
        parcela = (t.parcela_atual, t.parcela_total)
    return t.data, t.valor_centavos, normalizar_descricao(t.descricao_original, True), parcela


def marcar(novas: Iterable[Transacao], gravadas: Iterable[Transacao]) -> list[bool]:
    """
    Verdadeiro para cada nova que já está gravada. Iguais dentro do mesmo arquivo são contadas:
    com uma passagem gravada e duas no arquivo, só a primeira é duplicata.
    """
    existentes = Counter(digital(t) for t in gravadas)
    vistas: Counter = Counter()
    marcas = []
    for t in novas:
        d = digital(t)
        vistas[d] += 1
        marcas.append(vistas[d] <= existentes[d])
    return marcas
