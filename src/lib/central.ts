import { totaisDaCasa } from "./casa";
import { custoDaCompra } from "./compras";
import type { Dados } from "./dados";
import { partesDaFatura } from "./faturas";
import { calcularMeses, emCentavos, formatarCentavos, formatarData, type Lancamento } from "./financas";
import { lancamentosDeOutrasTelas } from "./linha-do-tempo";
import { fimDoCiclo } from "./orcamentos";
import { parcelasDoMes } from "./parcelas";
import { calcularPilares, gastosDoMes, normalizar, planoDoMes, somarValores } from "./pilares";
import { MORADORES } from "./perfis";
import { ocorrenciasDoMes } from "./recorrentes";

export type Aviso = { nivel: "critico" | "atencao" | "info"; texto: string; href: string };

/** Valores em centavos. */
export type MesCentral = {
  id: string;
  entradas: number;
  saidas: number;
  restou: number;
  menorSaldo: { data: string; valor: number };
  /** O que falta lançar neste mês e nos anteriores ainda abertos. */
  pendencias: { nome: string; valor: number; href: string }[];
  /** "restou" menos as pendências acumuladas desde o mês atual. */
  previsto: number;
  pilares: { planejado: number; gasto: number };
  orcamentos: { id: string; nome: string; limite: number; gasto: number }[];
  casa: { restou: number; pessoas: { pessoa: string; total: number; falta: number }[] } | null;
  avisos: Aviso[];
};

/** Acima disto, as parcelas do mês viram aviso. */
const LIMITE_PARCELAS = 0.3;

const palavras = (texto: string) =>
  normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 4 && !["card", "cartao", "fatura", "conta", "casa"].includes(p));

const mesmoAssunto = (a: string, b: string) => {
  const deB = palavras(b);
  return palavras(a).some((p) => deB.includes(p));
};

/** "Card Nubs", "PicPay Card", "Cartão BB", "Fatura Inter". */
const ehCartao = (l: Lancamento) => /\b(card|cartao|fatura)\b/.test(normalizar(l.descricao));

const dinheiro = (centavos: number) => `R$ ${formatarCentavos(centavos)}`;
const dia = (data: string) => formatarData(data, { day: "numeric", month: "long" });

/** Cruza todas as tabelas, mês a mês, do ponto de vista de uma pessoa. */
export function montarCentral(dados: Dados, pessoa: string, hoje: string): MesCentral[] {
  const { periodo } = dados.config[0];
  const mesAtual = hoje.slice(0, 7);
  const deOutrasTelas = lancamentosDeOutrasTelas(
    pessoa,
    dados.recorrentes,
    dados.faturas,
    periodo,
  );
  const todos = [...dados.lancamentos, ...deOutrasTelas];
  let acumulado = 0;

  return calcularMeses(todos, periodo).map((mes): MesCentral => {
    const aberto = mes.id >= mesAtual;
    const noMes = (l: Lancamento) => l.data.startsWith(mes.id);
    const saidas = todos.filter((l) => noMes(l) && l.tipo === "saida");
    const avulsas = dados.lancamentos.filter((l) => noMes(l) && l.tipo === "saida");
    const avisos: Aviso[] = [];

    // Linha do tempo
    const menor = mes.dias
      .filter((d) => d.data >= hoje || !aberto)
      .reduce((a, b) => (b.saldo < a.saldo ? b : a), mes.dias[mes.dias.length - 1]);
    if (aberto && menor.saldo < 0)
      avisos.push({
        nivel: "critico",
        texto: `O saldo fica negativo: chega a ${dinheiro(menor.saldo)} em ${dia(menor.data)}.`,
        href: "/",
      });

    // Parcelas x cartões: a fatura do mês já deveria conter as parcelas.
    const parcelas = parcelasDoMes(dados.parcelas, mes.id, pessoa);
    const totalParcelas = parcelas.reduce((s, p) => s + p.valor, 0);
    const cartoes = somarValores(saidas.filter(ehCartao));
    const pendencias: MesCentral["pendencias"] = [];
    if (aberto && totalParcelas > cartoes)
      pendencias.push({
        nome: cartoes > 0 ? "Parcelas além dos cartões lançados" : "Parcelas sem fatura lançada",
        valor: totalParcelas - cartoes,
        href: "/parcelas",
      });

    // Despesas fixas do plano x o que está na linha ou parcelado
    const plano = planoDoMes(dados.planos, mes.id);
    if (aberto)
      for (const f of plano.fixas) {
        const valor = emCentavos(f.valor);
        const achou =
          saidas.some((l) => mesmoAssunto(l.descricao, f.descricao)) ||
          parcelas.some(
            (p) =>
              mesmoAssunto(p.parcela.descricao, f.descricao) ||
              Math.abs(p.valor - valor) <= valor * 0.1,
          );
        if (valor > 0 && !achou)
          pendencias.push({ nome: `${f.descricao} (despesa fixa do plano)`, valor, href: "/pilares" });
      }
    acumulado += pendencias.reduce((s, p) => s + p.valor, 0);
    const previsto = mes.restou - acumulado;
    if (aberto && previsto < 0 && menor.saldo >= 0)
      avisos.push({
        nivel: "critico",
        texto: `Com o que falta lançar, o mês fecha em ${dinheiro(previsto)}.`,
        href: "/",
      });

    // Renda do plano x entradas recorrentes
    const renda = emCentavos(plano.renda);
    const entradaFixa = somarValores(
      deOutrasTelas.filter((l) => noMes(l) && l.tipo === "entrada"),
    );
    if (aberto && entradaFixa > 0 && Math.abs(renda - entradaFixa) > renda * 0.01)
      avisos.push({
        nivel: "atencao",
        texto: `O plano usa renda de ${dinheiro(renda)}, mas as entradas recorrentes somam ${dinheiro(entradaFixa)}.`,
        href: "/pilares",
      });
    const rendaReal = entradaFixa || renda;
    if (aberto && rendaReal > 0 && totalParcelas > rendaReal * LIMITE_PARCELAS)
      avisos.push({
        nivel: "atencao",
        texto: `As parcelas levam ${Math.round((totalParcelas / rendaReal) * 100)}% da renda do mês (${dinheiro(totalParcelas)}).`,
        href: "/parcelas",
      });

    // O mesmo gasto digitado à mão e vindo de outra tela
    for (const l of avulsas) {
      const igual = deOutrasTelas.find(
        (o) => noMes(o) && o.tipo === "saida" && mesmoAssunto(l.descricao, o.descricao),
      );
      if (aberto && igual)
        avisos.push({
          nivel: "atencao",
          texto: `"${l.descricao}" (${dinheiro(emCentavos(l.valor))}) pode repetir "${igual.descricao}" (${dinheiro(emCentavos(igual.valor))}).`,
          href: "/",
        });
    }

    // Pilares
    const pilares = calcularPilares(
      plano,
      gastosDoMes(dados.gastos, dados.faturas, mes.id, pessoa),
    );
    const soma = Math.round(pilares.percentualTotal * 100) / 100;
    if (aberto && soma !== 100)
      avisos.push({
        nivel: "atencao",
        texto: `Os pilares somam ${soma.toLocaleString("pt-BR")}%, e não 100%.`,
        href: "/pilares",
      });
    for (const p of pilares.pilares)
      if (p.restou < 0)
        avisos.push({
          nivel: "atencao",
          texto: `O pilar ${p.pilar.nome} passou ${dinheiro(-p.restou)} do planejado.`,
          href: "/pilares",
        });

    // Orçamentos cujo ciclo toca o mês
    const orcamentos = dados.orcamentos
      .filter((o) => o.inicio.slice(0, 7) <= mes.id && fimDoCiclo(o.inicio).slice(0, 7) >= mes.id)
      .map((o) => ({
        id: o.id,
        nome: o.nome,
        limite: emCentavos(o.limite),
        gasto: somarValores(dados.gastos.filter((g) => g.orcamentoId === o.id)),
      }));
    for (const o of orcamentos)
      if (o.gasto > o.limite)
        avisos.push({
          nivel: "atencao",
          texto: `O orçamento ${o.nome} passou ${dinheiro(o.gasto - o.limite)} do limite.`,
          href: "/orcamentos",
        });
    const semPilar = dados.gastos.filter((g) => g.mes === mes.id && g.pilarId === null).length;
    if (semPilar > 0)
      avisos.push({
        nivel: "info",
        texto: `${semPilar} ${semPilar === 1 ? "gasto de orçamento está" : "gastos de orçamento estão"} sem pilar.`,
        href: "/orcamentos",
      });

    // Casa
    const mesCasa = dados.mesesCasa.find((m) => m.id === mes.id);
    let casa: MesCentral["casa"] = null;
    if (mesCasa) {
      const faturas = dados.faturas.filter((f) => f.mes === mes.id);
      const { restou } = totaisDaCasa(
        mesCasa,
        ocorrenciasDoMes(
          dados.recorrentes.filter((r) => r.perfil === "casa"),
          mes.id,
        ),
      );
      casa = {
        restou,
        pessoas: MORADORES.map((p) => {
          const contas = [
            ...[...mesCasa.contribuicoes, ...mesCasa.cartao]
              .filter((c) => c.pessoa === p)
              .map((c) => ({ valor: emCentavos(c.valor ?? 0), pago: c.pago })),
            ...faturas.map((f) => ({
              valor: partesDaFatura(f).get(p) ?? 0,
              pago: f.pagoPor.includes(p),
            })),
          ];
          const somar = (lista: typeof contas) => lista.reduce((s, c) => s + c.valor, 0);
          return { pessoa: p, total: somar(contas), falta: somar(contas.filter((c) => !c.pago)) };
        }),
      };
      if (aberto && restou < 0)
        avisos.push({
          nivel: "atencao",
          texto: `A casa fecha o mês com ${dinheiro(restou)}: as partes não cobrem financiamento e fixas.`,
          href: "/casa",
        });
    }

    // Lista de compras x sobra
    const compras = somarValores(
      dados.compras.flatMap((c) => (c.comprado ? [] : [{ valor: custoDaCompra(c) }])),
    );
    const parte = Math.round(compras / MORADORES.length);
    if (mes.id === mesAtual && parte > 0)
      avisos.push({
        nivel: "info",
        texto: `Sua parte nas compras da casa é ${dinheiro(parte)}: ${previsto >= parte ? "cabe" : "não cabe"} no saldo previsto.`,
        href: "/casa/compras",
      });

    const ordem = { critico: 0, atencao: 1, info: 2 };
    return {
      id: mes.id,
      entradas: mes.totais.entrada + mes.totais.diario,
      saidas: mes.totais.saida,
      restou: mes.restou,
      menorSaldo: { data: menor.data, valor: menor.saldo },
      pendencias,
      previsto,
      pilares: { planejado: pilares.aDividir, gasto: pilares.gasto },
      orcamentos,
      casa,
      avisos: avisos.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]),
    };
  });
}
