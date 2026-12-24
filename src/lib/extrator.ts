export type Situacao = "aprovado" | "revisao" | "rejeitado";

export type TransacaoLida = {
  pagina: number;
  data: string;
  descricao_original: string;
  descricao: string;
  valor_centavos: number;
  saldo_centavos: number | null;
  parcela_atual: number | null;
  parcela_total: number | null;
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

export type EstadoExtrator = {
  /** O que está sendo lido agora; nulo quando o extrator está parado. */
  andamento: { documento: string | null; etapa: string } | null;
  erro: string | null;
  documentos: DocumentoLido[];
  /** Modelo de config.json e se o Ollama deste computador consegue usá-lo. */
  modelo: { nome: string; pronto: boolean };
};

export const NOME_SITUACAO: Record<Situacao, string> = {
  aprovado: "Aprovado",
  revisao: "Em revisão",
  rejeitado: "Rejeitado",
};

export const TAMANHO_MAXIMO = 25 * 1024 * 1024;
