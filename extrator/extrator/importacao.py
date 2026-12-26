"""Interpreta um CSV conforme as escolhas do usuário. Não grava nada: serve à prévia e à gravação."""

import re
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from .config import sem_acento
from .duplicatas import marcar
from .leitura_csv import NOMES, ArquivoCsv, ErroCsv, LinhaCsv, ler_csv, simplificar
from .modelos import Contagens, Tipo, Transacao
from .normalizador import Normalizador
from .normalizar import DataLida, ler_data, ler_parcela, normalizar_descricao

Papel = Literal[
    "data", "descricao", "valor", "tipo", "saldo", "categoria", "observacoes", "parcela", "ignorar"
]
FormatoData = Literal["dma", "mda", "amd"]
VALORES_DE_TIPO_MAXIMO = 30
DATA_MINIMA = date(2000, 1, 1)
NOME_PAPEL = {
    "data": "data", "descricao": "nome do lançamento", "valor": "valor", "tipo": "tipo", "saldo": "saldo",
    "categoria": "categoria", "observacoes": "observações", "parcela": "parcela",
}  # fmt: skip
EQUIVALENCIAS: dict[str, Tipo] = {
    **dict.fromkeys(("d", "db", "debito", "saida", "despesa", "gasto", "compra", "pagamento", "-"), "saida"),
    **dict.fromkeys(("c", "cr", "credito", "entrada", "receita", "deposito", "recebimento", "+"), "entrada"),
    **dict.fromkeys(("fatura", "cartao", "cartao de credito"), "fatura"),
}


class Opcoes(BaseModel):
    """O que o usuário escolhe. None é "detecte por mim"."""

    model_config = ConfigDict(extra="forbid")

    codificacao: str | None = None
    separador: str | None = None
    cabecalho: int | None = None
    # Um papel por coluna, na ordem do arquivo.
    papeis: list[Papel] | None = None
    formato_data: FormatoData | None = None
    decimal: Literal[",", "."] | None = None
    modo_tipo: Literal["fixo", "coluna", "sinal", "manual"] = "fixo"
    tipo: Tipo | None = None
    equivalencias: dict[str, Tipo | None] = {}
    # No modo "sinal", o normal é negativo = saída.
    negativo_e_entrada: bool = False
    nome: str = Field(default="", max_length=200)
    fatura: str = Field(default="", max_length=200)
    # Escolhas por linha do arquivo.
    tipos: dict[int, Tipo] = {}
    decisoes: dict[int, Literal["importar", "ignorar"]] = {}


Situacao = Literal["ok", "erro", "duplicada", "ignorada"]


@dataclass
class Lida:
    linha: LinhaCsv
    situacao: Situacao = "ok"
    # Motivo por campo ("data", "valor", "tipo", "descricao", "linha").
    problemas: dict[str, str] = field(default_factory=dict)
    data: date | None = None
    descricao: str = ""
    centavos: int | None = None  # com o sinal do arquivo
    tipo: Tipo | None = None
    saldo: int | None = None
    transacao: Transacao | None = None
    # Descrição do lançamento já gravado que é igual a este.
    igual_a: str | None = None


@dataclass
class Analise:
    arquivo: ArquivoCsv
    opcoes: Opcoes  # com o mapeamento já preenchido
    faltam: list[str] = field(default_factory=list)
    avisos: list[str] = field(default_factory=list)
    formato_data: FormatoData | None = None
    decimal: str | None = None
    lidas: list[Lida] = field(default_factory=list)

    @property
    def contagens(self) -> Contagens:
        n = Counter(x.situacao for x in self.lidas)
        return Contagens(importadas=n["ok"], ignoradas=n["ignorada"], duplicadas=n["duplicada"], com_erro=n["erro"])


# --- conversões --------------------------------------------------------------------------------


def _limpar(texto: str) -> str:
    return re.sub(r"\s+", " ", texto).strip()


def _sinal_e_numero(texto: str) -> tuple[int, str] | None:
    """Tira moeda, parênteses e marcadores. Devolve o sinal impresso e só o número."""
    t = re.sub(r"\s", "", texto).upper().replace("−", "-").replace("–", "-")
    t = re.sub(r"R\$|BRL", "", t)
    m = re.fullmatch(r"(\()?([+-])?([\d.,]*\d)(\))?([+-]|D|C|DB|CR)?", t)
    if not m or bool(m[1]) != bool(m[4]):
        return None
    negativo = bool(m[1]) or m[2] == "-" or m[5] in ("-", "D", "DB")
    return -1 if negativo else 1, m[3]


def ler_numero(texto: str, decimal: str) -> int | None:
    """Centavos com sinal. O separador decimal é escolhido para a coluna inteira, não por célula."""
    if not (lido := _sinal_e_numero(texto)):
        return None
    sinal, numero = lido
    milhar = "." if decimal == "," else ","
    m = re.fullmatch(rf"(\d{{1,3}}(?:{re.escape(milhar)}\d{{3}})+|\d+)(?:{re.escape(decimal)}(\d{{1,2}}))?", numero)
    if not m:
        return None
    return sinal * (int(m[1].replace(milhar, "")) * 100 + int((m[2] or "0").ljust(2, "0")))


def _detectar_decimal(celulas: list[str]) -> str | None:
    """None quando "1.234" ou "1,234" pode ser milhar ou decimal."""
    votos: Counter = Counter()
    duvida = False
    for celula in celulas:
        if not (lido := _sinal_e_numero(celula)):
            continue
        numero = lido[1]
        separadores = re.findall(r"[.,]", numero)
        if len(set(separadores)) == 2:
            votos[separadores[-1]] += 1
        elif len(separadores) > 1:
            votos["," if separadores[0] == "." else "."] += 1
        elif separadores and re.search(r"[.,]\d{1,2}$", numero):
            votos[separadores[0]] += 1
        elif separadores:
            duvida = True
    if votos:
        return votos.most_common(1)[0][0]
    return None if duvida else ","


def _partes_da_data(texto: str) -> tuple[int, int, int] | None:
    m = re.fullmatch(r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})", _sem_hora(texto))
    return (int(m[1]), int(m[2]), int(m[3])) if m else None


def _sem_hora(texto: str) -> str:
    return re.sub(r"(?:T|,?\s+)\d{1,2}:\d{2}.*$", "", texto.strip())


def _detectar_formato_data(celulas: list[str]) -> FormatoData | None:
    """None quando todas as datas servem como dia/mês e como mês/dia, com resultados diferentes."""
    partes = [p for c in celulas if (p := _partes_da_data(c))]
    if not partes:
        return "amd"
    if any(a > 12 for a, _, _ in partes):
        return "dma"
    if any(b > 12 for _, b, _ in partes):
        return "mda"
    return None if any(a != b for a, b, _ in partes) else "dma"


def ler_data_csv(texto: str, formato: FormatoData) -> tuple[date | None, str]:
    """A data ou, se não der, o motivo."""
    limpo = _sem_hora(texto)
    if partes := _partes_da_data(limpo):
        if formato == "amd":
            return None, "Data fora do formato ano-mês-dia"
        dia, mes = (partes[0], partes[1]) if formato == "dma" else (partes[1], partes[0])
        ano = partes[2] + (2000 if partes[2] < 100 else 0)
        data = DataLida(dia, mes, ano).com_ano(ano)
        return data, "" if data else "Data não existe"
    limpo = re.sub(r"^(\d{4})[/.](\d{2})[/.](\d{2})$", r"\1-\2-\3", limpo)
    lida = ler_data(limpo)
    if not lida:
        return None, "Data vazia" if not limpo else "Data inválida"
    if lida.ano is None:
        return None, "Data sem ano"
    return lida.com_ano(lida.ano), ""


# --- mapeamento --------------------------------------------------------------------------------


def celula(linha: LinhaCsv, i: int) -> str:
    return linha.celulas[i] if i < len(linha.celulas) else ""


def amostra_da_coluna(arquivo: ArquivoCsv, i: int) -> list[str]:
    return [c for linha in arquivo.linhas[:200] if (c := celula(linha, i).strip())]


def conteudo_da_coluna(celulas: list[str]) -> str:
    if not celulas:
        return "vazia"
    datas = sum(bool(_partes_da_data(c) or ler_data(_sem_hora(c))) for c in celulas)
    if datas >= 0.5 * len(celulas):
        return "data"
    numeros = sum(_sinal_e_numero(c) is not None for c in celulas)
    return "número" if numeros >= 0.5 * len(celulas) else "texto"


def sugerir_papeis(arquivo: ArquivoCsv) -> list[Papel]:
    papeis: list[Papel] = ["ignorar"] * len(arquivo.colunas)
    amostras = [amostra_da_coluna(arquivo, i) for i in range(len(papeis))]
    conteudos = [conteudo_da_coluna(a) for a in amostras]
    serve = {"data": {"data"}, "valor": {"número"}, "saldo": {"número"}}

    def livres(papel: str) -> list[int]:
        aceitos = serve.get(papel, {"data", "número", "texto"})
        return [i for i, p in enumerate(papeis) if p == "ignorar" and conteudos[i] in aceitos]

    # Primeiro o nome igual, depois o nome que contém a palavra.
    for igual in (True, False):
        for papel, nomes in NOMES.items():
            if papel in papeis:
                continue
            for nome in nomes:
                achadas = [
                    i
                    for i in livres(papel)
                    if (titulo := simplificar(arquivo.colunas[i])) == nome
                    or (not igual and len(nome) > 3 and re.search(rf"\b{re.escape(nome)}\b", titulo))
                ]
                if achadas:
                    papeis[achadas[0]] = papel
                    break
    # Sem nome conhecido, decide pelo conteúdo.
    if "data" not in papeis and (datas := livres("data")):
        papeis[datas[0]] = "data"
    if "valor" not in papeis and (numeros := livres("valor")):
        com_centavos = [i for i in numeros if any(re.search(r"[.,]\d{2}\D*$", c) for c in amostras[i])]
        papeis[(com_centavos or numeros)[0]] = "valor"
    if "descricao" not in papeis:
        textos = [i for i in livres("descricao") if conteudos[i] == "texto"]
        if textos:
            papeis[max(textos, key=lambda i: sum(map(len, amostras[i])) / len(amostras[i]))] = "descricao"
    return papeis


# --- análise -----------------------------------------------------------------------------------

RE_SOMA = re.compile(r"^(?:sub ?)?total(?: geral)?\b")
RE_SALDO = re.compile(r"^saldo (?:anterior|inicial|final|atual|do dia|em conta|disponivel)\b")


def _ignorar(a: Analise, x: Lida, colunas: dict[str, int]) -> str | None:
    """Motivo para a linha não ser um lançamento, ou None."""
    celulas = [c.strip() for c in x.linha.celulas]
    if not any(celulas):
        return "Linha vazia"
    nomes = [simplificar(c) for c in celulas]
    if a.arquivo.cabecalho and nomes == [simplificar(c) for c in a.arquivo.colunas][: len(nomes)] and len(nomes) > 1:
        return "Cabeçalho repetido"
    primeiro = next(n for n in nomes if n)
    descricao = simplificar(celula(x.linha, colunas["descricao"])) if "descricao" in colunas else ""
    # Com data válida é um lançamento, mesmo que a loja se chame "Total".
    sem_data = ler_data_csv(celula(x.linha, colunas["data"]), a.formato_data)[0] is None
    if sem_data and (RE_SOMA.match(primeiro) or RE_SOMA.match(descricao)):
        return "Linha de total"
    if RE_SALDO.match(primeiro) or RE_SALDO.match(descricao):
        return "Linha de saldo"
    return None


def _plural(n: int, um: str, varios: str) -> str:
    return f"{n} {um if n == 1 else varios}"


def valores_de_tipo(arquivo: ArquivoCsv, papeis: list[Papel]) -> list[str]:
    if "tipo" not in papeis:
        return []
    i = papeis.index("tipo")
    distintos = {}
    for linha in arquivo.linhas:
        if c := _limpar(celula(linha, i)):
            distintos.setdefault(sem_acento(c), c)
    return list(distintos.values())


def _conferir_escolhas(a: Analise) -> None:
    """Preenche o que falta para interpretar o arquivo, em palavras."""
    o, papeis = a.opcoes, a.opcoes.papeis
    for papel, n in Counter(papeis).items():
        if papel != "ignorar" and n > 1:
            a.faltam.append(f"Deixe só uma coluna como {NOME_PAPEL[papel]}")
    for papel in ("data", "valor"):
        if papel not in papeis:
            a.faltam.append(f"Escolha qual coluna tem {'a data' if papel == 'data' else 'o valor'}")
    if not o.nome.strip() and "descricao" not in papeis:
        a.faltam.append("Digite o nome do lançamento ou escolha a coluna que tem o nome")
    if o.modo_tipo == "fixo" and not o.tipo:
        a.faltam.append("Escolha o tipo: fatura, entrada ou saída")
    if o.modo_tipo == "coluna":
        if "tipo" not in papeis:
            a.faltam.append("Escolha qual coluna tem o tipo")
        elif len(valores_de_tipo(a.arquivo, papeis)) > VALORES_DE_TIPO_MAXIMO:
            a.faltam.append("A coluna de tipo tem valores demais. Escolha outra coluna ou outro modo")

    if "data" in papeis:
        i = papeis.index("data")
        a.formato_data = o.formato_data or _detectar_formato_data([celula(x, i) for x in a.arquivo.linhas])
        if a.formato_data is None:
            a.faltam.append("As datas são ambíguas (03/04 pode ser abril ou março). Escolha o formato da data")
    if "valor" in papeis:
        i = papeis.index("valor")
        a.decimal = o.decimal or _detectar_decimal([celula(x, i) for x in a.arquivo.linhas])
        if a.decimal is None:
            a.faltam.append("Os valores são ambíguos (1.234 pode ser mil ou um). Escolha o separador decimal")


def _definir_tipo(o: Opcoes, x: Lida, texto: str, equivalencias: dict[str, Tipo | None]) -> None:
    if x.linha.numero in o.tipos:
        x.tipo = o.tipos[x.linha.numero]
    elif o.modo_tipo == "fixo":
        x.tipo = o.tipo
    elif o.modo_tipo == "sinal" and x.centavos:
        x.tipo = "entrada" if (x.centavos < 0) == o.negativo_e_entrada else "saida"
    elif o.modo_tipo == "coluna":
        x.tipo = equivalencias.get(sem_acento(texto))
        if not x.tipo:
            x.problemas["tipo"] = "Tipo não reconhecido" if texto else "Tipo vazio"
    elif o.modo_tipo == "manual":
        x.problemas["tipo"] = "Escolha o tipo desta linha"


def _conferir_sinais(o: Opcoes, lidas: list[Lida]) -> None:
    """
    Em cada tipo, o sinal tem de ser sempre o mesmo. Um negativo no meio de uma fatura costuma ser
    estorno: importar como gasto estaria errado, então quem decide é o usuário, na linha.
    """
    if o.modo_tipo not in ("fixo", "coluna"):
        return
    for tipo in ("fatura", "entrada", "saida"):
        grupo = [x for x in lidas if x.tipo == tipo and x.centavos and x.linha.numero not in o.tipos]
        negativos = sum(x.centavos < 0 for x in grupo)
        # No empate, o esperado é positivo.
        esperado_negativo = negativos > len(grupo) - negativos
        for x in grupo:
            if (x.centavos < 0) != esperado_negativo:
                x.problemas["tipo"] = "Sinal contrário ao das outras linhas. Escolha o tipo"


def _conferir_totais(a: Analise, colunas: dict[str, int]) -> None:
    validas = [x for x in a.lidas if x.situacao != "ignorada" and x.centavos is not None]
    soma = sum(x.centavos for x in validas)
    for x in a.lidas:
        if x.situacao == "ignorada" and x.problemas.get("linha") == "Linha de total":
            total = ler_numero(celula(x.linha, colunas["valor"]), a.decimal)
            if total is not None and abs(total) != abs(soma):
                a.avisos.append(f"O total da linha {x.linha.numero} não bate com a soma das linhas")
    com_saldo = [x for x in validas if x.saldo is not None and x.transacao]
    if len(com_saldo) > 1:
        pares = list(zip(com_saldo, com_saldo[1:]))
        # Mais antigas primeiro ou mais recentes primeiro.
        crescente = sum(b.saldo - p.saldo != b.transacao.valor_centavos for p, b in pares)
        decrescente = sum(p.saldo - b.saldo != p.transacao.valor_centavos for p, b in pares)
        if errados := min(crescente, decrescente):
            a.avisos.append(f"{_plural(errados, 'saldo não bate', 'saldos não batem')} com os valores das linhas")


def analisar(
    conteudo: bytes,
    opcoes: Opcoes,
    gravadas: list[Transacao],
    nome_arquivo: str,
    hoje: date,
    lote: str = "",
    normalizador: Normalizador | None = None,
) -> Analise:
    arquivo = ler_csv(conteudo, opcoes.codificacao, opcoes.separador, opcoes.cabecalho)
    if not arquivo.linhas:
        raise ErroCsv("O arquivo não tem linhas de dados")
    papeis = opcoes.papeis
    # Outro separador muda as colunas: o mapeamento antigo não vale mais.
    if papeis is None or len(papeis) != len(arquivo.colunas):
        papeis = sugerir_papeis(arquivo)
    o = opcoes.model_copy(update={"papeis": papeis})
    a = Analise(arquivo, o)
    _conferir_escolhas(a)
    if arquivo.antes_do_cabecalho:
        n = arquivo.antes_do_cabecalho
        a.avisos.append(f"{_plural(n, 'linha antes do cabeçalho ficou', 'linhas antes do cabeçalho ficaram')} de fora")
    if fora := [c for c, p in zip(arquivo.colunas, papeis) if p == "ignorar"]:
        a.avisos.append(f"{_plural(len(fora), 'coluna não será importada', 'colunas não serão importadas')}: {', '.join(fora)}")
    if a.faltam:
        return a

    colunas = {p: i for i, p in enumerate(papeis) if p != "ignorar"}
    equivalencias = {sem_acento(k): v for k, v in equivalencias_sugeridas(arquivo, o).items()}
    for linha in arquivo.linhas:
        x = Lida(linha)
        a.lidas.append(x)
        if motivo := _ignorar(a, x, colunas):
            x.situacao, x.problemas = "ignorada", {"linha": motivo}
            continue
        _interpretar(a, x, colunas, equivalencias, hoje)
    _conferir_sinais(o, [x for x in a.lidas if x.situacao != "ignorada"])

    boas = []
    for x in a.lidas:
        if x.situacao == "ignorada":
            continue
        if x.problemas:
            x.situacao = "erro"
        else:
            x.transacao = _montar(o, x, colunas, nome_arquivo, lote)
            boas.append(x)
    _conferir_totais(a, colunas)
    # As gravadas também: o dicionário pode ter mudado depois delas.
    normalizador = normalizador or Normalizador()
    normalizador.nomear(gravadas)
    normalizador.nomear([x.transacao for x in boas])
    for x, igual_a in zip(boas, marcar([x.transacao for x in boas], gravadas)):
        x.igual_a = igual_a
        decisao = o.decisoes.get(x.linha.numero)
        if igual_a is not None and decisao != "importar":
            x.situacao = "duplicada"
        elif decisao == "ignorar":
            x.situacao = "ignorada"
            x.problemas["linha"] = "Ignorada por você"
    lidas = len(a.lidas)
    a.lidas = [x for x in a.lidas if x.problemas.get("linha") != "Linha vazia"]
    if vazias := lidas - len(a.lidas):
        a.avisos.append(f"{_plural(vazias, 'linha vazia ficou', 'linhas vazias ficaram')} de fora")
    return a


def _interpretar(a: Analise, x: Lida, colunas: dict[str, int], equivalencias, hoje: date) -> None:
    def ler(papel: str) -> str:
        return _limpar(celula(x.linha, colunas[papel])) if papel in colunas else ""

    if any(c.strip() for c in x.linha.celulas[len(a.arquivo.colunas) :]):
        x.problemas["linha"] = "Colunas a mais: confira o separador ou as aspas"
    x.data, motivo = ler_data_csv(ler("data"), a.formato_data)
    if not x.data:
        x.problemas["data"] = motivo
    elif not DATA_MINIMA <= x.data <= hoje + timedelta(days=366):
        x.problemas["data"] = "Data fora do intervalo aceito"
    x.centavos = ler_numero(ler("valor"), a.decimal)
    if x.centavos is None:
        x.problemas["valor"] = "Valor inválido" if ler("valor") else "Valor vazio"
    elif x.centavos == 0:
        x.problemas["valor"] = "Valor zero"
    x.descricao = ler("descricao") if "descricao" in colunas else _limpar(a.opcoes.nome)
    if not x.descricao:
        x.problemas["descricao"] = "Nome do lançamento vazio"
    x.saldo = ler_numero(ler("saldo"), a.decimal) if ler("saldo") else None
    _definir_tipo(a.opcoes, x, ler("tipo"), equivalencias)


def _montar(o: Opcoes, x: Lida, colunas: dict[str, int], nome_arquivo: str, lote: str) -> Transacao:
    def texto(papel: str) -> str | None:
        return _limpar(celula(x.linha, colunas[papel])) or None if papel in colunas else None

    fatura = x.tipo == "fatura"
    parcela = ler_parcela(texto("parcela") or "") or (ler_parcela(x.descricao) if fatura else None)
    # O tipo manda no sinal; o do arquivo já foi conferido.
    valor = abs(x.centavos) if x.tipo == "entrada" else -abs(x.centavos)
    return Transacao(
        documento=nome_arquivo,
        emissor="",
        tipo_documento="csv",
        data=x.data,
        descricao_original=x.descricao,
        descricao=normalizar_descricao(x.descricao, fatura),
        valor_centavos=valor,
        direcao="credito" if valor > 0 else "debito",
        saldo_centavos=x.saldo,
        parcela_atual=parcela[0] if parcela else None,
        parcela_total=parcela[1] if parcela else None,
        metodo="importação CSV",
        tipo=x.tipo,
        grupo=_limpar(o.nome) or None,
        fatura=(_limpar(o.fatura) or None) if o.modo_tipo == "fixo" and o.tipo == "fatura" or fatura else None,
        categoria=texto("categoria"),
        observacoes=texto("observacoes"),
        lote=lote or None,
        linha=x.linha.numero,
        linha_original=x.linha.original,
    )


def equivalencias_sugeridas(arquivo: ArquivoCsv, o: Opcoes) -> dict[str, Tipo | None]:
    """Cada valor da coluna de tipo com o tipo escolhido ou sugerido."""
    if o.modo_tipo != "coluna":
        return {}
    return {
        v: o.equivalencias[v] if v in o.equivalencias else EQUIVALENCIAS.get(sem_acento(v))
        for v in valores_de_tipo(arquivo, o.papeis)[: VALORES_DE_TIPO_MAXIMO + 1]
    }
