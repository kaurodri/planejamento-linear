"""Transforma os campos literais em transações e só aprova o que fecha com os totais impressos."""

from collections import Counter
from dataclasses import dataclass, field
from datetime import timedelta

from . import regras
from .config import sem_acento
from .documento import TOLERANCIA_FATURA_DIAS, Documento, valores
from .modelos import Metodo, Motivo, Transacao
from .normalizar import ler_data, ler_parcela, ler_valor, normalizar_descricao, resolver_data
from .parser import Bruta, Evento, Marca


@dataclass
class Avaliacao:
    estrategia: str
    metodo: Metodo
    transacoes: list[Transacao] = field(default_factory=list)
    motivos: list[Motivo] = field(default_factory=list)
    avisos: list[str] = field(default_factory=list)
    diferenca: int | None = None
    # (transações lidas antes do saldo, transações lidas até ele, saldo impresso)
    saldos: list[tuple[int, int, int]] = field(default_factory=list)

    @property
    def aprovada(self) -> bool:
        return not self.motivos


def reais(centavos: int) -> str:
    inteiro, resto = divmod(abs(centavos), 100)
    return f"{'-' if centavos < 0 else ''}{inteiro:,}".replace(",", ".") + f",{resto:02d}"


def _com_sinal(b: Bruta, tipo: str, inverter: bool) -> int | None:
    lido = ler_valor(b.valor)
    if not lido:
        return None
    centavos, marca = lido
    if tipo == "fatura":
        # Na fatura, valor positivo é compra; negativo ou "C" é pagamento ou estorno.
        credito = marca in ("-", "C") or b.papel == "credito"
        if inverter:
            credito = not credito
    elif b.papel != "valor":
        credito = b.papel == "credito"
    elif marca:
        credito = marca in ("+", "C")
    else:
        credito = b.secao != "debito"
    return centavos if credito else -centavos


def avaliar(
    doc: Documento,
    nome: str,
    estrategia: str,
    eventos: list[Evento],
    metodo: Metodo = "parser",
    inverter: bool = False,
) -> Avaliacao:
    a = Avaliacao(estrategia, metodo)
    zeradas = 0
    for e in eventos:
        if isinstance(e, Marca):
            if v := valores(e.saldo):
                a.saldos.append((len(a.transacoes), len(a.transacoes), v[0]))
            continue
        valor = _com_sinal(e, doc.tipo, inverter)
        lida = ler_data(e.data)
        data = resolver_data(lida, doc.inicio, doc.fim) if lida else None
        if valor == 0:
            zeradas += 1
            continue
        if valor is None:
            a.motivos.append(Motivo(pagina=e.pagina, texto="Valor em formato desconhecido"))
        if data is None:
            texto = "Data inválida" if doc.fim else "Não foi possível descobrir o ano das datas"
            a.motivos.append(Motivo(pagina=e.pagina, texto=texto))
        if not e.descricao.strip():
            a.motivos.append(Motivo(pagina=e.pagina, texto="Transação sem descrição"))
        if valor is None or data is None or not e.descricao.strip():
            continue
        parcela = ler_parcela(e.descricao) if doc.tipo == "fatura" else None
        if _fora_do_periodo(doc, data, parcela):
            a.motivos.append(Motivo(pagina=e.pagina, texto="Data fora do período do documento"))
        saldo = valores(e.saldo)[0] if e.saldo and valores(e.saldo) else None
        a.transacoes.append(
            Transacao(
                documento=nome,
                pagina=e.pagina,
                emissor=doc.emissor.nome,
                tipo_documento=doc.tipo,
                data=data,
                descricao_original=e.descricao.strip(),
                descricao=normalizar_descricao(e.descricao, doc.tipo == "fatura"),
                valor_centavos=valor,
                direcao="credito" if valor > 0 else "debito",
                saldo_centavos=saldo,
                parcela_atual=parcela[0] if parcela else None,
                parcela_total=parcela[1] if parcela else None,
                metodo=metodo,
            )
        )
        if saldo is not None:
            a.saldos.append((len(a.transacoes) - 1, len(a.transacoes), saldo))

    if zeradas:
        a.avisos.append(f"{zeradas} linha(s) com valor zero ficaram de fora")
    chaves = Counter((t.data, t.descricao_original, t.valor_centavos, t.saldo_centavos) for t in a.transacoes)
    if repetidas := sum(n - 1 for n in chaves.values()):
        a.avisos.append(f"{repetidas} transação(ões) idêntica(s) a outra, mantidas porque o total confere")
    if not a.transacoes:
        a.motivos.append(Motivo(texto="Nenhuma transação encontrada"))
    elif doc.tipo == "extrato":
        _conciliar_extrato(doc, a)
    else:
        _conciliar_fatura(doc, a)
    return a


def _fora_do_periodo(doc: Documento, data, parcela) -> bool:
    if doc.tipo == "extrato":
        return bool((doc.inicio and data < doc.inicio) or (doc.inicio and doc.fim and data > doc.fim))
    if doc.fim is None:
        return False
    # Parcelas trazem a data da compra original, que pode ser antiga.
    antiga = not parcela and data < doc.fim - timedelta(days=TOLERANCIA_FATURA_DIAS)
    return data > doc.fim or antiga


def _conciliar_extrato(doc: Documento, a: Avaliacao) -> None:
    if doc.saldo_inicial is None:
        a.motivos.append(Motivo(texto="Saldo inicial não encontrado: não há como conciliar"))
        return
    acumulado = [doc.saldo_inicial]
    for t in a.transacoes:
        acumulado.append(acumulado[-1] + t.valor_centavos)
    soma = acumulado[-1] - doc.saldo_inicial

    final = doc.saldo_final
    if final is None and a.saldos and a.saldos[-1][1] == len(a.transacoes):
        final = a.saldos[-1][2]
    if final is None:
        a.motivos.append(Motivo(texto="Saldo final não encontrado: não há como conciliar"))
        return
    a.diferenca = final - (doc.saldo_inicial + soma + sum(doc.ajustes))
    if a.diferenca:
        a.motivos.append(
            Motivo(texto=f"Saldo inicial + transações não bate com o final (diferença de {reais(a.diferenca)})")
        )
    if any(doc.ajustes):
        a.avisos.append(f"Rendimento de {reais(sum(doc.ajustes))} do resumo entrou só na conciliação")

    # Mais antigas primeiro ou mais recentes primeiro: todos os saldos têm de servir na mesma ordem.
    crescente = [s for s in a.saldos if acumulado[s[1]] != s[2]]
    decrescente = [s for s in a.saldos if doc.saldo_inicial + soma - acumulado[s[0]] + doc.saldo_inicial != s[2]]
    errados = min(crescente, decrescente, key=len)
    if errados and not doc.ajustes:
        i = min(errados[0][0], len(a.transacoes) - 1)
        a.motivos.append(
            Motivo(pagina=a.transacoes[i].pagina, texto=f"{len(errados)} saldo(s) impresso(s) não conferem com as transações")
        )


def _conciliar_fatura(doc: Documento, a: Avaliacao) -> None:
    if doc.total_fatura is None:
        a.motivos.append(Motivo(texto="Total da fatura não encontrado: não há como conciliar"))
        return
    pagamentos = [t for t in a.transacoes if t.valor_centavos > 0 and _pagamento(t)]
    tudo = -sum(t.valor_centavos for t in a.transacoes)
    sem_pagamentos = tudo + sum(t.valor_centavos for t in pagamentos)

    if doc.fatura_anterior is not None and pagamentos:
        opcoes = [doc.fatura_anterior + tudo]
    else:
        opcoes = [tudo, sem_pagamentos]
    a.diferenca = min((doc.total_fatura - o for o in opcoes), key=abs)
    if a.diferenca:
        a.motivos.append(
            Motivo(texto=f"Compras, pagamentos e encargos não batem com o total (diferença de {reais(a.diferenca)})")
        )
    elif pagamentos and doc.fatura_anterior is None and doc.total_fatura != tudo:
        a.avisos.append("O pagamento da fatura anterior não pôde ser conferido: o PDF não traz o valor dela")


def _pagamento(t: Transacao) -> bool:
    return bool(regras.PAGAMENTO.search(sem_acento(t.descricao)))
