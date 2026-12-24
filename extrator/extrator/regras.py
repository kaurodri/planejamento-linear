"""Expressões que valem para qualquer emissor. Comparadas sem acento e em minúsculas."""

import re


def _lista(*expressoes: str) -> tuple[re.Pattern, ...]:
    return tuple(re.compile(e) for e in expressoes)


SALDO_INICIAL = _lista(r"^saldo (?:anterior|inicial)", r"^saldo do (?:mes|periodo) anterior")
SALDO_FINAL = _lista(r"^saldo (?:final|atual)", r"^s a l d o\b", r"^saldo (?:do|no fim do|ao final do) periodo")
SALDO_EM = re.compile(r"^saldo (?:em|de) (?=\d)")
SALDO_DO_DIA = _lista(r"^saldo(?: total)?(?: do| no)? ?dia\b", r"^saldo (?:diario|parcial)\b", r"^saldo$")

TOTAL_FATURA = _lista(
    r"\btotal (?:desta|dessa) fatura\b",
    r"\btotal da (?:sua )?fatura\b(?! anterior)",
    r"\bvalor (?:total )?da (?:sua )?fatura\b(?! anterior)",
    r"\btotal a pagar\b",
)
FATURA_ANTERIOR = _lista(
    r"\bfatura anterior\b", r"^saldo anterior\b", r"\bsaldo da fatura anterior\b"
)
VENCIMENTO = re.compile(r"\bvencimento\b")
PAGAMENTO = re.compile(r"^(?:pagamento|pagto|pgto)\b")

# Somas e avisos que parecem transação, mas não são.
IGNORAR = _lista(
    r"^saldo\b",
    r"^s a l d o\b",
    r"^(?:sub)?total\b",
    r"^(?:valor )?total\b",
    r"^(?:limite|pagamento minimo|vencimento|valor da fatura|fatura anterior)\b",
    r"^data\b.*\b(?:valor|saldo|r\$|credito|debito)",
)
# Compras das próximas faturas não entram no total desta.
PAUSAR = _lista(r"proximas? faturas?", r"lancamentos? futuros?", r"compras parceladas a vencer")
RETOMAR = _lista(
    r"^(?:lancamentos|transacoes|movimentacoes|compras|despesas|pagamentos|encargos|historico)\b"
)
CREDITO = _lista(r"^total de (?:entradas|creditos)\b")
DEBITO = _lista(r"^total de (?:saidas|debitos)\b")

COLUNAS = {
    "data": re.compile(r"^(?:data|dia|dt\.?)$"),
    "descricao": re.compile(
        r"^(?:descricao|historico|lancamentos?|estabelecimento|movimentacao|transacao|detalhes)$"
    ),
    "credito": re.compile(r"^(?:creditos?|entradas?)$"),
    "debito": re.compile(r"^(?:debitos?|saidas?)$"),
    "valor": re.compile(r"^(?:valor|valores)$"),
    "saldo": re.compile(r"^saldos?$"),
}


def casa(expressoes, texto: str) -> bool:
    return any(e.search(texto) for e in expressoes)
