import { EXIGE_VENCIMENTO, PODE_VENCER, REAL, type Ativo, type Instituicao, type Moeda } from "@/lib/investimentos";
import {
  deEscala,
  efeitoNaQuantidade,
  paraEscala,
  quantidadeSemRegistro,
  vendeuSemTer,
  type Cambio,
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
    const anterior = lerAtivo(ativo.id);
    const erro = erroDoTipo(ativo) ?? erroDaMoeda(ativo.moeda);
    if (erro) return erro;
    if (anterior && anterior.moeda !== ativo.moeda && operacoesDe(ativo.id).length > 0)
      return "Este ativo tem compras ou vendas registradas na moeda atual. Exclua-as antes de trocar a moeda.";
    salvarItem("ativos", ativo);
    if (anterior ? anterior.preco !== ativo.preco : ativo.preco > 0)
      registrarPreco(ativo.id, hoje, paraEscala(ativo.preco));
    return null;
  });
}

const registrarPreco = (ativoId: string, data: string, preco: number) =>
  salvarRegistro("precos", { id: `${ativoId}:${data}`, ativoId, data, preco });

export function criarAtivo(
  { nome, ...dados }: Pick<Ativo, "id" | "nome" | "instituicao" | "classe" | "moeda" | "tipo" | "vencimento">,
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
    const erro = erroDoTipo(dados) ?? erroDaMoeda(dados.moeda) ?? erroDaData(compra.data, hoje) ?? erroDaConta(compra);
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

export function classificarAtivo(id: string, dados: Pick<Ativo, "tipo" | "vencimento" | "moeda">, hoje: string) {
  return emTransacao(() => {
    const ativo = lerAtivo(id);
    return ativo ? gravarAtivo({ ...ativo, ...dados }, hoje) : SEM_ATIVO;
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

/** Os ativos à vista na instituição; um de classe que não existe mais não aparece em nenhuma tela. */
const ativosDe = ({ nome, classes }: Instituicao) =>
  lerTabela("ativos", "WHERE instituicao = ?", nome).filter((a) => classes.some((c) => c.nome === a.classe));

const repetido = (nomes: string[]) => new Set(nomes.map((n) => n.toLowerCase())).size < nomes.length;

export type EdicaoDaInstituicao = Pick<Instituicao, "id" | "nome" | "moeda"> & {
  /** de: o nome atual da classe, ou nulo se ela é nova. */
  classes: { de: string | null; nome: string }[];
};

/** Os ativos guardam os nomes da instituição e da classe, então mudam junto. As metas são do planejamento do Kauan. */
export function gravarInstituicao(dados: EdicaoDaInstituicao, editar: boolean) {
  return emTransacao(() => {
    const nome = dados.nome.trim();
    const classes = dados.classes.map((c) => ({ de: c.de, nome: c.nome.trim() }));
    const instituicoes = lerTabela("instituicoes");
    const anterior = instituicoes.find((i) => i.id === dados.id);
    if (editar && !anterior) return "Esta corretora não existe mais.";
    if (!editar && anterior) return "Esta corretora já existe.";
    if (!nome) return "Dê um nome para a corretora.";
    if (repetido([nome, ...instituicoes.filter((i) => i !== anterior).map((i) => i.nome)]))
      return "Já existe uma corretora com este nome.";
    const erro = erroDaMoeda(dados.moeda);
    if (erro) return erro;
    if (classes.length === 0) return "Adicione pelo menos uma classe.";
    if (classes.some((c) => !c.nome)) return "Dê um nome para cada classe.";
    if (repetido(classes.map((c) => c.nome))) return "Duas classes têm o mesmo nome.";
    const mantidas = classes.flatMap((c) => (c.de === null ? [] : [c.de]));
    if (new Set(mantidas).size < mantidas.length || mantidas.some((de) => !anterior?.classes.some((c) => c.nome === de)))
      return "As classes mudaram em outra tela. Abra a corretora de novo.";

    const ativos = anterior ? ativosDe(anterior) : [];
    const presa = ativos.find((a) => !mantidas.includes(a.classe));
    if (presa) return `A classe ${presa.classe} tem ativos e não pode ser excluída.`;

    salvarItem("instituicoes", {
      id: dados.id,
      nome,
      moeda: dados.moeda,
      meta: anterior?.meta ?? 0,
      classes: classes.map((c) => ({
        nome: c.nome,
        meta: anterior?.classes.find((x) => x.nome === c.de)?.meta ?? (classes.length === 1 ? 100 : 0),
      })),
    });
    for (const a of ativos)
      salvarItem("ativos", { ...a, instituicao: nome, classe: classes.find((c) => c.de === a.classe)!.nome });
    return null;
  });
}

/** comAtivos: a pessoa confirmou que os ativos saem junto. Compras e vendas mexem nas contas, então impedem. */
export function excluirInstituicao(id: string, comAtivos: boolean) {
  return emTransacao(() => {
    const instituicao = lerTabela("instituicoes", "WHERE id = ?", id).at(0);
    if (!instituicao) return "Esta corretora não existe mais.";
    const ativos = ativosDe(instituicao);
    if (ativos.length > 0 && !comAtivos) return "Esta corretora tem ativos. Confirme que eles também serão excluídos.";
    const presos = ativos.filter((a) => operacoesDe(a.id).length > 0).map((a) => a.nome);
    if (presos.length > 0) return `Exclua antes as compras e vendas de: ${presos.join(", ")}.`;
    for (const a of ativos) excluirItem("ativos", a.id);
    excluirItem("instituicoes", id);
    return null;
  });
}

const SEM_MOEDA = "Esta moeda não existe mais.";
const lerMoeda = (id: string) => lerTabela("moedas", "WHERE id = ?", id).at(0);
const erroDaMoeda = (id: string) => (id === REAL.id || lerMoeda(id) ? null : SEM_MOEDA);
const registrarCambio = (moeda: string, data: string, taxa: number) =>
  salvarRegistro("cambios", { id: `${moeda}:${data}`, moeda, data, taxa });

/** Uma moeda nova vem com a primeira cotação; sem cotação, muda o nome e o símbolo de uma que já existe. */
export function gravarMoeda(
  { id, ...dados }: Pick<Moeda, "id" | "nome" | "simbolo">,
  cotacao: Pick<Cambio, "data" | "taxa"> | null,
  hoje: string,
) {
  return emTransacao(() => {
    const [nome, simbolo] = [dados.nome.trim(), dados.simbolo.trim()];
    const anterior = lerMoeda(id);
    if (!nome) return "Dê um nome para a moeda.";
    if (!simbolo) return "Informe o símbolo da moeda, como US$.";
    if (!cotacao) {
      if (!anterior) return SEM_MOEDA;
      salvarItem("moedas", { ...anterior, nome, simbolo });
      return null;
    }
    if (anterior || id === REAL.id) return "Esta moeda já existe.";
    const erro = erroDaData(cotacao.data, hoje);
    if (erro) return erro;
    salvarItem("moedas", { id, nome, simbolo, taxa: deEscala(cotacao.taxa) });
    registrarCambio(id, cotacao.data, cotacao.taxa);
    return null;
  });
}

/** As cotações saem junto. */
export function excluirMoeda(id: string) {
  return emTransacao(() => {
    if (!lerMoeda(id)) return SEM_MOEDA;
    const usam = [...lerTabela("instituicoes", "WHERE moeda = ?", id), ...lerTabela("ativos", "WHERE moeda = ?", id)].map((x) => x.nome);
    if (usam.length > 0) return `Esta moeda está em uso: ${usam.join(", ")}.`;
    excluirItem("moedas", id);
    return null;
  });
}

/** A cotação atual, usada em todas as telas, é sempre a de data mais recente. */
function atualizarTaxa(moeda: Moeda) {
  const [ultimo] = lerTabela("cambios", "WHERE moeda = ? AND data = (SELECT max(data) FROM cambios WHERE moeda = ?)", moeda.id, moeda.id);
  salvarItem("moedas", { ...moeda, taxa: deEscala(ultimo.taxa) });
}

/** Em uma data passada, corrige o histórico. */
export function gravarCambio(idDaMoeda: string, data: string, taxa: number, hoje: string) {
  return emTransacao(() => {
    const moeda = lerMoeda(idDaMoeda);
    if (!moeda) return SEM_MOEDA;
    const erro = erroDaData(data, hoje);
    if (erro) return erro;
    registrarCambio(moeda.id, data, taxa);
    atualizarTaxa(moeda);
    return null;
  });
}

export function excluirCambio(id: string) {
  return emTransacao(() => {
    const cambio = lerTabela("cambios", "WHERE id = ?", id).at(0);
    if (!cambio) return "Esta cotação não existe mais.";
    if (lerTabela("cambios", "WHERE moeda = ?", cambio.moeda).length === 1)
      return "Esta é a única cotação da moeda. Corrija o valor em vez de excluir.";
    excluirRegistro("cambios", id);
    atualizarTaxa(lerMoeda(cambio.moeda)!);
    return null;
  });
}

/** A tela do Kauan só muda a cotação, que entra no histórico com a data de hoje. */
export function gravarTaxaAtual({ id, taxa }: Moeda, hoje: string) {
  return emTransacao(() => {
    const moeda = lerMoeda(id);
    if (!moeda) return SEM_MOEDA;
    return moeda.taxa === taxa ? null : gravarCambio(id, hoje, paraEscala(taxa), hoje);
  });
}
