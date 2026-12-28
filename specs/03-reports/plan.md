# Plano: relatórios

- **Primeiros cinco:** patrimônio, fluxo de caixa, categoria, beneficiário e tag. Os outros vêm em lotes.
- **Leitura:** consulta pelo intervalo escolhido, com os índices criados na fase 0.
- **Beneficiário:** usa os nomes normalizados do extrator.
- **PDF:** reaproveita o gerador em Python que já faz o PDF das faturas.
- **CSV:** gerado em uma rota do servidor, com o separador do extrator.

## A decidir antes da fase 5

As tags vêm da tabela `vinculos`, preenchida nos orçamentos do Wizard. Falta definir se o relatório também permite editá-las.
