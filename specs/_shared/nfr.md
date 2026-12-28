# Requisitos não funcionais

| ID | Requisito | Como medir |
|---|---|---|
| NFR-01 | Ler e montar um mês em até 300 ms, com 10 mil lançamentos | teste automatizado |
| NFR-02 | O Wizard não envia ao navegador movimentos de outros meses | teste automatizado |
| NFR-03 | O calendário abre em menos de 1 s com centenas de eventos | teste automatizado, fase 3 |
| NFR-04 | Um relatório fica pronto em até 3 s com 10 mil lançamentos | teste automatizado, fase 5 |
| NFR-05 | A migração do banco copia o arquivo antes de mudar algo e desfaz tudo em caso de erro | teste automatizado |
| NFR-06 | As telas funcionam por teclado e a cor nunca é a única informação | axe-core em todas as telas e revisão manual, fase 6 |

## Retirados do plano original

- Criptografia do banco: o sistema é pessoal e privado (CON-07).
- Notificação push e entrega em segundo plano: os avisos ficam no Wizard (CON-06).
- Sincronização pelo iCloud: o banco é um arquivo deste computador (CON-07).
- Eventos internos: os valores são calculados na leitura (CON-09). A exceção é o rollover, que fica gravado em `fechamentos`.
