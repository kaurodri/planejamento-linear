# Arquitetura do Planejamento Linear

Como o sistema funciona, do problema de negócio até onde cada dado é gravado. Descreve o código em 31/12/2026, com o banco na versão 16.

| Quero saber | Seção |
|---|---|
| O que o sistema resolve e para quem | [1](#1-negócio) |
| Quais sistemas existem e como conversam | [2](#2-mapa-do-sistema) |
| Onde cada fato é gravado | [3](#3-dados) |
| Como os números são calculados | [4](#4-regras-centrais) |
| O que acontece em cada operação, passo a passo | [5](#5-casos-de-uso) |
| Segurança, desempenho e testes | [6](#6-qualidade) |
| Por que é assim e o que falta | [7](#7-decisões-e-limites) |
| Onde mexer e qual documento atualizar | [8](#8-manutenção) |

## 1. Negócio

**Problema.** O dinheiro de uma pessoa está espalhado em contas, cartões, gastos divididos com a casa e investimentos. O sistema junta tudo e responde a quatro perguntas:

1. Quanto tenho hoje, e quanto terei em cada dia à frente?
2. Em que gastei, e isso cabe no plano?
3. Quanto cada morador deve na casa?
4. Quanto vale o meu patrimônio?

**Uso.** Uma pessoa, um computador, sem login. Os perfis são pontos de vista sobre os mesmos dados, e não usuários.

| Perfil | Papel | Telas |
|---|---|---|
| **Kauan** | Lançar e editar os dados pessoais | Planejamento (linha do tempo), Central, Recorrentes, Pilares, Parcelas, Orçamentos, Investimentos |
| **Casa** | Dividir os gastos entre os moradores | Planejamento, Recorrentes, Faturas, Parcelas, Compras |
| **Wizard** | Gerir: prever, controlar, avisar e relatar | Visão geral, Contas e extrato, Calendário, Orçamentos, Investimentos, Relatórios |
| **Extrator** (serve a todos) | Transformar PDF e CSV de bancos em lançamentos | Extrator, Nomes |

### Vocabulário

| Termo | Significado |
|---|---|
| **Conta principal** | Recebe todo movimento sem conta definida. Não pode ser excluída |
| **Conta disponível** | Conta com "Somar na linha do tempo" ligado. Reservas e dívidas costumam ficar fora |
| **Recorrente** | Entrada ou gasto mensal, com exceções possíveis em cada mês |
| **Agendamento** | Vencimento futuro que o recorrente não representa: outra periodicidade, transferência ou valor desconhecido |
| **Pilar** | Categoria de gasto, com um percentual da renda. A **subgaveta** só organiza o pilar |
| **Orçamento de ciclo** | Limite avulso de um mês, no perfil Kauan |
| **Envelope** | Nome interno do orçamento do Wizard: um filtro com limite ou meta |
| **Parte** | O que cabe a uma pessoa em um gasto dividido |
| **Identificador** | Texto original do banco, preservado mesmo quando o nome muda |

## 2. Mapa do sistema

```mermaid
flowchart LR
  U["Navegador"] -->|"telas e ações"| APP["Aplicação Next.js"]
  U -->|"arquivos e downloads"| APP
  APP <-->|"leitura e gravação"| DB[("Banco SQLite")]
  APP -->|"inicia processo"| PY["Extrator Python"]
  PY -->|"progresso e resposta"| APP
  PY <-->|"registros, lotes e CSVs"| FS[("Pasta do extrator")]
  APP -->|"lê e recebe arquivos"| FS
  PY -.->|"só se preciso"| OL["Ollama local"]
  APP -.->|"só a pedido"| BC["Banco Central (PTAX)"]
```

| Sistema | Responsabilidade | Não faz |
|---|---|---|
| **Aplicação** (Next.js, React, TypeScript) | Telas, regras de cálculo, validação e gravação | Interpretar documentos de bancos |
| **Banco** (SQLite, um arquivo) | Fonte única dos dados financeiros | Guardar resultados calculados, com uma exceção: o rollover |
| **Extrator** (Python, sob demanda) | Ler PDF e CSV, conferir, normalizar nomes e gerar PDFs | Gravar no banco financeiro |
| **Pasta do extrator** (arquivos) | Documentos recebidos, leituras, importações, nomes e CSVs | Servir de fonte para saldos |
| **Ollama** (local, opcional) | Copiar transações de layouts não reconhecidos e sugerir nomes | Calcular ou decidir |
| **Banco Central** (internet) | Informar a cotação de uma moeda | Participar do cálculo de saldos e orçamentos |

**A fronteira principal:** o extrator nunca escreve no banco financeiro. Um documento lido só vira dado financeiro quando a pessoa revisa e clica em Enviar ([UC-09](#uc-09-enviar-para-o-planejamento)).

### Camadas da aplicação

| Camada | Pasta | Papel |
|---|---|---|
| Rotas | `src/app` | Define endereços e escolhe o que carregar |
| Telas | `src/components` | Exibe e coleta. Não acessa o banco |
| Domínio | `src/lib` | Regras puras: recebem dados e devolvem resultados, sem banco nem rede |
| Servidor | `src/server` | Consulta, valida, grava e chama os sistemas externos |

As telas e o servidor usam as mesmas regras de domínio. Por isso o número que aparece antes de gravar é o mesmo depois.

### Os quatro caminhos dos dados

| Caminho | Como funciona | Motivo |
|---|---|---|
| **Leitura geral** (Kauan, Casa, Extrator) | Carrega de uma vez as tabelas antigas e o que passa pelas contas. As telas calculam no navegador | A edição cruza muitos meses e precisa de resposta imediata |
| **Leitura por período** (Wizard) | Carrega só o mês ou intervalo aberto. O passado chega como saldo já somado | O custo não cresce com o histórico |
| **Gravação** | A tela envia a mudança, o servidor valida, grava em transação e devolve os dados novos | O navegador não é confiável |
| **Extração** | A aplicação inicia o Python e acompanha o progresso. Uma leitura por vez | A leitura é lenta e não pode travar as telas |

Nas telas de Kauan e Casa, a mudança aparece antes da resposta do servidor e é desfeita se a gravação falhar. As duas portas de gravação são a geral, para as tabelas antigas, e as ações específicas do Wizard.

## 3. Dados

### Onde cada fato mora

Cada fato tem um só lugar. Os outros o consultam.

| Fato | Tabela | Quem edita |
|---|---|---|
| Entrada ou saída avulsa, de qualquer conta | `lancamentos` | Kauan, extrato do Wizard, envio do extrator |
| Entrada ou gasto mensal, com ajustes, pagamento e conta de cada mês | `recorrentes` | Kauan ou Casa, conforme o dono; pagamento e conta, também no Wizard |
| Compra no cartão, categoria, divisão e quem já pagou | `faturas` | Casa, envio do extrator; categoria, também em Pilares |
| Conta, saldo inicial e se entra no total | `contas` | Wizard |
| Transferência e pagamento de agendamento | `transacoes` | Wizard |
| Vencimento futuro não mensal | `agendamentos` | Wizard |
| Renda, despesas fixas do plano e pilares | `planos` | Kauan |
| Gasto digitado em um pilar ou orçamento de ciclo | `gastos` | Kauan |
| Limite de ciclo | `orcamentos` | Kauan |
| Compra parcelada | `parcelas` | Kauan ou Casa |
| Contribuições, quem está fora da casa no mês, despesas fixas, financiamento e cartão avulso da casa | `mesesCasa` | Casa |
| Lista de compras | `compras` | Casa |
| Envelope, limites por data e transferências entre envelopes | `envelopes`, `limitesDeEnvelope`, `transferenciasDeEnvelope` | Wizard |
| Tags e envelope escolhido para uma transação | `vinculos` | Wizard |
| Corretora, classes e metas | `instituicoes` | Estrutura no Wizard; metas no Kauan |
| Ativo, com a quantidade e o preço atuais | `ativos` | Kauan e Wizard |
| Compra e venda de ativo; preço por data | `operacoes`, `precos` | Wizard |
| Moeda e cotação por data | `moedas`, `cambios` | Wizard; cotação atual, também no Kauan |
| Milhas e pontos | `milhas` | Kauan |
| Relatório favorito | `relatorios` | Wizard |
| Período do planejamento, saldo inicial da principal, antecedência dos avisos, dia de vencimento de cada contribuição da casa | `config` | A antecedência, no Wizard; o dia de vencimento, na Casa; o resto nasce com o banco |

A tabela `fechamentos` é a única que guarda um resultado: o último período encerrado de cada envelope com rollover. Quando um dado de origem muda, o próprio banco apaga esses registros, e a leitura seguinte refaz.

### Ligações que o banco não garante

Parte dos dados fica em listas dentro da linha, fora do alcance das chaves estrangeiras. A aplicação cuida destas ligações:

| Ligação | Cuidado |
|---|---|
| Lançamento, recorrente e fatura → conta | A existência é conferida na gravação, e uma conta em uso não é excluída |
| Item de fatura e gasto → pilar | O pilar pode sair do plano; o gasto aparece como "sem pilar" |
| Ativo → corretora e classe | A ligação é **pelo nome**. Renomear pelo Wizard atualiza os ativos juntos |
| `vinculos` → transação | Aponta para "tabela e id" da origem. Mover um registro de tabela perde as tags dele |

### Formatos

- **Dinheiro:** as tabelas antigas gravam reais e as novas gravam centavos inteiros. Todo cálculo é em centavos.
- **Investimentos:** quantidade, preço e cotação das tabelas novas têm oito casas decimais. Só o total é arredondado.
- **Moeda base:** real. Contas aceitam só real; ativos aceitam qualquer moeda cadastrada.
- **Evolução:** o banco tem uma versão. Antes de migrar, a aplicação copia o arquivo; se a migração falhar, nada muda.

### Arquivos do extrator

Ficam em `dados/extrator`.

| Pasta | Conteúdo | Pode ser refeito? |
|---|---|---|
| `entrada` | PDFs recebidos | Não |
| `registros` | Resultado de cada leitura, identificado pelo conteúdo do arquivo | Sim, relendo o PDF |
| `lotes` | Cada importação de CSV, com o original | Não |
| `perfis` | Escolhas de importação por formato de CSV | Não |
| `nomes` | Nomes e categorias confirmados pela pessoa | Não |
| `saida` | CSV de cada arquivo, consolidado e lista de revisão | Sim, a partir de registros e lotes |

## 4. Regras centrais

### Caixa e consumo

A mesma compra aparece mais de uma vez: como item do cartão e como pagamento da fatura. O sistema mantém duas leituras e **nunca soma uma com a outra**.

```mermaid
flowchart LR
  L["Lançamentos"] --> CX["CAIXA: quando o dinheiro se move"]
  R["Recorrentes"] --> CX
  T["Transferências e agendamentos"] --> CX
  O["Operações com conta"] --> CX
  F["Faturas"] -->|"total, no vencimento"| CX
  F -->|"itens, no mês da fatura"| CS["CONSUMO: em que foi gasto"]
  G["Gastos digitados"] --> CS
  CX --> S["Linha do tempo, extrato, calendário, fluxo de caixa"]
  CS --> P["Pilares e relatório por categoria"]
```

- Todas as telas de saldo usam a mesma função de caixa. É isso que mantém os números iguais entre elas.
- **Envelopes** têm uma leitura própria, que cruza as duas fontes. O total da fatura e o pagamento de cartão digitado ficam fora, porque os itens já contam.
- **Central** cruza todas as fontes para achar pendências e possíveis repetições.

### Saldo

| Conceito | Regra |
|---|---|
| **Total** | Soma das contas disponíveis |
| **Previsto** | Tudo o que tem data até o dia, pago ou não |
| **Confirmado** | Só o que já aconteceu. Recorrente, fatura e agendamento precisam estar marcados como pagos |
| **Corte histórico** | Vencimentos anteriores à data de corte contam como confirmados, porque antes a marcação não era exigida |
| **Transferência** | Muda as duas contas e nunca é receita nem gasto. Só altera o total quando uma das contas está fora dele |
| **Compra de ativo** | Segue a regra da transferência: troca dinheiro por investimento |
| **Patrimônio** | Todas as contas, inclusive reservas e dívidas, mais a carteira |

### Divisão da casa

- Um gasto é dividido em partes iguais entre quem paga. Os centavos que sobram vão para os primeiros da lista.
- Uma pessoa pode ser removida de um mês da casa. As despesas fixas daquele mês passam a ser divididas entre quem ficou, em todas as telas e no caixa do Kauan. O cartão não muda.
- Nas telas de Kauan e Wizard entra só a parte do Kauan.
- Marcar um recorrente da casa como pago vale para todos os moradores. Na fatura, cada um tem a própria marcação.
- As contribuições e o cartão avulso de `mesesCasa` entram no acerto da casa, mas não no caixa do Kauan.

### Conta de um movimento

Vale a primeira que existir: a escolhida naquele mês, a habitual da época, a principal. Trocar a conta habitual não altera os meses já pagos.

### Histórico

Uma mudança de plano, limite ou conta habitual vale de uma data em diante. **Exceção:** os filtros de um envelope não têm versão, então mudá-los recalcula também o passado.

## 5. Casos de uso

Cada caso segue a mesma ficha: **objetivo**, **caminho**, **regras**, **falhas** e **spec**. Os critérios de aceite completos ficam em `specs/`; aqui está o comportamento.

| Domínio | Casos |
|---|---|
| Dia a dia | [UC-01](#uc-01-acompanhar-o-saldo) · [UC-02](#uc-02-registrar-um-movimento) · [UC-03](#uc-03-pagar-ou-receber) · [UC-04](#uc-04-conferir-o-extrato) |
| Casa | [UC-05](#uc-05-dividir-uma-fatura) · [UC-06](#uc-06-fechar-o-mês-da-casa) |
| Importação | [UC-07](#uc-07-ler-um-pdf) · [UC-08](#uc-08-importar-um-csv) · [UC-09](#uc-09-enviar-para-o-planejamento) · [UC-10](#uc-10-padronizar-nomes) |
| Controle | [UC-11](#uc-11-planejar-por-pilares) · [UC-12](#uc-12-controlar-por-orçamento) · [UC-13](#uc-13-antecipar-problemas) |
| Patrimônio e análise | [UC-14](#uc-14-acompanhar-investimentos) · [UC-15](#uc-15-gerar-um-relatório) |

### Jornada de uma compra no cartão

O fluxo que mais atravessa o sistema:

```mermaid
flowchart LR
  A["PDF do banco"] -->|"UC-07"| B["Leitura conferida"]
  B -->|"UC-10"| C["Nome e categoria"]
  C -->|"UC-09"| D["Fatura na Casa"]
  D -->|"UC-05"| E["Parte de cada um"]
  E -->|"consumo"| F["Pilares e envelopes"]
  E -->|"caixa"| G["Saldo no vencimento"]
  G -->|"UC-03"| H["Saldo confirmado"]
```

### UC-01 Acompanhar o saldo

- **Objetivo:** saber quanto há disponível em cada dia, passado ou futuro.
- **Caminho:** a linha do tempo reúne todos os movimentos de caixa, soma as contas disponíveis e mostra o saldo de cada dia. Abrir um dia mostra o saldo por conta.
- **Regras:** a coluna de saldo é a prevista. O cabeçalho traz o previsto e o confirmado de hoje.
- **Falhas:** com hoje fora do período do planejamento, os saldos de hoje não aparecem.
- **Spec:** `06-statements`, STM-AC-01 a 05.

### UC-02 Registrar um movimento

- **Objetivo:** anotar o que entrou, saiu ou mudou de conta.
- **Caminho:** o tipo do fato decide o destino:

| O que aconteceu | Onde registrar | Tabela |
|---|---|---|
| Entrada ou saída única | Planejamento ou extrato | `lancamentos` |
| Repete todo mês | Recorrentes | `recorrentes` |
| Repete em outro ritmo, é transferência futura ou tem valor desconhecido | Wizard > Contas | `agendamentos` |
| Transferência já feita | Wizard > Contas ou extrato | `transacoes` |
| Compra no cartão | Casa > Faturas | `faturas` |

- **Regras:** um agendamento sem valor aparece na lista, mas fica fora da previsão. "Encontrar contas" sugere agendamentos a partir de pagamentos repetidos.
- **Falhas:** uma conta que não existe mais é recusada. Depois do primeiro pagamento, as datas do agendamento não mudam.
- **Spec:** `02-bills-calendar`; `06-statements`.

### UC-03 Pagar ou receber

- **Objetivo:** transformar uma previsão em fato.
- **Caminho:** a confirmação abre com valor, data e conta preenchidos. Ao confirmar, o vencimento sai dos avisos e entra no saldo confirmado na data dele.
- **Regras:** cada origem guarda o próprio pagamento:

| Origem | O que é gravado | O que pode mudar ao pagar |
|---|---|---|
| Recorrente | Ajuste daquele mês | Valor, data e conta |
| Agendamento | Uma transação ligada ao vencimento, o que impede pagar duas vezes | Valor, data e conta |
| Fatura | A pessoa na lista de quem pagou | Só a conta |

- Desfazer devolve o estado anterior. No Wizard, um recorrente da casa permite escolher a conta, mas não pagar.
- **Spec:** BIL-FR-02, BIL-FR-04, STM-AC-06 a 09, STM-EC-01.

### UC-04 Conferir o extrato

- **Objetivo:** comparar uma conta com o banco e corrigir diferenças.
- **Caminho:** o extrato de um mês separa confirmados e previstos, com o saldo após cada movimento. Dali é possível lançar e trocar a conta de um movimento.
- **Regras:** trocar a conta tira o movimento de um extrato e o coloca no outro. Compra e venda de ativo aparecem só para consulta.
- **Falhas:** conta ou mês inválido no endereço volta ao padrão.
- **Spec:** STM-AC-10 a 14.

### UC-05 Dividir uma fatura

- **Objetivo:** saber quanto cada morador paga em cada cartão.
- **Caminho:** cada item recebe quem paga e, se fizer sentido, uma categoria. A fatura mostra a parte de cada pessoa e o gasto por categoria.
- **Regras:** o gasto da casa é sempre de todos. A parte do Kauan segue para consumo e caixa. Item sem categoria não consome pilar, e o Wizard avisa.
- **Saída:** PDF da fatura, gerado pelo extrator com os dados salvos.
- **Spec:** DOM-01, DOM-03 e DOM-04, em `_shared/domain-model.md`.

### UC-06 Fechar o mês da casa

- **Objetivo:** ver se as contribuições cobrem o financiamento e quanto falta cada um pagar.
- **Caminho:** o Planejamento da Casa reúne aluguel, despesas fixas e cartões do mês. O quadro **Fechamento** resume o resultado:

> **Restou = contribuições − financiamento**

| Parcela | Origem |
|---|---|
| Contribuições | A parte de cada morador que está na casa no mês, paga ou não, editada no quadro Aluguel |
| Financiamento | Digitado no próprio Fechamento. Inclui a amortização, então pode ser maior que a parcela no caixa do Kauan |

- **Regras:**
  - "Restou" é calculado na leitura e nunca gravado. Negativo, indica que as contribuições não cobrem o financiamento, e a Central avisa no mês atual e nos futuros.
  - Marcar algo como pago não muda o "Restou", que compara os valores do mês. Ele muda o "Recebido", a soma das contribuições marcadas como pagas, e o Fechamento diz se ele já cobre o financiamento. Não há data de recebimento.
  - Cada morador pode ter um dia de vencimento. Mudá-lo vale do mês aberto em diante. Sem dia, não há aviso de atraso.
  - Com sobra, o Fechamento sugere guardá-la para imprevistos. Com falta, mostra quanto cada morador acrescentaria, em partes iguais. Nada disso é gravado.
  - "Histórico" lista as saídas fixas e o cartão de cada mês, do atual ao mais antigo. Tudo é recalculado na leitura, então mudar um dado antigo reescreve o passado.
  - A diferença para o mês anterior aparece, com uma seta, ao lado do subtotal do cartão de cada pessoa e do valor de cada despesa variável, comparada pelo nome. É calculada na leitura e não aparece quando um dos meses está zerado.
  - Saídas variáveis e Aluguel abrem só para leitura; marcar como pago, editar e remover uma pessoa ficam nos detalhes.
  - Saídas fixas separa as despesas fixas (Internet e Claude, pelo nome) das variáveis (o restante). É só visual: os cálculos tratam as duas juntas, como despesas fixas da casa. Abre só para leitura, com nome, vencimento, situação e valor, na ordem do vencimento. Para editar ou marcar como paga, é preciso abrir os detalhes.
  - Remover uma pessoa no quadro Aluguel vale só para o mês aberto e pode ser desfeito. O valor e o pago dela ficam guardados.
  - A coluna Mostrar, nos detalhes do Aluguel, só esconde a pessoa da visualização simples. A escolha fica no navegador e não muda nenhum cálculo.
  - As despesas fixas ficam fora do Fechamento e são rachadas à parte. Quem divide as mesmas despesas aparece em uma linha, com um só valor, sem os centavos que sobram; no caixa, eles vão para os primeiros da lista. A despesa digitada no mês é dividida entre quem está na casa e não entra no caixa do Kauan.
  - O cartão também fica fora: cada morador paga a própria parte.
  - O que falta cada um pagar, mostrado na Central e no Wizard, soma contribuição e cartão ainda não pagos. As despesas fixas não entram, e as telas dizem isso.
  - A Central também mostra a parte do Kauan na lista de compras e se ela cabe no saldo previsto.
- **Não confundir** com a tabela `fechamentos`, que guarda o rollover dos envelopes ([seção 3](#3-dados)).
- **Spec:** `07-casa`, CAS-AC-01 a 27.

### UC-07 Ler um PDF

- **Objetivo:** extrair lançamentos de uma fatura ou extrato, sem digitar.
- **Caminho:**

```mermaid
flowchart TD
  A["PDF recebido"] --> B{"Tem texto legível?"}
  B -->|"não"| X["Rejeitado"]
  B -->|"sim"| C["Identifica banco, tipo e totais impressos"]
  C --> D["Tenta as estratégias de leitura do código"]
  D --> E{"Fecha com os totais?"}
  E -->|"sim"| OK["Aprovado: entra no consolidado"]
  E -->|"não"| M{"Há total impresso para conferir?"}
  M -->|"sim"| O["Ollama copia as transações"]
  O --> Q{"Fecha com os totais?"}
  Q -->|"sim"| OK
  Q -->|"não"| R["Revisão, com os motivos"]
  M -->|"não"| R
```

- **Regras:** **nenhum documento é aprovado sem fechar com os totais impressos nele**, tenha sido lido pelo código ou pelo modelo. Uma linha do modelo que não existe no texto do PDF é descartada. O conteúdo do arquivo é a identidade dele, então a mesma leitura não se repete.
- **Falhas:** um PDF com problema não para os outros. Um PDF interrompido só volta a ser lido a pedido. Sem o Ollama, os layouts reconhecidos continuam funcionando.
- **Spec:** não há; veja o `README.md`, seção Extrator.

### UC-08 Importar um CSV

- **Objetivo:** aproveitar qualquer planilha exportada, mesmo de formato desconhecido.
- **Caminho:** o sistema detecta o formato, a pessoa confirma o papel de cada coluna, revisa as linhas e importa. As escolhas podem virar um perfil para o próximo arquivo igual.
- **Regras:** nada é gravado antes da confirmação. Prováveis duplicatas ficam fora, a menos que a pessoa as inclua. A comparação usa data, valor, estabelecimento e parcela.
- **Falhas:** as linhas inválidas podem ser baixadas com o motivo. Se os dados mudarem depois da prévia, a importação é recusada.
- **Desfazer:** remove o lote inteiro do consolidado, mas não o que já foi enviado ao planejamento.
- **Spec:** não há; veja o `README.md`.

### UC-09 Enviar para o planejamento

- **Objetivo:** levar uma leitura aprovada para o banco financeiro.
- **Caminho:** o conteúdo é separado em grupos e a pessoa completa o que falta.

| Conteúdo | Destino | A pessoa informa |
|---|---|---|
| Itens de fatura | Uma fatura na Casa | Nome, mês, vencimento, quem paga, categorias e conta |
| Entradas e saídas | Lançamentos | Conta |
| Estornos e pagamentos de fatura | Não são enviados | Nada |

- **Regras:** a identidade de cada registro vem do arquivo de origem, então um segundo envio é reconhecido e bloqueado. Os grupos escolhidos são gravados todos ou nenhum. O texto original segue junto nos itens de fatura.
- **Falhas:** com mais de uma conta, enviar sem escolher é recusado.
- **Risco conhecido:** o envio não reconhece um pagamento já marcado nem uma transferência entre contas próprias. Essas linhas podem contar em dobro.
- **Spec:** STM-AC-15.

### UC-10 Padronizar nomes

- **Objetivo:** tratar "Uber" e "UBER *TRIP" como o mesmo estabelecimento.
- **Caminho:** a limpeza automática cria uma chave de comparação. A pessoa pode juntar, renomear, separar e associar uma categoria, com ou sem subgaveta, sempre vendo o efeito antes.
- **Regras:** o texto original nunca muda. As sugestões vêm por semelhança de texto, por significado e pelo modelo, e só valem depois de aceitas. "Atualizar base" leva os nomes ao que já foi enviado.
- **Falhas:** um item sem identificador não é atualizado. Um nome sem categoria não apaga a que o item já tem, e um nome só com o pilar não apaga a subgaveta.
- **Spec:** não há; veja o `README.md`.

### UC-11 Planejar por pilares

- **Objetivo:** dividir a renda por percentuais e comparar com o gasto real.
- **Caminho:** as despesas fixas saem da renda, o restante é dividido entre os pilares, e cada um é comparado com o consumo do mês.
- **Regras:** o plano vale do mês dele até o plano seguinte. A subgaveta não tem percentual.
- **Spec:** não há; veja o `README.md`, seção Subgavetas.

### UC-12 Controlar por orçamento

- **Objetivo:** limitar um tipo de gasto ou juntar para uma meta.
- **Caminho:** o envelope define filtros de categoria, conta, tag e nome. O sistema soma sozinho as transações que atendem.
- **Regras:** uma transação conta em **um só** envelope. A ordem é: escolha manual, prioridade, filtro por tag, filtro por nome, o mais antigo. Com rollover, a sobra ou a falta passa adiante. A transferência move limite entre envelopes sem criar movimento de dinheiro.
- **Falhas:** só se transfere o que está disponível, e só se desfaz enquanto os dois períodos estão abertos. Tipo, repetição e primeiro dia não mudam depois da criação.
- **Spec:** `01-budgets-goals`.

São três controles diferentes, e o mesmo gasto pode aparecer em todos:

| Controle | Responde | Como o gasto entra |
|---|---|---|
| Pilar | A divisão da renda está sendo seguida? | Pela categoria |
| Orçamento de ciclo | Este limite avulso aguenta até o fim do ciclo? | Digitado no orçamento |
| Envelope | Este recorte está no ritmo? | Pelos filtros |

### UC-13 Antecipar problemas

- **Objetivo:** ser avisado antes de o saldo faltar ou uma conta vencer.
- **Caminho:** a visão geral do Wizard calcula os avisos a cada leitura, e o calendário mostra o saldo previsto por conta em qualquer dia. No perfil Kauan, a Central mostra o que falta lançar em cada mês.
- **Regras:** os avisos cobrem saldo negativo, vencimentos próximos ou atrasados, limites estourados ou em ritmo acelerado, itens sem categoria e contribuições da casa atrasadas, de qualquer morador, por até 30 dias. A Central repete o atraso no mês da contribuição. Eles não são gravados nem enviados para fora.
- **Spec:** `02-bills-calendar`; STM-FR-08.

### UC-14 Acompanhar investimentos

- **Objetivo:** saber quanto vale a carteira e o patrimônio, hoje e no passado.
- **Caminho:** compras e vendas mudam a quantidade do ativo; preços e cotações são registrados por data. O patrimônio de um dia usa o que valia naquele dia.
- **Regras:** o preço atual é o de data mais recente, e uma operação não o altera. Com uma conta informada, a operação também entra no caixa. O que já existia sem registro de compra não gera ganho nem perda. O perfil Kauan guarda as metas e sugere a divisão do próximo aporte.
- **Falhas:** é recusada a venda sem unidades suficientes na data. Ativo com operações não é excluído, nem moeda em uso. Preço com mais de 30 dias gera um aviso. Sem o Banco Central, a cotação é digitada.
- **Spec:** `04-investments`.

### UC-15 Gerar um relatório

- **Objetivo:** analisar um período e levar o resultado para fora do sistema.
- **Caminho:** a consulta inteira fica no endereço da página. O mesmo cálculo alimenta a tela, o CSV e o PDF. Um favorito é uma consulta com nome.

| Relatório | Leitura usada |
|---|---|
| Fluxo de caixa | Caixa |
| Categoria | Consumo, igual aos Pilares |
| Beneficiário | O que saiu das contas e os itens de cartão, sem os gastos digitados |
| Tag | Todas as fontes; marcar a mesma compra em duas delas conta em dobro |
| Patrimônio | Contas e carteira, até hoje |

- **Falhas:** sem movimentos, não há arquivo. O PDF exige o extrator instalado; o CSV, não.
- **Spec:** `03-reports`.

## 6. Qualidade

### Segurança e privacidade

Sem login, a proteção é atender só este computador.

| Risco | Proteção |
|---|---|
| Acesso por outro aparelho | O servidor escuta apenas o endereço local |
| Site malicioso que aponta o domínio dele para cá | Pedidos com outro endereço de destino são recusados |
| Outro site enviando ou apagando arquivos | As rotas que alteram o extrator só aceitam pedidos da própria página |
| Dado inválido vindo do navegador | Tudo é validado no servidor antes de gravar |
| Vazamento de documentos | O Python bloqueia conexões externas e recusa modelos em nuvem. Erros não registram trechos do documento |
| Fórmula escondida em um CSV | O texto exportado pelo extrator é neutralizado |

**O que sai para a internet:** só o código da moeda e as datas, quando a pessoa pede a cotação.

**O que não existe:** criptografia do banco e cópia de segurança automática. A única cópia feita pelo sistema é a de antes de migrar.

### Desempenho e confiabilidade

- As metas são medidas com 10 mil lançamentos: mês em até 300 ms, relatório em até 3 s. A lista completa está em `specs/_shared/nfr.md`.
- Gravações com várias etapas valem por inteiro ou não valem.
- Os arquivos do extrator são trocados de uma vez, então nunca ficam pela metade.

### Testes

Os da aplicação usam bancos temporários e dados inventados, com o ID do critério no nome. Os do extrator rodam à parte, em Python. Há também uma comparação entre modelos do Ollama, feita com documentos conferidos à mão.

## 7. Decisões e limites

| Decisão | Ganho | Custo |
|---|---|---|
| Um arquivo SQLite, sem servidor de banco | Instalação simples e dados sob controle | Um só computador |
| Calcular na leitura, sem guardar resultados | Números sempre coerentes | Mais trabalho a cada tela |
| Duas leituras, caixa e consumo | Sem contagem dupla do cartão | É preciso saber qual usar |
| Extrator separado, em Python | Boas bibliotecas de PDF e isolamento de rede | Segunda instalação |
| Código primeiro, modelo depois | Resultado previsível e conferido | Um banco novo pode pedir regra própria |
| Tabelas antigas mantidas em reais | Nenhuma migração arriscada | Dois formatos de dinheiro |

**Limites atuais**

- O preço dos ativos é informado à mão; falta escolher um provedor (INV-T02).
- Contas aceitam só real.
- Parcelas não entram na linha do tempo. A Central desconta só o que passa dos cartões lançados.
- Uma fatura paga antes do vencimento só entra no saldo confirmado no vencimento.
- O período do planejamento e o saldo inicial da conta principal não têm tela de edição.
- Não há pagamento parcial nem ajuste de saldo para bater com o banco.

**Antes de abrir para a rede ou o celular:** é obrigatório criar login. Retirar as proteções de endereço sem isso expõe todos os dados.

## 8. Manutenção

### Onde mexer

| Mudança | Comece por | Atenção |
|---|---|---|
| Regra de saldo | `src/lib/caixa.ts` | Afeta todas as telas de saldo |
| Conta, transferência ou pagamento | `src/server/gravar-contas.ts` | As proteções de exclusão ficam aqui |
| Categoria ou consumo | `src/lib/pilares.ts` | O relatório por categoria precisa continuar igual aos Pilares |
| Escolha do orçamento de uma transação | `src/lib/envelopes.ts` | Uma transação, um envelope |
| Campo ou tabela | `src/server/tabelas.ts` e `src/server/banco.ts` | Exige nova versão e migração. Se a tabela alimenta envelopes, também precisa reabrir os períodos gravados |
| Aviso do Wizard | `src/lib/wizard.ts` | Não gravar nem enviar para fora |
| Banco emissor novo | `extrator/emissores.json` | Tente a configuração antes do código |
| Leitura de PDF | `extrator/extrator` | Suba a versão do extrator, para os PDFs serem relidos |
| Tela ou menu | `src/lib/perfis.ts` e `src/app` | Telas do Wizard leem só o período aberto |

### Qual documento guarda o quê

| Documento | Conteúdo |
|---|---|
| `docs/arquitetura.md` | Como o sistema funciona e se conecta |
| `specs/00-constitution.md` | Princípios que nenhuma spec pode contrariar |
| `specs/_shared` | Modelo comum e metas de qualidade |
| `specs/NN-nome` | O que construir (`spec`), como (`plan`) e o andamento (`tasks`) |
| `README.md` | Instalação e uso |
| `CHANGELOG.md` | O que mudou em cada versão |

**Fluxo de uma mudança:** spec com IDs → plano → tarefas → teste que falha → código → este documento, se mudar uma conexão, um lugar de dado, uma regra central ou um caso de uso.
