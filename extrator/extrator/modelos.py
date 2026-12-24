"""Esquemas únicos: o da transação, o do documento e o que o modelo local precisa seguir."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Direcao = Literal["debito", "credito"]
Metodo = Literal["parser", "llm", "importação CSV"]
Tipo = Literal["fatura", "entrada", "saida"]


class Transacao(BaseModel):
    model_config = ConfigDict(extra="forbid")

    documento: str = Field(min_length=1)
    # Só nos PDFs.
    pagina: int | None = Field(default=None, ge=1)
    emissor: str
    tipo_documento: Literal["fatura", "extrato", "csv"]
    data: date
    descricao_original: str = Field(min_length=1)
    descricao: str = Field(min_length=1)
    # Saída é negativa, tanto no extrato quanto na fatura.
    valor_centavos: int
    direcao: Direcao
    saldo_centavos: int | None = None
    parcela_atual: int | None = None
    parcela_total: int | None = None
    metodo: Metodo
    tipo: Tipo | None = None
    # Nome do estabelecimento e chave de comparação (normalizador.py).
    estabelecimento: str | None = None
    chave: str | None = None
    # Só nas importações de CSV.
    grupo: str | None = None
    fatura: str | None = None
    categoria: str | None = None
    observacoes: str | None = None
    lote: str | None = None
    linha: int | None = None
    linha_original: str | None = None

    @model_validator(mode="after")
    def _deduzir_tipo(self):
        """Nos PDFs, o tipo vem do documento; crédito de fatura (estorno, pagamento) é entrada."""
        if self.tipo is None:
            entrada = self.valor_centavos > 0
            self.tipo = "entrada" if entrada else "fatura" if self.tipo_documento == "fatura" else "saida"
        return self


class Contagens(BaseModel):
    importadas: int = 0
    ignoradas: int = 0
    duplicadas: int = 0
    com_erro: int = 0


class Lote(BaseModel):
    """Uma importação de CSV. Desfazer é apagar o lote."""

    id: str
    arquivo: str
    hash: str
    importado_em: str
    perfil: str | None
    nome: str
    modo_tipo: str
    tipo: Tipo | None
    contagens: Contagens
    transacoes: list[Transacao]


class Motivo(BaseModel):
    """Por que o documento não passou. O texto nunca traz descrição nem valor de transação."""

    pagina: int | None = None
    texto: str


class Resultado(BaseModel):
    """Registro de execução de um PDF."""

    hash: str
    documento: str
    situacao: Literal["aprovado", "revisao", "rejeitado", "interrompido"]
    emissor: str = "Desconhecido"
    tipo_documento: Literal["fatura", "extrato"] | None = None
    paginas: int = 0
    metodo: Metodo | None = None
    estrategia: str | None = None
    versao: str
    modelo: str | None = None
    processado_em: str
    inicio: date | None = None
    fim: date | None = None
    diferenca_centavos: int | None = None
    motivos: list[Motivo] = []
    avisos: list[str] = []
    transacoes: list[Transacao] = []


class LinhaLLM(BaseModel):
    """Só texto copiado do documento; a conversão para número fica no código."""

    data: str
    descricao: str
    valor: str
    indicador: Literal["debito", "credito", "nenhum"]


class RespostaLLM(BaseModel):
    transacoes: list[LinhaLLM]
