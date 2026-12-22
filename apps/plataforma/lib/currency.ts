// O banco guarda centavos; o formulário do painel mostra e recebe reais.
export function centsToInput(cents: unknown): string {
  if (cents === null || cents === undefined || cents === "") return "";
  return String(Number(cents) / 100);
}

export function inputToCents(reais: unknown): number {
  return Math.round(Number(reais) * 100);
}
