# planejamento-linear

## Perfis

Todos usam o mesmo banco, `dados/planejamento.db`. Cada perfil tem as próprias funções sobre esses dados.

- **Kauan**: onde os dados pessoais são lançados e editados.
- **Casa**: separa o que é do Kauan do que é dos outros moradores.
- **Wizard**: reúne as ferramentas de gestão do Kauan. Lê só o mês aberto, e os avisos aparecem na própria tela.

A **linha do tempo** do Kauan mostra quanto dinheiro há disponível em conta, somando as contas com a opção
**Somar na linha do tempo**. Reservas e dívidas ficam de fora. Clique em um dia para ver o saldo de cada conta. No
alto ficam dois saldos de hoje: o **confirmado**, só com o que já aconteceu, e o **previsto**, que inclui
o que venceu e não foi marcado como pago.

Em **Wizard > Contas** ficam os saldos, as transferências e tudo o que vence no mês. Um agendamento
entra na previsão no dia do vencimento e, ao ser pago, passa a valer com o valor e a data reais. As
contas da casa são marcadas como pagas no perfil Casa, mas é aqui que se escolhe de onde sai a parte do Kauan.

Cada recorrente tem uma conta habitual, e cada fatura, a conta da parte do Kauan. Ao marcar como pago, a conta já
vem preenchida; trocar ali vale só para aquele pagamento. O que não tem conta escolhida é da conta principal.

Clique no nome de uma conta para abrir o **extrato** dela. Ele separa os movimentos confirmados dos previstos,
lança entradas, saídas e transferências, e corrige a conta de um movimento.

Em **Wizard > Calendário**, escolha um dia para ver o saldo previsto de cada conta.

Em **Wizard > Orçamentos**, cada orçamento soma sozinho as transações que atendem aos filtros dele. Uma
transação conta em um só orçamento. Os itens de fatura contam no mês da fatura, como nos Pilares.

Em **Wizard > Investimentos** ficam o patrimônio e as compras e vendas de ativos. Uma compra paga com uma
conta muda o saldo dela e não conta como gasto. Os preços são informados à mão, e a tela avisa quando um
deles tem mais de 30 dias. O botão **Moedas** cria moedas e guarda a cotação de cada data, usada no patrimônio daquele dia.
A cotação é digitada ou buscada no Banco Central, quando você pede; só o código da moeda e as datas são enviados.
A moeda é de cada ativo: a mesma corretora pode ter ativos em real e em euro. A da corretora só vem sugerida.
O botão **Corretoras** cria, renomeia e exclui corretoras e classes; o lápis ao lado de cada uma faz o mesmo.
Excluir uma corretora leva os ativos dela, depois de confirmar. Com compras ou vendas registradas, ela não sai.
As metas de cada uma mudam em **Investimentos > Editar planejamento**, no perfil Kauan.

Em **Wizard > Relatórios** ficam fluxo de caixa, gastos por categoria, beneficiário e tag, e patrimônio. Cada
um sai em CSV ou PDF, e pode ser salvo como favorito. O PDF precisa do extrator instalado.

O plano do Wizard está em `specs/`, começando por `specs/00-constitution.md`.

Quando o formato do banco muda, o app copia o arquivo antes, em `dados/planejamento-antes-da-vN.db`.

## Privacidade

O app não tem login e só abre neste computador, em `http://localhost:3000`. Outros aparelhos da rede não
conseguem acessá-lo.

## Subgavetas

Em **Pilares > Editar plano**, cada pilar pode ter subgavetas, como Cuidados pessoais dentro de Estilo de vida. Elas só
organizam: o percentual continua sendo do pilar. Como o resto do plano, a mudança vale do mês aberto em diante.

## Testes

```powershell
npm test
```

Usam bancos temporários, com dados inventados. Os testes do extrator ficam na seção dele.

## Extrator

Lê PDFs de texto de faturas e extratos e gera CSVs, sem internet. O código extrai e confere; o
Ollama só entra quando o layout não é reconhecido. Um documento só vai para o CSV se fechar com os
totais impressos nele. O resto fica na revisão.

Instalação (Python 3.12 ou mais novo):

```powershell
python -m venv extrator/.venv
extrator/.venv/Scripts/python -m pip install -r extrator/requirements.txt
ollama pull llama3.2:1b
```

Use pela tela `/extrator` ou coloque os PDFs em `dados/extrator/entrada`. Os CSVs ficam em
`dados/extrator/saida`, e o registro de cada leitura em `dados/extrator/registros`.

Durante a leitura, **Interromper** para só o PDF que está sendo lido; os outros continuam. Ele fica na
lista como interrompido, fora do CSV, e só é lido se você clicar em **Ler de novo**.

### Importar CSV

O botão **Importar CSV** aceita um arquivo de qualquer formato, com até 5 MB e 20.000 linhas. Você
escolhe o tipo (fatura, entrada ou saída) e o nome, confirma o que é cada coluna e revisa as linhas.
Nada é gravado antes de confirmar. Lançamentos que já vieram de outro CSV ou PDF aparecem como
prováveis duplicatas e ficam de fora, a não ser que você peça o contrário.

Cada importação é um lote em `dados/extrator/lotes`, com o arquivo original, e pode ser desfeita. Os
perfis de importação ficam em `dados/extrator/perfis`; para remover um, apague o arquivo dele.

### Enviar para o planejamento

Cada PDF aprovado e cada CSV importado tem os próprios botões. **CSV** baixa só os lançamentos daquele
arquivo; o conjunto de todos continua em `dados/extrator/saida/consolidado.csv`. **Enviar** leva os
lançamentos dele para a tela do tipo deles:

- fatura: vira uma fatura em **Faturas**, no perfil Casa, com o mês, o vencimento e quem paga que você
  informar. Depois dá para mudar quem paga em cada item;
- entrada e saída: vão para o **Planejamento** do Kauan, na data de cada uma.

Com mais de uma conta cadastrada, é preciso escolher a conta de cada grupo; na fatura, é de onde sai a parte do
Kauan. O envio não reconhece um pagamento já marcado nem uma transferência entre contas próprias: essas linhas
podem contar em dobro. Confira o extrato da conta depois de enviar.

Na revisão do envio de uma fatura, cada item pode receber uma categoria, que é um pilar do plano do mês, com ou sem subgaveta.
O texto do banco vai junto, como **identificador** do item. Em **Faturas** dá para mudar os dois, e
também preencher o identificador dos itens digitados. A parte do Kauan nos itens com categoria entra nos
**Pilares**, no mês da fatura. O botão **Categorias** da fatura mostra quanto cada pessoa gastou em cada uma.

Estornos e pagamentos de fatura não são enviados, porque a tela Faturas só aceita gastos. O mesmo
arquivo não é enviado duas vezes. Desfazer a importação não apaga o que já foi enviado.

Em **Faturas**, o botão de baixar gera o PDF da fatura como ela está salva, com as suas correções. O
PDF também é feito neste computador, pelo mesmo Python do extrator.

### Nomes dos estabelecimentos

"Uber" e "UBER *TRIP" recebem o mesmo nome, e as duplicatas comparam esse nome. A descrição original
não muda. As regras de limpeza e os nomes conhecidos ficam em `extrator/normalizador.json`.

Na tela **Nomes** você junta, renomeia e separa nomes, e vê o efeito nas duplicatas antes de aplicar.
O nome escolhido vale para as próximas leituras e é o que aparece nos itens enviados ao planejamento.
Cada nome também pode ter uma categoria, com ou sem subgaveta, que já vem escolhida na revisão do envio.

**Atualizar base** leva os nomes e as categorias atuais ao que já foi enviado. O identificador diz qual é
o nome de cada item, então os itens sem identificador não mudam. Um nome sem categoria não apaga a
categoria que o item já tem, e um nome só com o pilar não apaga a subgaveta.

**Procurar nomes parecidos** compara os textos e consulta o Ollama. As sugestões só valem depois de
aceitas. Os números de cartão e CPF e os nomes das transferências não são enviados ao modelo.

A comparação por significado é opcional e usa outro modelo: `ollama pull embeddinggemma`. Suas
correções ficam em `dados/extrator/nomes/dicionario.json`.

### Configuração

- `extrator/config.json`: modelo, modelo maior (opcional), separador e codificação do CSV.
- `extrator/emissores.json`: como reconhecer cada banco e as regras próprias dele (`ignorar`,
  `pausar`, `credito`, `debito`, `ajustes` e `colunas`, com as posições x de cada coluna).
- `VERSAO`, em `extrator/extrator/__init__.py`: mude ao alterar o parser, para reler os PDFs.

No CSV, os valores estão em centavos e a saída é negativa.

Testes e comparação de modelos, a partir da pasta `extrator`:

```powershell
.venv/Scripts/python -m unittest discover -s testes
.venv/Scripts/python -m extrator comparar --modelos llama3.2:1b,qwen2.5:3b
```

A comparação usa os PDFs de `dados/extrator/gabarito`, cada um com um CSV de mesmo nome conferido à
mão (`data;descricao;valor`, com o valor como `-1.234,56`).
