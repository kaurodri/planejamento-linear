# Plano: contas a pagar e calendário

- **Dados:** as contas mensais do Kauan e da casa continuam em `recorrentes`. A tabela `agendamentos` guarda o que ela não representa: outra periodicidade, outra conta, transferência ou valor ainda desconhecido.
- **Pagamento:** cada origem guarda o próprio. O agendamento cria uma linha em `transacoes`, com o id `agendamento_vencimento`, que impede a repetição e preserva as tags. O recorrente próprio usa o ajuste do mês, que guarda o valor anterior para desfazer. A fatura usa `pagoPor`.
- **Ocorrências:** calculadas para a janela aberta, sem gravar cada uma.
- **Previsão:** saldo no início do período mais os movimentos de caixa até a data.
- **Avisos:** montados em `src/lib/wizard.ts` a cada leitura. Não são gravados e não usam a API de notificações do navegador.
- **Contas:** o cadastro grava em `contas`; transferências e movimentos de outras contas, em `transacoes`. A linha do tempo e a Central do Kauan leem o que passa pela conta principal, só para consulta.
- **Antecedência do aviso:** fica em `config.diasDeAviso`.
- **Encontrar contas:** lê o histórico só a pedido. Agrupa por nome normalizado, conta e valor parecido (até 25% de diferença) e exige 3 pagamentos em intervalo regular. A confiança é alta com 4 ou mais e valor quase igual. Não sugere o que já está cadastrado, o que já tem lançamento futuro nem o que parou de ser pago.
- **Cartão fora da busca:** as compras já entram na previsão pela fatura; agendá-las contaria duas vezes. Uma assinatura no cartão só aparece na previsão quando a fatura é lançada.
- **Mapa de calor:** cinco níveis, relativos ao dia de maior saída do mês. A célula também mostra o valor por escrito (NFR-06).
- **Calendário:** a previsão abre por clique, toque ou teclado, porque segurar não funciona bem no computador.
