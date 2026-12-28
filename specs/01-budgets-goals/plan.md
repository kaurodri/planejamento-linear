# Plano: orçamentos e metas

## Dados

- `envelopes`: a definição do orçamento, com filtros, repetição e prioridade. O nome evita confusão com `orcamentos`, a tabela dos ciclos do Kauan.
- `limitesDeEnvelope`: uma versão do limite por `vigenteDesde`. Cada período usa a mais recente que já valia no início dele.
- `transferenciasDeEnvelope`: valor movido em uma data. Só pode ser desfeita enquanto os dois períodos estão abertos.
- `vinculos`: tags e orçamento escolhido para uma transação. As tabelas antigas não mudam.
- `fechamentos`: o último período encerrado de cada orçamento com rollover. Gatilhos do banco apagam essa tabela quando algum dado de origem muda, e a leitura seguinte refaz.

## O que conta como transação

- Gastos, itens de fatura (só a parte do Kauan), lançamentos, recorrentes e `transacoes`.
- **Categoria** é o pilar. Só gastos e itens de fatura têm uma; os outros entram por conta, tag ou nome.
- O total da fatura e o pagamento de cartão digitado à mão ficam de fora, porque os itens já contam.
- Um item de fatura conta no mês da fatura, como nos Pilares. Se a compra foi em outro mês, ele cai no dia 1. Isso evita repetir parcelas, que trazem sempre a data da compra original, mas deixa os orçamentos semanais menos precisos para cartão.

## Cálculo

- Despesa: orçado = limite + rollover + transferências; restou = orçado − gasto.
- Receita: orçado = meta + rollover; salvo = entradas + transferências.
- Transferir exige saldo: o que resta na despesa ou o que já foi salvo na receita.
- Tipo, repetição e primeiro dia não mudam depois de criar, para o histórico continuar válido.
- Os filtros não têm versão: mudar um filtro refaz também os períodos passados.
