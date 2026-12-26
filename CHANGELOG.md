# Changelog

As mudanças relevantes deste projeto ficam registradas aqui.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [Não lançado]

Primeira versão do planejamento financeiro, com os perfis Kauan e Casa.

### Adicionado

#### Perfil Kauan

- **Planejamento**: linha do tempo mensal com entradas, saídas, rendimentos e saldo de cada dia. O saldo
  passa de um mês para o outro. Os recorrentes e a parte do Kauan nos gastos da casa entram sozinhos.
- **Central**: cruza os dados de todas as telas, mês a mês. Mostra o saldo previsto, os limites, o acerto
  da casa e avisos, como saldo negativo, gasto possivelmente repetido e orçamento estourado.
- **Recorrentes**: entradas e gastos que se repetem todo mês, com início, fim e ajuste de um único mês.
- **Pilares**: divide por percentuais a renda que sobra das despesas fixas e acompanha o gasto de cada
  pilar. O plano pode mudar de um mês para o outro.
- **Parcelas**: o que cai em cada mês, quanto falta pagar e um gráfico do valor comprometido.
- **Orçamentos**: limite por ciclo de um mês, com divisão opcional em 5 semanas. O que sobra ou falta em
  uma semana passa para a seguinte. Um gasto pode contar em um orçamento e em um pilar.
- **Investimentos**: carteira por instituição e classe, em real e dólar, com metas e a divisão sugerida do
  próximo aporte. Também guarda milhas e pontos.

#### Perfil Casa

- **Planejamento**: cartão, despesas fixas, financiamento e a parte de cada morador, com o que já foi pago.
- **Recorrentes**: gastos fixos da casa, divididos em partes iguais entre quem paga.
- **Faturas**: itens de cada fatura, com a divisão por pessoa.
- **Parcelas**: compras parceladas da casa, com o valor por pessoa.
- **Compras**: lista por grupo, com preço, custo estimado e valor por pessoa.

#### Base do projeto

- Dados salvos em um único arquivo SQLite, `dados/planejamento.db`, criado no primeiro uso. A variável
  `PLANEJAMENTO_DB` aponta para outro arquivo.
- Validação no servidor de tudo o que é gravado.
- Cálculos em centavos, para não acumular erro de arredondamento.
- Projeto em Next.js 16 e React 19, com Tailwind CSS 4, shadcn/ui e ESLint.
