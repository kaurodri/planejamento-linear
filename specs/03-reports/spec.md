# Relatórios

O Kauan gera relatórios visuais no Wizard e exporta em PDF ou CSV.

## Histórias

- **REP-US-01** Quero o fluxo de caixa dos últimos 6 meses.
- **REP-US-02** Quero exportar os gastos por categoria em PDF.

## Critérios de aceite

- **REP-AC-01** Escolher mês atual, últimos 30 dias ou intervalo personalizado.
- **REP-AC-02** O relatório fica pronto em até 3 s com 10 mil lançamentos (NFR-04).
- **REP-AC-03** O PDF mantém gráficos e tabelas legíveis. O CSV traz todos os campos relevantes.
- **REP-AC-04** Salvar um relatório como favorito, com os filtros.

## Requisitos funcionais

- **REP-FR-01** Os relatórios usam as mesmas leituras de caixa e consumo das outras telas.
- **REP-FR-02** Filtrar por conta, categoria, tag e beneficiário.

## Requisitos não funcionais

- **REP-NFR-01** Gerar um relatório não trava a tela.
- **REP-NFR-02** O PDF abre em leitores comuns e não traz autor nem nome do computador.

## Casos de borda

- **REP-EC-01** Período sem movimentos mostra uma mensagem no lugar do gráfico.
- **REP-EC-02** Os investimentos em dólar usam a taxa atual em todas as datas, e o relatório diz isso. O app guarda só uma taxa; escolher a taxa da data depende de um histórico de câmbio, que ainda não existe.
- **REP-EC-03** Um gasto sem data, ou comprado em outro mês, conta no dia 1 do mês da fatura (DOM-01). Se o período começa depois do dia 1, o relatório avisa quantos ficaram de fora e quanto somam. O CSV traz a data da compra e o mês em que conta.
