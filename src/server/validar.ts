import { MAXIMO } from "@/lib/operacoes";

/** Confere um valor que veio de fora e devolve só o que é conhecido. Lança erro se for inválido. */
export type Validador = (valor: unknown, campo: string) => unknown;

function exigir(condicao: boolean, campo: string): asserts condicao {
  if (!condicao) throw new Error(`Campo inválido: ${campo}`);
}

const padrao =
  (regex: RegExp): Validador =>
  (v, campo) => {
    exigir(typeof v === "string" && regex.test(v), campo);
    return v;
  };

export const texto: Validador = (v, campo) => {
  exigir(typeof v === "string" && v.length <= 300, campo);
  return v;
};
export const id = padrao(/^[\w-]{1,64}$/);
/** Pilar, com ou sem subgaveta, como "pilar/sub". */
export const categoria = padrao(/^[\w-]{1,64}(\/[\w-]{1,64})?$/);
/** Código de moeda, como USD. */
export const codigo = padrao(/^[A-Z]{3}$/);
/** Aponta para uma linha de outra tabela, como "faturas:f1:i3". */
export const referencia = padrao(/^[\w.:-]{1,200}$/);
export const mes = padrao(/^\d{4}-(0[1-9]|1[0-2])$/);

export const data: Validador = (v, campo) => {
  exigir(typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v), campo);
  const lida = new Date(`${v}T00:00:00Z`);
  // Recusa dias que não existem, como 31 de fevereiro.
  exigir(!Number.isNaN(lida.getTime()) && lida.toISOString().startsWith(v), campo);
  return v;
};

export const numero: Validador = (v, campo) => {
  exigir(typeof v === "number" && v >= 0 && v <= 1e9, campo);
  return v;
};
export const inteiro: Validador = (v, campo) => {
  exigir(Number.isInteger(v), campo);
  return numero(v, campo);
};
export const diaDoMes: Validador = (v, campo) => {
  inteiro(v, campo);
  exigir((v as number) >= 1 && (v as number) <= 31, campo);
  return v;
};
/** Dinheiro das tabelas novas: centavos inteiros, positivos ou negativos. */
export const centavos: Validador = (v, campo) => {
  exigir(typeof v === "number" && Number.isInteger(v) && Math.abs(v) <= 1e11, campo);
  return v;
};
export const centavosPositivos: Validador = (v, campo) => {
  centavos(v, campo);
  exigir((v as number) > 0, campo);
  return v;
};
/** Quantidade ou preço de ativo, com oito casas decimais. Veja lib/operacoes.ts. */
export const decimal: Validador = (v, campo) => {
  exigir(Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAXIMO, campo);
  return v;
};
export const decimalPositivo: Validador = (v, campo) => {
  decimal(v, campo);
  exigir((v as number) > 0, campo);
  return v;
};
export const logico: Validador = (v, campo) => {
  exigir(typeof v === "boolean", campo);
  return v;
};
export const um =
  (...opcoes: string[]): Validador =>
  (v, campo) => {
    exigir(typeof v === "string" && opcoes.includes(v), campo);
    return v;
  };

export const nulo =
  (de: Validador): Validador =>
  (v, campo) =>
    v === null ? null : de(v, campo);

/** Campo que pode faltar; ausente é diferente de nulo. */
export const opcional =
  (de: Validador): Validador =>
  (v, campo) =>
    v === undefined ? undefined : de(v, campo);

export const lista =
  (de: Validador, minimo = 0): Validador =>
  (v, campo) => {
    exigir(Array.isArray(v) && v.length >= minimo && v.length <= 1000, campo);
    return v.map((item, i) => de(item, `${campo}[${i}]`));
  };

const ehObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const objeto =
  (campos: Record<string, Validador>) =>
  (v: unknown, campo: string): Record<string, unknown> => {
    exigir(ehObjeto(v), campo);
    return Object.fromEntries(
      Object.entries(campos)
        .map(([nome, de]) => [nome, de(v[nome], `${campo}.${nome}`)] as const)
        .filter(([, valor]) => valor !== undefined),
    );
  };

export const porMes =
  (de: Validador): Validador =>
  (v, campo) => {
    exigir(ehObjeto(v), campo);
    return Object.fromEntries(
      Object.entries(v).map(([m, valor]) => [mes(m, campo), de(valor, `${campo}.${m}`)]),
    );
  };
