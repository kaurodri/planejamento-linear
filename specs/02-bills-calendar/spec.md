# Contas a pagar e calendário

O Kauan acompanha contas e receitas futuras em um calendário, com avisos dentro do Wizard e previsão de saldo em qualquer data.

## Histórias

- **BIL-US-01** Quero ver no Wizard quando uma conta está perto do vencimento.
- **BIL-US-02** Quero escolher uma data futura e ver o saldo previsto naquele dia.

## Critérios de aceite

- **BIL-AC-01** Criar uma conta com valor, vencimento e recorrência semanal, mensal, anual ou personalizada.
- **BIL-AC-02** O Wizard avisa as contas que vencem hoje ou nos próximos dias. A antecedência é configurável, de 0 a 60 dias; o padrão é 7.
- **BIL-AC-03** Escolher uma data futura no calendário mostra o saldo previsto de cada conta.
- **BIL-AC-04** "Encontrar contas" acha pagamentos repetidos no histórico e sugere o cadastro.
- **BIL-AC-05** O Wizard avisa as faturas e contas da casa vencidas que não foram marcadas como pagas. *(fase 0)*

## Requisitos funcionais

- **BIL-FR-01** A previsão soma só itens com valor definido.
- **BIL-FR-02** Marcar como paga atualiza a previsão com o valor e a data reais e tira o aviso. Desfazer devolve o que havia antes.
- **BIL-FR-04** As contas da casa aparecem com a parte do Kauan e são marcadas como pagas só no perfil Casa, porque o pagamento vale para todos os moradores.
- **BIL-FR-03** Os avisos existem só no perfil Wizard. Nada é enviado para fora do sistema.

## Requisitos não funcionais

- **BIL-NFR-01** O calendário abre em menos de 1 s com centenas de eventos (NFR-03).

## Casos de borda

- **BIL-EC-01** Vencimento no fim de semana não muda de data.
- **BIL-EC-02** Item sem valor aparece na lista e fica fora da previsão. Para marcar como pago, é preciso informar o valor.
- **BIL-EC-03** Transferência muda o saldo das duas contas e não conta como gasto.
- **BIL-EC-04** Conta vencida e não paga continua na previsão, no dia do vencimento, como os recorrentes.
- **BIL-EC-05** Mudar ou excluir um agendamento não altera o que já foi pago. Depois do primeiro pagamento, as datas dele não mudam mais.
