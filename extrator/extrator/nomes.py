"""Tela de nomes: grupos, correções com prévia do efeito e busca de sugestões."""

from collections import Counter, defaultdict
from collections.abc import Callable
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from .config import Config
from .duplicatas import repeticoes
from .leitura_csv import ErroCsv
from .modelos import Lote, Resultado
from .normalizador import Dicionario, Normalizador, simplificar, titulo
from .saida import Pastas, exportar, gravar, gravar_registro, ler_lotes, ler_normalizador, ler_registros
from .sugestoes import Busca, Cache, buscar

EXEMPLOS_DE_REPETICAO = 50


class Mudanca(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tipo: Literal["nomear", "separar", "recusar", "refazer", "categorizar"]
    # "nomear": chaves limpas e descrições avulsas que passam a ter o nome.
    chaves: list[str] = []
    descricoes: list[str] = []
    nome: str = Field(default="", max_length=80)
    # "categorizar": "pilar" ou "pilar/subgaveta", em ids, das chaves de grupo em "chaves"; nulo tira a categoria.
    categoria: str | None = Field(default=None, pattern=r"^[\w-]{1,64}(/[\w-]{1,64})?$")


class PedidoNomes(BaseModel):
    model_config = ConfigDict(extra="forbid")

    acao: Literal["listar", "mudar", "resolver"]
    mudanca: Mudanca | None = None
    # Falso só mostra o que mudaria.
    aplicar: bool = False
    # "resolver": descrições originais para as quais se quer o nome e a categoria atuais.
    descricoes: list[str] = []


class _Dados:
    """Tudo o que está gravado, já com os nomes de um normalizador."""

    def __init__(self, pastas: Pastas, n: Normalizador):
        self.registros: list[Resultado] = ler_registros(pastas)
        self.lotes: list[Lote] = ler_lotes(pastas)
        self.alterados: list[Resultado | Lote] = []
        self.mudaram = 0
        for origem in (*self.registros, *self.lotes):
            if mudaram := n.nomear(origem.transacoes):
                self.alterados.append(origem)
                self.mudaram += mudaram
        aprovados = [r for r in self.registros if r.situacao == "aprovado"]
        self.origens = [o.transacoes for o in (*aprovados, *self.lotes)]
        self.transacoes = [t for origem in self.origens for t in origem]
        self.repeticoes = repeticoes(self.origens)

    @property
    def excedentes(self) -> int:
        return sum(len(iguais) - 1 for iguais in self.repeticoes.values())


def _ler(arquivo, modelo):
    return modelo.model_validate_json(arquivo.read_text(encoding="utf-8")) if arquivo.exists() else modelo()


def _mudar_dicionario(d: Dicionario, m: Mudanca, n: Normalizador) -> Dicionario:
    novo = d.model_copy(deep=True)
    nome = " ".join(m.nome.split())
    if m.tipo == "refazer":
        return novo
    if m.tipo == "separar":
        for descricao in m.descricoes:
            atual = n.nome(descricao)
            proprio = titulo(simplificar(descricao))
            if simplificar(proprio) == atual.chave:
                proprio += " (separado)"
            novo.descricoes[simplificar(descricao)] = proprio
        return novo
    if m.tipo == "categorizar":
        for chave in m.chaves:
            if m.categoria:
                novo.categorias[chave] = m.categoria
            else:
                novo.categorias.pop(chave, None)
        return novo
    if not simplificar(nome):
        raise ErroCsv("Digite o nome")
    for chave in m.chaves:
        if m.tipo == "recusar":
            novo.recusados[chave] = sorted({*novo.recusados.get(chave, []), nome})
        else:
            novo.chaves[chave] = nome
    if m.tipo == "nomear":
        # Quem já apontava para o nome antigo vai junto, mesmo sem lançamentos agora.
        antigos = {n.dicionario.chaves.get(c) or n.nome(c).canonico for c in m.chaves}
        for chave, atual in d.chaves.items():
            if atual in antigos:
                novo.chaves[chave] = nome
        for antigo in antigos:
            if simplificar(antigo) in {simplificar(x) for x in n.regras.conhecidos}:
                novo.chaves[simplificar(antigo)] = nome
        for descricao in m.descricoes:
            novo.descricoes[simplificar(descricao)] = nome
        # A categoria acompanha o nome. Na junção, vale a do nome que já existia ou a primeira encontrada.
        grupos = [simplificar(d.chaves[c]) if c in d.chaves else c for c in m.chaves]
        grupos += [n.nome(x).chave for x in m.descricoes] + [simplificar(a) for a in antigos]
        if categoria := next((d.categorias[g] for g in grupos if g in d.categorias), None):
            novo.categorias.setdefault(simplificar(nome), categoria)
    return novo


def _listar(pastas: Pastas) -> dict:
    n = ler_normalizador(pastas)
    dados = _Dados(pastas, n)
    grupos = defaultdict(lambda: {"nome": "", "chaves": set(), "descricoes": Counter(), "avulsas": set(), "total": 0})
    camadas: Counter = Counter()
    vezes: Counter = Counter()
    for t in dados.transacoes:
        nome = n.nome(t.descricao_original)
        g = grupos[nome.chave]
        g["nome"] = nome.canonico
        if simplificar(t.descricao_original) in n.dicionario.descricoes:
            g["avulsas"].add(t.descricao_original)
        else:
            g["chaves"].add(nome.limpa)
        g["descricoes"][t.descricao_original] += 1
        g["total"] += t.valor_centavos
        camadas[nome.camada] += 1
        vezes[nome.chave] += 1
    busca = _ler(pastas.nomes / "sugestoes.json", Busca)
    # Uma sugestão antiga perde o sentido quando o nome já foi resolvido ou recusado.
    validas = [
        s
        for s in busca.sugestoes
        if s.chave in vezes
        and s.chave not in n.dicionario.chaves
        and s.nome not in n.dicionario.recusados.get(s.chave, [])
    ]
    return {
        "grupos": sorted(
            (
                {
                    "chave": chave,
                    "nome": g["nome"],
                    "categoria": n.dicionario.categorias.get(chave),
                    "chaves": sorted(g["chaves"]),
                    "avulsas": sorted(g["avulsas"]),
                    "descricoes": [{"texto": d, "vezes": q} for d, q in g["descricoes"].most_common()],
                    "lancamentos": g["descricoes"].total(),
                    "total_centavos": g["total"],
                }
                for chave, g in grupos.items()
            ),
            key=lambda g: (-g["lancamentos"], g["chave"]),
        ),
        "sugestoes": [
            {**s.model_dump(), "vezes": vezes[s.chave]} for s in sorted(validas, key=lambda s: (-vezes[s.chave], s.chave))
        ],
        "avisos": busca.avisos,
        "camadas": {"dicionario": camadas["dicionario"], "limpeza": camadas["limpeza"]},
        # Regras editadas depois da última gravação.
        "desatualizados": dados.mudaram,
        "repeticoes": _exemplos(dados),
        "repeticoes_total": dados.excedentes,
    }


def _resolver(pastas: Pastas, descricoes: list[str]) -> dict:
    n = ler_normalizador(pastas)
    escolhidos = {*n.dicionario.chaves.values(), *n.dicionario.descricoes.values()}
    nomes = {d: n.nome(d) for d in descricoes}
    return {
        "nomes": {
            d: {
                # Só o nome que o usuário escolheu; os da limpeza não substituem o texto do banco.
                "nome": nome.canonico if nome.canonico in escolhidos else None,
                "categoria": n.dicionario.categorias.get(nome.chave),
            }
            for d, nome in nomes.items()
        }
    }


def _exemplos(dados: _Dados, conhecidas=frozenset()) -> list[dict]:
    novas = [(d, iguais) for d, iguais in dados.repeticoes.items() if d not in conhecidas]
    return [
        {
            "data": iguais[0].data.isoformat(),
            "valor_centavos": iguais[0].valor_centavos,
            "nome": iguais[0].estabelecimento,
            "origens": [f"{t.documento}: {t.descricao_original}" for t in iguais],
        }
        for d, iguais in sorted(novas, key=lambda x: (x[0][0], x[0][1], x[0][2]))[:EXEMPLOS_DE_REPETICAO]
    ]


def atender_nomes(pastas: Pastas, config: Config, entrada: bytes) -> dict:
    p = PedidoNomes.model_validate_json(entrada)
    if p.acao == "listar":
        return _listar(pastas)
    if p.acao == "resolver":
        return _resolver(pastas, p.descricoes)
    if p.mudanca is None:
        raise ErroCsv("Pedido incompleto")
    atual = ler_normalizador(pastas)
    novo = Normalizador(dicionario=_mudar_dicionario(atual.dicionario, p.mudanca, atual))
    depois = _Dados(pastas, novo)
    if not p.aplicar:
        antes = _Dados(pastas, atual)
        return {
            "lancamentos": depois.mudaram,
            "repeticoes_antes": antes.excedentes,
            "repeticoes_depois": depois.excedentes,
            "novas": _exemplos(depois, antes.repeticoes.keys()),
        }
    # O dicionário primeiro: se algo parar no meio, a tela mostra o que ficou desatualizado.
    gravar(pastas.nomes / "dicionario.json", novo.dicionario.model_dump_json(indent=1).encode())
    for origem in depois.alterados:
        if isinstance(origem, Lote):
            gravar(pastas.lotes / f"{origem.id}.json", origem.model_dump_json(indent=1).encode())
        else:
            gravar_registro(pastas, origem)
    if depois.alterados:
        exportar(pastas, config)
    return _listar(pastas)


def sugerir(pastas: Pastas, config: Config, progresso: Callable[[str], None]) -> Busca:
    n = ler_normalizador(pastas)
    arquivo = pastas.nomes / "cache.json"
    cache = _ler(arquivo, Cache)
    try:
        busca = buscar(_Dados(pastas, n).transacoes, n, config, cache, progresso)
    finally:
        # Mesmo interrompida, a busca não repete as perguntas já respondidas.
        gravar(arquivo, cache.model_dump_json().encode())
    gravar(pastas.nomes / "sugestoes.json", busca.model_dump_json(indent=1).encode())
    return busca
