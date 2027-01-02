import type { Agendamento } from "@/lib/agendamentos";
import type { Conta, Transacao } from "@/lib/contas";
import type { Dados, NomeColecao } from "@/lib/dados";
import type {
  Envelope,
  Fechamento,
  LimiteDeEnvelope,
  TransferenciaDeEnvelope,
  Vinculo,
} from "@/lib/envelopes";
import { TIPOS_DE_ATIVO } from "@/lib/investimentos";
import type { Cambio, Operacao, Preco } from "@/lib/operacoes";
import { PERIODOS, TIPOS_DE_RELATORIO, type Favorito } from "@/lib/relatorios";
import { MORADORES } from "@/lib/perfis";
import {
  centavos,
  centavosPositivos,
  codigo,
  data,
  decimal,
  decimalPositivo,
  diaDoMes,
  id,
  inteiro,
  lista,
  logico,
  mes,
  nulo,
  numero,
  objeto,
  opcional,
  porMes,
  referencia,
  texto,
  um,
  type Validador,
} from "./validar";

/** json: listas e objetos que só fazem sentido junto da linha. */
type Formato = "texto" | "numero" | "centavos" | "logico" | "json";
export type Coluna = { formato: Formato; validar: Validador; extra?: string };

const t = (validar: Validador, extra?: string): Coluna => ({ formato: "texto", validar, extra });
const n = (validar: Validador, extra?: string): Coluna => ({ formato: "numero", validar, extra });
const c = (validar: Validador): Coluna => ({ formato: "centavos", validar });
const l: Coluna = { formato: "logico", validar: logico };
const j = (validar: Validador): Coluna => ({ formato: "json", validar });

const pessoa = um(...MORADORES);
const pessoas = lista(pessoa, 1);
const perfil = um("kauan", "casa");
const chave = t(id, "PRIMARY KEY");
const ajuste = { valor: opcional(nulo(numero)), data: opcional(nulo(data)), contaId: opcional(id) };
/** Sem REFERENCES: a conta também aparece dentro de JSON, então gravar-contas.ts confere todas do mesmo jeito. */
const conta = t(opcional(nulo(id)));
const percentuais = lista(objeto({ nome: texto, meta: numero }));

/** Também completa os bancos de antes da versão 5. */
export const DIAS_DE_AVISO = "NOT NULL DEFAULT 7";

/** Também completa os bancos de antes da versão 15. */
export const POSICAO = "NOT NULL DEFAULT 0";

/**
 * Definição única de cada tabela: cria o banco, lê, grava e valida.
 * A ordem importa: gastos apontam para orcamentos.
 */
export const TABELAS: Record<NomeColecao, Record<string, Coluna>> = {
  lancamentos: {
    id: chave,
    data: t(data),
    tipo: t(um("entrada", "saida", "diario")),
    valor: n(numero),
    descricao: t(texto),
    contaId: conta,
  },
  recorrentes: {
    id: chave,
    perfil: t(perfil),
    descricao: t(texto),
    tipo: t(um("entrada", "saida", "diario")),
    valor: n(numero),
    dia: n(nulo(inteiro)),
    mesSeguinte: l,
    inicio: t(mes),
    fim: t(nulo(mes)),
    pessoas: j(pessoas),
    contas: j(opcional(nulo(lista(objeto({ desde: mes, contaId: id }))))),
    ajustes: j(
      opcional(
        nulo(porMes(objeto({ ...ajuste, pago: opcional(logico), antes: opcional(objeto(ajuste)) }))),
      ),
    ),
  },
  faturas: {
    id: chave,
    nome: t(texto),
    mes: t(mes),
    vencimento: t(data),
    itens: j(
      lista(
        objeto({
          id,
          data: opcional(data),
          descricao: texto,
          identificador: opcional(texto),
          valor: numero,
          pilarId: opcional(id),
          subId: opcional(id),
          pessoas,
          casa: logico,
        }),
      ),
    ),
    pagoPor: j(lista(pessoa)),
    contaId: conta,
    contaAntes: conta,
  },
  planos: {
    id: t(mes, "PRIMARY KEY"),
    renda: n(numero),
    fixas: j(lista(objeto({ id, descricao: texto, valor: numero }))),
    pilares: j(
      lista(objeto({ id, nome: texto, percentual: numero, subs: opcional(lista(objeto({ id, nome: texto }))) })),
    ),
  },
  orcamentos: {
    id: chave,
    nome: t(texto),
    limite: n(numero),
    inicio: t(data),
    semanal: l,
  },
  gastos: {
    id: chave,
    mes: t(mes),
    data: t(nulo(data)),
    descricao: t(texto),
    valor: n(numero),
    pilarId: t(nulo(id)),
    orcamentoId: t(nulo(id), "REFERENCES orcamentos(id)"),
    subId: t(opcional(nulo(id))),
  },
  parcelas: {
    id: chave,
    perfil: t(perfil),
    descricao: t(texto),
    valor: n(numero),
    total: n(inteiro),
    inicio: t(mes),
    pessoas: j(pessoas),
  },
  mesesCasa: {
    id: t(mes, "PRIMARY KEY"),
    cartao: j(lista(objeto({ id, pessoa, valor: nulo(numero), pago: logico }))),
    despesasFixas: j(
      lista(objeto({ nome: texto, vencimento: nulo(data), valor: nulo(numero), pago: opcional(logico) })),
    ),
    contribuicoes: j(lista(objeto({ pessoa, valor: nulo(numero), pago: logico, fora: opcional(logico) }))),
    financiamento: n(nulo(numero)),
  },
  compras: {
    id: chave,
    nome: t(texto),
    grupo: t(texto),
    posicao: n(inteiro, POSICAO),
    quantidade: n(numero, "NOT NULL DEFAULT 1"),
    preco: n(nulo(numero)),
    comprado: l,
  },
  moedas: { id: t(codigo, "PRIMARY KEY"), nome: t(texto), simbolo: t(texto), taxa: n(numero) },
  instituicoes: {
    id: chave,
    nome: t(texto),
    moeda: t(codigo),
    meta: n(numero),
    classes: j(percentuais),
  },
  ativos: {
    id: chave,
    instituicao: t(texto),
    classe: t(texto),
    nome: t(texto),
    moeda: t(codigo),
    quantidade: n(numero),
    preco: n(numero),
    tipo: t(opcional(nulo(um(...TIPOS_DE_ATIVO)))),
    vencimento: t(opcional(nulo(data))),
  },
  milhas: { id: chave, nome: t(texto), pontos: n(numero) },
  config: {
    id: t(um("geral"), "PRIMARY KEY"),
    diasDeAviso: n(inteiro, DIAS_DE_AVISO),
    confirmarDesde: t(data),
    vencimentosDaCasa: j(opcional(nulo(lista(objeto({ pessoa, dia: nulo(diaDoMes), desde: opcional(mes) }))))),
    secoesDeCompras: j(opcional(nulo(lista(texto)))),
    periodo: j(
      objeto({ saldoInicial: numero, inicio: mes, fim: mes, exibir: objeto({ de: mes, ate: mes }) }),
    ),
  },
};

/**
 * Tabelas novas, com dinheiro em centavos inteiros. Ficam fora de Dados, então as telas que carregam o banco inteiro não
 * as leem; o acesso é por período, em periodo.ts.
 */
export type TabelasEmCentavos = {
  contas: Conta;
  transacoes: Transacao;
  agendamentos: Agendamento;
  envelopes: Envelope;
  limitesDeEnvelope: LimiteDeEnvelope;
  transferenciasDeEnvelope: TransferenciaDeEnvelope;
  vinculos: Vinculo;
  fechamentos: Fechamento;
  operacoes: Operacao;
  precos: Preco;
  cambios: Cambio;
  /** Os relatórios favoritos. */
  relatorios: Favorito;
};
const DESTINO = `REFERENCES contas(id)
  CHECK ((tipo = 'transferencia') = (contaDestinoId IS NOT NULL) AND contaDestinoId IS NOT contaId)`;
const DO_ENVELOPE = "NOT NULL REFERENCES envelopes(id) ON DELETE CASCADE";
export const TABELAS_EM_CENTAVOS: Record<keyof TabelasEmCentavos, Record<string, Coluna>> = {
  contas: {
    id: chave,
    nome: t(texto),
    tipo: t(um("banco", "cartao", "emprestimo", "investimento")),
    moeda: t(um("BRL")),
    somar: l,
    saldoInicialCentavos: c(centavos),
  },
  transacoes: {
    id: chave,
    contaId: t(id, "NOT NULL REFERENCES contas(id)"),
    contaDestinoId: t(nulo(id), DESTINO),
    data: t(data),
    tipo: t(um("entrada", "saida", "transferencia")),
    valorCentavos: c(centavosPositivos),
    descricao: t(texto),
    pilarId: t(nulo(id)),
  },
  agendamentos: {
    id: chave,
    descricao: t(texto),
    tipo: t(um("entrada", "saida", "transferencia")),
    contaId: t(id, "NOT NULL REFERENCES contas(id)"),
    contaDestinoId: t(nulo(id), DESTINO),
    valorCentavos: c(nulo(centavosPositivos)),
    inicio: t(data),
    fim: t(nulo(data)),
    unidade: t(um("unico", "dia", "semana", "mes", "ano")),
    intervalo: n(inteiro),
  },
  envelopes: {
    id: chave,
    nome: t(texto),
    tipo: t(um("despesa", "receita")),
    grupo: t(texto),
    recorrencia: t(um("semanal", "mensal", "anual", "unico")),
    inicio: t(data),
    fim: t(nulo(data)),
    rollover: l,
    modoZero: t(um("aviso", "sem-limite")),
    prioridade: t(um("alta", "normal", "baixa")),
    categorias: j(lista(id)),
    contas: j(lista(id)),
    tags: j(lista(texto)),
    nomes: j(lista(texto)),
  },
  limitesDeEnvelope: {
    id: t(referencia, "PRIMARY KEY"),
    envelopeId: t(id, DO_ENVELOPE),
    vigenteDesde: t(data),
    valorCentavos: c(centavos),
  },
  transferenciasDeEnvelope: {
    id: chave,
    deId: t(id, DO_ENVELOPE),
    paraId: t(id, `${DO_ENVELOPE} CHECK (paraId <> deId)`),
    data: t(data),
    valorCentavos: c(centavosPositivos),
  },
  vinculos: {
    id: t(referencia, "PRIMARY KEY"),
    tags: j(lista(texto)),
    envelopeId: t(nulo(id), "REFERENCES envelopes(id) ON DELETE SET NULL"),
  },
  fechamentos: {
    id: t(referencia, "PRIMARY KEY"),
    envelopeId: t(id, DO_ENVELOPE),
    inicio: t(data),
    fim: t(data),
    limiteCentavos: c(centavos),
    recebidoCentavos: c(centavos),
    transferidoCentavos: c(centavos),
    usadoCentavos: c(centavos),
    restouCentavos: c(centavos),
  },
  operacoes: {
    id: chave,
    // Sem CASCADE: um ativo com operações não pode ser excluído.
    ativoId: t(id, "NOT NULL REFERENCES ativos(id)"),
    tipo: t(um("compra", "venda")),
    data: t(data),
    quantidade: c(decimalPositivo),
    preco: c(decimalPositivo),
    contaId: t(nulo(id), "REFERENCES contas(id) CHECK ((contaId IS NULL) = (valorCentavos IS NULL))"),
    valorCentavos: c(nulo(centavosPositivos)),
    jaContada: l,
  },
  precos: {
    id: t(referencia, "PRIMARY KEY"),
    ativoId: t(id, "NOT NULL REFERENCES ativos(id) ON DELETE CASCADE"),
    data: t(data),
    preco: c(decimal),
  },
  cambios: {
    id: t(referencia, "PRIMARY KEY"),
    moeda: t(codigo, "NOT NULL REFERENCES moedas(id) ON DELETE CASCADE"),
    data: t(data),
    taxa: c(decimalPositivo),
  },
  relatorios: {
    id: chave,
    nome: t(texto),
    tipo: t(um(...TIPOS_DE_RELATORIO)),
    periodo: t(um(...PERIODOS)),
    de: t(nulo(data)),
    ate: t(nulo(data)),
    contas: j(lista(id)),
    categorias: j(lista(id)),
    tags: j(lista(texto)),
    nomes: j(lista(texto)),
  },
};

export type Tabelas = { [C in NomeColecao]: Dados[C][number] } & TabelasEmCentavos;
export type NomeTabela = keyof Tabelas;
export const COLUNAS: Record<NomeTabela, Record<string, Coluna>> = { ...TABELAS, ...TABELAS_EM_CENTAVOS };

/** Confere um registro que veio de fora. Lança erro se algum campo for inválido. */
export const conferir = <T extends NomeTabela>(tabela: T, item: unknown) =>
  objeto(Object.fromEntries(Object.entries(COLUNAS[tabela]).map(([nome, c]) => [nome, c.validar])))(
    item,
    tabela,
  ) as Tabelas[T];

/**
 * Os períodos gravados deixam de valer quando algo de que dependem muda, por qualquer caminho. Como
 * os filtros de um orçamento afetam os outros, todos são refeitos na leitura seguinte.
 */
const gatilhosDe = (tabela: string) =>
  ["INSERT", "UPDATE", "DELETE"].map(
    (acao) =>
      `CREATE TRIGGER reabrir_${tabela}_${acao} AFTER ${acao} ON ${tabela} BEGIN DELETE FROM fechamentos; END`,
  );
export const GATILHOS = [
  "lancamentos",
  "recorrentes",
  "faturas",
  "gastos",
  "transacoes",
  "envelopes",
  "limitesDeEnvelope",
  "transferenciasDeEnvelope",
  "vinculos",
].flatMap(gatilhosDe);
/** Os da versão 5, separados porque um banco da versão 4 já tem os outros. */
export const GATILHOS_DOS_AGENDAMENTOS = gatilhosDe("agendamentos");

/** Os da versão 6: uma compra pode contar em uma meta. */
export const GATILHOS_DAS_OPERACOES = gatilhosDe("operacoes");

/** Os da versão 14: quem sai da casa em um mês muda a parte do Kauan, que conta nos orçamentos. */
export const GATILHOS_DA_CASA = gatilhosDe("mesesCasa");

/** Para as consultas por período não percorrerem a tabela inteira. */
export const INDICES = [
  "CREATE INDEX lancamentos_data ON lancamentos (data)",
  "CREATE INDEX faturas_mes ON faturas (mes)",
  "CREATE INDEX faturas_vencimento ON faturas (vencimento)",
  "CREATE INDEX gastos_mes ON gastos (mes)",
  "CREATE INDEX gastos_orcamento ON gastos (orcamentoId)",
  "CREATE INDEX transacoes_data ON transacoes (data)",
];

export const COLECOES = Object.keys(TABELAS) as NomeColecao[];
