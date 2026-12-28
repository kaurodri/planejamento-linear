# Constituição

Princípios que valem para todas as specs. Uma spec não pode contrariar este arquivo.

## Papel de cada perfil

| Perfil | Papel |
|---|---|
| Kauan | Onde os dados pessoais são lançados e editados |
| Casa | Separa o que é do Kauan do que é dos outros moradores, com transparência |
| Wizard | Reúne as ferramentas de gestão do Kauan: lê todos os orçamentos, contas e movimentos dele |

O Wizard não tem um dono próprio de dados. Dos gastos da casa, ele usa só a parte do Kauan.

## Princípios

- **CON-01 Dados comuns.** Todos os perfis usam o mesmo banco. Cada fato é gravado em uma única tabela; nenhum perfil guarda cópia.
- **CON-02 Funções por perfil.** Cada perfil tem as próprias funções de montagem. Elas recebem dados das consultas comuns e reutilizam as mesmas regras de cálculo.
- **CON-03 Dinheiro.** Tabelas novas gravam centavos inteiros. As antigas continuam em reais e são convertidas na leitura. Todo cálculo é feito em centavos.
- **CON-04 Só o período aberto.** As telas do Wizard leem do banco apenas o período que mostram. O que vem antes entra como um saldo já somado.
- **CON-05 Histórico preservado.** Editar um orçamento não muda os períodos passados.
- **CON-06 Avisos dentro do Wizard.** Todo aviso aparece em uma tela do perfil Wizard. Não há push, e-mail nem notificação do sistema operacional.
- **CON-07 Uso privado.** O sistema é pessoal e roda neste computador. Não há criptografia do banco, login nem planos pagos.
- **CON-08 Sem serviços externos no cálculo.** Orçamento e previsão não dependem da internet. Só a cotação de investimentos pode depender.
- **CON-09 Simplicidade.** Valores derivados são calculados na leitura. Cache ou eventos internos só entram se um teste de desempenho falhar. O rollover dos orçamentos é gravado, a pedido, e o banco o descarta quando algum dado de origem muda.
- **CON-10 Testes.** Todo critério de aceite tem pelo menos um teste automatizado, com o ID no nome.

## Pronto quando

1. Todos os IDs da entrega têm tarefa e teste.
2. Os limites de `_shared/nfr.md` passam no teste de desempenho.
3. Nenhuma tabela nova guarda dinheiro com casas decimais.
4. Testes, tipos, lint e build passam.
