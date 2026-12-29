# Modelo de dados comum

## Camadas

```
SQLite (dados/planejamento.db)
  -> src/server/banco.ts      gravação e leitura completa (Kauan e Casa)
  -> src/server/periodo.ts    leitura de um único mês (Wizard)
       -> src/lib/*.ts        regras de cálculo comuns, em centavos
            -> central.ts     montagem para o Kauan
            -> casa.ts        montagem para a Casa
            -> wizard.ts      montagem para o Wizard
```

## Tabelas

| Conceito | Tabela | Dinheiro | Situação |
|---|---|---|---|
| Movimento da conta principal | `lancamentos` | reais | existe |
| Entrada ou conta mensal | `recorrentes` | reais | existe |
| Compra no cartão | `faturas` (itens) | reais | existe |
| Categoria | `planos` (pilares) | reais | existe |
| Orçamento e gasto | `orcamentos`, `gastos` | reais | existe |
| Conta | `contas` | centavos | fase 0 |
| Movimento de outra conta e transferência | `transacoes` | centavos | fase 0 |
| Orçamento do Wizard e meta | `envelopes`, `limitesDeEnvelope` | centavos | fase 1 |
| Transferência entre orçamentos | `transferenciasDeEnvelope` | centavos | fase 1 |
| Tags e orçamento escolhido de uma transação | `vinculos` | não tem | fase 1 |
| Último período encerrado de um orçamento com rollover | `fechamentos` | centavos | fase 1 |
| Conta, receita ou transferência futura que não é mensal da conta principal | `agendamentos` | centavos | fase 2 |
| Ativo e instituição | `ativos`, `instituicoes` | moeda do ativo | existe |
| Compra e venda de ativo | `operacoes` | oito casas; total em centavos | fase 4 |
| Preço de um ativo em uma data | `precos` | oito casas | fase 4 |
| Relatório favorito | `relatorios` | não tem | fase 5 |

## Onde cada fato é gravado

- Entrada e saída avulsa de qualquer conta vai para `lancamentos`, com a conta. Sem conta, é da principal.
- `transacoes` guarda só o que `lancamentos` não representa: transferência entre contas e pagamento de um agendamento. As entradas e saídas de outras contas gravadas ali antes da fase 7 continuam lá. Veja `06-statements`.
- O saldo inicial da conta principal continua em `config.periodo.saldoInicial`. Na tabela `contas`, a linha `principal` fica com zero.

## Dois pontos de vista

O mesmo gasto aparece em registros diferentes. Somar tudo contaria duas vezes, então existem duas leituras, que nunca são somadas entre si:

| Leitura | Pergunta | Fontes |
|---|---|---|
| **Caixa** | Quanto entra e sai da conta, e quando? | `lancamentos`, `recorrentes`, total da fatura no vencimento, `transacoes`, `operacoes` com conta, `agendamentos` em aberto |
| **Consumo** | Em que o dinheiro foi gasto? | `gastos` e itens de fatura com categoria |

- **DOM-01** Compra no cartão conta no consumo no mês da fatura e no caixa no vencimento dela.
- **DOM-02** Transferência muda o saldo das duas contas e não é receita nem gasto. A linha do tempo, a Central e o Wizard somam as contas disponíveis, sem reservas nem dívidas. A transferência só muda esse total quando uma das contas está fora dele.
- **DOM-06** Comprar ou vender um ativo troca dinheiro por investimento: segue as regras da transferência, e o patrimônio só muda pela diferença de preço.
- **DOM-03** Item sem categoria não consome nenhum pilar. O Wizard mostra quantos são e quanto somam.
- **DOM-04** De itens divididos, conta só a parte do Kauan.
- **DOM-05** O saldo do mês no Wizard é igual ao da linha do tempo do Kauan, inclusive com `transacoes` e agendamentos.

## Moeda

A moeda base é o real. As contas aceitam só `BRL`. Um ativo em outra moeda é convertido pela cotação da data, em `cambios`. A mais recente fica também em `moedas.taxa`.
