# Extrato e contas em todos os movimentos

Todo movimento passa a dizer de qual conta saiu ou em qual entrou. A linha do tempo mostra quanto dinheiro há disponível em conta, sem reservas nem dívidas, e cada conta ganha um extrato.

## Histórias

- **STM-US-01** Quero ver quanto dinheiro tenho em conta em cada dia, sem somar reservas nem dívidas, e, ao abrir o dia, quanto há em cada conta.
- **STM-US-02** Quero deixar em cada recorrente a conta de costume e trocá-la na hora de pagar.
- **STM-US-03** Quero saber o que já aconteceu de verdade e o que ainda é previsão.
- **STM-US-04** Quero abrir o extrato de uma conta, lançar entradas e saídas e corrigir a conta de um movimento.
- **STM-US-05** Quero escolher a conta ao importar um arquivo.

## Critérios de aceite

### Linha do tempo

- **STM-AC-01** O saldo de cada dia é a soma das contas disponíveis (STM-FR-11).
- **STM-AC-02** Abrir um dia mostra as entradas, as saídas, as transferências e o saldo de cada conta no fim daquele dia. As contas fora do total aparecem à parte, com essa indicação. Cada movimento mostra a conta dele.
- **STM-AC-03** Um lançamento feito na linha do tempo tem o campo Conta, que começa na principal.

### Confirmado e previsto

- **STM-AC-04** A linha do tempo mostra o saldo de hoje de duas formas: **confirmado**, só com o que já aconteceu, e **previsto**, que inclui o que venceu e não foi pago. Os dois aparecem também em cada conta, em Wizard > Contas.
- **STM-AC-05** A coluna Saldo da linha do tempo é a prevista. Uma conta vencida e não paga continua descontada, e o saldo negativo fica destacado.

### Pagamento

- **STM-AC-06** O recorrente tem uma conta habitual, escolhida no cadastro dele.
- **STM-AC-07** "Paguei", "Recebi" e "Transferi" abrem a confirmação com a conta já preenchida: a habitual no recorrente, a cadastrada na fatura e no agendamento. Trocar a conta ali vale só para aquele pagamento.
- **STM-AC-08** A fatura também passa pela confirmação. Só a conta pode mudar: o valor é o da fatura, e a data é a do vencimento.
- **STM-AC-09** Em Wizard > Contas, uma conta da casa permite escolher de onde sai a parte do Kauan, sem marcar a conta como paga.

### Extrato

- **STM-AC-10** Em Wizard > Contas, abrir uma conta leva ao extrato dela em um mês: saldo anterior, movimentos com o saldo após cada um e saldo no fim.
- **STM-AC-11** O extrato separa os movimentos confirmados dos previstos. O saldo após cada movimento confirmado não inclui os previstos.
- **STM-AC-12** No extrato é possível lançar entrada, saída e transferência, com a conta aberta já preenchida.
- **STM-AC-13** No extrato é possível trocar a conta de um lançamento, recorrente, fatura ou pagamento de agendamento. O movimento sai de um extrato e aparece no outro.
- **STM-AC-14** Wizard > Contas tem um botão próprio para transferir de uma conta para outra.

### Importação

- **STM-AC-15** Ao enviar um arquivo do extrator, cada grupo pede a conta. Com mais de uma conta cadastrada, nenhuma vem escolhida, e não é possível enviar sem escolher.

## Requisitos funcionais

- **STM-FR-01** Um movimento é confirmado quando:

  | Origem | Confirmado quando |
  |---|---|
  | Lançamento, transferência ou operação de investimento | a data é hoje ou antes |
  | Recorrente, fatura ou agendamento | está marcado como pago ou recebido, e a data é hoje ou antes |

- **STM-FR-02** Vencimentos de mais de 30 dias antes da atualização do banco contam como confirmados, mesmo sem marcação. Antes desta entrega, a marcação não mudava o saldo, então muitos nunca foram marcados. Os 30 dias são os mesmos dos avisos de atraso.
- **STM-FR-03** Movimento sem conta é da principal. Nada do que já existe muda de conta na atualização.
- **STM-FR-04** Trocar a conta habitual vale a partir do mês escolhido, que começa no atual. Os meses anteriores e os já pagos ficam na conta em que estavam (CON-05).
- **STM-FR-05** Antes do pagamento, a previsão de cada conta usa a conta habitual.
- **STM-FR-06** Transferência aparece no dia e no extrato das duas contas e nunca conta como receita ou gasto. O efeito no total depende das contas:

  | De | Para | Total da linha do tempo |
  |---|---|---|
  | disponível | disponível | não muda |
  | disponível | fora do total | diminui, na coluna Saída, identificada como transferência |
  | fora do total | disponível | aumenta, na coluna Entrada, identificada como transferência |
  | fora do total | fora do total | não muda |
- **STM-FR-07** A visão geral do Wizard, o calendário, a Central e o fluxo de caixa sem filtro usam o mesmo total da linha do tempo (DOM-05). O patrimônio continua somando todas as contas, com reservas e dívidas.
- **STM-FR-08** O aviso de saldo negativo passa a olhar o total. Uma conta disponível que fica negativa, com o total positivo, gera um aviso mais leve com o nome dela.
- **STM-FR-09** Os filtros por conta dos orçamentos e dos relatórios usam a conta real de cada movimento.
- **STM-FR-10** O saldo inicial de uma conta continua sem data.
- **STM-FR-11** Cada conta tem a opção "Somar na linha do tempo". Ela começa ligada nas contas do tipo banco e desligada em investimento, empréstimo e cartão, inclusive nas que já existem. Uma reserva guardada em conta do tipo banco pode ser desligada à mão. A principal está sempre ligada.
- **STM-FR-12** Um gasto pago por uma conta fora do total não muda o saldo da linha do tempo. Ele aparece no dia, com a conta, e continua contando nos orçamentos.

## Requisitos não funcionais

- **STM-NFR-01** Abrir o extrato de um mês leva até 300 ms com 10 mil lançamentos (NFR-01).
- **STM-NFR-02** O extrato não envia ao navegador movimentos de outros meses (NFR-02).

## Casos de borda

- **STM-EC-01** Desfazer um pagamento devolve o valor, a data e a conta que havia antes.
- **STM-EC-02** Uma conta usada em lançamento, recorrente ou fatura não pode ser excluída. A mensagem diz onde ela é usada.
- **STM-EC-03** Uma conta que deixou de existir é recusada na gravação.
- **STM-EC-04** Em uma transferência agendada, a conta de origem escolhida ao confirmar não pode ser a de destino.
- **STM-EC-05** Uma fatura paga antes do vencimento só entra no saldo confirmado no dia do vencimento.
- **STM-EC-06** Marcar uma conta da casa como paga no perfil Casa mantém a conta escolhida para a parte do Kauan.
- **STM-EC-07** Compra e venda de ativo aparecem no extrato só para consulta. A conta delas se muda em Investimentos.
- **STM-EC-08** Com uma única conta cadastrada, o campo Conta não aparece.
- **STM-EC-09** Mudar a opção "Somar na linha do tempo" refaz o total de todos os dias, inclusive os passados. O saldo da conta não muda.

## O que muda nas specs anteriores

- **DOM-02:** a linha do tempo e a Central deixam de mostrar só a conta principal e passam a somar as contas disponíveis.
- **BIL-FR-02:** o pagamento passa a guardar também a conta.
- **BIL-FR-04:** continua. Escolher a conta da parte do Kauan não marca a conta da casa como paga.
- **BIL-T02:** entradas e saídas da conta principal passam a poder ser lançadas no Wizard, pelo extrato.

## Fora do escopo

- Ajustar o saldo para bater com o banco.
- Pagamento parcial, ou dividido entre duas contas.
- Data real do pagamento da fatura.
- Reconhecer, na importação, um pagamento já marcado ou uma transferência entre contas próprias. Até lá, essas linhas podem contar em dobro.
- Acabar com a conta principal.
