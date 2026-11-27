export type PasswordStrength = 0 | 1 | 2 | 3 | 4;

export const PASSWORD_STRENGTH_LABELS: Record<PasswordStrength, string> = {
  0: "",
  1: "Fraca",
  2: "Média",
  3: "Forte",
  4: "Excelente",
};

/**
 * Força da senha de 0 (vazia) a 4. Pontua tamanho e variedade de classes de caracteres
 * (minúscula, maiúscula, número, símbolo). Só a interface usa isto; a validação real
 * continua sendo feita pelo Supabase.
 */
export function passwordStrength(value: string): PasswordStrength {
  if (!value) return 0;
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(value)).length;
  let score = 0;
  if (value.length >= 8) score += 1;
  if (classes >= 2) score += 1;
  if (value.length >= 12 && classes >= 3) score += 1;
  if (value.length >= 14 && classes === 4) score += 1;
  return Math.min(Math.max(score, 1), 4) as PasswordStrength;
}
