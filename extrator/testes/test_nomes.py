import base64
import json
import shutil
import sys
import tempfile
import unittest
from datetime import date
from itertools import combinations
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parent.parent)]

import pdfs  # noqa: E402

from extrator import llm  # noqa: E402
from extrator.config import Config, ler_emissores  # noqa: E402
from extrator.importacao import Opcoes, analisar  # noqa: E402
from extrator.lotes import atender  # noqa: E402
from extrator.modelos import Transacao  # noqa: E402
from extrator.normalizador import Dicionario, Normalizador, simplificar  # noqa: E402
from extrator.nomes import atender_nomes, sugerir  # noqa: E402
from extrator.processo import processar_pasta  # noqa: E402
from extrator.saida import Pastas, ler_lotes, ler_registros  # noqa: E402
from extrator.sugestoes import Cache, buscar, semelhanca, tem_relacao  # noqa: E402

# Cada linha é um estabelecimento. Descrições da mesma linha devem se juntar; de linhas diferentes, nunca.
REFERENCIA = [
    ["Uber", "UBER *TRIP", "UBER   *TRIP HELP.UBER.COM", "Uber Do Brasil Tecnologia Ltda", "PAG*UberTrip", "uber.com"],
    ["UBER *EATS", "Uber Eats"],
    ["99", "99APP *99App", "99 *POP"],
    ["iFood", "IFOOD *IFOOD", "IFOOD.COM AGENCIA DE RESTAURANTES ONLINE S.A."],
    ["AMAZON.COM.BR SAO PAULO BR", "Amazon Marketplace", "AMAZON BR"],
    ["NETFLIX.COM", "Netflix", "Netflix Entretenimento Brasil LTDA"],
    ["Mercado Livre", "MERCADOLIVRE"],
    ["Mercado Extra", "COMPRA CARTAO MERCADO EXTRA 0193 SAO PAULO"],
    ["DROGARIA SAO PAULO 1234 SP", "Drogaria São Paulo"],
    ["Drogaria Rio"],
    ["Posto 1234"],
    ["Posto 5678"],
    ["Posto 7 Recife"],
    ["Posto 9 Recife"],
    ["C&A MODAS", "C&A Modas Ltda"],
    ["Extra"],
    ["Banco do Brasil"],
    ["Casas Bahia", "CASAS BAHIA 0021"],
    ["Transferência enviada pelo Pix - João Silva - •••.123.456-••", "PIX ENVIADO JOAO SILVA"],
    ["PIX RECEBIDO JOAO SOUZA"],
    ["Loja de Móveis 03/10", "LOJA DE MOVEIS - Parcela 4/10"],
    ["Tarifa mensal"],
    ["123.456.789-09"],
    ["987.654.321-00"],
]
# Nomes que não estão em normalizador.json nem serviram para montar as regras.
NAO_VISTOS = [
    ["PAG*PadariaEstrela", "PADARIAESTRELA"],
    ["Cantina da Nona", "CANTINA DA NONA 0042 CURITIBA PR", "SQ *CANTINA DA NONA"],
    ["Cantina do Nono"],
    ["STEAMGAMES.COM", "Steamgames"],
    ["Livraria Leitura", "LIVRARIA LEITURA LJ 118"],
    ["Livraria Cultura", "MP *LIVRARIA CULTURA"],
    ["Boulangerie Paul", "BOULANGERIE PAUL"],
    ["Academia Corpo", "COMPRA NO DEBITO ACADEMIA CORPO LTDA"],
    ["Colégio Santos", "COLEGIO SANTOS"],
    ["Colégio Vitória"],
    ["Padoca Santos"],
    ["Padoca Vitória"],
    ["Padoca Natal SP"],
]


def medir(grupos):
    """Pares certos que ficaram separados e pares errados que se juntaram."""
    n = Normalizador()
    itens = [(i, d, n.nome(d).chave) for i, g in enumerate(grupos) for d in g]
    pares = list(combinations(itens, 2))
    perdidos = [(a[1], b[1]) for a, b in pares if a[0] == b[0] and a[2] != b[2]]
    falsos = [(a[1], b[1]) for a, b in pares if a[0] != b[0] and a[2] == b[2]]
    return perdidos, falsos


def lancar(*descricoes):
    return [
        Transacao(
            documento="a.csv",
            emissor="",
            tipo_documento="csv",
            data=date(2026, 3, 1),
            descricao_original=d,
            descricao=d,
            valor_centavos=-100,
            direcao="debito",
            metodo="importação CSV",
            tipo="saida",
        )
        for d in descricoes
    ]


def ollama(nomes=None, vetores=None, falhar=()):
    """Finge o Ollama e guarda o que foi enviado a ele."""
    enviados = []

    def pedir(caminho, corpo=None, *_):
        if caminho == "/api/embed":
            return {"embeddings": [(vetores or {}).get(t, [1.0, 0.0, 0.0]) for t in corpo["input"]]}
        texto = corpo["messages"][-1]["content"]
        enviados.append(texto)
        chave = texto.rsplit("Descrição: ", 1)[1]
        nome = (nomes or {}).get(chave, "")
        return {"message": {"content": json.dumps({"nome": nome, "incerto": not nome, "motivo": ""})}}

    def conferir(modelo):
        if modelo in falhar:
            raise llm.OllamaIndisponivel("desligado")

    return patch.multiple(llm, _pedir=pedir, conferir_modelo=conferir), enviados


VETORES = "embeddinggemma"


def procurar(descricoes, dicionario=None, cache=None, **fingido):
    fingido.setdefault("falhar", (VETORES,))
    troca, enviados = ollama(**fingido)
    with troca:
        busca = buscar(
            lancar(*descricoes),
            Normalizador(dicionario=dicionario or Dicionario()),
            Config(),
            cache if cache is not None else Cache(),
            lambda _: None,
        )
    return {s.chave: (s.nome, s.camada) for s in busca.sugestoes}, busca.avisos, enviados


class Limpeza(unittest.TestCase):
    def test_pares_de_referencia(self):
        self.assertEqual(medir(REFERENCIA), ([], []))

    def test_estabelecimentos_nao_vistos(self):
        self.assertEqual(medir(NAO_VISTOS), ([], []))

    def test_mesma_entrada_mesma_saida(self):
        todas = [d for g in REFERENCIA + NAO_VISTOS for d in g]
        self.assertEqual([Normalizador().nome(d) for d in todas], [Normalizador().nome(d) for d in reversed(todas)][::-1])

    def test_nunca_vazio_e_sem_documentos(self):
        n = Normalizador()
        for d in ("PIX", "TED", "03/10", "***", "LTDA", "SP", "123.456.789-09", "5555 4444 3333 2222", "12.345.678/0001-90"):
            nome = n.nome(d)
            self.assertTrue(nome.chave and nome.canonico, d)
            self.assertNotRegex(nome.chave, r"\d{6,}|123 456|5555|345 678", d)

    def test_pessoa_nao_vai_para_revisao(self):
        nome = Normalizador().nome("PIX RECEBIDO MARIA SOUZA")
        self.assertEqual((nome.chave, nome.revisar), ("maria souza", False))

    def test_correcao_do_usuario_prevalece(self):
        n = Normalizador(dicionario=Dicionario(chaves={"uber": "Táxi"}, descricoes={"uber *trip": "Trabalho"}))
        self.assertEqual([n.nome(d).canonico for d in ("Uber", "UBER *TRIP", "UBER BR")], ["Táxi", "Trabalho", "Táxi"])


class Sugestoes(unittest.TestCase):
    def test_semelhanca(self):
        self.assertEqual(semelhanca("abc", "abc"), 1)
        self.assertAlmostEqual(semelhanca("padaria", "padarla"), 6 / 7)
        self.assertEqual(semelhanca("a", "abcdef"), 0)

    def test_por_texto(self):
        s, _, _ = procurar(["Padaria Estrela", "Padaria Estrela", "Padaria Estrela1", "Padaria Estrlea"])
        self.assertEqual(s.get("padaria estrlea"), ("Padaria Estrela", "texto"))
        self.assertNotIn("padaria estrela", s)

    def test_numeros_diferentes_nao_sao_sugeridos(self):
        s, _, _ = procurar(["Posto Shell 7", "Posto Shell 9"])
        self.assertEqual(s, {})

    def test_por_vetores(self):
        vetores = {"magalu loja virtual": [0.0, 1.0, 0.0], "varejo luiza": [0.0, 0.99, 0.141]}
        s, avisos, _ = procurar(["Magalu Loja Virtual", "Magalu Loja Virtual", "Varejo Luiza"], vetores=vetores, falhar=())
        self.assertEqual((s.get("varejo luiza"), avisos), (("Magalu Loja Virtual", "vetores"), []))

    def test_modelo_so_com_relacao_no_texto(self):
        s, _, enviados = procurar(["BURGR KNG", "XKZ TRT"], nomes={"burgr kng": "Burger King", "xkz trt": "Walmart"})
        self.assertEqual(s, {"burgr kng": ("Burger King", "modelo")})
        self.assertEqual(len(enviados), 2)
        n = Normalizador()
        self.assertFalse(tem_relacao("Padaria", "padaria xkz", 0.6, n))

    def test_modelo_nao_recebe_dados_sensiveis_nem_pessoas(self):
        _, _, enviados = procurar(["LJX 5555 4444 3333 2222", "BLTZ 123.456.789-09", "PIX ENVIADO JRG SLV 123.456.789-09"])
        texto = " ".join(enviados)
        self.assertEqual(len(enviados), 2)
        for proibido in ("5555", "123.456", "123 456", "jrg"):
            self.assertNotIn(proibido, texto)

    def test_cache_e_ordem(self):
        cache = Cache()
        descricoes = ["BURGR KNG", "MRCD LVR"]
        nomes = {"burgr kng": "Burger King"}
        primeira = procurar(descricoes, cache=cache, nomes=nomes)
        segunda = procurar(descricoes[::-1], cache=cache, nomes=nomes)
        self.assertEqual(primeira[0], segunda[0])
        self.assertEqual((len(primeira[2]), segunda[2]), (2, []))

    def test_sem_ollama(self):
        s, avisos, _ = procurar(
            ["Padaria Estrela", "Padaria Estrela", "Padaria Estrlea", "BLTZ KRT"], falhar=(VETORES, Config().modelo)
        )
        self.assertEqual(s, {"padaria estrlea": ("Padaria Estrela", "texto")})
        self.assertEqual(len(avisos), 2)

    def test_recusada_nao_volta(self):
        d = Dicionario(recusados={"padaria estrlea": ["Padaria Estrela"]})
        s, _, _ = procurar(["Padaria Estrela", "Padaria Estrela", "Padaria Estrlea"], dicionario=d)
        self.assertEqual(s, {})


class NaPasta(unittest.TestCase):
    def setUp(self):
        self.base = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.base)
        self.pastas = Pastas(self.base)
        self.config = Config()

    def importar(self, nome, *linhas):
        texto = "Data;Descrição;Valor\n" + "\n".join(linhas) + "\n"
        pedido = {
            "arquivo": nome,
            "conteudo": base64.b64encode(texto.encode()).decode(),
            "opcoes": {"tipo": "saida", "nome": nome},
        }
        enviar = lambda **x: atender(self.pastas, self.config, json.dumps({**pedido, **x}).encode())  # noqa: E731
        previa = enviar(acao="prever")
        prontas = previa["contagens"]["importadas"]
        if prontas:
            enviar(acao="importar", esperadas=prontas)
        return previa

    def pedir(self, acao="listar", aplicar=False, **mudanca):
        pedido = {"acao": acao, "aplicar": aplicar, "mudanca": mudanca or None}
        return atender_nomes(self.pastas, self.config, json.dumps(pedido).encode())

    def test_duplicata_com_nome_diferente(self):
        self.importar("a.csv", "13/03/2026;Uber;25,00", "14/03/2026;Padaria;5,00")
        previa = self.importar("b.csv", "13/03/2026;UBER *TRIP;25,00", "13/03/2026;UBER *EATS;25,00")
        self.assertEqual([(x["situacao"], x["igual_a"]) for x in previa["linhas"]], [("duplicada", "Uber"), ("ok", None)])
        # O original não muda.
        self.assertEqual({t.descricao_original for lote in ler_lotes(self.pastas) for t in lote.transacoes}, {"Uber", "Padaria", "UBER *EATS"})

    def test_previa_e_juncao(self):
        self.importar("a.csv", "13/03/2026;Mercadinho Zé;30,00", "14/03/2026;Bar X;5,00")
        self.importar("b.csv", "13/03/2026;JOSE ALIMENTOS;30,00")
        juncao = {"tipo": "nomear", "chaves": ["mercadinho ze", "jose alimentos"], "nome": "Mercadinho do Zé"}
        previa = self.pedir("mudar", **juncao)
        self.assertEqual((previa["lancamentos"], previa["repeticoes_antes"], previa["repeticoes_depois"]), (2, 0, 1))
        self.assertEqual(len(previa["novas"][0]["origens"]), 2)
        self.assertFalse((self.pastas.nomes / "dicionario.json").exists())

        lista = self.pedir("mudar", aplicar=True, **juncao)
        self.assertEqual([(g["nome"], g["lancamentos"]) for g in lista["grupos"]], [("Mercadinho do Zé", 2), ("Bar X", 1)])
        self.assertEqual((lista["desatualizados"], lista["repeticoes_total"]), (0, 1))
        consolidado = (self.pastas.saida / "consolidado.csv").read_text(encoding="utf-8-sig")
        self.assertEqual(consolidado.count("Mercadinho do Zé"), 2)
        self.assertIn("JOSE ALIMENTOS", consolidado)

        lista = self.pedir("mudar", aplicar=True, tipo="separar", descricoes=["JOSE ALIMENTOS"])
        self.assertEqual((len(lista["grupos"]), lista["repeticoes_total"]), (3, 0))
        # Separado, o nome ainda pode ser mudado, e o resto do grupo não acompanha.
        lista = self.pedir("mudar", aplicar=True, tipo="nomear", descricoes=["JOSE ALIMENTOS"], nome="José")
        self.assertEqual({g["nome"] for g in lista["grupos"]}, {"Mercadinho do Zé", "Bar X", "José"})

    def test_nome_escolhido_vale_para_as_proximas(self):
        escolhido = "Uber - Corridas / Transporte"
        self.importar("a.csv", "13/03/2026;Uber;1,00", "14/03/2026;UBER *TRIP;2,00", "15/03/2026;UBER *TRIP HELP.UBER.COM;3,00")
        lista = self.pedir("mudar", aplicar=True, tipo="nomear", chaves=["uber"], nome=escolhido)
        self.assertEqual([(g["nome"], g["lancamentos"]) for g in lista["grupos"]], [(escolhido, 3)])
        # "Uber Viagem" nunca tinha aparecido; o Uber Eats é outro estabelecimento.
        previa = self.importar("b.csv", "14/03/2026;Uber;2,00", "16/03/2026;UBER VIAGEM;4,00", "17/03/2026;UBER *EATS;5,00")
        self.assertEqual([x["estabelecimento"] for x in previa["linhas"]], [escolhido, escolhido, "Uber Eats"])
        self.assertEqual(previa["linhas"][0]["situacao"], "duplicada")
        # Um segundo nome substitui o primeiro em tudo.
        chaves = next(g["chaves"] for g in self.pedir()["grupos"] if g["nome"] == escolhido)
        self.pedir("mudar", aplicar=True, tipo="nomear", chaves=chaves, nome="Transporte")
        nome = self.importar("c.csv", "18/03/2026;Uber Viagens;6,00")["linhas"][0]["estabelecimento"]
        self.assertEqual(nome, "Transporte")

    def test_juntar_varia_com_o_nome_novo(self):
        self.importar("a.csv", "13/03/2026;Bar X;1,00", "14/03/2026;Boteco Y;2,00")
        self.pedir("mudar", aplicar=True, tipo="nomear", chaves=["bar x", "boteco y"], nome="Bares")
        # Só uma das chaves é enviada; a outra acompanha.
        lista = self.pedir("mudar", aplicar=True, tipo="nomear", chaves=["bar x"], nome="Lazer")
        self.assertEqual([(g["nome"], g["lancamentos"]) for g in lista["grupos"]], [("Lazer", 2)])

    def test_categoria_acompanha_o_nome(self):
        self.importar("a.csv", "13/03/2026;Bar X;1,00", "14/03/2026;Boteco Y;2,00")
        categorias = lambda lista: {g["nome"]: g["categoria"] for g in lista["grupos"]}  # noqa: E731
        lista = self.pedir("mudar", aplicar=True, tipo="categorizar", chaves=["bar x"], categoria="luxos")
        self.assertEqual(categorias(lista), {"Bar X": "luxos", "Boteco Y": None})
        lista = self.pedir("mudar", aplicar=True, tipo="nomear", chaves=["bar x"], nome="Lazer")
        self.assertEqual(categorias(lista), {"Lazer": "luxos", "Boteco Y": None})
        lista = self.pedir("mudar", aplicar=True, tipo="nomear", chaves=["boteco y", "bar x"], nome="Bares")
        self.assertEqual(categorias(lista), {"Bares": "luxos"})
        lista = self.pedir("mudar", aplicar=True, tipo="categorizar", chaves=["bares"], categoria=None)
        self.assertEqual(categorias(lista), {"Bares": None})

    def test_categoria_com_subgaveta(self):
        self.importar("a.csv", "13/03/2026;Bar X;1,00")
        categorias = lambda lista: {g["nome"]: g["categoria"] for g in lista["grupos"]}  # noqa: E731
        lista = self.pedir("mudar", aplicar=True, tipo="categorizar", chaves=["bar x"], categoria="luxos/a4-b")
        self.assertEqual(categorias(lista), {"Bar X": "luxos/a4-b"})
        lista = self.pedir("mudar", aplicar=True, tipo="nomear", chaves=["bar x"], nome="Lazer")
        self.assertEqual(categorias(lista), {"Lazer": "luxos/a4-b"})
        for invalida in ("luxos/", "/a4", "luxos/a4/b5"):
            with self.subTest(invalida), self.assertRaises(ValueError):
                self.pedir("mudar", aplicar=True, tipo="categorizar", chaves=["lazer"], categoria=invalida)

    def test_resolver_descricoes(self):
        self.pedir("mudar", aplicar=True, tipo="nomear", chaves=["bar x"], nome="Lazer")
        self.pedir("mudar", aplicar=True, tipo="categorizar", chaves=["padoca z"], categoria="estilo")
        pedido = {"acao": "resolver", "descricoes": ["BAR X", "Padoca Z", "Outro"]}
        nomes = atender_nomes(self.pastas, self.config, json.dumps(pedido).encode())["nomes"]
        self.assertEqual(
            {d: (x["nome"], x["categoria"]) for d, x in nomes.items()},
            {"BAR X": ("Lazer", None), "Padoca Z": (None, "estilo"), "Outro": (None, None)},
        )

    def test_separar_descricao_igual_a_chave(self):
        self.importar("a.csv", "13/03/2026;Uber;1,00", "14/03/2026;UBER *TRIP;2,00")
        lista = self.pedir("mudar", aplicar=True, tipo="separar", descricoes=["Uber"])
        self.assertEqual(len(lista["grupos"]), 2)

    def test_sugestao_so_vale_depois_de_aceita(self):
        self.importar("a.csv", "13/03/2026;Padaria Estrela;1,00", "14/03/2026;Padaria Estrela;2,00", "15/03/2026;Padaria Estrlea;3,00")
        troca, _ = ollama(falhar=(VETORES, self.config.modelo))
        with troca:
            sugerir(self.pastas, self.config, lambda _: None)
        lista = self.pedir()
        self.assertEqual((len(lista["grupos"]), lista["sugestoes"][0]["nome"]), (2, "Padaria Estrela"))
        recusada = self.pedir("mudar", aplicar=True, tipo="recusar", chaves=["padaria estrlea"], nome="Padaria Estrela")
        self.assertEqual((len(recusada["grupos"]), recusada["sugestoes"]), (2, []))

    def test_pdf_e_csv(self):
        self.pastas.entrada.mkdir(parents=True, exist_ok=True)
        pdfs.fatura(self.pastas.entrada / "f.pdf")
        processar_pasta(self.pastas, ler_emissores(), self.config, lambda *_: None)
        [r] = ler_registros(self.pastas)
        self.assertTrue(r.transacoes and all(t.chave and t.estabelecimento for t in r.transacoes))


if __name__ == "__main__":
    unittest.main()
