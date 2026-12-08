import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import {
  checkPayment,
  createCheckoutLink,
  isConfirmedPayment,
  type CheckoutLinkInput,
  type InfinitePayConfig,
} from "@udk/payments";
import { validateRegistration, type RegistrationInput, type ValidRegistration } from "./rules";
import { currentFeeCents, isRegistrationOpen, pendingOpening, upcomingFee } from "./pricing";
import { createSupabaseStore, type DriverRow, type RegistrationStore } from "./store";

/**
 * Regras da inscrição 2027·1 no servidor. Recebe o armazenamento e o cliente da InfinitePay
 * por parâmetro, para que os testes usem versões em memória. As rotas em app/api montam as
 * dependências reais.
 */

export type RegistrationDeps = {
  store: RegistrationStore;
  infinitePay: InfinitePayConfig;
  now: () => Date;
};

export type RegistrationUser = { id: string; email: string | null };

export type RegistrationState = {
  season: {
    id: string;
    name: string;
    open: boolean;
    /** Grid lotado: todas as vagas pagas. */
    full: boolean;
    /** Taxa cobrada agora. */
    feeCents: number;
    /** ISO da abertura, enquanto ainda não abriu. */
    opensAt: string | null;
    /** Taxa seguinte e quando passa a valer, durante o lote promocional. */
    nextFee: { cents: number; from: string } | null;
  } | null;
  terms: { id: string; kind: "regulation" | "image_authorization"; title: string; content: string }[];
  prefill: Partial<RegistrationInput>;
  registration: {
    protocol: string;
    status: string;
    categorySlug: string | null;
    paymentStatus: string | null;
    checkoutUrl: string | null;
    receiptUrl: string | null;
    /** Valor do pagamento aprovado (o que foi pago de fato). */
    paidAmountCents: number | null;
  } | null;
};

export type CheckoutResult =
  | { url: string }
  | { alreadyPaid: true }
  | { errors: Partial<Record<string, string>> }
  | { closed: true; full?: boolean };

export type ConfirmationFields = {
  orderNsu: string;
  transactionNsu: string;
  slug: string;
  receiptUrl?: string | null;
};

export type ConfirmationStatus = "approved" | "already_approved" | "not_paid" | "unknown_order";

const DESCRIPTION = "Inscrição Ultras do Kart 2027 · 1º semestre";
const CHECKOUT_ERROR_CATEGORY = "Escolha a categoria.";
const MAX_FIELD_LENGTH = 200;

export function feeChangedMessage(cents: number): string {
  return `A taxa agora é R$ ${(cents / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}. Confira o valor e pague de novo.`;
}

export async function getRegistrationState(
  deps: Pick<RegistrationDeps, "store" | "now">,
  user: RegistrationUser,
): Promise<RegistrationState> {
  const { store } = deps;
  const now = deps.now();
  const season = await store.findSeason2027();
  if (!season) return { season: null, terms: [], prefill: {}, registration: null };

  const [staff, terms, ownDriver, full] = await Promise.all([
    store.isStaff(user.id),
    store.findTerms(season.id),
    store.findDriverForSeason(user.id, season.id),
    gridFull(store, season),
  ]);
  const driver = ownDriver ?? (await store.findLatestDriverForProfile(user.id));

  const feeCents = season ? currentFeeCents(season, now) : 0;
  let registration: RegistrationState["registration"] = null;
  if (ownDriver) {
    const row = await store.findSeasonRegistration(ownDriver.id);
    if (row) {
      const payment = await store.findPendingOrApprovedPayment(row.id);
      registration = {
        protocol: row.protocol,
        status: row.status,
        categorySlug: row.requestedCategoryId ? await store.findCategorySlug(row.requestedCategoryId) : null,
        paymentStatus: payment?.status ?? null,
        // Link com preço vencido não é oferecido: o próximo envio gera outro no valor atual.
        checkoutUrl: payment?.status === "pending" && payment.amountCents === feeCents ? payment.checkoutUrl : null,
        receiptUrl: payment?.receiptUrl ?? null,
        paidAmountCents: payment?.status === "approved" ? payment.amountCents : null,
      };
    }
  }

  return {
    season: {
      id: season.id,
      name: season.name,
      open: (isRegistrationOpen(season, now) && !full) || staff,
      full,
      feeCents,
      opensAt: pendingOpening(season, now),
      nextFee: upcomingFee(season, now),
    },
    terms: terms.map((term) => ({ id: term.id, kind: term.kind, title: term.title, content: term.content })),
    prefill: driver ? prefillFrom(driver) : {},
    registration,
  };
}

export async function startCheckout(
  deps: RegistrationDeps,
  user: RegistrationUser,
  body: unknown,
  origin: string,
  meta: { ip: string | null; userAgent: string | null },
): Promise<CheckoutResult> {
  const { store } = deps;
  const season = await store.findSeason2027();
  if (!season) return { closed: true };
  const now = deps.now();
  const staff = await store.isStaff(user.id);
  if (!isRegistrationOpen(season, now) && !staff) return { closed: true };
  const feeCents = currentFeeCents(season, now);

  // A tela mostrou um valor; se a taxa virou nesse meio-tempo, o piloto confirma o novo valor antes.
  const expected = (body as { expectedFeeCents?: unknown } | null)?.expectedFeeCents;
  if (typeof expected === "number" && expected !== feeCents) {
    return { errors: { fee: feeChangedMessage(feeCents) } };
  }

  const terms = await store.findTerms(season.id);
  const validation = validateRegistration(
    body,
    deps.now(),
    terms.map((term) => term.id),
  );
  if (!validation.ok) return { errors: validation.errors };
  const data = validation.data;

  const categoryId = await store.findCategoryIdBySlug(season.id, data.categorySlug);
  if (!categoryId) return { errors: { categorySlug: CHECKOUT_ERROR_CATEGORY } };

  const existing = await store.findDriverForSeason(user.id, season.id);
  if (existing && (await hasApprovedPayment(store, existing.id))) return { alreadyPaid: true };
  // Grid lotado: nenhum link novo. Quem já pagou cai no alreadyPaid acima.
  if (!staff && (await gridFull(store, season))) return { closed: true, full: true };

  const slug = existing ? existing.slug : await newDriverSlug(store, user.id, season.id, data.sportName);
  const driver = await store.saveDriver({
    ...(existing ? { id: existing.id } : {}),
    profileId: user.id,
    seasonId: season.id,
    slug,
    data,
    categoryId,
    email: user.email,
  });

  await store.recordAcceptances({
    termIds: terms.map((term) => term.id),
    userId: user.id,
    driverId: driver.id,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  let registration = await store.findSeasonRegistration(driver.id);
  if (!registration) {
    registration = await store.createSeasonRegistration({
      driverId: driver.id,
      categoryId,
      amountCents: feeCents,
    });
  } else if (registration.requestedCategoryId !== categoryId) {
    await store.updateRegistration(registration.id, { requestedCategoryId: categoryId });
  }

  let current = await store.findPendingOrApprovedPayment(registration.id);
  if (current?.status === "pending" && current.amountCents !== feeCents) {
    // Link gerado com outra taxa (lote promocional vencido ou teste): cancela e gera um novo.
    await store.cancelPendingPayment(current.id);
    current = null;
  }
  const payment =
    current ?? (await store.createPayment({ registrationId: registration.id, amountCents: feeCents }));
  // createPayment pode devolver um pagamento que outro envio já criou (índice de pagamento aberto).
  if (payment.status === "approved") return { alreadyPaid: true };
  if (payment.checkoutUrl) return { url: payment.checkoutUrl };

  const site = origin.replace(/\/$/, "");
  const { url } = await createCheckoutLink(deps.infinitePay, {
    orderNsu: payment.orderNsu,
    priceCents: payment.amountCents,
    description: DESCRIPTION,
    customer: customerFor(data, user),
    redirectUrl: `${site}/inscricao/retorno`,
    webhookUrl: `${site}/api/infinitepay/webhook`,
  });
  await store.savePaymentLink(payment.id, url);
  await store.updateRegistration(registration.id, { status: "payment_pending" });
  return { url };
}

export async function confirmPayment(
  deps: RegistrationDeps,
  fields: ConfirmationFields,
): Promise<ConfirmationStatus> {
  const payment = await deps.store.findPaymentByOrderNsu(fields.orderNsu);
  if (!payment) return "unknown_order";
  // Link cancelado (preço vencido) nunca aprova inscrição.
  if (payment.status === "cancelled") return "not_paid";

  const result = await checkPayment(deps.infinitePay, {
    orderNsu: fields.orderNsu,
    transactionNsu: fields.transactionNsu,
    slug: fields.slug,
  });
  if (!isConfirmedPayment(result, payment.amountCents)) return "not_paid";

  const status = await deps.store.confirmPayment({
    orderNsu: fields.orderNsu,
    transactionNsu: fields.transactionNsu,
    invoiceSlug: fields.slug,
    captureMethod: result.captureMethod,
    receiptUrl: fields.receiptUrl ?? null,
    paidAmountCents: result.paidAmount,
    payload: result,
  });
  // A transação já aprovou outro pedido: este nunca é aprovado.
  if (status === "duplicate_transaction" || status === "cancelled") return "not_paid";
  return status;
}

export type SlugKey = "slug" | "invoice_slug";

/**
 * Lê só os campos que a confirmação usa; o resto do corpo é ignorado.
 * O código da fatura vem do primeiro campo presente em slugKeys (ordem de preferência).
 */
export function parseConfirmation(body: unknown, slugKeys: readonly SlugKey[]): ConfirmationFields | null {
  if (typeof body !== "object" || body === null) return null;
  const raw = body as Record<string, unknown>;
  const orderNsu = raw.order_nsu;
  const transactionNsu = raw.transaction_nsu;
  const slug = slugKeys.map((key) => raw[key]).find(isShortString);
  if (!isShortString(orderNsu) || !isShortString(transactionNsu) || !slug) return null;
  return {
    orderNsu,
    transactionNsu,
    slug,
    receiptUrl: trustedReceiptUrl(raw.receipt_url),
  };
}

/** Comprovante só é guardado se for HTTPS em infinitepay.io (ou subdomínio); qualquer outra coisa vira null. */
export function trustedReceiptUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  if (host !== "infinitepay.io" && !host.endsWith(".infinitepay.io")) return null;
  return url.href;
}

async function gridFull(store: RegistrationStore, season: { id: string; limit: number | null }): Promise<boolean> {
  if (season.limit === null) return false;
  return (await store.countPaidRegistrations(season.id)) >= season.limit;
}

async function hasApprovedPayment(store: RegistrationStore, driverId: string): Promise<boolean> {
  const registration = await store.findSeasonRegistration(driverId);
  if (!registration) return false;
  const payment = await store.findPendingOrApprovedPayment(registration.id);
  return payment?.status === "approved";
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function newDriverSlug(
  store: RegistrationStore,
  profileId: string,
  seasonId: string,
  sportName: string,
): Promise<string> {
  const latest = await store.findLatestDriverForProfile(profileId);
  if (latest && !(await store.slugTaken(seasonId, latest.slug))) return latest.slug;

  const base = slugify(sportName) || "piloto";
  let candidate = base;
  for (let suffix = 2; await store.slugTaken(seasonId, candidate); suffix += 1) {
    candidate = `${base}-${suffix}`;
  }
  return candidate;
}

function customerFor(data: ValidRegistration, user: RegistrationUser): NonNullable<CheckoutLinkInput["customer"]> {
  if (data.minor && data.guardian) {
    return {
      name: data.guardian.fullName,
      email: data.guardian.email,
      phoneNumber: data.guardian.phone,
    };
  }
  return {
    name: data.fullName,
    ...(user.email ? { email: user.email } : {}),
    phoneNumber: data.whatsapp,
  };
}

function prefillFrom(driver: DriverRow): Partial<RegistrationInput> {
  return {
    fullName: driver.fullName,
    sportName: driver.sportName,
    cpf: driver.cpf ?? "",
    whatsapp: driver.whatsapp ?? "",
    birthDate: driver.birthDate ?? "",
    emergencyName: driver.emergencyName ?? "",
    emergencyPhone: driver.emergencyPhone ?? "",
    ...(driver.guardian ? { guardian: driver.guardian } : {}),
  };
}

function isShortString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_FIELD_LENGTH;
}

// ---------------------------------------------------------------------------
// Helpers das rotas: cliente de serviço, sessão e configuração. Nunca logam corpo nem chave.
// ---------------------------------------------------------------------------

export const UNAVAILABLE_MESSAGE = "Inscrição indisponível no momento.";

/** Texto seguro para log: nome e mensagem do erro, nunca corpo, cabeçalhos ou chave. */
export function describeError(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : "erro desconhecido";
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function adminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function paymentConfig(): InfinitePayConfig | null {
  const apiKey = process.env.INFINITEPAY_API_KEY;
  const handle = process.env.INFINITEPAY_HANDLE;
  if (!apiKey || !handle) return null;
  return { apiKey, handle };
}

export function siteOrigin(request: Request): string {
  return process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin;
}

export function clientIp(request: Request): string | null {
  const first = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first || null;
}

export async function requireUser(request: Request, admin: SupabaseClient): Promise<User | Response> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Entre na sua conta para continuar." }, 401);
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return json({ error: "Sua sessão expirou. Entre de novo." }, 401);
  return data.user;
}
