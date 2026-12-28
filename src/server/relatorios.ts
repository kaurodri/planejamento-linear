import { CONTA_INVESTIMENTOS, CONTA_PRINCIPAL, efeitoNaConta, NOME_INVESTIMENTOS, type Transacao } from "@/lib/contas";
import { CONTA_FATURAS } from "@/lib/envelopes";
import { emCentavos, formatarCentavos, formatarData } from "@/lib/financas";
import { lancamentosDeOutrasTelas } from "@/lib/linha-do-tempo";
import { deslocar } from "@/lib/orcamentos";
import { nomeDoPilar, normalizar } from "@/lib/pilares";
import { partePorPessoa } from "@/lib/recorrentes";
import {
  agrupar,
  beneficiarioDe,
  dividir,
  FILTROS,
  intervaloDa,
  NOME_DO_RELATORIO,
  SEM_CATEGORIA,
  type Coluna,
  type Consulta,
  type Detalhes,
  type Gasto,
  type Intervalo,
  type Relatorio,
} from "@/lib/relatorios";
import { consultar, lerTabela, naMesmaLeitura } from "./banco";
import { lerCarteira } from "./investimentos";
import { lerOrcaveis } from "./orcamentos";
import { DONO, saldosAntes } from "./periodo";
import { lerTransacoes } from "./transacoes";

type Montado = Omit<Relatorio, "titulo" | "intervalo" | "vazio"> & { detalhes: Detalhes };

/** O relatório para a tela e o PDF, e as transações dele para o CSV. */
export function gerarRelatorio(consulta: Consulta, hoje: string): { relatorio: Relatorio; detalhes: Detalhes } {
  return naMesmaLeitura(() => {
    const usados = FILTROS[consulta.tipo];
    const c: Consulta = {
      ...consulta,
      contas: usados.includes("contas") ? consulta.contas : [],
      categorias: usados.includes("categorias") ? consulta.categorias : [],
      tags: usados.includes("tags") ? consulta.tags : [],
      nomes: usados.includes("nomes") ? consulta.nomes : [],
    };
    const titulo = NOME_DO_RELATORIO[c.tipo];
    let intervalo = intervaloDa(c, hoje, lerTabela("config")[0].periodo);
    // O preço futuro dos investimentos não é conhecido.
    if (c.tipo === "patrimonio" && intervalo && intervalo.ate > hoje)
      intervalo = intervalo.de > hoje ? null : { ...intervalo, ate: hoje };
    if (!intervalo)
      return {
        relatorio: {
          titulo, intervalo, vazio: true, figuras: [], colunas: [], linhas: [], nota: "", aviso: null,
          grafico: { tipo: "linha", series: [], pontos: [] },
        },
        detalhes: { colunas: [], linhas: [] },
      };
    const { detalhes, ...montado } =
      c.tipo === "fluxo" ? fluxo(c, intervalo) : c.tipo === "patrimonio" ? patrimonio(intervalo, hoje) : gastos(c, intervalo);
    return { relatorio: { ...montado, titulo, intervalo, vazio: detalhes.linhas.length === 0 }, detalhes };
  });
}

const nomesDasContas = () =>
  new Map([
    ...lerTabela("contas").map((c) => [c.id, c.nome] as const),
    [CONTA_INVESTIMENTOS, NOME_INVESTIMENTOS],
    [CONTA_FATURAS, "Faturas de cartão"],
  ]);

/** Diz se uma transação passa nos filtros de tag e de beneficiário. O nome vale com ou sem a parcela. */
function criarFiltro(c: Consulta) {
  const [tags, nomes] = [new Set(c.tags.map(normalizar)), new Set(c.nomes.map(normalizar))];
  return (descricao: string, suas: string[]) =>
    (nomes.size === 0 || nomes.has(normalizar(descricao)) || nomes.has(normalizar(beneficiarioDe(descricao)))) &&
    (tags.size === 0 || suas.some((t) => tags.has(normalizar(t))));
}

const lerTags = () => new Map(lerTabela("vinculos").map((v) => [v.id, v.tags]));

/** Tudo o que passa pelas contas, com as mesmas fontes da visão geral. */
function lerCaixa({ de, ate }: Intervalo): (Transacao & { ref: string })[] {
  const { periodo } = lerTabela("config")[0];
  const daPrincipal = [
    ...lerTabela("lancamentos", "WHERE data BETWEEN ? AND ?", de, ate).map((l) => ({ ...l, ref: `lancamentos:${l.id}` })),
    ...lancamentosDeOutrasTelas(DONO, lerTabela("recorrentes"), [], periodo).map((l) => ({ ...l, ref: `recorrentes:${l.id}` })),
    ...lancamentosDeOutrasTelas(
      DONO,
      [],
      lerTabela("faturas", "WHERE vencimento BETWEEN ? AND ?", de, ate),
      periodo,
    ).map((l) => ({ ...l, ref: `faturas:${l.id}` })),
  ];
  return [
    ...daPrincipal
      .filter((l) => l.data >= de && l.data <= ate)
      .map(({ id, ref, data, descricao, tipo, valor }) => ({
        id,
        ref,
        data,
        descricao,
        tipo: tipo === "saida" ? ("saida" as const) : ("entrada" as const),
        valorCentavos: emCentavos(valor),
        contaId: CONTA_PRINCIPAL,
        contaDestinoId: null,
        pilarId: null,
      })),
    ...lerTransacoes(de, ate).map((t) => ({ ...t, ref: `transacoes:${t.id}` })),
  ].sort((a, b) => a.data.localeCompare(b.data));
}

function fluxo(c: Consulta, intervalo: Intervalo): Montado {
  const saldos = saldosAntes(intervalo.de);
  const contas = [...saldos.keys()].filter((id) => c.contas.length === 0 || c.contas.includes(id));
  const nomes = nomesDasContas();
  const tags = lerTags();
  const passa = criarFiltro(c);
  const comSaldo = c.tags.length + c.nomes.length === 0;
  const faturas = new Map(
    comSaldo
      ? []
      : lerTabela("faturas", "WHERE vencimento BETWEEN ? AND ?", intervalo.de, intervalo.ate).map((f) => [`faturas:${f.id}`, f]),
  );
  /** Com filtro, a fatura que não passa inteira é trocada pelos itens dela, que podem passar. */
  function abrirFatura(t: ReturnType<typeof lerCaixa>[number]) {
    const fatura = faturas.get(t.ref);
    if (!fatura || passa(t.descricao, [])) return [t];
    return fatura.itens.flatMap((i) => {
      const parte = partePorPessoa(i.valor, i.pessoas).find(([p]) => p === DONO)?.[1];
      return parte ? [{ ...t, ref: `${t.ref}:${i.id}`, descricao: i.descricao, valorCentavos: parte }] : [];
    });
  }

  const movimentos = lerCaixa(intervalo)
    .flatMap(abrirFatura)
    .map((t) => ({ t, tags: tags.get(t.ref) ?? [], efeito: contas.reduce((s, id) => s + efeitoNaConta(t, id), 0) }))
    // Entre duas contas escolhidas, o dinheiro não saiu do lugar.
    .filter((m) => m.efeito !== 0 && passa(m.t.descricao, m.tags));

  let saldo = contas.reduce((s, id) => s + saldos.get(id)!, 0);
  let proximo = 0;
  const partes = dividir(intervalo).map((parte) => {
    const p = { ...parte, entradas: 0, saidas: 0, transferencias: 0, saldo: 0 };
    for (; proximo < movimentos.length && movimentos[proximo].t.data <= parte.ate; proximo++) {
      const { t, efeito } = movimentos[proximo];
      if (t.tipo === "transferencia") p.transferencias += efeito;
      else if (efeito > 0) p.entradas += efeito;
      else p.saidas -= efeito;
      saldo += efeito;
    }
    return { ...p, saldo };
  });
  const somar = (campo: "entradas" | "saidas" | "transferencias") => partes.reduce((s, p) => s + p[campo], 0);
  const comTransferencias = partes.some((p) => p.transferencias !== 0);
  const dinheiro = (nome: string): Coluna => ({ nome, formato: "dinheiro" });

  return {
    figuras: [
      { rotulo: "Entradas", valor: somar("entradas") },
      { rotulo: "Saídas", valor: somar("saidas") },
      ...(comTransferencias ? [{ rotulo: "Transferências", valor: somar("transferencias") }] : []),
      ...(comSaldo ? [{ rotulo: "Saldo no fim", valor: saldo }] : []),
    ],
    grafico: {
      tipo: "colunas",
      series: ["Entradas", "Saídas"],
      pontos: partes.map((p) => ({ nome: p.nome, curto: p.curto, valores: [p.entradas, p.saidas] })),
    },
    colunas: [
      { nome: partes[0].de === partes[0].ate ? "Dia" : "Mês", formato: "texto" },
      dinheiro("Entradas"),
      dinheiro("Saídas"),
      ...(comTransferencias ? [dinheiro("Transferências")] : []),
      ...(comSaldo ? [dinheiro("Saldo no fim")] : []),
    ],
    linhas: partes.map((p) => [
      p.nome,
      p.entradas,
      p.saidas,
      ...(comTransferencias ? [p.transferencias] : []),
      ...(comSaldo ? [p.saldo] : []),
    ]),
    aviso: null,
    nota: "A fatura conta no vencimento: inteira ou, com filtro de tag ou beneficiário, só os itens que batem. Transferências e compras de investimentos não são entrada nem saída.",
    detalhes: {
      colunas: ["Data", "Descrição", "Tipo", "Conta", "Tags", "Valor (R$)"],
      linhas: movimentos.map(({ t, tags: suas, efeito }) => [
        t.data,
        t.descricao,
        { entrada: "Entrada", saida: "Saída", transferencia: "Transferência" }[t.tipo],
        [t.contaId, t.contaDestinoId].flatMap((id) => (id ? [nomes.get(id)!] : [])).join(" para "),
        suas.join(", "),
        efeito,
      ]),
    },
  };
}

const NOTA_DA_FATURA = "Itens de cartão contam no mês da fatura, só com a sua parte.";

function avisarFora(fora: Gasto[], de: string) {
  const mes = formatarData(`${de.slice(0, 7)}-01`, { month: "long", year: "numeric" });
  const total = formatarCentavos(fora.reduce((s, g) => s + g.valor, 0));
  const quantos = fora.length === 1 ? "Ficou de fora 1 gasto" : `Ficaram de fora ${fora.length} gastos`;
  return `${quantos} de ${mes}, no total de R$ ${total}: sem data ou com compra em outro mês, contam no dia 1. Comece o período no dia 1 para incluir.`;
}

function gastos(c: Consulta, { de, ate }: Intervalo): Montado {
  const nomes = nomesDasContas();
  const tags = lerTags();
  const planos = lerTabela("planos");
  const passa = criarFiltro(c);
  /*
   * O consumo por categoria é o dos Pilares. Para saber a quem se pagou, vale o que saiu da conta e
   * os itens do cartão: um gasto digitado nos Pilares pode ser a mesma compra de um lançamento.
   */
  const fonte = (ref: string) =>
    c.tipo === "categoria"
      ? ref.startsWith("gastos:") || ref.startsWith("faturas:")
      : c.tipo === "tag" || !ref.startsWith("gastos:");

  // Desde o dia 1, para achar o que conta nele e ficou antes do período.
  const todos = lerOrcaveis(`${de.slice(0, 7)}-01`, ate)
    .filter((t) => t.data >= de || (t.compradaEm !== undefined && t.compradaEm !== t.data))
    .filter((t) => t.sentido === "saida" && fonte(t.ref))
    .filter((t) => c.contas.length === 0 || (t.contaId !== null && c.contas.includes(t.contaId)))
    .filter((t) => c.categorias.length === 0 || c.categorias.includes(t.pilarId ?? SEM_CATEGORIA))
    .map((t): Gasto => ({
      data: t.data,
      compra: (t.compradaEm === undefined ? t.data : t.compradaEm) ?? "",
      descricao: t.descricao,
      conta: t.contaId === null ? "" : (nomes.get(t.contaId) ?? ""),
      categoria: t.pilarId === null ? null : nomeDoPilar(planos, t.pilarId),
      tags: tags.get(t.ref) ?? [],
      valor: t.valorCentavos,
    }))
    .filter((g) => passa(g.descricao, g.tags) && (c.tipo !== "tag" || g.tags.length > 0))
    .sort((a, b) => a.data.localeCompare(b.data));
  const itens = todos.filter((g) => g.data >= de);
  const fora = todos.filter((g) => g.data < de);

  const escolhidas = new Set(c.tags.map(normalizar));
  const [grupos, coluna, nota] = {
    categoria: [(g: Gasto) => [g.categoria ?? "Sem categoria"], "Categoria", `Os mesmos gastos dos Pilares. ${NOTA_DA_FATURA}`] as const,
    beneficiario: [(g: Gasto) => [beneficiarioDe(g.descricao)], "Beneficiário", `O que saiu das contas e os itens de cartão, sem os gastos digitados nos Pilares. ${NOTA_DA_FATURA}`] as const,
    tag: [
      (g: Gasto) => g.tags.filter((t) => escolhidas.size === 0 || escolhidas.has(normalizar(t))),
      "Tag",
      `Um gasto com duas tags aparece nas duas e conta uma vez no total. As tags são editadas nos Orçamentos. ${NOTA_DA_FATURA}`,
    ] as const,
  }[c.tipo as "categoria" | "beneficiario" | "tag"];

  return {
    ...agrupar(itens, grupos, coluna),
    nota,
    aviso: fora.length === 0 ? null : avisarFora(fora, de),
    detalhes: {
      colunas: ["Data", "Descrição", "Conta", "Categoria", "Tags", "Mês em que conta", "Valor (R$)"],
      linhas: itens.map((g) => [
        g.compra,
        g.descricao,
        g.conta,
        g.categoria ?? "",
        g.tags.join(", "),
        `${g.data.slice(5, 7)}/${g.data.slice(0, 4)}`,
        g.valor,
      ]),
    },
  };
}

function patrimonio(intervalo: Intervalo, hoje: string): Montado {
  const carteira = lerCarteira();
  const saldos = saldosAntes(intervalo.de);
  const movimentos = lerCaixa(intervalo);
  let contas = [...saldos.values()].reduce((s, v) => s + v, 0);
  const antes = contas + carteira.valorEm(deslocar(intervalo.de, -1), hoje);
  let proximo = 0;
  const partes = dividir(intervalo).map((parte) => {
    for (; proximo < movimentos.length && movimentos[proximo].data <= parte.ate; proximo++)
      for (const id of saldos.keys()) contas += efeitoNaConta(movimentos[proximo], id);
    return { ...parte, contas, investimentos: carteira.valorEm(parte.ate, hoje) };
  });
  const primeira = partes[0];
  const ultima = partes.at(-1)!;
  const total = (p: typeof primeira) => p.contas + p.investimentos;
  return {
    figuras: [
      { rotulo: "Patrimônio no fim", valor: total(ultima) },
      { rotulo: "Contas", valor: ultima.contas },
      { rotulo: "Investimentos", valor: ultima.investimentos },
      { rotulo: "Diferença no período", valor: total(ultima) - antes },
    ],
    grafico: {
      tipo: "linha",
      series: ["Patrimônio"],
      pontos: partes.map((p) => ({ nome: p.nome, curto: p.curto, valores: [total(p)] })),
    },
    colunas: [
      { nome: primeira.de === primeira.ate ? "Dia" : "Mês", formato: "texto" },
      { nome: "Contas", formato: "dinheiro" },
      { nome: "Investimentos", formato: "dinheiro" },
      { nome: "Patrimônio", formato: "dinheiro" },
    ],
    linhas: partes.map((p) => [p.nome, p.contas, p.investimentos, total(p)]),
    aviso: null,
    nota: "Usa o dólar de cada data, ou o último informado antes dela. Um ativo sem preço na época, ou um dia antes do primeiro dólar, entra com o primeiro valor conhecido.",
    detalhes: {
      colunas: ["Data", "Contas (R$)", "Investimentos (R$)", "Patrimônio (R$)"],
      linhas: partes.map((p) => [p.ate, p.contas, p.investimentos, total(p)]),
    },
  };
}

/** O que a tela oferece nos filtros, e os favoritos. */
export function lerOpcoes() {
  return naMesmaLeitura(() => {
    const planos = lerTabela("planos");
    const pilares = new Set(planos.flatMap((p) => p.pilares.map((x) => x.id)));
    return {
      favoritos: lerTabela("relatorios"),
      contas: lerTabela("contas").map(({ id, nome }) => ({ id, nome })),
      faturas: { id: CONTA_FATURAS, nome: "Faturas de cartão" },
      categorias: [
        ...[...pilares].map((id) => ({ id, nome: nomeDoPilar(planos, id) })),
        { id: SEM_CATEGORIA, nome: "Sem categoria" },
      ],
      tags: consultar("SELECT DISTINCT value AS tag FROM vinculos, json_each(vinculos.tags) ORDER BY tag").map((l) =>
        String(l.tag),
      ),
    };
  });
}

export type OpcoesDeRelatorio = ReturnType<typeof lerOpcoes>;
