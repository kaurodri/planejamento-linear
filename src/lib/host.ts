/** Diz se o endereço pedido é o deste computador. Recebe o cabeçalho Host, com ou sem a porta. */
export const ehDesteComputador = (host: string | null) =>
  host !== null && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
