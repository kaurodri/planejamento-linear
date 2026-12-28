import base64
import getpass
import io
import json
import platform
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import pdfplumber  # noqa: E402

from extrator.relatorio_pdf import _escala, gerar  # noqa: E402

DADOS = {
    "titulo": "Fluxo de caixa",
    "detalhes": "01/01/2026 a 30/06/2026",
    "figuras": [["Entradas", "10,00"], ["Saídas", "5,00"]],
    "grafico": {
        "tipo": "colunas",
        "series": ["Entradas", "Saídas"],
        "pontos": [{"rotulo": f"mês {i}", "valores": [1000 * i, 500]} for i in range(6)],
    },
    "colunas": [{"nome": "Mês", "direita": False}, {"nome": "Entradas", "direita": True}],
    "linhas": [[f"Linha {i}", "1,00"] for i in range(101)],
    "nota": "Uma nota <b>.",
}


class RelatorioEmPdf(unittest.TestCase):
    def abrir(self, **mudanca):
        pdf = base64.b64decode(gerar(json.dumps({**DADOS, **mudanca}).encode())["pdf"])
        self.addCleanup((aberto := pdfplumber.open(io.BytesIO(pdf))).close)
        return pdf, aberto

    def test_grafico_e_tabela_inteira(self):
        _, pdf = self.abrir()
        texto = "\n".join(p.extract_text() for p in pdf.pages)
        self.assertGreater(len(pdf.pages), 1)
        for i in range(101):
            self.assertIn(f"Linha {i} ", texto + " ")
        self.assertIn("mês 5", texto)
        self.assertIn("Uma nota <b>.", texto)
        # Seis meses com duas colunas; a primeira tem altura zero.
        self.assertGreaterEqual(len(pdf.pages[0].rects), 11)

    def test_escala_redonda(self):
        self.assertEqual(_escala([1_107_418, 550_000]), [0, 500_000, 1_000_000, 1_500_000])
        self.assertEqual(_escala([-30, 0]), [-100, 0])

    def test_linha_barras_negativos_e_vazio(self):
        for tipo in ("linha", "barras"):
            for valores in ([5], [-5], [0]):
                pontos = [{"rotulo": "Nome muito comprido " * 5, "valores": valores}] * 3
                _, pdf = self.abrir(grafico={"tipo": tipo, "series": ["Total"], "pontos": pontos})
                self.assertIn("Fluxo de caixa", pdf.pages[0].extract_text())
        self.abrir(grafico={"tipo": "linha", "series": ["Total"], "pontos": []}, linhas=[])

    def test_sem_autor_nem_computador(self):
        """REP-NFR-02"""
        pdf, aberto = self.abrir()
        self.assertIn(aberto.metadata.get("Author", ""), ("", "(anonymous)", "anonymous"))
        for segredo in (getpass.getuser(), platform.node()):
            self.assertNotIn(segredo.lower(), json.dumps(aberto.metadata).lower())


if __name__ == "__main__":
    unittest.main()
