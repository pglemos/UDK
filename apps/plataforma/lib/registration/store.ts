import type { SupabaseClient } from "@supabase/supabase-js";
import type { GuardianData, ValidRegistration } from "./rules";

/**
 * Persistência da inscrição, atrás de uma interface para que a lógica em server.ts
 * seja testada com um armazenamento em memória. Toda consulta ignora linhas apagadas.
 */

/** Papéis que entram na inscrição com a temporada ainda fechada. `tester` só serve para isso. */
const EARLY_ACCESS_ROLES = new Set(["admin", "organization", "tester"]);

export function canEnterBeforeOpening(roles: { role?: unknown; expires_at?: unknown }[], now: number): boolean {
  return roles.some(
    (row) =>
      EARLY_ACCESS_ROLES.has(String(row.role)) &&
      (!row.expires_at || new Date(String(row.expires_at)).getTime() > now),
  );
}

export type SeasonRow = {
  id: string;
  name: string;
  status: string;
  /** Taxa cheia (registration_fee_cents). A taxa do momento sai de pricing.ts. */
  feeCents: number;
  earlyFeeCents: number | null;
  earlyFeeFrom: string | null;
  earlyFeeUntil: string | null;
  opensAt: string | null;
  /** Máximo de inscrições pagas; null = sem limite. */
  limit: number | null;
};
export type TermRow = { id: string; kind: "regulation" | "image_authorization"; title: string; content: string };
export type DriverRow = {
  id: string;
  profileId: string;
  seasonId: string;
  slug: string;
  fullName: string;
  sportName: string;
  cpf: string | null;
  whatsapp: string | null;
  birthDate: string | null;
  email: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  guardian: GuardianData | null;
  categoryId: string | null;
};
export type RegistrationRow = {
  id: string;
  protocol: string;
  status: string;
  requestedCategoryId: string | null;
  approvedCategoryId: string | null;
  driverId: string;
};
export type PaymentRow = {
  id: string;
  registrationId: string;
  status: string;
  orderNsu: string;
  checkoutUrl: string | null;
  receiptUrl: string | null;
  amountCents: number;
};

export interface RegistrationStore {
  findSeason2027(): Promise<SeasonRow | null>;
  findTerms(seasonId: string): Promise<TermRow[]>;
  isStaff(userId: string): Promise<boolean>;
  /** Inscrições com pagamento aprovado na temporada. */
  countPaidRegistrations(seasonId: string): Promise<number>;
  findCategoryIdBySlug(seasonId: string, slug: string): Promise<string | null>;
  findLatestDriverForProfile(profileId: string): Promise<DriverRow | null>;
  findDriverForSeason(profileId: string, seasonId: string): Promise<DriverRow | null>;
  slugTaken(seasonId: string, slug: string, exceptDriverId?: string): Promise<boolean>;
  saveDriver(input: {
    id?: string;
    profileId: string;
    seasonId: string;
    slug: string;
    data: ValidRegistration;
    categoryId: string;
    email: string | null;
  }): Promise<DriverRow>;
  recordAcceptances(input: {
    termIds: string[];
    userId: string;
    driverId: string;
    ip: string | null;
    userAgent: string | null;
  }): Promise<void>;
  findSeasonRegistration(driverId: string): Promise<RegistrationRow | null>;
  createSeasonRegistration(input: { driverId: string; categoryId: string; amountCents: number }): Promise<RegistrationRow>;
  updateRegistration(id: string, patch: { status?: string; requestedCategoryId?: string }): Promise<void>;
  findPendingOrApprovedPayment(registrationId: string): Promise<PaymentRow | null>;
  /** Cancela um pagamento ainda pendente (link com preço que não vale mais). */
  cancelPendingPayment(paymentId: string): Promise<void>;
  createPayment(input: { registrationId: string; amountCents: number }): Promise<PaymentRow>;
  savePaymentLink(paymentId: string, checkoutUrl: string): Promise<void>;
  findPaymentByOrderNsu(orderNsu: string): Promise<PaymentRow | null>;
  confirmPayment(input: {
    orderNsu: string;
    transactionNsu: string;
    invoiceSlug: string;
    captureMethod: "pix" | "credit_card" | null;
    receiptUrl: string | null;
    paidAmountCents: number;
    payload: unknown;
  }): Promise<"approved" | "already_approved" | "unknown_order" | "duplicate_transaction" | "cancelled">;
  findCategorySlug(categoryId: string): Promise<string | null>;
}

type Row = Record<string, unknown>;

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(`Supabase: ${result.error.message}`);
  return result.data;
}

const DRIVER_COLUMNS =
  "id,profile_id,season_id,slug,full_name,sport_name,cpf,whatsapp,birth_date,email,emergency_contact_name,emergency_contact_phone,guardian_full_name,guardian_birth_date,guardian_cpf,guardian_email,guardian_phone,category_id";

const REGISTRATION_COLUMNS = "id,protocol,status,requested_category_id,approved_category_id,driver_id";
const PAYMENT_COLUMNS = "id,registration_id,status,order_nsu,checkout_url,receipt_url,amount_cents";

function str(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function toDriver(row: Row): DriverRow {
  const g = {
    fullName: str(row.guardian_full_name),
    birthDate: str(row.guardian_birth_date),
    cpf: str(row.guardian_cpf),
    email: str(row.guardian_email),
    phone: str(row.guardian_phone),
  };
  // Responsável só existe com as cinco colunas preenchidas.
  const guardian: GuardianData | null =
    g.fullName && g.birthDate && g.cpf && g.email && g.phone
      ? { fullName: g.fullName, birthDate: g.birthDate, cpf: g.cpf, email: g.email, phone: g.phone }
      : null;
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    seasonId: String(row.season_id),
    slug: String(row.slug),
    fullName: String(row.full_name),
    sportName: String(row.sport_name),
    cpf: str(row.cpf),
    whatsapp: str(row.whatsapp),
    birthDate: str(row.birth_date),
    email: str(row.email),
    emergencyName: str(row.emergency_contact_name),
    emergencyPhone: str(row.emergency_contact_phone),
    guardian,
    categoryId: str(row.category_id),
  };
}

function toRegistration(row: Row): RegistrationRow {
  return {
    id: String(row.id),
    protocol: String(row.protocol),
    status: String(row.status),
    requestedCategoryId: str(row.requested_category_id),
    approvedCategoryId: str(row.approved_category_id),
    driverId: String(row.driver_id),
  };
}

function toPayment(row: Row): PaymentRow {
  return {
    id: String(row.id),
    registrationId: String(row.registration_id),
    status: String(row.status),
    orderNsu: String(row.order_nsu),
    checkoutUrl: str(row.checkout_url),
    receiptUrl: str(row.receipt_url),
    amountCents: Number(row.amount_cents),
  };
}

const UNIQUE_VIOLATION = "23505";

export function createSupabaseStore(admin: SupabaseClient): RegistrationStore {
  async function openPayment(registrationId: string): Promise<PaymentRow | null> {
    const data = check(
      await admin
        .from("payments")
        .select(PAYMENT_COLUMNS)
        .eq("registration_id", registrationId)
        .in("status", ["pending", "approved"])
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    );
    return data ? toPayment(data as Row) : null;
  }

  async function driverBy(match: Record<string, string>, newest: boolean): Promise<DriverRow | null> {
    let query = admin.from("drivers").select(DRIVER_COLUMNS).is("deleted_at", null);
    for (const [column, value] of Object.entries(match)) query = query.eq(column, value);
    const limited = newest
      ? query.order("created_at", { ascending: false }).limit(1)
      : query.limit(1);
    const data = check(await limited.maybeSingle());
    return data ? toDriver(data as Row) : null;
  }

  return {
    async findSeason2027() {
      const data = check(
        await admin
          .from("seasons")
          .select("id,name,status,registration_fee_cents,early_fee_cents,early_fee_from,early_fee_until,registration_opens_at,registration_limit,championships!inner(slug)")
          .eq("championships.slug", "udk")
          .eq("year", 2027)
          .eq("semester", 1)
          .is("deleted_at", null)
          .maybeSingle(),
      );
      if (!data) return null;
      const row = data as Row;
      return {
        id: String(row.id),
        name: String(row.name),
        status: String(row.status),
        feeCents: Number(row.registration_fee_cents),
        earlyFeeCents: row.early_fee_cents === null || row.early_fee_cents === undefined ? null : Number(row.early_fee_cents),
        earlyFeeFrom: row.early_fee_from ? String(row.early_fee_from) : null,
        earlyFeeUntil: row.early_fee_until ? String(row.early_fee_until) : null,
        opensAt: row.registration_opens_at ? String(row.registration_opens_at) : null,
        limit: row.registration_limit === null || row.registration_limit === undefined ? null : Number(row.registration_limit),
      };
    },

    async findTerms(seasonId) {
      const data = check(
        await admin
          .from("terms")
          .select("id,kind,title,content")
          .eq("season_id", seasonId)
          .eq("status", "published")
          .eq("required", true)
          .in("kind", ["regulation", "image_authorization"])
          .is("deleted_at", null)
          .order("kind", { ascending: true }),
      );
      return (data as Row[]).map((row) => ({
        id: String(row.id),
        kind: row.kind as TermRow["kind"],
        title: String(row.title),
        content: String(row.content),
      }));
    },

    async countPaidRegistrations(seasonId) {
      const data = check(await admin.rpc("season_paid_registrations", { p_season_id: seasonId }));
      return Number(data ?? 0);
    },

    async isStaff(userId) {
      const data = check(
        await admin.from("user_roles").select("role,expires_at").eq("user_id", userId).is("deleted_at", null),
      );
      return canEnterBeforeOpening(data as Row[], Date.now());
    },

    async findCategoryIdBySlug(seasonId, slug) {
      const data = check(
        await admin.from("categories").select("id").eq("season_id", seasonId).eq("slug", slug).is("deleted_at", null).maybeSingle(),
      );
      return data ? String((data as Row).id) : null;
    },

    async findCategorySlug(categoryId) {
      const data = check(
        await admin.from("categories").select("slug").eq("id", categoryId).is("deleted_at", null).maybeSingle(),
      );
      return data ? String((data as Row).slug) : null;
    },

    async findLatestDriverForProfile(profileId) {
      return driverBy({ profile_id: profileId }, true);
    },

    async findDriverForSeason(profileId, seasonId) {
      return driverBy({ profile_id: profileId, season_id: seasonId }, false);
    },

    async slugTaken(seasonId, slug, exceptDriverId) {
      let query = admin.from("drivers").select("id").eq("season_id", seasonId).eq("slug", slug).is("deleted_at", null);
      if (exceptDriverId) query = query.neq("id", exceptDriverId);
      const data = check(await query.limit(1));
      return (data as Row[]).length > 0;
    },

    async saveDriver(input) {
      const guardian = input.data.guardian;
      const fields = {
        profile_id: input.profileId,
        season_id: input.seasonId,
        category_id: input.categoryId,
        slug: input.slug,
        full_name: input.data.fullName,
        sport_name: input.data.sportName,
        cpf: input.data.cpf,
        whatsapp: input.data.whatsapp,
        birth_date: input.data.birthDate,
        email: input.email,
        emergency_contact_name: input.data.emergencyName,
        emergency_contact_phone: input.data.emergencyPhone,
        guardian_full_name: guardian?.fullName ?? null,
        guardian_birth_date: guardian?.birthDate ?? null,
        guardian_cpf: guardian?.cpf ?? null,
        guardian_email: guardian?.email ?? null,
        guardian_phone: guardian?.phone ?? null,
      };
      if (input.id) {
        const data = check(
          await admin.from("drivers").update(fields).eq("id", input.id).select(DRIVER_COLUMNS).single(),
        );
        return toDriver(data as Row);
      }
      const data = check(
        await admin
          .from("drivers")
          .insert({
            ...fields,
            status: "pending",
            public_profile: false,
            regulation_acknowledged: true,
            image_authorized: true,
          })
          .select(DRIVER_COLUMNS)
          .single(),
      );
      return toDriver(data as Row);
    },

    async recordAcceptances(input) {
      for (const termId of input.termIds) {
        // Índice único em expressão (term_id, user_id, coalesce(driver_id)): não serve de onConflict.
        const { error } = await admin.from("term_acceptances").insert({
          term_id: termId,
          user_id: input.userId,
          driver_id: input.driverId,
          ip_address: input.ip,
          user_agent: input.userAgent,
        });
        if (error && error.code !== UNIQUE_VIOLATION) throw new Error(`Supabase: ${error.message}`);
      }
    },

    async findSeasonRegistration(driverId) {
      const data = check(
        await admin
          .from("registrations")
          .select(REGISTRATION_COLUMNS)
          .eq("driver_id", driverId)
          .eq("kind", "season")
          .neq("status", "cancelled")
          .is("deleted_at", null)
          .maybeSingle(),
      );
      return data ? toRegistration(data as Row) : null;
    },

    async createSeasonRegistration(input) {
      const data = check(
        await admin
          .from("registrations")
          .insert({
            driver_id: input.driverId,
            kind: "season",
            requested_category_id: input.categoryId,
            amount_cents: input.amountCents,
            status: "draft",
          })
          .select(REGISTRATION_COLUMNS)
          .single(),
      );
      return toRegistration(data as Row);
    },

    async updateRegistration(id, patch) {
      const fields: Row = {};
      if (patch.status !== undefined) fields.status = patch.status;
      if (patch.requestedCategoryId !== undefined) fields.requested_category_id = patch.requestedCategoryId;
      check(await admin.from("registrations").update(fields).eq("id", id));
    },

    async findPendingOrApprovedPayment(registrationId) {
      return openPayment(registrationId);
    },

    async createPayment(input) {
      // O id também é o order_nsu: a InfinitePay recebe esse identificador no link.
      const id = crypto.randomUUID();
      const result = await admin
        .from("payments")
        .insert({
          id,
          registration_id: input.registrationId,
          amount_cents: input.amountCents,
          status: "pending",
          provider: "infinitepay",
          order_nsu: id,
        })
        .select(PAYMENT_COLUMNS)
        .single();
      if (result.error?.code === UNIQUE_VIOLATION) {
        // Já existe pagamento aberto para a inscrição (envio repetido): devolve esse.
        const existing = await openPayment(input.registrationId);
        if (existing) return existing;
      }
      return toPayment(check(result) as Row);
    },

    async cancelPendingPayment(paymentId) {
      check(await admin.from("payments").update({ status: "cancelled" }).eq("id", paymentId).eq("status", "pending"));
    },

    async savePaymentLink(paymentId, checkoutUrl) {
      check(await admin.from("payments").update({ checkout_url: checkoutUrl }).eq("id", paymentId));
    },

    async findPaymentByOrderNsu(orderNsu) {
      const data = check(
        await admin.from("payments").select(PAYMENT_COLUMNS).eq("order_nsu", orderNsu).is("deleted_at", null).maybeSingle(),
      );
      return data ? toPayment(data as Row) : null;
    },

    async confirmPayment(input) {
      const data = check(
        await admin.rpc("confirm_registration_payment", {
          p_order_nsu: input.orderNsu,
          p_transaction_nsu: input.transactionNsu,
          p_invoice_slug: input.invoiceSlug,
          p_capture_method: input.captureMethod,
          p_receipt_url: input.receiptUrl,
          p_paid_amount_cents: input.paidAmountCents,
          p_payload: input.payload,
        }),
      );
      if (
        data !== "approved" &&
        data !== "already_approved" &&
        data !== "unknown_order" &&
        data !== "duplicate_transaction" &&
        data !== "cancelled"
      ) {
        throw new Error("Supabase: confirm_registration_payment devolveu um estado inesperado");
      }
      return data;
    },
  };
}
