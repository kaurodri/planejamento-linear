import type { Config } from "@/lib/dados";
import { EXIGE_VENCIMENTO, PODE_VENCER, type Ativo } from "@/lib/investimentos";
import {
  deEscala,
  efeitoNaQuantidade,
  paraEscala,
  quantidadeSemRegistro,
  vendeuSemTer,
  type Operacao,
} from "@/lib/operacoes";
import { emTransacao, excluirItem, excluirRegistro, lerTabela, salvarItem, salvarRegistro } from "./banco";

/* Todas devolvem o que impede de gravar, ou nulo se gravaram. */

const SEM_ATIVO = "Este ativo não existe mais.";
const lerAtivo = (id: string) => lerTabela("ativos", "WHERE id = ?", id).at(0);
const operacoesDe = (ativoId: string) => lerTabela("operacoes", "WHERE ativoId = ?", ativoId);

const erroDaData = (data: string, hoje: string) =>
  data > hoje ? "A data não pode ser futura." : data < "2000-01-01" ? "Use uma data a partir de 2000." : null;

function erroDoTipo({ tipo, vencimento }: Pick<Ativo, "tipo" | "vencimento">) {
  if (vencimento && !(tipo && PODE_VENCER.includes(tipo))) return "Só opção e título têm vencimento.";
  return tipo && EXIGE_VENCIMENTO.includes(tipo) && !vencimento ? "Informe o vencimento da opção." : null;
}

/** Grava o ativo inteiro, como a tela do Kauan faz. Um preço diferente entra no histórico com a data de hoje. */
export function gravarAtivo(ativo: Ativo, hoje: string) {
  return emTransacao(() => {
    const erro = erroDoTipo(ativo);
    if (erro) return erro;
    const anterior = lerAtivo(ativo.id);
    salvarItem("ativos", ativo);
    if (anterior ? anterior.preco !== ativo.preco : ativo.preco > 0)
      registrarPreco(ativo.id, hoje, paraEscala(ativo.preco));
    return null;
  });
}

const registrarPreco = (ativoId: string, data: string, preco: number) =>
  salvarRegistro("precos", { id: `${ativoId}:${data}`, ativoId, data, preco });

export function criarAtivo(
  { nome, ...dados }: Pick<Ativo, "id" | "nome" | "instituicao" | "classe" | "tipo" | "vencimento">,
  compra: Operacao,
  hoje: string,
) {
  // Tudo é conferido antes da primeira gravação, porque devolver um erro não desfaz a transação.
  return emTransacao(() => {
    if (!nome.trim()) return "Dê um nome para o ativo.";
    const instituicao = lerTabela("instituicoes").find((i) => i.nome === dados.instituicao);
    if (!instituicao?.classes.some((c) => c.nome === dados.classe)) return "Escolha uma instituição e uma classe.";
    if (lerAtivo(dados.id)) return "Este ativo já existe.";
    if (compra.tipo !== "compra") return "Um ativo novo começa por uma compra.";
    const erro = erroDoTipo(dados) ?? erroDaData(compra.data, hoje) ?? erroDaConta(compra);
    if (erro) return erro;
    salvarItem("ativos", {
      ...dados,
      nome: nome.trim(),
      quantidade: deEscala(compra.quantidade),
      preco: deEscala(compra.preco),
    });
    registrarPreco(dados.id, compra.data, compra.preco);
    salvarRegistro("operacoes", { ...compra, ativoId: dados.id, jaContada: false });
    return null;
  });
}

export function classificarAtivo(id: string, tipo: Ativo["tipo"], vencimento: Ativo["vencimento"], hoje: string) {
  return emTransacao(() => {
    const ativo = lerAtivo(id);
    return ativo ? gravarAtivo({ ...ativo, tipo, vencimento }, hoje) : SEM_ATIVO;
  });
}

export function excluirAtivo(id: string) {
  return emTransacao(() => {
    if (operacoesDe(id).length > 0)
      return "Este ativo tem compras ou vendas registradas. Exclua-as antes, no Wizard.";
    excluirItem("ativos", id);
    return null;
  });
}

function erroDaConta({ contaId, valorCentavos }: Operacao) {
  if (contaId === null) return valorCentavos === null ? null : "Escolha a conta do valor.";
  if (lerTabela("contas", "WHERE id = ?", contaId).length === 0) return "Esta conta não existe mais.";
  return valorCentavos === null ? "Informe o valor que passou pela conta." : null;
}

/** O que há de errado com a quantidade do ativo, se ele ficar com estas operações. */
function erroDaQuantidade(antes: { quantidade: number; operacoes: Operacao[] }, quantidade: number, operacoes: Operacao[]) {
  if (quantidadeSemRegistro(antes.quantidade, antes.operacoes) < 0)
    return "A quantidade deste ativo foi reduzida à mão para menos do que as compras registradas. Corrija a quantidade em Investimentos, no perfil Kauan.";
  if (quantidadeSemRegistro(quantidade, operacoes) < 0)
    return "A quantidade atual é menor que esta compra, então ela não pode já estar contada.";
  return vendeuSemTer(quantidade, operacoes) ? "Operação recusada: não havia unidades suficientes na data de uma das vendas." : null;
}

/** A quantidade do ativo muda junto. O preço atual não: ele só muda quando é informado. */
export function gravarOperacao(o: Operacao, { editar, hoje }: { editar: boolean; hoje: string }) {
  return emTransacao(() => {
    const ativo = lerAtivo(o.ativoId);
    if (!ativo) return SEM_ATIVO;
    const operacoes = operacoesDe(o.ativoId);
    const anterior = operacoes.find((x) => x.id === o.id);
    if (editar && !anterior) return "Esta operação não existe mais.";
    const quantidade = paraEscala(ativo.quantidade);
    const nova = quantidade - (anterior ? efeitoNaQuantidade(anterior) : 0) + efeitoNaQuantidade(o);
    const erro =
      erroDaData(o.data, hoje) ??
      erroDaConta(o) ??
      erroDaQuantidade({ quantidade, operacoes }, nova, [...operacoes.filter((x) => x !== anterior), o]);
    if (erro) return erro;
    salvarRegistro("operacoes", o);
    salvarItem("ativos", { ...ativo, quantidade: deEscala(nova) });
    return null;
  });
}

export function excluirOperacao(id: string) {
  return emTransacao(() => {
    const o = lerTabela("operacoes", "WHERE id = ?", id).at(0);
    if (!o) return "Esta operação não existe mais.";
    const ativo = lerAtivo(o.ativoId)!;
    const operacoes = operacoesDe(o.ativoId);
    const quantidade = paraEscala(ativo.quantidade);
    const nova = quantidade - efeitoNaQuantidade(o);
    const erro = erroDaQuantidade({ quantidade, operacoes }, nova, operacoes.filter((x) => x.id !== id));
    if (erro) return erro;
    excluirRegistro("operacoes", id);
    salvarItem("ativos", { ...ativo, quantidade: deEscala(nova) });
    return null;
  });
}

/** Em uma data passada, corrige o histórico. O preço atual é sempre o de data mais recente. */
export function gravarPreco(ativoId: string, data: string, preco: number, hoje: string) {
  return emTransacao(() => {
    const ativo = lerAtivo(ativoId);
    if (!ativo) return SEM_ATIVO;
    const erro = erroDaData(data, hoje);
    if (erro) return erro;
    registrarPreco(ativoId, data, preco);
    const [ultimo] = lerTabela("precos", "WHERE ativoId = ? AND data = (SELECT max(data) FROM precos WHERE ativoId = ?)", ativoId, ativoId);
    salvarItem("ativos", { ...ativo, preco: deEscala(ultimo.preco) });
    return null;
  });
}

/** O dólar atual, usado em todas as telas, é sempre o de data mais recente. */
function atualizarCambio() {
  const [ultimo] = lerTabela("cambios", "WHERE id = (SELECT max(id) FROM cambios)");
  salvarItem("config", { ...lerTabela("config")[0], cambio: deEscala(ultimo.taxa) });
}

/** Em uma data passada, corrige o histórico. */
export function gravarCambio(data: string, taxa: number, hoje: string) {
  return emTransacao(() => {
    const erro = erroDaData(data, hoje);
    if (erro) return erro;
    salvarRegistro("cambios", { id: data, taxa });
    atualizarCambio();
    return null;
  });
}

export function excluirCambio(data: string) {
  return emTransacao(() => {
    const cambios = lerTabela("cambios");
    if (!cambios.some((c) => c.id === data)) return "Este dólar não existe mais.";
    if (cambios.length === 1) return "Este é o único dólar informado. Corrija o valor em vez de excluir.";
    excluirRegistro("cambios", data);
    atualizarCambio();
    return null;
  });
}

/** Grava as configurações, como a tela do Kauan faz. Um dólar diferente entra no histórico com a data de hoje. */
export function gravarConfig(config: Config, hoje: string) {
  emTransacao(() => {
    const [anterior] = lerTabela("config");
    salvarItem("config", config);
    if (anterior.cambio !== config.cambio) salvarRegistro("cambios", { id: hoje, taxa: paraEscala(config.cambio) });
  });
}
