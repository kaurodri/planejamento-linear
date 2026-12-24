"""Esquemas únicos: o da transação, o do documento e o que o modelo local precisa seguir."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Direcao = Literal["debito", "credito"]
Metodo = Literal["parser", "llm"]


class Transacao(BaseModel):
    model_config = ConfigDict(extra="forbid")

    documento: str = Field(min_length=1)
    pagina: int = Field(ge=1)
    emissor: str
    tipo_documento: Literal["fatura", "extrato"]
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


class Motivo(BaseModel):
    """Por que o documento não passou. O texto nunca traz descrição nem valor de transação."""

    pagina: int | None = None
    texto: str


class Resultado(BaseModel):
    """Registro de execução de um PDF."""

    hash: str
    documento: str
    situacao: Literal["aprovado", "revisao", "rejeitado"]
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
