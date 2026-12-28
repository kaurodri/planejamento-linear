# Plano: reforço final

- **Endereço:** `src/proxy.ts` confere o cabeçalho `Host`. Os scripts `dev` e `start` usam `-H 127.0.0.1`.
- **Cabeçalhos:** em `next.config.ts`. Não há restrição de scripts por CSP: ela exigiria um código por pedido em cada página, e o React já trata como texto tudo o que é exibido.
- **Abrir na rede:** se um dia o app for usado no celular, é preciso antes ter login. Só tirar as duas proteções expõe os dados a toda a rede.
- **Acessibilidade:** conferida com o axe-core, que já vem com o ESLint, em todas as telas, em 1024 e 375 px. É uma conferência manual, sem dependência nova.
- **Criptografia:** continua fora (CON-07).
