/** Erros do Supabase Auth em frases que o piloto entende, sempre dizendo o próximo passo. */

export type AuthErrorLike = { code?: string | undefined; message: string };

export const EXISTING_ACCOUNT_MESSAGE = "Este e-mail já tem conta. Entre com a sua senha ou toque em “Esqueci a senha”.";

export function isEmailNotConfirmed(error: AuthErrorLike): boolean {
  return error.code === "email_not_confirmed" || /email not confirmed/i.test(error.message);
}

export function authErrorMessage(error: AuthErrorLike): string {
  const code = error.code ?? "";
  const message = error.message;

  if (isEmailNotConfirmed(error)) {
    return "Falta confirmar o seu e-mail. Abra o link que enviamos (olhe também a caixa de Spam) ou peça outro abaixo.";
  }
  if (code === "invalid_credentials" || /invalid login credentials/i.test(message)) {
    return "E-mail ou senha não conferem. Primeira vez aqui? Toque em “Criar conta”.";
  }
  if (code === "user_already_exists" || /already registered/i.test(message)) return EXISTING_ACCOUNT_MESSAGE;
  if (/rate_limit|rate limit|only request this after/i.test(`${code} ${message}`)) {
    return "Acabamos de enviar um e-mail. Espere um minuto e tente de novo.";
  }
  if (code === "same_password" || /different from the old/i.test(message)) {
    return "A nova senha precisa ser diferente da anterior.";
  }
  if (code === "weak_password" || /password should/i.test(message)) {
    return "Senha fraca. Use pelo menos 8 caracteres.";
  }
  if (code === "email_address_invalid" || /invalid.*email|email.*invalid/i.test(message)) {
    return "E-mail inválido. Confira o endereço.";
  }
  return "Não foi possível concluir agora. Tente de novo em instantes.";
}

export function confirmationSentMessage(email: string): string {
  return `Falta um passo: enviamos um link para ${email}. Abra o e-mail e toque no botão. Não chegou? Olhe a caixa de Spam e marque “não é spam”.`;
}
