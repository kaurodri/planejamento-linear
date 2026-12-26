import csv
import shutil
import socket
import subprocess
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parent.parent)]

import pdfs  # noqa: E402

from extrator import llm  # noqa: E402
from extrator.config import Config, ler_config, ler_emissores  # noqa: E402
from extrator.modelos import LinhaLLM, RespostaLLM  # noqa: E402
from extrator.normalizar import ler_data, ler_parcela, ler_valor, normalizar_descricao, resolver_data  # noqa: E402
from extrator.processo import interromper, processar_pasta, processar_pdf  # noqa: E402
from extrator.saida import Pastas, ler_registros  # noqa: E402

CONFIG = ler_config()
EMISSORES = ler_emissores()


class ComPasta(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.pasta)

    def ler(self, criar, *args, **kwargs):
        # Sem modelo: se o parser falhar, o teste mostra a falha em vez de chamar o Ollama.
        with mock.patch.object(llm, "conferir_modelo", side_effect=llm.OllamaIndisponivel("desligado")):
            return processar_pdf(criar(self.pasta / "doc.pdf", *args, **kwargs), EMISSORES, CONFIG)

    def conferir(self, r, esperado):
        self.assertEqual(r.situacao, "aprovado", r.motivos)
        self.assertEqual([(t.data.isoformat(), t.descricao_original, t.valor_centavos) for t in r.transacoes], esperado)


class Normalizacao(unittest.TestCase):
    def test_valores(self):
        casos = {
            "1.234,56": (123456, None), "-42,19": (4219, "-"), "−R$ 45,90": (4590, "-"), "R$ -5,00": (500, "-"),
            "50,00-": (5000, "-"), "50,00 -": (5000, "-"), "100,00 D": (10000, "D"), "100,00C": (10000, "C"),
            "+ 1.000.000,01": (100000001, "+"), "(3,00)": (300, "-"), "0,07": (7, None),
        }  # fmt: skip
        for texto, esperado in casos.items():
            self.assertEqual(ler_valor(texto), esperado, texto)
        for texto in ("45.90", "1.23,00", "abc", ""):
            self.assertIsNone(ler_valor(texto), texto)

    def test_datas(self):
        fim = date(2026, 1, 10)
        casos = {"12/12": "2025-12-12", "05/01": "2026-01-05", "12 DEZ": "2025-12-12", "3 de março de 2025": "2025-03-03", "01/02/24": "2024-02-01", "2025-07-09": "2025-07-09"}
        for texto, esperado in casos.items():
            self.assertEqual(resolver_data(ler_data(texto), None, fim).isoformat(), esperado, texto)
        self.assertIsNone(ler_data("31/02/2026"))
        self.assertIsNone(resolver_data(ler_data("12/03"), None, None))

    def test_parcelas_e_descricao(self):
        self.assertEqual(ler_parcela("LOJA PARC 03/10"), (3, 10))
        self.assertEqual(ler_parcela("Loja Parcela 2 de 5"), (2, 5))
        self.assertIsNone(ler_parcela("LOJA 24/7"))
        self.assertEqual(normalizar_descricao("Loja  de Móveis - Parcela 3/10", True), "LOJA DE MOVEIS")


class Parser(ComPasta):
    def test_extrato_em_colunas(self):
        r = self.ler(pdfs.extrato_colunas)
        self.conferir(
            r,
            [
                ("2026-03-05", "TRANSF RECEBIDA PIX FULANO DE TAL NUBANK", 200000),
                ("2026-03-05", "COMPRA CARTAO MERCADO", -30000),
                ("2026-03-10", "CONTA DE LUZ", -15050),
                ("2026-03-20", "TARIFA MENSAL", -20000),
            ],
        )
        self.assertEqual((r.emissor, r.tipo_documento, r.metodo), ("Bradesco", "extrato", "parser"))
        self.assertEqual([t.saldo_centavos for t in r.transacoes], [300000, 270000, 254950, 234950])

    def test_extrato_em_secoes(self):
        r = self.ler(pdfs.extrato_secoes)
        self.conferir(
            r,
            [
                ("2026-03-02", "Transferência recebida pelo Pix", 150000),
                ("2026-03-02", "Compra no débito PADARIA", -3000),
                ("2026-03-02", "Pagamento de fatura", -30000),
            ],
        )
        self.assertEqual(r.emissor, "Nubank")
        self.assertIn("Rendimento de 0,50", r.avisos[0])

    def test_extrato_com_recentes_primeiro_e_virada_de_ano(self):
        r = self.ler(pdfs.extrato_recentes_primeiro)
        self.conferir(r, [("2026-01-15", "Pix enviado", -10000), ("2025-12-28", "Salário", 20000)])

    def test_extrato_com_tabela_desenhada(self):
        r = self.ler(pdfs.extrato_tabela)
        self.assertEqual(r.estrategia, "tabela")
        self.conferir(r, [("2026-03-02", "PIX RECEBIDO DE CICLANO", 9000), ("2026-03-03", "=PADARIA", -2500), ("2026-03-04", "ONIBUS", -500)])

    def test_fatura(self):
        r = self.ler(pdfs.fatura)
        self.conferir(
            r,
            [
                ("2025-12-15", "Pagamento em 15 DEZ", 80000),
                ("2025-12-20", "Supermercado Bom Dia", -100000),
                ("2025-12-20", "Metrô", -520),
                ("2025-12-20", "Metrô", -520),
                ("2025-12-22", "Loja de Móveis - Parcela 3/10", -12000),
                ("2026-01-02", "Software Inc US$ 10,00", -5500),
                ("2026-01-02", "IOF de compra internacional", -193),
                ("2026-01-03", "Estorno Supermercado Bom Dia", 3385),
            ],
        )
        parcela = r.transacoes[4]
        self.assertEqual((parcela.descricao, parcela.parcela_atual, parcela.parcela_total), ("LOJA DE MOVEIS", 3, 10))

    def test_fatura_em_dois_lados(self):
        r = self.ler(pdfs.fatura_dois_lados)
        self.assertEqual(r.situacao, "aprovado", r.motivos)
        self.assertEqual(
            [t.descricao for t in r.transacoes],
            ["ACADEMIA", "FARMACIA", "POSTO UNIDADE CENTRO", "LIVRARIA", "CINEMA", "PIZZARIA FORNO E MASSA"],
        )


class Reprovacao(ComPasta):
    def test_total_divergente_vai_para_revisao(self):
        r = self.ler(pdfs.fatura, total="R$ 1.153,49")
        self.assertEqual((r.situacao, r.diferenca_centavos), ("revisao", 1))
        r = self.ler(pdfs.extrato_colunas, final="2.349,51")
        self.assertEqual(r.situacao, "revisao")

    def test_pdf_sem_texto_com_senha_ou_danificado(self):
        r = self.ler(pdfs.sem_texto)
        self.assertEqual(r.situacao, "rejeitado")
        self.assertIn("camada de texto", r.motivos[0].texto)
        r = self.ler(lambda a: pdfs.pdf(a, [[(40, 40, "oi")]], senha="123"))
        self.assertIn("senha", r.motivos[0].texto)
        (self.pasta / "doc.pdf").write_bytes(b"%PDF-1.4 lixo")
        r = processar_pdf(self.pasta / "doc.pdf", EMISSORES, CONFIG)
        self.assertEqual(r.situacao, "rejeitado")


class Modelo(ComPasta):
    CERTAS = [("03/03/2026", "PADARIA ESTRELA", "R$ 25,00"), ("05/03/2026", "CINEMA CENTRAL", "R$ 60,00"), ("08/03/2026", "POSTO AVENIDA", "R$ 115,00")]

    def ler_com(self, linhas):
        resposta = RespostaLLM(transacoes=[LinhaLLM(data=d, descricao=t, valor=v, indicador="debito") for d, t, v in linhas])
        with mock.patch.object(llm, "conferir_modelo"), mock.patch.object(llm, "_perguntar", return_value=resposta):
            return processar_pdf(pdfs.fatura_blocos(self.pasta / "doc.pdf"), EMISSORES, CONFIG)

    def test_layout_desconhecido(self):
        r = self.ler_com(self.CERTAS)
        self.assertEqual(r.metodo, "llm")
        self.conferir(r, [("2026-03-03", "PADARIA ESTRELA", -2500), ("2026-03-05", "CINEMA CENTRAL", -6000), ("2026-03-08", "POSTO AVENIDA", -11500)])

    def test_linha_inventada_e_descartada(self):
        r = self.ler_com([*self.CERTAS, ("09/03/2026", "LOJA FALSA", "R$ 10,00"), self.CERTAS[0]])
        self.assertEqual((r.situacao, len(r.transacoes)), ("aprovado", 3))

    def test_digito_trocado_vai_para_revisao(self):
        r = self.ler_com([("03/03/2026", "PADARIA ESTRELA", "R$ 28,00"), *self.CERTAS[1:]])
        self.assertEqual(r.situacao, "revisao")
        self.assertTrue(any("não existem no texto" in m.texto for m in r.motivos))

    def test_modelo_da_nuvem_e_recusado(self):
        modelos = {"models": [{"name": "grande:cloud", "remote_host": "https://ollama.com"}, {"name": "local:1b"}]}
        with mock.patch.object(llm, "_pedir", return_value=modelos):
            llm.conferir_modelo("local:1b")
            for nome in ("grande:cloud", "ausente:1b"):
                with self.assertRaises(llm.OllamaIndisponivel):
                    llm.conferir_modelo(nome)


class Saida(ComPasta):
    def processar(self):
        with mock.patch.object(llm, "conferir_modelo", side_effect=llm.OllamaIndisponivel("desligado")):
            processar_pasta(self.pastas, EMISSORES, Config(), lambda *_: None)
        return {a.name: a.read_bytes() for a in self.pastas.saida.iterdir()}

    def setUp(self):
        super().setUp()
        self.pastas = Pastas(self.pasta)
        pdfs.extrato_tabela(self.pastas.entrada / "a.pdf")
        pdfs.fatura(self.pastas.entrada / "b.pdf", total="R$ 1,00")

    def test_interrompido_so_volta_a_ser_lido_se_pedirem(self):
        interromper(self.pastas, "a.pdf")
        self.processar()
        a, b = ler_registros(self.pastas)
        self.assertEqual((a.situacao, a.transacoes, b.situacao), ("interrompido", [], "revisao"))
        with mock.patch("extrator.processo.VERSAO", "outra"):
            self.processar()
        self.assertEqual(ler_registros(self.pastas)[0].situacao, "interrompido")

        (self.pastas.registros / f"{a.hash}.json").unlink()
        self.processar()
        # Interromper depois de terminar não apaga a leitura; um nome desconhecido não faz nada.
        for nome in ("a.pdf", "../a.pdf"):
            interromper(self.pastas, nome)
        self.assertEqual(ler_registros(self.pastas)[0].situacao, "aprovado")

    def test_csvs(self):
        arquivos = self.processar()
        self.assertEqual(len(arquivos), 3)
        texto = arquivos["consolidado.csv"].decode("utf-8-sig")
        linhas = list(csv.DictReader(texto.splitlines(), delimiter=";"))
        self.assertEqual([linha["valor_centavos"] for linha in linhas], ["9000", "-2500", "-500"])
        self.assertEqual(linhas[1]["descricao_original"], "'=PADARIA")
        self.assertNotIn("b.pdf", texto)
        self.assertIn("b.pdf", arquivos["revisao.csv"].decode("utf-8-sig"))

    def test_mesmo_pdf_gera_o_mesmo_csv(self):
        antes = self.processar()
        lido_em = [r.processado_em for r in ler_registros(self.pastas)]
        shutil.copy(self.pastas.entrada / "a.pdf", self.pastas.entrada / "copia.pdf")
        self.assertEqual(self.processar(), antes)
        self.assertEqual([r.processado_em for r in ler_registros(self.pastas)], lido_em)
        shutil.rmtree(self.pastas.registros)
        (self.pastas.entrada / "copia.pdf").unlink()
        self.pastas.registros.mkdir()
        self.assertEqual(self.processar(), antes)


class Rede(unittest.TestCase):
    def test_so_conecta_neste_computador(self):
        codigo = (
            "import socket; from extrator.rede import bloquear_rede; bloquear_rede()\n"
            "for destino in (('192.0.2.1', 80), ('exemplo.invalid', 80)):\n"
            "    try: socket.create_connection(destino, 1); print('abriu')\n"
            "    except PermissionError: print('bloqueado')\n"
            f"socket.create_connection(('127.0.0.1', {self.porta()}), 5); print('local')\n"
        )
        saida = subprocess.run([sys.executable, "-c", codigo], capture_output=True, text=True, cwd=Path(__file__).parent.parent)
        self.assertEqual(saida.stdout.split(), ["bloqueado", "bloqueado", "local"], saida.stderr)

    def porta(self):
        servidor = socket.create_server(("127.0.0.1", 0))
        self.addCleanup(servidor.close)
        return servidor.getsockname()[1]


if __name__ == "__main__":
    unittest.main()
