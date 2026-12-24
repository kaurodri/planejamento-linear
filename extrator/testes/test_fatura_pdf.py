import base64
import io
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import pdfplumber  # noqa: E402

from extrator.fatura_pdf import gerar  # noqa: E402


class FaturaEmPdf(unittest.TestCase):
    def ler(self, itens):
        dados = {
            "titulo": "Cartão <X> & Y",
            "detalhes": "Fatura de dezembro de 2026",
            "resumo": [["Total", "10,00"], ["Kauan", "10,00"]],
            "itens": itens,
            "total": "10,00",
        }
        with pdfplumber.open(io.BytesIO(base64.b64decode(gerar(json.dumps(dados).encode())["pdf"]))) as pdf:
            return [p.extract_text() for p in pdf.pages]

    def test_todos_os_itens_e_cabecalho_em_cada_pagina(self):
        itens = [
            {"data": "13/12/2026", "descricao": f"Pão & <b>café</b> nº{i}.", "quem": "Gasto da casa", "valor": "1,00"}
            for i in range(150)
        ]
        paginas = self.ler(itens)
        self.assertGreater(len(paginas), 2)
        self.assertTrue(all("Quem paga" in p for p in paginas))
        texto = "\n".join(paginas)
        self.assertIn("Cartão <X> & Y", texto)
        for i in range(150):
            self.assertIn(f"Pão & <b>café</b> nº{i}.", texto)

    def test_sem_itens_e_caractere_fora_da_fonte(self):
        self.assertEqual(len(self.ler([])), 1)
        self.assertIn("Bolo ?", self.ler([{"data": "", "descricao": "Bolo 🎂", "quem": "Erick", "valor": "1,00"}])[0])


if __name__ == "__main__":
    unittest.main()
