/**
 * Troca de senha à prova de filtro de e-mail. O link do e-mail traz só o `token_hash` e o
 * código de 8 números; nada é gasto ao abrir a página. A prova é validada quando a pessoa
 * salva a senha, então um robô que abre o link antes não o inutiliza.
 */

export type RecoveryProof = { tokenHash: string } | { email: string; code: string };

type AuthError = { code?: string | undefined; message: string };

export type RecoveryAuth = {
  verifyOtp(
    params: { token_hash: string; type: "recovery" } | { email: string; token: string; type: "recovery" },
  ): Promise<{ error: AuthError | null }>;
  updateUser(attributes: { password: string }): Promise<{ error: AuthError | null }>;
};

export type RecoveryResult = { ok: true } | { ok: false; stage: "proof" | "password"; error: AuthError };

export async function setNewPassword(
  auth: RecoveryAuth,
  password: string,
  proof: RecoveryProof | null,
): Promise<RecoveryResult> {
  if (proof) {
    const { error } = await auth.verifyOtp(
      "tokenHash" in proof
        ? { token_hash: proof.tokenHash, type: "recovery" }
        : { email: proof.email.trim(), token: proof.code.replace(/\D/g, ""), type: "recovery" },
    );
    // Sem prova válida nunca mexe em senha: pode haver outra conta logada neste aparelho.
    if (error) return { ok: false, stage: "proof", error };
  }
  const { error } = await auth.updateUser({ password });
  // "Igual à anterior" significa que a senha digitada já é a da conta: a pessoa pode seguir.
  if (error && error.code !== "same_password") return { ok: false, stage: "password", error };
  return { ok: true };
}

/** `?token_hash=…` do link do e-mail; null se não houver. */
export function recoveryTokenFromSearch(search: string): string | null {
  const value = new URLSearchParams(search).get("token_hash");
  return value && value.length <= 200 ? value : null;
}

/** O Supabase devolve `#error_code=otp_expired` quando o link antigo já foi usado ou venceu. */
export function isExpiredLinkHash(hash: string): boolean {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return params.get("error_code") === "otp_expired" || params.get("error") === "access_denied";
}
