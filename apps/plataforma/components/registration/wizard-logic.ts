import type { RegistrationState } from "../../lib/registration/server";

export type InitialStep = "entrada" | "fechado" | "dados" | "confirmado";

/** Passo inicial do wizard. Pagamento aprovado abre direto em Confirmado; sem sessão, a escolha de categoria. */
export function initialStep(state: RegistrationState | null, hasSession: boolean): InitialStep {
  if (!hasSession) return "entrada";
  if (state?.registration?.paymentStatus === "approved") return "confirmado";
  if (!state?.season?.open) return "fechado";
  return "dados";
}

export type CheckoutOutcome =
  | { url: string }
  | { alreadyPaid: true }
  | { errors: Record<string, string> }
  | { closed: true }
  | { error: string };

/** Cria o link de pagamento. Erros de validação voltam por campo; nada é gravado aqui além do que o servidor faz. */
export async function submitCheckout(
  body: unknown,
  token: string,
  fetchImpl: typeof fetch = fetch,
): Promise<CheckoutOutcome> {
  const response = await fetchImpl("/api/inscricao/checkout", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (response.status === 409 && payload.closed === true) return { closed: true };
  if (response.status === 422 && isStringRecord(payload.errors)) return { errors: payload.errors };
  if (response.ok && payload.alreadyPaid === true) return { alreadyPaid: true };
  if (response.ok && typeof payload.url === "string") return { url: payload.url };
  return {
    error: typeof payload.error === "string" ? payload.error : "Não foi possível fazer a inscrição agora. Tente de novo.",
  };
}

/** Converte centavos em texto pt-BR sem casas decimais quando o valor é inteiro (R$ 400). */
export function formatBrl(cents: number): string {
  const reais = cents / 100;
  return `R$ ${reais.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`;
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return typeof value === "object" && value !== null && Object.values(value).every((v) => typeof v === "string");
}
