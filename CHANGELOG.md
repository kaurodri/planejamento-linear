# Changelog: planejamento-linear

Repositório: https://github.com/kaurodri/planejamento-linear  
Contato: kauan.r.barros@hotmail.com  
Início deste changelog: 2026-12-26

Todas as mudanças importantes neste projeto serão documentadas neste arquivo.  
Formato baseado em [Keep a Changelog](https://keepachangelog.com/en/1.0.0) e este projeto segue [Versionamento Semântico](https://semver.org/spec/v2.0.0.html).

## Não lançado

### Added
- Perfil Wizard (`/wizard`): visão geral do mês, com avisos, orçamentos, pilares, contas, movimentos e a parte do Kauan na casa
- Especificações do Wizard em `specs/`
- Leitura de um único mês (`src/server/periodo.ts`), com índices no banco
- Contas do Wizard (`/wizard/contas`): saldo por conta, transferências, agendamentos (por dia, semana, mês ou ano, com intervalo) e marcar como paga
- Calendário do Wizard (`/wizard/calendario`): saídas de cada dia e saldo previsto de cada conta em qualquer data do período
- Encontrar contas: sugere agendamentos a partir de pagamentos repetidos nos lançamentos
- Investimentos do Wizard (`/wizard/investimentos`): patrimônio, compra e venda, preço com data, preço médio, ganho, grupos por corretora ou tipo e valor da carteira em cada mês. Os preços são informados à mão
- Relatórios do Wizard (`/wizard/relatorios`): fluxo de caixa, gastos por categoria, beneficiário e tag, e patrimônio, com filtros, favoritos e exportação em CSV e PDF
- Dólar com data: o patrimônio e a carteira de cada mês usam a taxa que valia na época
- Antecedência dos avisos de vencimento, de 0 a 60 dias
- Orçamentos do Wizard (`/wizard/orcamentos`): filtros por categoria, conta, tag e nome, rollover, grupos, metas de poupança e transferência entre orçamentos
- Tags nas transações, editadas nos orçamentos do Wizard
- Tabelas `contas` e `transacoes`, em centavos inteiros. Ainda não têm tela de cadastro
- Testes automatizados com `npm test`, sem dependência nova

### Changed
- O app só abre neste computador: não escuta mais na rede e recusa outros endereços
- Textos cinza um pouco mais escuros, uma única região principal por tela e nomes de botões iguais ao texto visível
- O banco passa para a versão 8. Antes de migrar, o app copia o arquivo para `dados/planejamento-antes-da-v8.db`
- Um ativo com compras ou vendas registradas só pode ser excluído depois delas
- As telas do Kauan, da Casa e do extrator ficam no grupo de rotas `(geral)`, o único que carrega o banco inteiro. Os endereços não mudam

## v0.1.0 (Next.js 16, React 19) 2026-12-24
Primeira versão do planejamento financeiro, com os perfis Kauan e Casa.

### Added
- Projeto em Next.js 16.5.3 e React 19.3.1, com TypeScript, Tailwind CSS 4, shadcn/ui e ESLint
- Menu superior com a troca de perfil: mantém a tela atual quando o outro perfil também a tem
- Persistência em um único arquivo SQLite (`node:sqlite`), `dados/planejamento.db`, criado no primeiro uso com uma carga inicial mínima. A variável `PLANEJAMENTO_DB` aponta para outro arquivo
- `gravarMudanca` (`src/server/acoes.ts`): porta única de gravação, com validação no servidor de tudo o que vem do navegador
- Regras de cálculo em `src/lib`, com valores em centavos para não acumular erro de arredondamento

    Perfil Kauan
- Planejamento (`/`): linha do tempo mensal com entradas, saídas, rendimentos e saldo de cada dia. Os recorrentes e a parte do Kauan nos gastos da casa entram automaticamente
- Central (`/central`): cruza os dados de todas as telas, mês a mês, e mostra saldo previsto, limites, acerto da casa e avisos (saldo negativo, gasto possivelmente repetido, orçamento estourado)
- Recorrentes (`/recorrentes`): entradas e gastos mensais, com início, fim e ajuste de um único mês
- Pilares (`/pilares`): divide por percentuais a renda que sobra das despesas fixas. O plano vale até o mês em que for alterado
- Parcelas (`/parcelas`): valor de cada mês, quanto falta pagar e gráfico do valor comprometido
- Orçamentos (`/orcamentos`): limite por ciclo de um mês, com divisão opcional em 5 semanas. O que sobra ou falta passa para a semana seguinte
- Investimentos (`/investimentos`): carteira por instituição e classe, em real e dólar, com metas, divisão sugerida do próximo aporte, milhas e pontos

    Perfil Casa
- Planejamento (`/casa`): cartão, despesas fixas, financiamento e a parte de cada morador, com o que já foi pago
- Recorrentes (`/casa/recorrentes`): gastos mensais da casa, divididos em partes iguais entre quem paga
- Faturas (`/casa/faturas`): itens de cada fatura, com a divisão por pessoa
- Parcelas (`/casa/parcelas`): compras parceladas da casa, com o valor por pessoa
- Compras (`/casa/compras`): lista por grupo, com preço, custo estimado e valor por pessoa

### Notes
- As pastas `dados/` e `docs/` ficam fora do Git, porque guardam dados financeiros pessoais
- As parcelas não são lançadas na linha do tempo. A Central desconta do saldo previsto as que passam do valor dos cartões lançados no mês
- No perfil Casa, o cartão é pago à parte e não entra no "Restou" do mês
