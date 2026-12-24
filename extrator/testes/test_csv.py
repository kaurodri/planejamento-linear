import base64
import csv
import json
import shutil
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parent.parent)]

import pdfs  # noqa: E402

from extrator.config import Config, ler_emissores  # noqa: E402
from extrator.importacao import Opcoes, analisar, ler_numero  # noqa: E402
from extrator.leitura_csv import ErroCsv, ler_csv  # noqa: E402
from extrator.lotes import atender, desfazer  # noqa: E402
from extrator.processo import processar_pasta  # noqa: E402
from extrator.saida import Pastas, ler_registros  # noqa: E402

HOJE = date(2026, 12, 24)
SAIDA = {"tipo": "saida", "nome": "Lote"}


def ver(texto, codificacao="utf-8", **opcoes):
    opcoes = {**SAIDA, **opcoes}
    return analisar(texto.encode(codificacao), Opcoes(**opcoes), [], "a.csv", HOJE)


def valores(a):
    return [(x.data.isoformat(), x.descricao, x.transacao.valor_centavos) for x in a.lidas if x.situacao == "ok"]


def problemas(a):
    return {x.linha.numero: x.problemas for x in a.lidas if x.situacao == "erro"}


class Leitura(unittest.TestCase):
    def test_separadores_e_codificacoes(self):
        texto = "Data;Descrição;Valor\n13/03/2026;Pão, leite;1.234,50\n14/03/2026;Açaí;10,00\n"
        esperado = [("2026-03-13", "Pão, leite", -123450), ("2026-03-14", "Açaí", -1000)]
        for codificacao, detectada in (("utf-8", "utf-8"), ("utf-8-sig", "utf-8"), ("latin-1", "cp1252"), ("utf-16", "utf-16")):
            a = ver(texto, codificacao)
            self.assertEqual(valores(a), esperado, codificacao)
            self.assertEqual((a.arquivo.codificacao, a.arquivo.separador), (detectada, ";"))
        a = ver('date,title,amount\n2026-03-13,"Pão, leite",1234.50\n2026-03-14,Açaí,10.00\n')
        self.assertEqual((a.arquivo.separador, a.formato_data, a.decimal), (",", "amd", "."))
        self.assertEqual(valores(a), esperado)
        self.assertEqual(valores(ver(texto.replace(";", "\t"))), esperado)

    def test_sem_cabecalho(self):
        a = ver("13/03/2026;Padaria;10,00\n14/03/2026;Mercado;20,00\n")
        self.assertEqual(a.arquivo.colunas, ["coluna 1", "coluna 2", "coluna 3"])
        self.assertEqual(valores(a)[0], ("2026-03-13", "Padaria", -1000))

    def test_linhas_antes_do_cabecalho_totais_e_repeticoes(self):
        a = ver(
            "Extrato da conta\nConta;123\n\nData;Histórico;Valor;Docto\n13/03/2026;SALDO ANTERIOR;500,00;\n"
            "13/03/2026;Padaria;10,00;1\n;;;\nData;Histórico;Valor;Docto\n14/03/2026;Total Express;20,00;2\n;Total;31,00;\n"
        )
        self.assertEqual(a.arquivo.cabecalho, 4)
        self.assertEqual(valores(a), [("2026-03-13", "Padaria", -1000), ("2026-03-14", "Total Express", -2000)])
        texto = " ".join(a.avisos)
        for trecho in ("2 linhas antes do cabeçalho", "Docto", "1 linha vazia", "total da linha 10 não bate"):
            self.assertIn(trecho, texto)

    def test_aspas_e_quebra_de_linha(self):
        a = ver('Data;Descrição;Valor\n13/03/2026;"Loja ""X""\nCentro; SP";10,00\n14/03/2026;Bar;5,00\n')
        self.assertEqual(valores(a), [("2026-03-13", 'Loja "X" Centro; SP', -1000), ("2026-03-14", "Bar", -500)])
        self.assertEqual([x.linha.numero for x in a.lidas], [2, 4])

    def test_recusas(self):
        for conteudo in (b"", b"PK\x03\x04", b"a;b\0;c", b"x" * (5 * 1024 * 1024 + 1)):
            with self.assertRaises(ErroCsv):
                ler_csv(conteudo)
        with self.assertRaisesRegex(ErroCsv, "20000 linhas"):
            ler_csv(b"1;2\n" * 20_001)


class Interpretacao(unittest.TestCase):
    def test_numeros(self):
        casos = {"(1.234,50)": -123450, "R$ 10": 1000, "- R$ 5,5": -550, "10,00-": -1000, "7,00 D": -700, "7,00C": 700, "−3,00": -300}
        for texto, esperado in casos.items():
            self.assertEqual(ler_numero(texto, ","), esperado, texto)
        for texto in ("1.23", "1,234", "abc", "", "(5,00", "12.34,00"):
            self.assertIsNone(ler_numero(texto, ","), texto)
        self.assertEqual(ler_numero("1,234.50", "."), 123450)

    def test_ambiguidade_e_perguntada(self):
        a = ver("Data;Descrição;Valor\n03/04/2026;Bar;1.234\n")
        self.assertEqual(len(a.faltam), 2)
        self.assertEqual(a.lidas, [])
        dma = ver("Data;Descrição;Valor\n03/04/2026;Bar;1.234\n", formato_data="dma", decimal=",")
        self.assertEqual(valores(dma), [("2026-04-03", "Bar", -123400)])
        mda = ver("Data;Descrição;Valor\n03/04/2026;Bar;1.234\n", formato_data="mda", decimal=",")
        self.assertEqual(valores(mda)[0][0], "2026-03-04")

    def test_o_que_falta(self):
        a = analisar(b"x;y\nfoo;bar\n", Opcoes(), [], "a.csv", HOJE)
        self.assertEqual(len([f for f in a.faltam if "data" in f or "valor" in f]), 2)
        self.assertTrue(any("tipo" in f for f in a.faltam))
        a = ver("13/03/2026;10,00\n", nome="")
        self.assertIn("Digite o nome", a.faltam[0])
        self.assertEqual(valores(ver("13/03/2026;10,00\n", nome="Feira"))[0][1], "Feira")

    def test_linhas_invalidas(self):
        a = ver(
            "Data;Descrição;Valor\n31/02/2026;A;1,00\n13/03/1980;B;1,00\n13/03/2026;;1,00\n13/03/2026;D;0,00\n"
            "13/03/2026;E;abc\n13/03/2026;F;1,00;sobra\n13/03/2026;G;1,00\n"
        )
        self.assertEqual({n: list(p) for n, p in problemas(a).items()}, {2: ["data"], 3: ["data"], 4: ["descricao"], 5: ["valor"], 6: ["valor"], 7: ["linha"]})
        self.assertEqual(a.contagens.importadas, 1)

    def test_modos_de_tipo(self):
        texto = "Data;Descrição;Valor;D/C\n13/03/2026;Luz;50,00;D\n14/03/2026;Salário;900,00;C\n15/03/2026;?;1,00;X\n"
        a = ver(texto, modo_tipo="coluna", tipo=None)
        self.assertEqual([v for *_, v in valores(a)], [-5000, 90000])
        self.assertEqual(problemas(a), {4: {"tipo": "Tipo não reconhecido"}})
        a = ver(texto, modo_tipo="coluna", equivalencias={"X": "fatura"})
        self.assertEqual(a.lidas[2].transacao.tipo, "fatura")

        texto = "Data;Descrição;Valor\n13/03/2026;Luz;-50,00\n14/03/2026;Salário;900,00\n"
        self.assertEqual([x.tipo for x in ver(texto, modo_tipo="sinal").lidas], ["saida", "entrada"])
        self.assertEqual([x.tipo for x in ver(texto, modo_tipo="sinal", negativo_e_entrada=True).lidas], ["entrada", "saida"])

        a = ver(texto, modo_tipo="manual", tipos={2: "saida"})
        self.assertEqual(valores(a), [("2026-03-13", "Luz", -5000)])
        self.assertIn("tipo", problemas(a)[3])

    def test_fatura_com_estorno_pede_o_tipo(self):
        texto = "date,title,amount\n2026-03-13,Loja 2/3,50.00\n2026-03-14,Bar,10.00\n2026-03-15,Estorno,-5.00\n"
        a = ver(texto, tipo="fatura", fatura="Cartão X – março")
        self.assertIn("Sinal contrário", problemas(a)[4]["tipo"])
        t = a.lidas[0].transacao
        self.assertEqual((t.valor_centavos, t.tipo, t.fatura, t.parcela_atual, t.descricao), (-5000, "fatura", "Cartão X – março", 2, "LOJA"))
        a = ver(texto, tipo="fatura", tipos={4: "entrada"})
        self.assertEqual(valores(a)[2], ("2026-03-15", "Estorno", 500))

    def test_saldo_divergente_avisa(self):
        texto = "Data;Descrição;Valor;Saldo\n13/03/2026;A;-10,00;90,00\n14/03/2026;B;-20,00;{}\n"
        self.assertFalse(any("saldo" in x for x in ver(texto.format("70,00"), modo_tipo="sinal").avisos))
        a = ver(texto.format("71,00"), modo_tipo="sinal")
        self.assertIn("1 saldo não bate", " ".join(a.avisos))
        self.assertEqual(a.contagens.importadas, 2)


class Lotes(unittest.TestCase):
    TEXTO = "Data;Descrição;Valor\n13/03/2026;Metrô;5,20\n13/03/2026;Metrô;5,20\n14/03/2026;=Bar;10,00\nruim;X;-1,00\n"

    def setUp(self):
        pasta = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, pasta)
        self.pastas = Pastas(pasta)

    def pedir(self, acao, texto=None, opcoes=SAIDA, **resto):
        conteudo = base64.b64encode((texto or self.TEXTO).encode()).decode()
        pedido = {"acao": acao, "arquivo": "gastos.csv", "conteudo": conteudo, "opcoes": opcoes, **resto}
        return atender(self.pastas, Config(), json.dumps(pedido).encode())

    def arquivos(self):
        return {str(a.relative_to(self.pastas.saida.parent)): a.read_bytes() for a in self.pastas.saida.parent.rglob("*") if a.is_file()}

    def consolidado(self):
        texto = (self.pastas.saida / "consolidado.csv").read_text(encoding="utf-8-sig")
        return list(csv.DictReader(texto.splitlines(), delimiter=";"))

    def test_previa_nao_grava(self):
        r = self.pedir("prever")
        self.assertEqual(r["contagens"], {"importadas": 3, "ignoradas": 0, "duplicadas": 0, "com_erro": 1})
        self.assertEqual(self.arquivos(), {})
        for esperadas in (None, 2):
            with self.assertRaisesRegex(ErroCsv, "mudaram"):
                self.pedir("importar", esperadas=esperadas)
        self.assertEqual(self.arquivos(), {})

    def test_importar_reimportar_e_desfazer(self):
        self.pedir("importar", self.TEXTO.replace("Metrô", "Outro").replace("=Bar", "Café"), esperadas=3)
        antes = self.arquivos()
        lote = self.pedir("importar", esperadas=3)["lote"]
        linhas = self.consolidado()
        self.assertEqual(len(linhas), 6)
        self.assertEqual((linhas[3]["metodo"], linhas[3]["tipo"], linhas[3]["grupo"], linhas[3]["linha"]), ("importação CSV", "saida", "Lote", "2"))
        self.assertEqual(linhas[5]["descricao_original"], "'=Bar")
        self.assertEqual((self.pastas.lotes / f"{lote}.csv").read_text(encoding="utf-8"), self.TEXTO)
        # Cada lote também tem um CSV só dele; desfazer o remove.
        do_lote = (self.pastas.saida / f"{lote}.csv").read_text(encoding="utf-8-sig")
        self.assertEqual(list(csv.DictReader(do_lote.splitlines(), delimiter=";")), linhas[3:])
        gravado = json.loads((self.pastas.lotes / f"{lote}.json").read_text(encoding="utf-8"))
        self.assertEqual(gravado["transacoes"][0]["linha_original"], "13/03/2026;Metrô;5,20")

        r = self.pedir("prever")
        self.assertTrue(r["ja_importado"])
        self.assertEqual((r["contagens"]["importadas"], r["contagens"]["duplicadas"]), (0, 3))
        with self.assertRaisesRegex(ErroCsv, "Nenhuma linha"):
            self.pedir("importar", esperadas=0)

        desfazer(self.pastas, Config(), lote)
        self.assertEqual(self.arquivos(), antes)
        with self.assertRaises(ErroCsv):
            desfazer(self.pastas, Config(), "../../x")

    def test_previa_mostra_todas_as_linhas(self):
        texto = "Data;Descrição;Valor\n" + "".join(f"13/03/2026;Compra {i};{i},00\n" for i in range(1, 701))
        r = self.pedir("prever", texto, opcoes={**SAIDA, "decisoes": {"701": "ignorar"}})
        self.assertEqual([x["numero"] for x in r["linhas"]], list(range(2, 702)))
        self.assertEqual((r["contagens"]["importadas"], r["linhas"][-1]["situacao"]), (699, "ignorada"))

    def test_arquivo_sobreposto(self):
        self.pedir("importar", "Data;Descrição;Valor\n13/03/2026;METRO;5,20\n", esperadas=1)
        r = self.pedir("prever")
        # Uma passagem gravada e duas no arquivo: só a primeira é duplicata.
        self.assertEqual([x["situacao"] for x in r["linhas"]], ["duplicada", "ok", "ok", "erro"])
        r = self.pedir("prever", opcoes={**SAIDA, "decisoes": {"2": "importar", "4": "ignorar"}})
        self.assertEqual([x["situacao"] for x in r["linhas"]], ["ok", "ok", "ignorada", "erro"])

    def test_duplicata_entre_pdf_e_csv(self):
        pdfs.extrato_tabela(self.pastas.entrada / "a.pdf")
        processar = lambda: processar_pasta(self.pastas, ler_emissores(), Config(), lambda *_: None)  # noqa: E731
        texto = "Data;Descrição;Valor\n04/03/2026;Ônibus;5,00\n"
        processar()
        self.assertEqual(self.pedir("prever", texto, {**SAIDA, "formato_data": "dma"})["contagens"]["duplicadas"], 1)
        # Na ordem inversa, o PDF entra inteiro, com aviso.
        shutil.rmtree(self.pastas.registros)
        self.pastas.registros.mkdir()
        self.pedir("importar", texto, {**SAIDA, "formato_data": "dma"}, esperadas=1)
        processar()
        self.assertIn("1 transação(ões) também", ler_registros(self.pastas)[0].avisos[-1])

    def test_perfil_reaplicado(self):
        texto = "Quando;Quem;Quanto;Nat\n03/04/2026;Luz;50,00;Pago\n"
        opcoes = {
            "nome": "Casa", "fatura": "Março", "modo_tipo": "coluna", "papeis": ["data", "descricao", "valor", "tipo"],
            "formato_data": "dma", "equivalencias": {"Pago": "saida"}, "tipos": {"2": "saida"},
        }  # fmt: skip
        self.pedir("importar", texto, opcoes, esperadas=1, salvar_perfil="Planilha")
        novo = texto.replace("03/04/2026;Luz", "05/06/2026;Água")
        r = self.pedir("prever", novo, None)
        self.assertEqual((r["perfil"], r["faltam"], r["opcoes"]["tipos"], r["opcoes"]["fatura"]), ("Planilha", [], {}, ""))
        self.assertEqual((r["linhas"][0]["data"], r["linhas"][0]["valor_centavos"]), ("2026-06-05", -5000))
        self.assertIsNone(self.pedir("prever", novo, None, perfil="")["perfil"])

    def test_invalidas_podem_ser_corrigidas(self):
        r = self.pedir("invalidas")["csv"]
        motivo = '"Data inválida; Sinal contrário ao das outras linhas. Escolha o tipo"'
        self.assertEqual(r.splitlines(), ["Data;Descrição;Valor;motivo", f"ruim;X;-1,00;{motivo}"])


if __name__ == "__main__":
    unittest.main()
