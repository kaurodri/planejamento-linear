# Plano: extrato e contas em todos os movimentos

## Dados (banco na versão 9)

| Tabela | Campo novo | Uso |
|---|---|---|
| `lancamentos` | `contaId`, opcional | conta do lançamento |
| `faturas` | `contaId`, opcional | conta de onde sai a parte do Kauan |
| `faturas` | `contaAntes`, opcional | conta de antes do pagamento, para desfazer (STM-EC-01) |
| `recorrentes` | `contas`, lista de `{ desde, contaId }` | conta habitual a partir de cada mês |
| `recorrentes` | `contaId` dentro de `ajustes[mês]` e de `antes` | conta de um único mês |
| `contas` | `somar`, lógico | se a conta entra no total (STM-FR-11) |
| `config` | `confirmarDesde`, data | corte de STM-FR-02: dia da atualização menos `DIAS_DE_ATRASO` |

- **Vazio é principal:** a migração só cria as colunas, liga `somar` nas contas do tipo banco e grava o corte. Nenhuma linha antiga é reescrita.
- **Sem chave estrangeira nas colunas novas:** a conta do recorrente fica em JSON, onde ela não existe. Uma única função no servidor confere se a conta existe, para as três tabelas, tanto em `gravarMudanca` quanto nas ações do Wizard. `excluirConta` procura os usos nas três.
- **Conta de uma ocorrência:** `ajustes[mês].contaId`; sem ele, a última de `contas` com `desde` até o mês; sem ela, a principal.
- **Troca da conta habitual:** antes de mudar a lista, grava a conta atual no ajuste dos meses já pagos a partir de `desde`. Assim eles não mudam de conta.
- **Ajustes:** `ajustarMes` mantém `contaId` ao voltar valor e data ao padrão. Mudar só a conta não marca o mês como alterado.

## Onde cada fato é gravado

- Entrada e saída avulsa de qualquer conta vão para `lancamentos`, com `contaId`.
- `transacoes` fica com as transferências e os pagamentos de agendamentos. As entradas e saídas que já estão lá continuam lá e podem ser editadas ou excluídas; só não se criam novas. Movê-las quebraria as tags, que apontam para o id.

## Cálculo

- **Uma fonte de caixa:** uma função em `src/lib` transforma lançamentos, recorrentes, faturas e transações em movimentos com `contaId`, `contaDestinoId` e `confirmado`. Linha do tempo, Central, Wizard, calendário, relatórios e extrato usam essa função. Hoje, cinco lugares assumem a conta principal: `wizard.ts`, `calendario.ts`, `periodo.ts`, `orcamentos.ts` e `relatorios.ts`.
- **Total:** soma dos saldos das contas com `somar`. O saldo de partida é `config.periodo.saldoInicial` mais, para as outras contas com `somar`, o saldo inicial e o que houve antes do período. A principal continua ignorando o que vem antes do período.
- **Transferência:** o efeito no total é a soma dos efeitos nas contas com `somar`. Se for zero, fica fora das colunas de entrada e saída; se não, entra nelas para o saldo do mês fechar, identificada como transferência. Os totais de receita e gasto do Wizard continuam sem ela. Comprar um ativo tira dinheiro das contas, então continua reduzindo o total.
- **Dois saldos:** o previsto soma tudo; o confirmado soma só os movimentos confirmados. O corte fica na mesma função, para todas as telas concordarem.

## Telas

- **Linha do tempo:** saldo de hoje, confirmado e previsto, no cabeçalho. O painel do dia ganha a lista de contas com o saldo e o campo Conta no formulário. O layout `(geral)` passa a entregar a lista de contas e os movimentos de todas elas; as tabelas do Wizard continuam fora de `Dados` (CON-04).
- **Cadastro da conta:** opção "Somar na linha do tempo", preenchida conforme o tipo escolhido e travada na principal.
- **Recorrentes:** campo "Conta habitual"; ao editar, também "Vale a partir de". No perfil Casa, o rótulo é "Conta da parte do Kauan".
- **Faturas:** campo Conta no cadastro.
- **Confirmação de pagamento:** o painel `FormPagar`, que já existe, ganha o campo Conta: "Saiu de" ou "Entrou em". A fatura passa a abri-lo, com valor e data só para leitura.
- **Contas da casa:** ao lado de "Ver na Casa", o botão "Escolher conta".
- **Extrato:** rota `/wizard/contas/extrato?conta=<id>&mes=<AAAA-MM>`, aberta pelo nome da conta em Saldos. Conta ou mês inválido no endereço vira o padrão, como em `escolherMes`. O quadro Lançamentos de Wizard > Contas sai: o extrato o substitui.
- **Extrator:** campo Conta em cada grupo de `enviar-lancamentos.tsx`, conferido de novo em `enviarLancamentos`.

## Ordem de entrega

Cada etapa termina com testes, tipos, lint e build passando, e o app funcionando:

1. Dados e cálculo por conta. A linha do tempo e a visão geral continuam na principal, e todos os saldos ficam iguais aos de antes.
2. Linha do tempo com as contas disponíveis, confirmado e previsto.
3. Conta habitual e confirmação de pagamento.
4. Extrato.
5. Importação.

## Riscos

- **Saldos divergentes entre telas:** o teste de DOM-05 passa a comparar linha do tempo, Central, Wizard, calendário e relatório com duas contas disponíveis, uma reserva e transferências entre elas.
- **Migração:** o app já copia o banco antes de migrar (NFR-05). Um teste leva um banco da versão 8 à 9 e compara o saldo de cada conta em cada dia. Com outras contas do tipo banco, o total muda de propósito: ele passa a somá-las.
