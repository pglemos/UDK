import { afterEach, describe, expect, it, vi } from "vitest";
import { handleCredential } from "../../../../lib/registration/credential";
import { wordmarkDataUrl } from "../../../../lib/registration/wordmark";
import type { RegistrationStore } from "../../../../lib/registration/store";
import { json } from "../../../../lib/registration/server";
import { GET } from "./route";

const user = { id: "user-1", email: "piloto@example.com" };

function fakeStore(overrides: Partial<RegistrationStore> = {}): RegistrationStore {
  const base: Partial<RegistrationStore> = {
    findSeason2027: async () => ({ id: "season-1", name: "2027 · 1º semestre", status: "registration", feeCents: 40000, earlyFeeCents: null, earlyFeeFrom: null, earlyFeeUntil: null, opensAt: null, limit: null }),
    findDriverForSeason: async () => ({
      id: "driver-1",
      profileId: "user-1",
      seasonId: "season-1",
      slug: "piloto-teste",
      fullName: "Piloto Teste da Silva",
      sportName: "Piloto Teste",
      cpf: null,
      whatsapp: null,
      birthDate: null,
      email: null,
      emergencyName: null,
      emergencyPhone: null,
      guardian: null,
      categoryId: "cat-insanos",
    }),
    findSeasonRegistration: async () => ({
      id: "reg-1",
      protocol: "UDK-2027-0001",
      status: "approved",
      requestedCategoryId: "cat-insanos",
      approvedCategoryId: null,
      driverId: "driver-1",
    }),
    findCategorySlug: async (categoryId) => (categoryId === "cat-rapidos" ? "rapidos" : "insanos"),
    findPendingOrApprovedPayment: async () => ({
      id: "pay-1",
      registrationId: "reg-1",
      status: "approved",
      orderNsu: "order-1",
      checkoutUrl: null,
      receiptUrl: null,
      amountCents: 40000,
    }),
  };
  return { ...base, ...overrides } as RegistrationStore;
}

const authenticated = async () => user;

const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

afterEach(() => {
  if (originalSupabaseUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
  if (originalServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey;
});

function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe("GET /api/inscricao/credencial", () => {
  it("returns 401 without a session", async () => {
    const response = await handleCredential(new Request("http://localhost/api/inscricao/credencial"), {
      store: fakeStore(),
      authenticate: async () => json({ error: "Entre na sua conta para continuar." }, 401),
    });
    expect(response.status).toBe(401);
  });

  it("returns 404 when the pilot has not paid", async () => {
    const response = await handleCredential(new Request("http://localhost/api/inscricao/credencial"), {
      store: fakeStore({
        findPendingOrApprovedPayment: async () => ({
          id: "pay-1",
          registrationId: "reg-1",
          status: "pending",
          orderNsu: "order-1",
          checkoutUrl: "https://pay.example/x",
          receiptUrl: null,
          amountCents: 40000,
        }),
      }),
      authenticate: authenticated,
    });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Credencial disponível após o pagamento." });
  });

  it("returns 404 when the pilot has no 2027 registration", async () => {
    const response = await handleCredential(new Request("http://localhost/api/inscricao/credencial"), {
      store: fakeStore({ findDriverForSeason: async () => null }),
      authenticate: authenticated,
    });
    expect(response.status).toBe(404);
  });

  it("returns a 1080x1350 PNG when the registration is paid", async () => {
    const response = await handleCredential(new Request("http://localhost/api/inscricao/credencial"), {
      store: fakeStore(),
      authenticate: authenticated,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^image\/png/);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(pngSize(bytes)).toEqual({ width: 1080, height: 1350 });
  });

  it("looks up the approved category before the requested one", async () => {
    const findCategorySlug = vi.fn(async (categoryId: string) => (categoryId === "cat-rapidos" ? "rapidos" : "insanos"));
    const response = await handleCredential(new Request("http://localhost/api/inscricao/credencial"), {
      store: fakeStore({
        findSeasonRegistration: async () => ({
          id: "reg-1",
          protocol: "UDK-2027-0001",
          status: "approved",
          requestedCategoryId: "cat-insanos",
          approvedCategoryId: "cat-rapidos",
          driverId: "driver-1",
        }),
        findCategorySlug,
      }),
      authenticate: authenticated,
    });
    expect(response.status).toBe(200);
    expect(findCategorySlug).toHaveBeenCalledWith("cat-rapidos");
    expect(findCategorySlug).not.toHaveBeenCalledWith("cat-insanos");
  });

  it("embeds the official wordmark as an inline data URL", () => {
    const url = wordmarkDataUrl();
    expect(url.startsWith("data:image/svg+xml,")).toBe(true);
    const svg = decodeURIComponent(url.slice("data:image/svg+xml,".length));
    expect(svg).toContain('viewBox="0 0 2000 402"');
    expect(svg).toContain('fill="#ffffff"');
  });

  it("returns 503 when Supabase is not configured", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const response = await GET(new Request("http://localhost/api/inscricao/credencial"));
    expect(response.status).toBe(503);
  });
});
