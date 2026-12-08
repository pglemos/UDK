import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  DriverRow,
  PaymentRow,
  RegistrationRow,
  RegistrationStore,
  SeasonRow,
  TermRow,
} from "./store";
import {
  confirmPayment,
  getRegistrationState,
  parseConfirmation,
  startCheckout,
  trustedReceiptUrl,
  type RegistrationDeps,
} from "./server";
import { POST as checkoutPost } from "../../app/api/inscricao/checkout/route";
import { POST as webhookPost } from "../../app/api/infinitepay/webhook/route";

const TODAY = new Date("2026-11-27T15:00:00Z");
const SITE = "https://site.test";
const FEE = 40000;

const ADULT_BODY = {
  fullName: "Pedro Silva",
  sportName: "Pedrinho",
  cpf: "529.982.247-25",
  whatsapp: "(11) 91234-5678",
  birthDate: "1990-05-10",
  emergencyName: "Maria Silva",
  emergencyPhone: "(11) 98765-4321",
  categorySlug: "insanos",
  acceptedTermIds: ["t-reg", "t-img"],
};

const MINOR_BODY = {
  ...ADULT_BODY,
  birthDate: "2012-03-01",
  guardian: {
    fullName: "Ana Silva",
    birthDate: "1980-01-02",
    cpf: "111.444.777-35",
    email: "ana@example.com",
    phone: "(11) 99999-0000",
  },
};

const USER = { id: "user-1", email: "pedro@example.com" };

class FakeStore implements RegistrationStore {
  season: SeasonRow | null = {
    id: "s27",
    name: "UDK 2027 · 1º semestre",
    status: "registration",
    feeCents: FEE,
    earlyFeeCents: null,
    earlyFeeFrom: null,
    earlyFeeUntil: null,
    opensAt: null,
    limit: null,
  };
  terms: TermRow[] = [
    { id: "t-reg", kind: "regulation", title: "Regulamento", content: "Texto do regulamento" },
    { id: "t-img", kind: "image_authorization", title: "Imagem", content: "Texto da imagem" },
  ];
  staff = false;
  /** Inscrições pagas de outros pilotos (fora deste armazenamento). */
  paidElsewhere = 0;
  transactions = new Map<string, string>();
  categories = new Map([
    ["insanos", "cat-insanos"],
    ["rapidos", "cat-rapidos"],
  ]);
  drivers: DriverRow[] = [];
  registrations: RegistrationRow[] = [];
  payments: PaymentRow[] = [];
  acceptances: { termId: string; userId: string; driverId: string }[] = [];
  rpcCalls = 0;
  private seq = 0;

  async findSeason2027() {
    return this.season;
  }
  async findTerms() {
    return this.terms;
  }
  async countPaidRegistrations() {
    return this.paidElsewhere + this.payments.filter((p) => p.status === "approved").length;
  }
  async isStaff() {
    return this.staff;
  }
  async findCategoryIdBySlug(_seasonId: string, slug: string) {
    return this.categories.get(slug) ?? null;
  }
  async findCategorySlug(categoryId: string) {
    for (const [slug, id] of this.categories) if (id === categoryId) return slug;
    return null;
  }
  async findLatestDriverForProfile(profileId: string) {
    const rows = this.drivers.filter((d) => d.profileId === profileId);
    return rows[rows.length - 1] ?? null;
  }
  async findDriverForSeason(profileId: string, seasonId: string) {
    return this.drivers.find((d) => d.profileId === profileId && d.seasonId === seasonId) ?? null;
  }
  async slugTaken(seasonId: string, slug: string, exceptDriverId?: string) {
    return this.drivers.some((d) => d.seasonId === seasonId && d.slug === slug && d.id !== exceptDriverId);
  }
  async saveDriver(input: Parameters<RegistrationStore["saveDriver"]>[0]): Promise<DriverRow> {
    const guardian = input.data.guardian
      ? {
          fullName: input.data.guardian.fullName,
          birthDate: input.data.guardian.birthDate,
          cpf: input.data.guardian.cpf,
          email: input.data.guardian.email,
          phone: input.data.guardian.phone,
        }
      : null;
    const existing = input.id ? this.drivers.find((d) => d.id === input.id) : undefined;
    const row: DriverRow = {
      id: existing?.id ?? `driver-${++this.seq}`,
      profileId: input.profileId,
      seasonId: input.seasonId,
      slug: input.slug,
      fullName: input.data.fullName,
      sportName: input.data.sportName,
      cpf: input.data.cpf,
      whatsapp: input.data.whatsapp,
      birthDate: input.data.birthDate,
      email: input.email,
      emergencyName: input.data.emergencyName,
      emergencyPhone: input.data.emergencyPhone,
      guardian,
      categoryId: input.categoryId,
    };
    if (existing) Object.assign(existing, row);
    else this.drivers.push(row);
    return row;
  }
  async recordAcceptances(input: { termIds: string[]; userId: string; driverId: string }) {
    for (const termId of input.termIds) {
      const duplicate = this.acceptances.some(
        (a) => a.termId === termId && a.userId === input.userId && a.driverId === input.driverId,
      );
      if (!duplicate) this.acceptances.push({ termId, userId: input.userId, driverId: input.driverId });
    }
  }
  async findSeasonRegistration(driverId: string) {
    return this.registrations.find((r) => r.driverId === driverId && r.status !== "cancelled") ?? null;
  }
  async createSeasonRegistration(input: { driverId: string; categoryId: string; amountCents: number }) {
    const row: RegistrationRow = {
      id: `reg-${++this.seq}`,
      protocol: `PROTO${this.seq}`,
      status: "draft",
      requestedCategoryId: input.categoryId,
      approvedCategoryId: null,
      driverId: input.driverId,
    };
    this.registrations.push(row);
    return row;
  }
  async updateRegistration(id: string, patch: { status?: string; requestedCategoryId?: string }) {
    const row = this.registrations.find((r) => r.id === id);
    if (!row) throw new Error("registration not found");
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.requestedCategoryId !== undefined) row.requestedCategoryId = patch.requestedCategoryId;
  }
  /** Quando true, a leitura prévia não enxerga um pagamento aberto (outro envio ainda não tinha gravado). */
  hideOpenPayments = false;

  private openPaymentFor(registrationId: string) {
    const rows = this.payments.filter(
      (p) => p.registrationId === registrationId && (p.status === "pending" || p.status === "approved"),
    );
    return rows[rows.length - 1] ?? null;
  }
  async findPendingOrApprovedPayment(registrationId: string) {
    if (this.hideOpenPayments) return null;
    return this.openPaymentFor(registrationId);
  }
  async createPayment(input: { registrationId: string; amountCents: number }) {
    // Espelha o índice payments_registration_open_idx: com pagamento aberto, devolve o existente.
    const open = this.openPaymentFor(input.registrationId);
    if (open) return open;
    const id = `pay-${++this.seq}`;
    const row: PaymentRow = {
      id,
      registrationId: input.registrationId,
      status: "pending",
      orderNsu: id,
      checkoutUrl: null,
      receiptUrl: null,
      amountCents: input.amountCents,
    };
    this.payments.push(row);
    return row;
  }
  async cancelPendingPayment(paymentId: string) {
    const row = this.payments.find((p) => p.id === paymentId);
    if (row && row.status === "pending") row.status = "cancelled";
  }
  async savePaymentLink(paymentId: string, checkoutUrl: string) {
    const row = this.payments.find((p) => p.id === paymentId);
    if (row) row.checkoutUrl = checkoutUrl;
  }
  async findPaymentByOrderNsu(orderNsu: string) {
    return this.payments.find((p) => p.orderNsu === orderNsu) ?? null;
  }
  async confirmPayment(input: {
    orderNsu: string;
    transactionNsu: string;
    receiptUrl: string | null;
  }): Promise<"approved" | "already_approved" | "unknown_order" | "duplicate_transaction" | "cancelled"> {
    this.rpcCalls += 1;
    const payment = this.payments.find((p) => p.orderNsu === input.orderNsu);
    if (!payment) return "unknown_order";
    if (payment.status === "approved") return "already_approved";
    const owner = this.transactions.get(input.transactionNsu);
    if (owner !== undefined && owner !== input.orderNsu) return "duplicate_transaction";
    this.transactions.set(input.transactionNsu, input.orderNsu);
    payment.status = "approved";
    payment.receiptUrl = input.receiptUrl;
    const registration = this.registrations.find((r) => r.id === payment.registrationId);
    if (registration && registration.status === "payment_pending") registration.status = "analysis";
    return "approved";
  }
}

type Paid = { success: boolean; paid: boolean; amount: number; paid_amount: number };

function makeDeps(store: FakeStore, options: { paid?: Partial<Paid> } = {}) {
  const paid: Paid = { success: true, paid: true, amount: FEE, paid_amount: FEE, ...options.paid };
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const href = String(url);
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    calls.push({ url: href, body });
    if (href.endsWith("/links")) {
      return Response.json({ url: "https://pay.test/abc" });
    }
    if (href.endsWith("/payment_check")) {
      return Response.json({ ...paid, installments: 1, capture_method: "pix" });
    }
    return new Response("not found", { status: 404 });
  });
  const deps: RegistrationDeps = {
    store,
    infinitePay: { apiKey: "test-key", handle: "test-handle", fetch: fetchMock as unknown as typeof fetch, baseUrl: "https://infinite.test" },
    now: () => TODAY,
  };
  return { deps, fetchMock, calls };
}

function callsTo<T extends { url: string }>(calls: T[], suffix: string): T[] {
  return calls.filter((c) => c.url.endsWith(suffix));
}

function firstCall<T>(calls: T[]): T {
  const call = calls[0];
  if (!call) throw new Error("expected an InfinitePay call");
  return call;
}

function onlyPayment(store: FakeStore): PaymentRow {
  const payment = store.payments[0];
  if (!payment) throw new Error("expected a payment");
  return payment;
}

const meta = { ip: "203.0.113.7", userAgent: "vitest" };

describe("registration server logic", () => {
  let store: FakeStore;

  beforeEach(() => {
    store = new FakeStore();
  });

  it("closed season returns closed", async () => {
    store.season = { ...store.season!, status: "draft" };
    const { deps, fetchMock } = makeDeps(store);
    const result = await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    expect(result).toEqual({ closed: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("admin can checkout while draft", async () => {
    store.season = { ...store.season!, status: "draft" };
    store.staff = true;
    const { deps } = makeDeps(store);
    const result = await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    expect(result).toEqual({ url: "https://pay.test/abc" });
  });

  it("getRegistrationState opens the season only for registration or staff", async () => {
    store.season = { ...store.season!, status: "draft" };
    const { deps } = makeDeps(store);
    expect((await getRegistrationState(deps, USER)).season?.open).toBe(false);
    store.staff = true;
    expect((await getRegistrationState(deps, USER)).season?.open).toBe(true);
  });

  it("invalid body returns errors", async () => {
    const { deps, fetchMock } = makeDeps(store);
    const result = await startCheckout(deps, USER, {}, SITE, meta);
    expect(result).toMatchObject({ errors: expect.objectContaining({ fullName: expect.any(String) }) });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates payment, link and payment_pending", async () => {
    const { deps, calls } = makeDeps(store);
    const result = await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    expect(result).toEqual({ url: "https://pay.test/abc" });

    const links = callsTo(calls, "/links");
    expect(links).toHaveLength(1);
    const link = firstCall(links).body;
    const items = link.items as { price: number; description: string }[];
    expect(items[0]?.price).toBe(40000);
    expect(items[0]?.description).toBe("Inscrição Ultras do Kart 2027 · 1º semestre");
    expect(link.redirect_url).toBe(`${SITE}/inscricao/retorno`);
    expect(link.webhook_url).toBe(`${SITE}/api/infinitepay/webhook`);

    expect(store.payments).toHaveLength(1);
    expect(onlyPayment(store).checkoutUrl).toBe("https://pay.test/abc");
    expect(store.registrations[0]?.status).toBe("payment_pending");
    expect(store.acceptances.map((a) => a.termId).sort()).toEqual(["t-img", "t-reg"]);
  });

  it("reuses pending payment and link", async () => {
    const { deps, calls } = makeDeps(store);
    const first = await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    const second = await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    expect(second).toEqual(first);
    expect(callsTo(calls, "/links")).toHaveLength(1);
    expect(store.payments).toHaveLength(1);
  });

  it("duplicate submit reuses the open payment that already has a link", async () => {
    const { deps, calls } = makeDeps(store);
    const first = await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    // A segunda requisição não enxerga o pagamento aberto na leitura prévia (corrida).
    store.hideOpenPayments = true;
    const second = await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    expect(second).toEqual(first);
    expect(callsTo(calls, "/links")).toHaveLength(1);
    expect(store.payments).toHaveLength(1);
  });

  it("resubmit after payment writes nothing and skips InfinitePay", async () => {
    const { deps, fetchMock } = makeDeps(store);
    await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    await confirmPayment(deps, { orderNsu: onlyPayment(store).orderNsu, transactionNsu: "tx-1", slug: "udk" });
    const snapshot = () =>
      JSON.stringify({
        drivers: store.drivers,
        registrations: store.registrations,
        payments: store.payments,
        acceptances: store.acceptances,
      });
    const before = snapshot();
    fetchMock.mockClear();

    const result = await startCheckout(
      deps,
      USER,
      { ...ADULT_BODY, fullName: "Outro Nome Completo", whatsapp: "(21) 90000-1111", categorySlug: "rapidos" },
      SITE,
      meta,
    );
    expect(result).toEqual({ alreadyPaid: true });
    expect(snapshot()).toBe(before);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns alreadyPaid when the payment is approved", async () => {
    const { deps, calls } = makeDeps(store);
    await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    await confirmPayment(deps, { orderNsu: onlyPayment(store).orderNsu, transactionNsu: "tx-1", slug: "udk" });
    const result = await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    expect(result).toEqual({ alreadyPaid: true });
    expect(callsTo(calls, "/links")).toHaveLength(1);
  });

  it("minor uses guardian as customer", async () => {
    const { deps, calls } = makeDeps(store);
    const result = await startCheckout(deps, USER, MINOR_BODY, SITE, meta);
    expect(result).toEqual({ url: "https://pay.test/abc" });
    const customer = firstCall(callsTo(calls, "/links")).body.customer as { name: string; email: string };
    expect(customer.name).toBe("Ana Silva");
    expect(customer.email).toBe("ana@example.com");
  });

  it("returning 2026 driver keeps slug and gets new 2027 row", async () => {
    store.drivers.push({
      id: "driver-2026",
      profileId: USER.id,
      seasonId: "s26",
      slug: "pedrinho-2026",
      fullName: "Pedro Silva",
      sportName: "Pedrinho",
      cpf: "52998224725",
      whatsapp: "+5511912345678",
      birthDate: "1990-05-10",
      email: USER.email,
      emergencyName: "Maria Silva",
      emergencyPhone: "+5511987654321",
      guardian: null,
      categoryId: "cat-old",
    });
    const { deps } = makeDeps(store);
    await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    const row2027 = store.drivers.find((d) => d.seasonId === "s27");
    expect(row2027?.slug).toBe("pedrinho-2026");
    expect(store.drivers).toHaveLength(2);
  });

  it("webhook ignores body and rejects unpaid", async () => {
    const { deps } = makeDeps(store, { paid: { paid: false } });
    await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    const orderNsu = onlyPayment(store).orderNsu;
    const result = await confirmPayment(deps, { orderNsu, transactionNsu: "tx-1", slug: "udk" });
    expect(result).toBe("not_paid");
    expect(store.rpcCalls).toBe(0);
    expect(onlyPayment(store).status).toBe("pending");
  });

  it("unknown order returns unknown_order without calling InfinitePay", async () => {
    const { deps, fetchMock } = makeDeps(store);
    const result = await confirmPayment(deps, { orderNsu: "nope", transactionNsu: "tx-1", slug: "udk" });
    expect(result).toBe("unknown_order");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("transaction reused by another order is not approved", async () => {
    const { deps } = makeDeps(store);
    await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    const firstOrder = onlyPayment(store).orderNsu;
    expect(await confirmPayment(deps, { orderNsu: firstOrder, transactionNsu: "tx-1", slug: "udk" })).toBe("approved");

    await startCheckout(deps, { id: "user-2", email: "outra@example.com" }, ADULT_BODY, SITE, meta);
    const secondOrder = store.payments.find((p) => p.orderNsu !== firstOrder)?.orderNsu;
    expect(secondOrder).toBeDefined();
    expect(await confirmPayment(deps, { orderNsu: secondOrder!, transactionNsu: "tx-1", slug: "udk" })).toBe("not_paid");
    expect(store.payments.find((p) => p.orderNsu === secondOrder)?.status).toBe("pending");
  });

  it("confirm twice", async () => {
    const { deps } = makeDeps(store);
    await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    const orderNsu = onlyPayment(store).orderNsu;
    expect(await confirmPayment(deps, { orderNsu, transactionNsu: "tx-1", slug: "udk" })).toBe("approved");
    expect(await confirmPayment(deps, { orderNsu, transactionNsu: "tx-1", slug: "udk" })).toBe("already_approved");
  });

  it("amount mismatch is not paid", async () => {
    const { deps } = makeDeps(store, { paid: { amount: 100, paid_amount: 100 } });
    await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    const result = await confirmPayment(deps, { orderNsu: onlyPayment(store).orderNsu, transactionNsu: "tx-1", slug: "udk" });
    expect(result).toBe("not_paid");
    expect(store.rpcCalls).toBe(0);
  });
});

describe("calendário e taxa 2027·1", () => {
  // Abre 10/12 00:00; R$ 400 até 20/12 23:59:59; depois R$ 450 (horário de Brasília).
  const CALENDAR = {
    status: "registration",
    feeCents: 45000,
    earlyFeeCents: 40000,
    earlyFeeFrom: null,
    earlyFeeUntil: "2026-12-21T00:00:00-03:00",
    opensAt: "2026-12-10T00:00:00-03:00",
  };
  let store: FakeStore;

  function depsAt(iso: string, amount: number) {
    const made = makeDeps(store, { paid: { amount, paid_amount: amount } });
    made.deps.now = () => new Date(iso);
    return made;
  }

  beforeEach(() => {
    store = new FakeStore();
    store.season = { ...store.season!, ...CALENDAR };
  });

  it("fica fechada antes de 10/12 e avisa a abertura", async () => {
    const { deps, fetchMock } = depsAt("2026-12-09T23:59:00-03:00", 40000);
    expect(await startCheckout(deps, USER, ADULT_BODY, SITE, meta)).toEqual({ closed: true });
    expect(fetchMock).not.toHaveBeenCalled();
    const state = await getRegistrationState(deps, USER);
    expect(state.season?.open).toBe(false);
    expect(state.season?.opensAt).toBe("2026-12-10T03:00:00.000Z");
  });

  it("cobra R$ 400 no período promocional e avisa os R$ 450", async () => {
    const { deps, calls } = depsAt("2026-12-20T23:59:00-03:00", 40000);
    const state = await getRegistrationState(deps, USER);
    expect(state.season).toMatchObject({ open: true, feeCents: 40000, nextFee: { cents: 45000 } });
    await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    const items = firstCall(callsTo(calls, "/links")).body.items as { price: number }[];
    expect(items[0]?.price).toBe(40000);
    expect(onlyPayment(store).amountCents).toBe(40000);
  });

  it("cobra R$ 450 a partir de 21/12 00:00", async () => {
    const { deps, calls } = depsAt("2026-12-21T00:00:00-03:00", 45000);
    expect((await getRegistrationState(deps, USER)).season).toMatchObject({ feeCents: 45000, nextFee: null });
    await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    const items = firstCall(callsTo(calls, "/links")).body.items as { price: number }[];
    expect(items[0]?.price).toBe(45000);
  });

  it("link de R$ 400 não pago é trocado por um de R$ 450 depois do prazo", async () => {
    await startCheckout(depsAt("2026-12-20T22:00:00-03:00", 40000).deps, USER, ADULT_BODY, SITE, meta);
    const later = depsAt("2026-12-22T10:00:00-03:00", 45000);
    expect((await getRegistrationState(later.deps, USER)).registration?.checkoutUrl).toBeNull();
    await startCheckout(later.deps, USER, ADULT_BODY, SITE, meta);
    expect(store.payments.map((p) => [p.status, p.amountCents])).toEqual([
      ["cancelled", 40000],
      ["pending", 45000],
    ]);
  });

  it("link cancelado nunca aprova a inscrição", async () => {
    await startCheckout(depsAt("2026-12-20T22:00:00-03:00", 40000).deps, USER, ADULT_BODY, SITE, meta);
    await startCheckout(depsAt("2026-12-22T10:00:00-03:00", 45000).deps, USER, ADULT_BODY, SITE, meta);
    const old = store.payments[0]!;
    const { deps } = depsAt("2026-12-22T10:05:00-03:00", 40000);
    expect(await confirmPayment(deps, { orderNsu: old.orderNsu, transactionNsu: "tx-old", slug: "s" })).toBe("not_paid");
    expect(old.status).toBe("cancelled");
    expect(store.rpcCalls).toBe(0);
  });

  it("link de R$ 400 pago logo depois da virada continua valendo", async () => {
    await startCheckout(depsAt("2026-12-20T23:58:00-03:00", 40000).deps, USER, ADULT_BODY, SITE, meta);
    const { deps } = depsAt("2026-12-21T00:03:00-03:00", 40000);
    const payment = onlyPayment(store);
    expect(await confirmPayment(deps, { orderNsu: payment.orderNsu, transactionNsu: "tx-1", slug: "s" })).toBe("approved");
    expect((await getRegistrationState(deps, USER)).registration?.paidAmountCents).toBe(40000);
  });

  it("link de R$ 450 de antes do desconto vira link de R$ 400 em 10/12", async () => {
    store.season = { ...store.season!, opensAt: "2026-12-08T15:00:00-03:00", earlyFeeFrom: "2026-12-10T00:00:00-03:00" };
    await startCheckout(depsAt("2026-12-09T20:00:00-03:00", 45000).deps, USER, ADULT_BODY, SITE, meta);
    await startCheckout(depsAt("2026-12-10T08:00:00-03:00", 40000).deps, USER, ADULT_BODY, SITE, meta);
    expect(store.payments.map((p) => [p.status, p.amountCents])).toEqual([
      ["cancelled", 45000],
      ["pending", 40000],
    ]);
  });

  it("taxa virou com a tela aberta: pede confirmação do novo valor", async () => {
    const { deps, fetchMock } = depsAt("2026-12-21T00:00:30-03:00", 45000);
    const result = await startCheckout(deps, USER, { ...ADULT_BODY, expectedFeeCents: 40000 }, SITE, meta);
    expect(result).toEqual({ errors: { fee: "A taxa agora é R$ 450. Confira o valor e pague de novo." } });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.payments).toHaveLength(0);
  });
});

describe("limite de vagas", () => {
  let store: FakeStore;
  beforeEach(() => {
    store = new FakeStore();
    store.season = { ...store.season!, limit: 60 };
  });

  it("aceita a 60ª inscrição", async () => {
    store.paidElsewhere = 59;
    const { deps } = makeDeps(store);
    expect((await getRegistrationState(deps, USER)).season).toMatchObject({ open: true, full: false });
    expect(await startCheckout(deps, USER, ADULT_BODY, SITE, meta)).toEqual({ url: "https://pay.test/abc" });
  });

  it("com 60 pagas fecha e não gera link", async () => {
    store.paidElsewhere = 60;
    const { deps, fetchMock } = makeDeps(store);
    expect((await getRegistrationState(deps, USER)).season).toMatchObject({ open: false, full: true });
    expect(await startCheckout(deps, USER, ADULT_BODY, SITE, meta)).toEqual({ closed: true, full: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.payments).toHaveLength(0);
  });

  it("quem já pagou continua vendo a inscrição com o grid lotado", async () => {
    const { deps } = makeDeps(store);
    await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    const payment = onlyPayment(store);
    await confirmPayment(deps, { orderNsu: payment.orderNsu, transactionNsu: "tx-1", slug: "s" });
    store.paidElsewhere = 60;
    expect(await startCheckout(deps, USER, ADULT_BODY, SITE, meta)).toEqual({ alreadyPaid: true });
    expect((await getRegistrationState(deps, USER)).registration?.paymentStatus).toBe("approved");
  });

  it("link aberto pago depois de lotar é aprovado (dinheiro já entrou)", async () => {
    const { deps } = makeDeps(store);
    await startCheckout(deps, USER, ADULT_BODY, SITE, meta);
    store.paidElsewhere = 60;
    const payment = onlyPayment(store);
    expect(await confirmPayment(deps, { orderNsu: payment.orderNsu, transactionNsu: "tx-2", slug: "s" })).toBe("approved");
  });

  it("organização entra mesmo com o grid lotado", async () => {
    store.paidElsewhere = 60;
    store.staff = true;
    const { deps } = makeDeps(store);
    expect(await startCheckout(deps, USER, ADULT_BODY, SITE, meta)).toEqual({ url: "https://pay.test/abc" });
  });
});

describe("trusted receipt url", () => {
  it.each([
    "https://pay.infinitepay.io/receipt/abc",
    "https://comprovante.infinitepay.io/x",
  ])("keeps infinitepay https url %s", (value) => {
    expect(trustedReceiptUrl(value)).toBe(value);
  });

  it.each([
    "http://infinitepay.io/receipt/abc",
    "https://evil.com/receipt",
    "https://infinitepay.io.evil.com/receipt",
    "not a url",
    "",
    42,
  ])("drops untrusted value %j", (value) => {
    expect(trustedReceiptUrl(value)).toBeNull();
  });

  it("parseConfirmation stores only a trusted receipt", () => {
    const fields = parseConfirmation(
      { order_nsu: "o", transaction_nsu: "t", slug: "s", receipt_url: "https://evil.com/r" },
      ["slug"],
    );
    expect(fields?.receiptUrl).toBeNull();
  });

  it("parseConfirmation accepts invoice_slug", () => {
    const fields = parseConfirmation(
      { order_nsu: "o", transaction_nsu: "t", invoice_slug: "inv" },
      ["invoice_slug", "slug"],
    );
    expect(fields).toMatchObject({ orderNsu: "o", transactionNsu: "t", slug: "inv" });
  });

  it("parseConfirmation accepts slug", () => {
    const fields = parseConfirmation({ order_nsu: "o", transaction_nsu: "t", slug: "s" }, ["invoice_slug", "slug"]);
    expect(fields).toMatchObject({ orderNsu: "o", transactionNsu: "t", slug: "s" });
  });

  it("parseConfirmation prefers invoice_slug when both are present", () => {
    const fields = parseConfirmation(
      { order_nsu: "o", transaction_nsu: "t", invoice_slug: "inv", slug: "s" },
      ["invoice_slug", "slug"],
    );
    expect(fields?.slug).toBe("inv");
  });

  it("parseConfirmation rejects a body with neither slug key", () => {
    expect(parseConfirmation({ order_nsu: "o", transaction_nsu: "t" }, ["invoice_slug", "slug"])).toBeNull();
  });
});

describe("registration routes", () => {
  const originalEnv = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.test";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
  });

  afterEach(() => {
    if (originalEnv.url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalEnv.url;
    if (originalEnv.key === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalEnv.key;
    vi.unstubAllGlobals();
  });

  it("webhook returns 400 on missing fields", async () => {
    const response = await webhookPost(
      new Request("https://site.test/api/infinitepay/webhook", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ order_nsu: "abc" }),
      }),
    );
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("webhook returns 400 when neither slug key is present", async () => {
    const response = await webhookPost(
      new Request("https://site.test/api/infinitepay/webhook", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ order_nsu: "abc", transaction_nsu: "tx-1" }),
      }),
    );
    expect(response.status).toBe(400);
  });

  it("checkout requires session", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const response = await checkoutPost(
      new Request("https://site.test/api/inscricao/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(ADULT_BODY),
      }),
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
