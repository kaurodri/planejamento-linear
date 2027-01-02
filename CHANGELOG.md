# Changelog: planejamento-linear

Repositório: https://github.com/kaurodri/planejamento-linear  
Contato: kauan.r.barros@hotmail.com  
Início deste changelog: 2026-12-26

Todas as mudanças importantes neste projeto serão documentadas neste arquivo.  
Formato baseado em [Keep a Changelog](https://keepachangelog.com/en/1.0.0) e este projeto segue [Versionamento Semântico](https://semver.org/spec/v2.0.0.html).

## Não lançado

## v0.6.0 (Next.js 16, React 19) 2027-01-01
Prioridade dos itens e edição das seções em Compras da casa.

### Added
- Em Compras da casa, cada item mostra a prioridade dele na seção. O número pode ser digitado e as setas sobem ou descem o item; os outros andam uma posição
- Em Compras da casa, o botão Editar seções abre um painel para renomear as seções, mudar a ordem delas e levar um item de uma seção para outra

### Changed
- O banco passa para a versão 16: a 15 guarda a posição de cada compra, e a 16, a ordem das seções. Antes de mudar, ele guarda uma cópia

## v0.5.0 (Next.js 16, React 19) 2027-01-01
Parcelas com a fatura de origem e o gráfico do ano.

### Added
- Em Parcelas, cada item diz de qual fatura ele vem, achada pelo valor e pelo número da parcela

### Changed
- Em Parcelas, a lista vem das que terminam antes para as que terminam depois
- Em Parcelas, o gráfico mostra os 12 meses do ano do mês aberto, que fica em azul; os outros ficam em cinza. Os meses aparecem como "JAN 26"

## v0.4.0 (Next.js 16, React 19) 2027-01-01
Saídas da casa separadas em fixas e variáveis, com a comparação com o mês anterior.

### Added
- No Planejamento da casa, uma seta ao lado do subtotal de cada pessoa, em Saídas variáveis, e do valor de cada item de Despesas variáveis diz quanto o gasto aumentou (vermelha) ou diminuiu (verde) em relação ao mês anterior
- Nos detalhes do Aluguel da casa, a coluna Mostrar escolhe quem aparece na visualização simples. É só visual: vale para todos os meses e não muda nenhum cálculo

### Changed
- No Planejamento da casa, a seção Despesas fixas passa a se chamar Saídas fixas e se divide em Despesas fixas (Internet e Claude) e Despesas variáveis (o restante), cada uma com subtotal. A coluna do Histórico também passa a se chamar Saídas fixas. Os cálculos não mudam
- No Planejamento da casa, a seção Saídas - Cartão passa a se chamar Saídas variáveis, e a coluna Cartão dela, Titular / Cartão

## v0.3.0 (Next.js 16, React 19) 2027-01-01
Subgavetas na categoria dos nomes do extrator.

### Added
- Na tela Nomes e na revisão do envio de uma fatura, a categoria pode incluir a subgaveta
- Atualizar base também leva a subgaveta aos itens já enviados. Um nome só com o pilar não apaga a subgaveta do item

## v0.2.0 (Next.js 16, React 19) 2026-12-31
Perfil Wizard, contas com extrato, moedas por ativo e um novo fechamento da casa.

### Added

    Perfil Wizard
- Visão geral (`/wizard`): o mês, com avisos, orçamentos, pilares, contas, movimentos e a parte do Kauan na casa
- Contas (`/wizard/contas`): saldo por conta, transferências, agendamentos (por dia, semana, mês ou ano, com intervalo) e marcar como paga. Uma conta da casa permite escolher de onde sai a parte do Kauan
- Extrato de cada conta (`/wizard/contas/extrato`): separa confirmados e previstos, lança entrada, saída e transferência, e troca a conta de um movimento
- Encontrar contas: sugere agendamentos a partir de pagamentos repetidos nos lançamentos
- Calendário (`/wizard/calendario`): saídas de cada dia e saldo previsto de cada conta em qualquer data do período
- Orçamentos (`/wizard/orcamentos`): filtros por categoria, conta, tag e nome, rollover, grupos, metas de poupança e transferência entre orçamentos. As tags das transações são editadas aqui
- Investimentos (`/wizard/investimentos`): patrimônio, compra e venda, preço com data, preço médio, ganho, grupos por corretora ou tipo e valor da carteira em cada mês. Os preços são informados à mão
- Corretoras e classes: criar, renomear e excluir. Os ativos acompanham o novo nome, e excluir uma corretora leva os ativos dela, com confirmação
- Moedas: cada ativo tem a sua, então uma corretora pode ter ativos em real, euro e outras. As cotações têm data, digitadas ou buscadas no Banco Central, e o patrimônio de cada mês usa a que valia na época
- Relatórios (`/wizard/relatorios`): fluxo de caixa, gastos por categoria, beneficiário e tag, e patrimônio, com filtros, favoritos e exportação em CSV e PDF
- Antecedência dos avisos de vencimento, de 0 a 60 dias

    Perfil Kauan
- Pilares: subgavetas em cada pilar, com ordem e subtotal. A categoria e a subgaveta de cada gasto mudam na própria linha, inclusive nos itens de fatura
- Investimentos: o botão Editar planejamento muda as metas de cada corretora e de cada classe

    Perfil Casa
- Aluguel: mostra e edita também a parte do Kauan, com um dia de vencimento por morador. Mudar o dia vale do mês aberto em diante. A Central e o Wizard avisam o atraso por até 30 dias
- Aluguel: uma pessoa pode ser removida de um mês e incluída de volta. As despesas fixas daquele mês são divididas entre quem ficou, também no caixa do Kauan
- Fechamento: mostra o recebido, o que falta receber e se o recebido cobre o financiamento. Sugere guardar a sobra ou mostra quanto falta por morador
- Histórico: despesas fixas e cartão de cada mês, do atual ao mais antigo
- Saídas - Cartão, Aluguel e Despesas fixas abrem em uma visualização simples, só para leitura. Um botão mostra os detalhes, com a marcação de pago e os campos editáveis
- Despesas fixas: em ordem de vencimento, com a situação de cada uma: paga, atrasada ou perto de vencer
- Saídas - Cartão: os cartões de cada pessoa podem ser recolhidos, e a linha dela diz quantos estão pagos

    Projeto
- Tabelas `contas` e `transacoes`, em centavos inteiros
- Leitura de um único mês (`src/server/periodo.ts`), com índices no banco
- Especificações em `specs/` e a arquitetura em `docs/arquitetura.md`, o único arquivo de `docs/` no Git
- Testes automatizados com `npm test`, sem dependência nova

### Changed
- O banco passa para a versão 14. Antes de migrar, o app copia o arquivo para `dados/planejamento-antes-da-v14.db`
- O "Restou" da casa passa a ser contribuições menos financiamento, porque as despesas fixas são rachadas à parte. O valor muda em todos os meses, inclusive nos passados, e o aviso da Central segue a mesma regra
- Em Despesas fixas da casa, quem divide as mesmas despesas aparece em uma linha, com um só valor. Antes, dividia o total por três e arredondava para cima, mesmo que alguém não participasse de um recorrente
- O acerto da casa, na Central e no Wizard, diz que inclui contribuição e cartão, sem as despesas fixas
- A linha do tempo, a Central, a visão geral e o fluxo de caixa somam as contas disponíveis, e não só a principal. Cada conta tem a opção "Somar na linha do tempo", desligada em reservas e dívidas
- A linha do tempo mostra o saldo de hoje confirmado e o previsto. O painel do dia mostra o saldo de cada conta, e um lançamento pode escolher a conta
- Recorrentes têm conta habitual, que pode mudar a partir de um mês, e faturas têm a conta da parte do Kauan. Sem escolha, é a principal
- "Paguei", "Recebi" e "Transferi" abrem a confirmação com a conta preenchida, inclusive na fatura. Trocar ali vale só para aquele pagamento, e desfazer volta à conta anterior
- O envio do extrator pede a conta de cada grupo quando há mais de uma cadastrada
- Um ativo com compras ou vendas registradas só pode ser excluído depois delas
- Textos cinza um pouco mais escuros, uma única região principal por tela e nomes de botões iguais ao texto visível. Nas seções da casa, os cabeçalhos têm mais contraste e os valores usam a mesma margem
- As telas do Kauan, da Casa e do extrator ficam no grupo de rotas `(geral)`, o único que carrega o banco inteiro. Os endereços não mudam

### Security
- O app só abre neste computador: não escuta mais na rede e recusa outros endereços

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
