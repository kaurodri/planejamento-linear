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
- **INV-FR-03** O dólar é informado com data. Cada data do patrimônio usa o dólar que valia nela, e o atual é o mais recente.

## Requisitos não funcionais

- **INV-NFR-01** Com a tela aberta, os preços são renovados no máximo a cada 15 minutos.

## Casos de borda

- **INV-EC-01** Sem cotação, vale o último preço, com aviso na tela.
- **INV-EC-02** Operação com data passada recalcula o histórico a partir dela.
