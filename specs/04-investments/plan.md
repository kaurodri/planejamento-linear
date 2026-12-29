# Plano: investimentos

- **Dados:** a carteira atual (`instituicoes`, `ativos`) continua valendo. As tabelas `operacoes` e `precos` guardam compras, vendas e preços com data. `ativos` ganha tipo e vencimento.
- **Preço:** em centavos não basta para cripto e fundos. Quantidade e preço são gravados como inteiros com oito casas decimais; só o total é arredondado para centavos.
- **Quantidade:** uma operação muda a quantidade do ativo. O que já existia sem registro não tem preço de compra: sai primeiro na venda e não conta como ganho nem perda. Uma compra antiga pode ser marcada como já contada na quantidade.
- **Preço atual:** é o de data mais recente entre os informados, inclusive na tela do Kauan. Uma operação não o altera, mas serve de preço para o histórico. Depois de 30 dias, a tela avisa que ele é antigo.
- **Dinheiro:** quando a operação tem uma conta, ela entra no caixa como transferência para `investimentos`. Não é gasto, e pode contar em uma meta.
- **Ganho:** diferença entre o preço atual e o preço médio das compras registradas, convertida pela cotação de hoje.
- **Histórico:** calculado na hora a partir das operações e dos preços, então uma data passada já corrige os meses seguintes. Usa a cotação de cada data.
- **Moedas:** a tabela `moedas` guarda todas menos o real, e `cambios` guarda uma taxa por moeda e data, com oito casas. Vale até a próxima data informada; antes da primeira, vale a primeira. `moedas.taxa` é sempre a mais recente, e mudá-la na tela do Kauan grava a taxa com a data de hoje. A migração para a versão 8 registra a taxa que já valia. A migração para a versão 11 tira o dólar de `config` e cadastra o euro. O ganho usa a cotação de hoje.
- **Cotação (falta fazer):** um adaptador por provedor. A busca ocorre ao abrir a tela, se o último preço tiver mais de 15 minutos. Só o símbolo do ativo é enviado.
- **Patrimônio:** saldo das contas hoje mais investimentos. Uma dívida é uma conta de saldo negativo. Parcelas e faturas que ainda vão vencer não são descontadas.

## A decidir

- Provedor de cotações.
- Contas em dólar. Hoje o valor em reais que passou pela conta é informado na operação, então a conversão não é necessária.
