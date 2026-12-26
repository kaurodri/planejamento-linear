export const corDoSaldo = (centavos: number) =>
  centavos < 0
    ? "bg-negativo text-negativo-foreground"
    : "bg-positivo text-positivo-foreground";
