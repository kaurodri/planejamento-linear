# Investimentos

O Kauan acompanha o valor dos investimentos junto com as contas e vê o patrimônio total.

## Histórias

- **INV-US-01** Quero ver o valor da carteira junto com o saldo do banco.
- **INV-US-02** Quero registrar um investimento sem cotação pública.

## Critérios de aceite

- **INV-AC-01** Adicionar um ativo com símbolo, quantidade e preço de compra.
- **INV-AC-02** O preço de ativos com cotação pública é atualizado automaticamente.
- **INV-AC-03** O preço de ativos privados é informado e editado à mão.
- **INV-AC-04** O patrimônio muda quando um preço ou uma operação muda.

## Requisitos funcionais

- **INV-FR-01** Tipos: ação, ETF, fundo, título, opção, cripto e câmbio, com campos próprios (ex.: vencimento da opção).
- **INV-FR-02** Agrupar por corretora ou tipo.
- **INV-FR-03** A cotação de cada moeda é informada com data. Cada data do patrimônio usa a que valia nela, e a atual é a mais recente.
- **INV-FR-04** Criar, renomear e excluir corretoras e classes. Os ativos acompanham o nome; uma classe com ativos não é excluída, e a exclusão da corretora pede confirmação e leva os ativos. Com compras ou vendas registradas, ela é recusada.
- **INV-FR-05** Criar, editar e excluir moedas, cada uma com cotações por data, digitadas ou buscadas no Banco Central. Uma moeda em uso não pode ser excluída.
- **INV-FR-06** A moeda é de cada ativo, e a da corretora é só a sugestão para os novos. Com compras ou vendas registradas, a moeda do ativo não muda.

## Requisitos não funcionais

- **INV-NFR-01** Com a tela aberta, os preços são renovados no máximo a cada 15 minutos.

## Casos de borda

- **INV-EC-01** Sem cotação, vale o último preço, com aviso na tela.
- **INV-EC-02** Operação com data passada recalcula o histórico a partir dela.
