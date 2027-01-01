export type Situacao = "aprovado" | "revisao" | "rejeitado" | "interrompido";

export type TransacaoLida = {
  pagina: number;
  data: string;
  descricao_original: string;
  descricao: string;
  valor_centavos: number;
  saldo_centavos: number | null;
  parcela_atual: number | null;
  parcela_total: number | null;
  estabelecimento: string | null;
  /** Chave do nome, igual a GrupoDeNomes.chave. */
  chave: string | null;
  tipo: TipoLancamento;
  tipo_documento: "fatura" | "extrato" | "csv";
  emissor: string;
  /** Nome da fatura digitado na importação do CSV. */
  fatura: string | null;
};

/** Identifica um PDF nos ids do que foi enviado; em um CSV, é o id do lote. */
export const origemDoPdf = (hash: string) => hash.slice(0, 16);

export type OrigemConsolidada = { id: string; arquivo: string; transacoes: TransacaoLida[] };

/** A categoria de um nome é um texto só: "pilar" ou "pilar/subgaveta", em ids. */
export const juntarCategoria = (pilarId: string | null, subId?: string | null) =>
  pilarId && subId ? `${pilarId}/${subId}` : pilarId;

export function separarCategoria(categoria: string | null): { pilarId: string | null; subId: string | null } {
  const [pilarId = null, subId = null] = categoria?.split("/") ?? [];
  return { pilarId, subId };
}

/** Um destino dos lançamentos: uma fatura da Casa, ou as entradas e saídas de um arquivo. */
export type GrupoDeEnvio = {
  id: string;
  destino: "faturas" | "planejamento";
  arquivo: string;
  nome: string;
  lancamentos: number;
  entradas_centavos: number;
  saidas_centavos: number;
  /** Primeira e última data. */
  de: string;
  ate: string;
  /** Não aparecem no Planejamento, que só mostra os meses do período dele. */
  fora_do_periodo: number;
  /** O que será gravado, na ordem do arquivo. Vazio nas entradas e saídas. */
  itens: ItemDeEnvio[];
};

export type ItemDeEnvio = {
  data: string;
  descricao: string;
  identificador: string;
  valor_centavos: number;
  /** Categoria do nome, escolhida na tela Nomes, como em juntarCategoria. */
  categoria: string | null;
};

export type PlanoDeEnvio = {
  grupos: GrupoDeEnvio[];
  ja_enviados: number;
  /** Estornos e pagamentos de fatura: a tela Faturas só aceita gastos. */
  creditos: number;
};

/** O que o usuário informa ao enviar; os campos da fatura faltam nas entradas e saídas. */
export type EscolhaDeEnvio = {
  id: string;
  /** De onde saiu ou onde entrou; na fatura, a parte do Kauan. Só pode faltar quando há uma única conta. */
  contaId?: string;
  fatura?: {
    nome: string;
    mes: string;
    vencimento: string;
    pessoas: string[];
    casa: boolean;
    /** Categoria de cada item, na ordem de GrupoDeEnvio.itens. */
    categorias: (string | null)[];
  };
};

/** O que muda no banco ao aplicar os nomes e as categorias da tela Nomes. */
export type AtualizacaoDaBase = {
  itens: number;
  nomes: { de: string; para: string; vezes: number }[];
  categorias: { nome: string; pilarId: string; subId?: string; vezes: number }[];
};

/** Registro gravado pelo extrator para cada PDF (Resultado, em extrator/extrator/modelos.py). */
export type DocumentoLido = {
  hash: string;
  documento: string;
  situacao: Situacao;
  emissor: string;
  tipo_documento: "fatura" | "extrato" | null;
  paginas: number;
  metodo: "parser" | "llm" | null;
  modelo: string | null;
  motivos: { pagina: number | null; texto: string }[];
  avisos: string[];
  transacoes: TransacaoLida[];
};

/** Importação de CSV, sem as transações (Lote, em extrator/extrator/modelos.py). */
export type LoteCsv = {
  id: string;
  arquivo: string;
  importado_em: string;
  perfil: string | null;
  nome: string;
  modo_tipo: ModoTipo;
  tipo: TipoLancamento | null;
  contagens: Contagens;
};

export type EstadoExtrator = {
  /** O que está sendo lido agora; nulo quando o extrator está parado. */
  andamento: { documento: string | null; etapa: string } | null;
  erro: string | null;
  documentos: DocumentoLido[];
  lotes: LoteCsv[];
  /** Modelo de config.json e se o Ollama deste computador consegue usá-lo. */
  modelo: { nome: string; pronto: boolean };
};

export type TipoLancamento = "fatura" | "entrada" | "saida";
export type ModoTipo = "fixo" | "coluna" | "sinal" | "manual";
export type Papel =
  | "data"
  | "descricao"
  | "valor"
  | "tipo"
  | "saldo"
  | "categoria"
  | "observacoes"
  | "parcela"
  | "ignorar";
export type Contagens = {
  importadas: number;
  ignoradas: number;
  duplicadas: number;
  com_erro: number;
};

/** Escolhas do usuário; nulo deixa o extrator detectar (Opcoes, em importacao.py). */
export type OpcoesCsv = {
  codificacao: string | null;
  separador: string | null;
  cabecalho: number | null;
  papeis: Papel[] | null;
  formato_data: "dma" | "mda" | "amd" | null;
  decimal: "," | "." | null;
  modo_tipo: ModoTipo;
  tipo: TipoLancamento | null;
  equivalencias: Record<string, TipoLancamento | null>;
  negativo_e_entrada: boolean;
  nome: string;
  fatura: string;
  tipos: Record<number, TipoLancamento>;
  decisoes: Record<number, "importar" | "ignorar">;
};

export type LinhaPrevia = {
  numero: number;
  situacao: "ok" | "erro" | "duplicada" | "ignorada";
  /** Descrição do lançamento já gravado que é igual a este. */
  igual_a: string | null;
  estabelecimento: string | null;
  problemas: Partial<Record<"data" | "valor" | "tipo" | "descricao" | "linha", string>>;
  data: string | null;
  descricao: string;
  valor_centavos: number | null;
  tipo: TipoLancamento | null;
  parcela: string | null;
  original: string;
};

export type PreviaCsv = {
  opcoes: OpcoesCsv;
  perfil: string | null;
  perfis: string[];
  detectado: Pick<OpcoesCsv, "codificacao" | "separador" | "cabecalho" | "formato_data" | "decimal">;
  colunas: { nome: string; conteudo: string; exemplos: string[] }[];
  equivalencias: OpcoesCsv["equivalencias"];
  faltam: string[];
  avisos: string[];
  contagens: Contagens;
  entradas_centavos: number;
  saidas_centavos: number;
  linhas: LinhaPrevia[];
  ja_importado: { nome: string; em: string } | null;
};

export type PedidoCsv = {
  acao: "prever" | "importar" | "invalidas";
  opcoes: OpcoesCsv | null;
  /** Nulo procura pelo formato do arquivo; vazio não usa nenhum. */
  perfil: string | null;
  salvar_perfil?: string;
  esperadas?: number;
};

export type MudancaDeNomes = {
  tipo: "nomear" | "separar" | "recusar" | "refazer" | "categorizar";
  chaves?: string[];
  descricoes?: string[];
  nome?: string;
  /** Como em juntarCategoria; nulo tira a categoria. */
  categoria?: string | null;
};

/** Resposta de "resolver" (nomes.py), por descrição original. */
export type NomesResolvidos = Record<string, { nome: string | null; categoria: string | null }>;

export type PedidoNomes = { acao: "mudar"; mudanca: MudancaDeNomes; aplicar: boolean };

export type GrupoDeNomes = {
  chave: string;
  nome: string;
  /** Como em juntarCategoria. */
  categoria: string | null;
  /** Resultado da limpeza de cada descrição do grupo. */
  chaves: string[];
  /** Descrições separadas ou renomeadas uma a uma. */
  avulsas: string[];
  descricoes: { texto: string; vezes: number }[];
  lancamentos: number;
  total_centavos: number;
};

export type SugestaoDeNome = {
  chave: string;
  nome: string;
  camada: "texto" | "vetores" | "modelo";
  confianca: number;
  vezes: number;
};

export type Repeticao = { data: string; valor_centavos: number; nome: string; origens: string[] };

/** Resposta de "listar" (nomes.py). */
export type ListaDeNomes = {
  grupos: GrupoDeNomes[];
  sugestoes: SugestaoDeNome[];
  avisos: string[];
  camadas: { dicionario: number; limpeza: number };
  /** Lançamentos gravados antes da última mudança nas regras. */
  desatualizados: number;
  repeticoes: Repeticao[];
  repeticoes_total: number;
};

export type PreviaDeNomes = {
  lancamentos: number;
  repeticoes_antes: number;
  repeticoes_depois: number;
  novas: Repeticao[];
};

export const NOME_TIPO_CSV: Record<TipoLancamento, string> = {
  fatura: "Fatura",
  entrada: "Entrada",
  saida: "Saída",
};

export const NOME_SITUACAO: Record<Situacao, string> = {
  aprovado: "Aprovado",
  revisao: "Em revisão",
  rejeitado: "Rejeitado",
  interrompido: "Interrompido",
};

export const TAMANHO_MAXIMO = 25 * 1024 * 1024;
export const TAMANHO_MAXIMO_CSV = 5 * 1024 * 1024;

export const contarLancamentos = (n: number) => `${n} ${n === 1 ? "lançamento" : "lançamentos"}`;
