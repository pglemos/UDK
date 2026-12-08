import { validateRegistration } from "../../lib/registration/rules";
import type { RegistrationState } from "../../lib/registration/server";

export type Slug = "insanos" | "rapidos";
export type CategoryLabel = "Ultras Insanos" | "Ultras Rápidos";
export type InitialStep = "entrada" | "fechado" | "dados" | "confirmado";

export const CATEGORIES: { slug: Slug; label: CategoryLabel; description: string }[] = [
  { slug: "insanos", label: "Ultras Insanos", description: "Para pilotos que estão começando no campeonato." },
  { slug: "rapidos", label: "Ultras Rápidos", description: "Para pilotos com experiência e desempenho consolidado." },
];

export type TextKey = "fullName" | "sportName" | "cpf" | "whatsapp" | "birthDate" | "emergencyName" | "emergencyPhone";

export type Form = {
  fullName: string;
  sportName: string;
  cpf: string;
  whatsapp: string;
  birthDate: string;
  emergencyName: string;
  emergencyPhone: string;
  guardian: { fullName: string; birthDate: string; cpf: string; email: string; phone: string };
  categorySlug: Slug | "";
  acceptedTermIds: string[];
};

export const EMPTY_FORM: Form = {
  fullName: "",
  sportName: "",
  cpf: "",
  whatsapp: "",
  birthDate: "",
  emergencyName: "",
  emergencyPhone: "",
  guardian: { fullName: "", birthDate: "", cpf: "", email: "", phone: "" },
  categorySlug: "",
  acceptedTermIds: [],
};

/** Passo inicial do wizard. Pagamento aprovado abre direto em Confirmado; sem sessão, a escolha de categoria. */
export function initialStep(state: RegistrationState | null, hasSession: boolean): InitialStep {
  if (!hasSession) return "entrada";
  if (state?.registration?.paymentStatus === "approved") return "confirmado";
  if (!state?.season?.open) return "fechado";
  return "dados";
}

export function asSlug(value: unknown): Slug | "" {
  return value === "insanos" || value === "rapidos" ? value : "";
}

/** Lê `?categoria=insanos|rapidos` da URL de entrada. Qualquer outro valor é ignorado. */
export function categoryFromSearch(search: string): Slug | null {
  const value = new URLSearchParams(search).get("categoria");
  return value === "insanos" || value === "rapidos" ? value : null;
}

export function categoryName(slug: Slug | ""): CategoryLabel | null {
  return CATEGORIES.find((c) => c.slug === slug)?.label ?? null;
}

export function formFrom(state: RegistrationState): Form {
  const p = state.prefill;
  return {
    ...EMPTY_FORM,
    fullName: p.fullName ?? "",
    sportName: p.sportName ?? "",
    cpf: p.cpf ?? "",
    whatsapp: p.whatsapp ?? "",
    birthDate: p.birthDate ?? "",
    emergencyName: p.emergencyName ?? "",
    emergencyPhone: p.emergencyPhone ?? "",
    guardian: { ...EMPTY_FORM.guardian, ...p.guardian },
    categorySlug: asSlug(state.registration?.categorySlug ?? p.categorySlug),
  };
}

/** Erros dos dados pessoais (sem categoria e termos, que são passos seguintes). */
export function dataErrors(form: Form, today: Date): Partial<Record<string, string>> {
  const result = validateRegistration(form, today, []);
  if (result.ok) return {};
  return Object.fromEntries(Object.entries(result.errors).filter(([key]) => key !== "categorySlug" && key !== "terms"));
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

type TermLike = { id: string; kind: string };

/** Regulamento primeiro; os demais termos mantêm a ordem recebida. */
export function orderedTerms<T extends TermLike>(terms: T[]): T[] {
  return [...terms].sort((a, b) => Number(b.kind === "regulation") - Number(a.kind === "regulation"));
}

/** Passo de termos pronto: existe regulamento e todo termo devolvido pelo servidor foi aceito. */
export function termsReady(terms: TermLike[], acceptedTermIds: string[]): boolean {
  return terms.some((t) => t.kind === "regulation") && terms.every((t) => acceptedTermIds.includes(t.id));
}

/** Converte centavos em texto pt-BR sem casas decimais quando o valor é inteiro (R$ 400). */
export function formatBrl(cents: number): string {
  const reais = cents / 100;
  return `R$ ${reais.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`;
}

/** Data e hora de Brasília no formato curto do site: "20/12 às 23h59". */
export function formatBrDateTime(iso: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.day}/${parts.month} às ${parts.hour}h${parts.minute}`;
}

/** Último minuto do lote promocional, a partir do instante em que a taxa seguinte passa a valer. */
export function promoLastMinute(nextFeeFrom: string): string {
  return formatBrDateTime(new Date(Date.parse(nextFeeFrom) - 60_000).toISOString());
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return typeof value === "object" && value !== null && Object.values(value).every((v) => typeof v === "string");
}
