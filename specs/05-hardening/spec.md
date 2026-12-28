# Reforço final

Desempenho, segurança e acessibilidade de todo o app, e a conferência final das specs.

## Segurança

O app não tem login (CON-07), então a proteção é só atender este computador.

- **SEG-01** Um pedido feito a outro endereço que não o deste computador é recusado, mesmo que chegue a ele. Evita que um site leia as telas apontando o próprio domínio para cá.
- **SEG-02** O servidor só escuta em `127.0.0.1`. Outros aparelhos da rede não abrem o app.
- **SEG-03** Outro site não coloca o app dentro de uma página dele, e o endereço das telas não vai para outros sites.
- **SEG-04** As dependências não têm falha conhecida. Conferido com `npm audit`.

## Acessibilidade

- **ACC-01** Toda tela tem uma única região principal, e nada fica fora de uma região.
- **ACC-02** Todo texto tem contraste de pelo menos 4,5.
- **ACC-03** O nome de um botão para leitores de tela contém o texto visível dele. Exceção: os dias do calendário, que leem por extenso o que aparece abreviado.
- **ACC-04** Nenhuma tela tem rolagem lateral em 375 px. Uma tabela que rola dentro do próprio quadro recebe o foco do teclado.

## Desempenho

- **PER-01** Toda tela responde em até 1 s com 10 mil lançamentos. Exceção: Nomes, do extrator, que espera o Python iniciar e leva cerca de 2 s.
