# Plano: fechamento da casa

## Dados

As entregas 1 e 3 não mudam o banco. A entrega 2 leva o banco à versão 13, e os ajustes posteriores, à 14:

| Tabela | Campo novo | Uso |
|---|---|---|
| `config` | `vencimentosDaCasa`, opcional, lista de `{ pessoa, dia, desde }` | dia de vencimento da contribuição (CAS-FR-05) |

| `mesesCasa` | `fora` dentro de `contribuicoes`, opcional | quem foi removido do mês (CAS-AC-15) |

- **Versão 14:** só cria os gatilhos de `mesesCasa` que reabrem os períodos dos orçamentos, porque a remoção muda a parte do Kauan.
- **Remoção no caixa:** `comAusencias` leva `fora` aos recorrentes na leitura, e cada `Ocorrencia` traz as `pessoas` do mês. No servidor, a leitura para dividir contas é sempre por `lerRecorrentes`.
- **Por que em `config`:** o dia vale de `desde` até a próxima mudança; sem `desde`, desde o começo. Em `mesesCasa`, ele seria repetido em cada mês, e os moradores ficam no código, sem tabela própria.
- **Migração:** só cria a coluna, vazia. Nenhuma linha é reescrita, e nenhum aviso aparece até alguém definir um dia.
- **Validação:** `dia` é inteiro de 1 a 31, e `pessoa` é um morador. Nada além disso é aceito na gravação.
- **Gravação:** pela porta geral, com o `salvarConfig` que as telas já usam.

## Cálculo

Tudo em `src/lib/casa.ts`, em centavos:

| Função | Mudança |
|---|---|
| `parteDasDespesas` | Sai. No lugar, `pagamDasFixas(mes, recorrentes)` junta quem divide as mesmas despesas, com um só valor |
| `totaisDaCasa` | `restou` deixa de descontar as despesas fixas. Ganha `recebido` e `faltaReceber` |
| `acertoDaCasa` | O cálculo não muda. Só o rótulo nas telas |
| `contribuicoesAtrasadas` | Nova. Recebe os meses, os vencimentos e a data de hoje, e devolve pessoa, valor e data. Central e Wizard usam a mesma |
| `historicoDaCasa` | Nova. Despesas fixas e cartão, uma linha por mês, do atual ao mais antigo |

- **Divisão única:** `partePorPessoa`, de `src/lib/recorrentes.ts`, já é usada pelo caixa e pelas faturas. Nenhuma regra nova de arredondamento é criada.
- **Falta por morador:** usa `dividir`, também existente.
- **Limite do atraso:** `DIAS_DE_ATRASO`, em `src/lib/wizard.ts`. Como `wizard.ts` já importa `casa.ts`, o limite é passado como argumento, para não criar importação circular.

## Leitura do Wizard

`lerPeriodo` carrega só o mês aberto de `mesesCasa`, mas o aviso de atraso depende de hoje. Ele passa a trazer também, em um campo próprio, os meses entre hoje menos 30 dias e hoje. São no máximo três linhas: de 1º de março, 30 dias atrás ainda é janeiro.

## Telas

- **Quadro Aluguel:** o título não muda. A constante `FORA_DO_ALUGUEL` sai, e o Kauan aparece. Na entrega 2, entra o campo do dia de vencimento.
- **Despesas fixas:** "Fulano paga" usa `pagamDasFixas`. O total do quadro aparece no fim, já que sai do Fechamento.
- **Fechamento:** contribuições, financiamento e "Restou". Depois, recebido e falta receber (entrega 2) e sugestão (entrega 3). O rótulo "Total recebido" vira "Contribuições", porque o valor inclui o que não foi pago.
- **Central e Wizard:** "Acerto da casa" e "Sua parte na casa" ganham a nota "Contribuição e cartão. As despesas fixas ficam fora."
- **Histórico:** tabela no fim de `/casa`, do mês mais recente ao mais antigo, com rolagem lateral no celular. Uma nota avisa que os valores são recalculados.

## Ordem de entrega

Cada entrega termina com testes, tipos, lint e build passando, e com o app funcionando. Elas são independentes para o uso, mas seguem esta ordem:

1. Correção: divisão, Kauan no quadro, "Restou" e rótulos.
2. Caixa da casa: recebido, vencimento e atraso.
3. Revisão mensal: histórico e sugestões.

Entre as entregas 1 e 3, marcar as contribuições dos meses passados à mão. Sem isso, o histórico mostra menos do que foi recebido.

## Riscos

- **O "Restou" muda em todos os meses de uma vez.** É proposital. O `CHANGELOG.md` explica, e o teste de CAS-AC-05 fixa a nova regra.
- **Divergência entre telas:** o teste de CAS-AC-02 compara a parte do Kauan no painel com a da linha do tempo, incluindo um recorrente de só dois moradores e valores que não dividem exato.
- **Migração:** a aplicação já copia o banco antes (NFR-05). Um teste leva um banco da versão 12 à 13 e confere que nada mais mudou.
