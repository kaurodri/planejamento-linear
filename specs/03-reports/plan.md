# Plano: relatórios

- **Primeiros cinco:** patrimônio, fluxo de caixa, categoria, beneficiário e tag. Os outros vêm em lotes.
- **Leitura:** consulta pelo intervalo escolhido, com os índices criados na fase 0.
- **Beneficiário:** é a descrição da transação, já com o nome escolhido no extrator. Nomes que só diferem em acento, maiúscula, espaço ou número da parcela são o mesmo.
- **PDF:** reaproveita o gerador em Python que já faz o PDF das faturas.
- **CSV:** gerado em uma rota do servidor, com o separador do extrator. Traz uma linha por transação, e o patrimônio, uma por data.
- **Endereço:** a consulta inteira fica no endereço da página. Um favorito é a mesma consulta com um nome, na tabela `relatorios`.

## Decisões

- **Tags:** o relatório não edita tags. Elas continuam nas transações, em Orçamentos.
- **Fontes por relatório:** categoria soma os gastos dos Pilares e os itens de cartão, como na tela Pilares. Beneficiário soma o que saiu das contas e os itens de cartão, sem os gastos dos Pilares, que podem ser a mesma compra de um lançamento. Tag soma as três fontes; quem marcar a mesma compra nas duas verá o valor em dobro.
- **Fluxo de caixa:** a fatura conta inteira, no vencimento. Por isso não há filtro por categoria nem por fatura. Com filtro de tag ou beneficiário, contam só os itens dela que batem, e o saldo não aparece.
- **Período:** é limitado ao período do planejamento. O patrimônio vai só até hoje.
- **Pontos do gráfico:** um por dia até 31 dias; acima disso, um por mês.
