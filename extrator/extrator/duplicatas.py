"""Reconhece o mesmo lançamento vindo de arquivos diferentes, PDF ou CSV."""

from collections import defaultdict
from collections.abc import Iterable

from .modelos import Transacao
from .normalizar import ler_parcela

Digital = tuple


def digital(t: Transacao) -> Digital:
    """
    Data, valor com sinal, chave do estabelecimento e parcela. O sinal já separa entrada de saída.
    "Fatura" e "saída" contam como iguais: a mesma compra pode vir do PDF da fatura e de um CSV.
    """
    if t.chave is None:
        raise ValueError("A transação precisa passar pelo normalizador antes")
    parcela = ler_parcela(t.descricao_original)
    if t.parcela_atual and t.parcela_total:
        parcela = (t.parcela_atual, t.parcela_total)
    return t.data, t.valor_centavos, t.chave, parcela


def marcar(novas: Iterable[Transacao], gravadas: Iterable[Transacao]) -> list[str | None]:
    """
    Para cada nova que já está gravada, a descrição da gravada. Iguais dentro do mesmo arquivo são
    contadas: com uma passagem gravada e duas no arquivo, só a primeira é duplicata.
    """
    existentes: dict[Digital, list[str]] = defaultdict(list)
    for t in gravadas:
        existentes[digital(t)].append(t.descricao_original)
    return [existentes[d].pop(0) if existentes.get(d := digital(t)) else None for t in novas]


def repeticoes(origens: Iterable[list[Transacao]]) -> dict[Digital, list[Transacao]]:
    """Lançamentos iguais em arquivos diferentes, com um exemplo de cada arquivo."""
    grupos: dict[Digital, list[Transacao]] = defaultdict(list)
    for transacoes in origens:
        for d, t in {digital(t): t for t in transacoes}.items():
            grupos[d].append(t)
    return {d: iguais for d, iguais in grupos.items() if len(iguais) > 1}
