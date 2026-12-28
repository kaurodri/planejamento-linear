/** "diario" são os rendimentos dos investimentos: somam no saldo. */
export type Tipo = "entrada" | "saida" | "diario";

export type Lancamento = {
  id: string;
  /** AAAA-MM-DD */
  data: string;
  tipo: Tipo;
  valor: number;
  descricao: string;
  /** Sem ela, é a conta principal. */
  contaId?: string | null;
  /** Só no que vem de outra tela: vence no dia, mas não foi marcado como pago. */
  pendente?: boolean;
  /** Ausente nos lançamentos avulsos; preenchida quando vem de outra tela. */
  origem?:
    | { tipo: "recorrente"; id: string; mes: string; alterada: boolean }
    | { tipo: "casa"; href: string };
};

export type Periodo = {
  saldoInicial: number;
  /** Primeiro e último mês calculados (AAAA-MM) */
  inicio: string;
  fim: string;
};

/** Todos os valores calculados ficam em centavos, para não acumular erro de ponto flutuante. */
type Totais = Record<Tipo, number>;
type Dia = Totais & { data: string; dia: number; saldo: number };
export type Mes = {
  id: string;
  nome: string;
  dias: Dia[];
  saldoAnterior: number;
  totais: Totais;
  restou: number;
};

export const NOME_TIPO: Record<Tipo, string> = {
  entrada: "Entrada",
  saida: "Saída",
  diario: "Diário",
};

export const emCentavos = (valor: number) => Math.round(valor * 100);

const formatoValor = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const formatarCentavos = (centavos: number) =>
  formatoValor.format(centavos / 100);

/** Criar um formatador é lento; usar é rápido. O app só tem alguns formatos. */
const formatosDeData = new Map<string, Intl.DateTimeFormat>();

export function formatarData(data: string, opcoes: Intl.DateTimeFormatOptions) {
  const chave = JSON.stringify(opcoes);
  let formato = formatosDeData.get(chave);
  if (!formato) {
    formato = new Intl.DateTimeFormat("pt-BR", { ...opcoes, timeZone: "UTC" });
    formatosDeData.set(chave, formato);
  }
  return formato.format(new Date(`${data}T00:00:00Z`));
}

/** Hoje (AAAA-MM-DD), no fuso de quem executa. */
export function dataLocal() {
  const d = new Date();
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

export function ultimoDia(mesId: string) {
  const [ano, mes] = mesId.split("-").map(Number);
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

/** Mês que fica n meses depois (ou antes, se n for negativo). */
export function somarMeses(mesId: string, n: number) {
  const [ano, mes] = mesId.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1 + n, 1)).toISOString().slice(0, 7);
}

/** Quantos meses separam os dois; negativo se "ate" vier antes. */
export function mesesEntre(de: string, ate: string) {
  const [a1, m1] = de.split("-").map(Number);
  const [a2, m2] = ate.split("-").map(Number);
  return (a2 - a1) * 12 + m2 - m1;
}

/** Aceita "1.234,56", "1234,56" e "1234.56". Retorna null se não for um valor positivo. */
export function lerValor(texto: string): number | null {
  let t = texto.replace(/^\s*R\$/, "").trim();
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replaceAll(".", "");
  t = t.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const valor = Number(t);
  return valor > 0 ? valor : null;
}

/** Como lerValor, em centavos, mas aceita zero e negativo ("-1.234,56"). */
export function lerCentavos(texto: string): number | null {
  const [, sinal, resto] = /^\s*(-?)(.*)$/.exec(texto)!;
  if (/^\s*0+([.,]0{1,2})?\s*$/.test(resto)) return 0;
  const valor = lerValor(resto);
  return valor === null ? null : emCentavos(valor) * (sinal ? -1 : 1);
}

/** Todos os meses de inicio a fim, inclusive (AAAA-MM). */
export function listarMeses(inicio: string, fim: string) {
  const [ano, mes] = inicio.split("-").map(Number);
  const meses: string[] = [];
  for (let i = mes - 1; ; i++) {
    const id = new Date(Date.UTC(ano, i, 1)).toISOString().slice(0, 7);
    if (id > fim) return meses;
    meses.push(id);
  }
}

const totaisZerados = (): Totais => ({ entrada: 0, saida: 0, diario: 0 });

/** Soma os lançamentos por dia e carrega o saldo de um dia (e de um mês) para o outro. */
export function calcularMeses(
  lancamentos: Lancamento[],
  { saldoInicial, inicio, fim }: Periodo,
): Mes[] {
  const porDia = new Map<string, Totais>();
  for (const l of lancamentos) {
    const totais = porDia.get(l.data) ?? totaisZerados();
    totais[l.tipo] += emCentavos(l.valor);
    porDia.set(l.data, totais);
  }

  let saldo = emCentavos(saldoInicial);
  return listarMeses(inicio, fim).map((id) => {
    const saldoAnterior = saldo;
    const totais = totaisZerados();
    const dias = Array.from({ length: ultimoDia(id) }, (_, i): Dia => {
      const data = `${id}-${String(i + 1).padStart(2, "0")}`;
      const doDia = porDia.get(data) ?? totaisZerados();
      totais.entrada += doDia.entrada;
      totais.saida += doDia.saida;
      totais.diario += doDia.diario;
      saldo += doDia.entrada + doDia.diario - doDia.saida;
      return { ...doDia, data, dia: i + 1, saldo };
    });
    return {
      id,
      nome: formatarData(`${id}-01`, { month: "long", year: "numeric" }),
      dias,
      saldoAnterior,
      totais,
      restou: saldo,
    };
  });
}
