# Fechamento da casa

O painel `/casa` passa a usar uma só regra para dividir as despesas, a tratar o Kauan como os demais moradores e a mostrar se o dinheiro das contribuições cobre o financiamento, se já entrou e como foram os meses anteriores.

## O combinado da casa

Decidido em 31/12/2026. As telas, os rótulos e os avisos seguem esta tabela.

| Gasto | Quem paga | Entra no "Restou"? |
|---|---|---|
| Financiamento | As contribuições dos três moradores | Sim |
| Despesas fixas (condomínio, internet, luz, água e outras) | Rachadas à parte, em partes iguais entre quem participa de cada uma | Não |
| Cartão | Cada um paga a própria parte | Não |

> **Restou = contribuições − financiamento**

## Histórias

- **CAS-US-01** Quero que a parte de cada morador nas despesas fixas seja a mesma em todas as telas.
- **CAS-US-02** Quero ver e editar a contribuição do Kauan como a dos outros.
- **CAS-US-03** Quero saber se as contribuições cobrem o financiamento, sem misturar as despesas rachadas à parte.
- **CAS-US-04** Quero saber quanto das contribuições já entrou e quem está atrasado.
- **CAS-US-05** Quero comparar os meses anteriores e saber o que fazer com a sobra ou com a falta.

## Critérios de aceite

### Entrega 1: correção

- **CAS-AC-01** Em Despesas fixas, quem divide as mesmas despesas aparece em uma só linha, como "Kauan, Erick e Victor pagam 333,33". Os nomes são os do quadro Aluguel. Quem não participa de um recorrente não paga por ele e aparece em outra linha, com o próprio valor.
- **CAS-AC-02** A parte do Kauan em cada recorrente segue a mesma divisão da linha do tempo dele. As duas só diferem pelos centavos que sobram.
- **CAS-AC-03** O valor da linha é igual para todos e não inclui os centavos que sobram de cada despesa. Por isso, a soma pode ficar alguns centavos abaixo do total.
- **CAS-AC-04** O quadro Aluguel mostra os três moradores, todos com valor e marcação de pago editáveis.
- **CAS-AC-05** O Fechamento mostra contribuições, financiamento e "Restou", pela regra do combinado. As despesas fixas não aparecem na conta.
- **CAS-AC-06** A Central avisa quando o "Restou" é negativo, no mês atual e nos futuros. O texto cita só o financiamento.
- **CAS-AC-07** O total e o que falta pagar, na Central e no Wizard, dizem que incluem contribuição e cartão, e que as despesas fixas ficam fora.

### Entrega 2: caixa da casa

- **CAS-AC-08** O Fechamento mostra o previsto, o recebido e o que falta receber das contribuições.
- **CAS-AC-09** O Fechamento diz se o recebido já cobre o financiamento e, se não, quanto falta.
- **CAS-AC-10** Cada morador pode ter um dia de vencimento da contribuição, editado no quadro Aluguel.
- **CAS-AC-11** O Wizard avisa a contribuição vencida e não paga de qualquer morador, com nome, valor e data. A Central mostra o mesmo aviso no mês da contribuição.

### Entrega 3: revisão mensal

- **CAS-AC-12** O quadro "Histórico" tem uma linha por mês, do atual ao mais antigo, com saídas fixas e cartão.
- **CAS-AC-13** Com "Restou" negativo, o Fechamento mostra quanto cada morador teria de acrescentar.
- **CAS-AC-14** Com "Restou" positivo, o Fechamento sugere guardar a sobra para imprevistos. A sugestão não grava nada, e o painel nunca propõe reduzir as contribuições.

### Ajustes depois da entrega 3

- **CAS-AC-15** No quadro Aluguel, é possível remover uma pessoa de um mês e incluí-la de volta. Ela deixa de contar nas contribuições, no "Restou", na falta, no acerto e no aviso de atraso daquele mês. O valor e a marcação de pago dela ficam guardados.
- **CAS-AC-16** As despesas fixas do mês passam a ser divididas entre quem ficou, também no caixa do Kauan. Os outros meses não mudam.
- **CAS-AC-17** Despesas fixas abre na visualização simples: nome, vencimento e valor de cada despesa, só para leitura, mais o total e quem paga. Um botão de ícone no canto superior direito mostra ou oculta os detalhes: quem participa, a marcação de pago e os campos editáveis. Ao trocar de mês, volta a visualização simples.
- **CAS-AC-18** As despesas fixas aparecem do vencimento mais próximo ao mais distante, nas duas visualizações. As sem data ficam no fim.
- **CAS-AC-19** Na visualização simples, a data vem com a situação da despesa, sempre com ícone e texto, visível ou para o leitor de tela: paga, atrasada ou perto de vencer. "Perto" usa a antecedência de aviso do Wizard.
- **CAS-AC-20** Saídas variáveis (antes, Saídas - Cartão) também abre na visualização simples: os cartões de cada pessoa, com valor e um ícone nos pagos. O mesmo botão de ícone mostra a marcação de pago e os campos editáveis.
- **CAS-AC-21** Em Saídas variáveis, a linha de cada pessoa diz em texto quantos cartões estão pagos. O ícone de pago só aparece nos cartões quando o grupo tem pagos e não pagos, e uma dica explica o que ele significa.
- **CAS-AC-22** Os cartões de cada pessoa podem ser recolhidos e abertos, também pelo teclado. Recolhido, o grupo ainda mostra o subtotal e a situação.
- **CAS-AC-23** Mudar ou apagar o dia de vencimento vale do mês aberto em diante, inclusive para os meses seguintes que já tinham outro dia. Os meses anteriores não mudam, nem no aviso de atraso.
- **CAS-AC-24** Aluguel também abre na visualização simples: pessoa, data de vencimento e valor, com um ícone em quem pagou e a situação de quem não pagou. O botão de ícone mostra os campos editáveis, a marcação de pago e a remoção ou inclusão de pessoas.
- **CAS-AC-25** Nos detalhes do Aluguel, a coluna Mostrar, antes de Dia, diz quem aparece na visualização simples. Quem está desmarcado só aparece nos detalhes, em qualquer mês, até ser marcado de novo. É só visual: nenhum cálculo ou aviso muda. A escolha fica no navegador, e não no banco.
- **CAS-AC-26** O quadro Despesas fixas passa a se chamar Saídas fixas e separa as saídas em "Despesas fixas" (Internet e Claude, pelo nome) e "Despesas variáveis" (o restante), cada grupo com subtotal e na ordem do vencimento. Um grupo vazio não aparece. O total e quem paga continuam somando os dois. Nos outros critérios, "despesas fixas" são as saídas dos dois grupos.
- **CAS-AC-27** À esquerda do subtotal de cada pessoa, em Saídas variáveis, e do valor de cada item de Despesas variáveis, em Saídas fixas, a diferença em reais e uma seta dizem se o gasto aumentou (para cima, vermelha) ou diminuiu (para baixo, verde) em relação ao mês anterior. Os itens são comparados pelo nome. Uma dica, também lida pelo leitor de tela, explica a comparação. Nos detalhes e no celular, a variação do item fica embaixo do valor.

## Requisitos funcionais

- **CAS-FR-01** Cada despesa é dividida sozinha, em partes iguais, e os centavos que sobram vão para os primeiros da lista. É a regra que o caixa e as faturas já usam.
- **CAS-FR-02** Uma despesa digitada direto no mês não guarda quem participa, então é dividida entre todos os que estão na casa naquele mês. Ela continua fora do caixa do Kauan.
- **CAS-FR-03** "Restou", recebido, histórico e sugestões são calculados na leitura e nunca gravados (CON-09).
- **CAS-FR-04** Recebido é a soma das contribuições marcadas como pagas. Não há data de recebimento nem pagamento parcial.
- **CAS-FR-05** O vencimento é um dia do mês, de 1 a 31, no próprio mês da contribuição. Nos meses mais curtos, vale o último dia. Sem dia definido, não há aviso.
- **CAS-FR-06** O aviso de atraso aparece a partir do dia seguinte ao vencimento e por até 30 dias, o mesmo limite das outras contas. Ele depende só de hoje, não do mês aberto no Wizard.
- **CAS-FR-07** A falta é dividida em partes iguais entre quem está na casa no mês, pela regra de CAS-FR-01.
- **CAS-FR-09** A remoção não muda o cartão: cada compra continua com quem foi marcado nela. Também não muda a lista de compras nem as parcelas, que não são de um mês só.
- **CAS-FR-08** As contribuições e o financiamento da casa continuam fora do caixa do Kauan. Nada liga os valores dos dois perfis.

## Requisitos não funcionais

- **CAS-NFR-01** O Wizard continua dentro de NFR-01 ao ler as contribuições usadas no aviso de atraso.
- **CAS-NFR-02** Pago, atrasado, sobra e falta são indicados também por texto, e não só pela cor (NFR-06).

## Casos de borda

- **CAS-EC-01** Uma despesa sem valor conta como zero na divisão.
- **CAS-EC-02** Uma contribuição sem valor ou igual a zero não gera aviso de atraso.
- **CAS-EC-03** Com "Restou" igual a zero, não há sugestão.
- **CAS-EC-04** Com todos os meses no futuro, o histórico não aparece.
- **CAS-EC-05** Sem financiamento informado, o Fechamento não diz que ele está coberto e não sugere destino para a sobra.
- **CAS-EC-06** Uma despesa só de quem saiu continua com ele, para o total não perder valor.
- **CAS-EC-07** A última pessoa do mês não pode ser removida.
- **CAS-EC-08** Uma despesa antiga sem registro de pagamento não mostra situação, porque não se sabe se foi paga.
- **CAS-EC-09** A seta não aparece quando os valores são iguais, quando o mês anterior não existe ou quando um dos dois está zerado, que costuma ser falta de lançamento.

## Exemplo

Os valores são inventados.

| Contribuições | Financiamento | Fixas | Restou antes | Restou depois | Na linha | No caixa: Kauan / Erick / Victor |
|---|---|---|---|---|---|---|
| 1.500,00 | 1.300,00 | 1.000,00 | −800,00 | +200,00 | 333,33 | 333,34 / 333,33 / 333,33 |

## Riscos conhecidos

- **O histórico não é uma foto.** Mudar um recorrente, uma contribuição ou a regra de cálculo reescreve os meses passados. Se ele passar a apoiar decisões, a saída é gravar o resultado na virada do mês, sem botão de fechar.
- **As marcações antigas estão incompletas.** O Kauan não tinha onde marcar a contribuição dele. Até a revisão manual, o recebido de um mês passado aparece menor do que foi.
- **Remover alguém de um mês já pago muda o passado.** A parte do Kauan naquele mês é recalculada, e o saldo dele muda junto.
- **O financiamento difere entre os perfis, de propósito.** Na Casa, ele inclui a amortização, então pode ser maior que o recorrente do Kauan. O painel mostra só o valor total, sem detalhar a amortização.
- **O primeiro da lista fica com os centavos.** Hoje é sempre o Kauan. Um rodízio mensal resolveria, mas não é urgente.

## O que muda nos outros documentos

- **`docs/arquitetura.md`, UC-06:** a fórmula do "Restou", a contribuição do Kauan e a "Diferença conhecida", que deixa de existir. O UC-13 ganha o aviso de atraso, e a seção 3, o dia de vencimento.
- **`CHANGELOG.md`:** o "Restou" da casa muda de significado, inclusive nos meses passados.

## Fora do escopo

- Reserva, limite de gastos variáveis e metas da casa. Dependem de definir os valores, onde o dinheiro fica e de quem ele é.
- Divisão proporcional à renda. O sistema não guarda a renda de Erick e Victor.
- Categorias próprias da casa. O histórico usa três grupos: financiamento, despesas fixas e cartão.
- Data de recebimento e pagamento parcial.
- Acesso dos outros moradores ao sistema (CON-07).
