# Orçamentos e metas

Um orçamento é um filtro com um limite. O Kauan escolhe categorias, contas, tags ou nomes, e o Wizard soma as transações que atendem. Há orçamentos de despesa, que limitam gastos, e de receita, que juntam dinheiro para uma meta.

## Histórias

- **BUD-US-01** Quero um orçamento mensal de R$ 800 para "Uber", com o gasto e o que resta.
- **BUD-US-02** Quero que o saldo não usado de "Lazer" passe para o período seguinte.
- **BUD-US-03** Quero mover a sobra de um orçamento para outro que estourou, sem criar transações.
- **BUD-US-04** Quero que um táxi com a tag "Casamento" conte só no orçamento "Casamento".
- **BUD-US-05** Quero uma meta de férias que mostre quanto já juntei.

## Critérios de aceite

- **BUD-AC-01** Um orçamento filtra por categorias, contas, tags e nomes. Dentro de um filtro, basta um valor bater; entre filtros preenchidos, todos precisam bater.
- **BUD-AC-02** A barra mostra o percentual usado. Fica verde no ritmo, amarela quando o gasto passa em mais de 10 pontos da parte do período que já passou, e vermelha acima de 100%. O estado também aparece por escrito.
- **BUD-AC-03** Transferir ajusta o "Orçado" das despesas e o "Salvo" das receitas, nos dois orçamentos.
- **BUD-AC-04** Um orçamento é recorrente ou único.
- **BUD-AC-05** Com rollover, o saldo do período é somado ao limite do seguinte.
- **BUD-AC-06** Orçamentos podem ser agrupados, com o total do grupo.
- **BUD-AC-07** A visão geral do Wizard mostra todos os orçamentos do Kauan: os novos, os de ciclo e os pilares.

## Requisitos funcionais

- **BUD-FR-01** Criar, editar, excluir ou mudar a categoria ou a tag de uma transação refaz o cálculo, inclusive o rollover de períodos passados.
- **BUD-FR-02** O limite pode ser editado a qualquer momento. O valor novo vale do período de hoje em diante.
- **BUD-FR-03** Despesas somam saídas; receitas somam entradas.
- **BUD-FR-04** Excluir um orçamento remove as transferências dele.
- **BUD-FR-05** A repetição é semanal, mensal ou anual. O orçamento único tem primeiro e último dia.

## Requisitos não funcionais

- **BUD-NFR-01** O recálculo leva menos de 1 s, mesmo refazendo dois anos de histórico.
- **BUD-NFR-02** O sistema suporta 500 orçamentos ativos.

## Casos de borda

- **BUD-EC-01** Uma transação conta em um só orçamento. A ordem é: o escolhido na transação; a maior prioridade; o que filtra por tag; o que filtra por nome; o mais antigo. A tela mostra os outros que também serviriam.
- **BUD-EC-02** Limite zero: cada orçamento escolhe entre "sem limite" e "aviso". O padrão é aviso.
- **BUD-EC-03** O saldo negativo também passa adiante no rollover.
- **BUD-EC-04** Ao excluir um orçamento com transferências, a tela avisa quais outros mudam.
- **BUD-EC-05** Transferência entre despesa e receita segue BUD-AC-03 em cada lado.

## Fora do escopo

- Sincronização pelo iCloud e criptografia (CON-07).
