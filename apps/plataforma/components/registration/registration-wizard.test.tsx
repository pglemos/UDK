import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { RegistrationState } from "../../lib/registration/server";
import { ClosedNotice } from "./registration-layout";
import { DATA_FIELD_LABELS, DataStep, GUARDIAN_FIELD_LABELS } from "./data-step";
import {
  EMPTY_FORM,
  categoryFromSearch,
  dataErrors,
  formatBrl,
  formatBrDateTime,
  promoLastMinute,
  initialStep,
  orderedTerms,
  submitCheckout,
  termsReady,
} from "./wizard-logic";

const regulationTerm = { id: "t-reg", kind: "regulation" };
const imageTerm = { id: "t-img", kind: "image_authorization" };

describe("termsReady", () => {
  it("is ready with only the regulation term once it is accepted", () => {
    expect(termsReady([regulationTerm], [])).toBe(false);
    expect(termsReady([regulationTerm], ["t-reg"])).toBe(true);
  });

  it("requires both regulation and image authorization when both are returned", () => {
    const terms = [regulationTerm, imageTerm];
    expect(termsReady(terms, ["t-reg"])).toBe(false);
    expect(termsReady(terms, ["t-img"])).toBe(false);
    expect(termsReady(terms, ["t-reg", "t-img"])).toBe(true);
  });

  it("is not ready without a regulation term", () => {
    expect(termsReady([imageTerm], ["t-img"])).toBe(false);
    expect(termsReady([], [])).toBe(false);
  });
});

describe("orderedTerms", () => {
  it("puts the regulation first and keeps the image term only when it exists", () => {
    expect(orderedTerms([imageTerm, regulationTerm]).map((t) => t.kind)).toEqual(["regulation", "image_authorization"]);
    expect(orderedTerms([regulationTerm]).map((t) => t.kind)).toEqual(["regulation"]);
  });
});

const baseState: RegistrationState = {
  season: { id: "s1", name: "2027.1", open: true, full: false, feeCents: 40000, opensAt: null, nextFee: null },
  terms: [],
  prefill: {},
  registration: null,
};

describe("initialStep", () => {
  it("opens directly on Confirmado when the payment is already approved", () => {
    const state = {
      ...baseState,
      registration: { protocol: "UDK-1", status: "paid", categorySlug: "insanos", paymentStatus: "approved", checkoutUrl: null, receiptUrl: null, paidAmountCents: 40000 },
    };
    expect(initialStep(state, true)).toBe("confirmado");
  });

  it("shows the closed screen when the season is not open", () => {
    expect(initialStep({ ...baseState, season: { ...baseState.season!, open: false } }, true)).toBe("fechado");
  });

  it("starts at the category choice without a session", () => {
    expect(initialStep(null, false)).toBe("entrada");
  });

  it("starts the data step for an open season with a session", () => {
    expect(initialStep(baseState, true)).toBe("dados");
  });
});

describe("categoryFromSearch", () => {
  it("reads insanos and rapidos from the query string", () => {
    expect(categoryFromSearch("?categoria=insanos")).toBe("insanos");
    expect(categoryFromSearch("?categoria=rapidos")).toBe("rapidos");
  });

  it("ignores missing or unknown categories", () => {
    expect(categoryFromSearch("")).toBeNull();
    expect(categoryFromSearch("?categoria=outra")).toBeNull();
  });
});

describe("submitCheckout", () => {
  it("posts the form with the bearer token and returns the payment url", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ url: "https://pay.example/abc" }), { status: 200 }));
    const result = await submitCheckout({ fullName: "Ana Silva" }, "token-test", fetchImpl as unknown as typeof fetch);

    expect(result).toEqual({ url: "https://pay.example/abc" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/inscricao/checkout");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer token-test");
  });

  it("maps field errors and closed responses", async () => {
    const invalid = vi.fn(async () => new Response(JSON.stringify({ errors: { cpf: "CPF inválido." } }), { status: 422 }));
    expect(await submitCheckout({}, "t", invalid as unknown as typeof fetch)).toEqual({ errors: { cpf: "CPF inválido." } });

    const closed = vi.fn(async () => new Response(JSON.stringify({ closed: true }), { status: 409 }));
    expect(await submitCheckout({}, "t", closed as unknown as typeof fetch)).toEqual({ closed: true });
  });

  it("maps an already paid registration", async () => {
    const paid = vi.fn(async () => new Response(JSON.stringify({ alreadyPaid: true }), { status: 200 }));
    expect(await submitCheckout({}, "t", paid as unknown as typeof fetch)).toEqual({ alreadyPaid: true });
  });
});

describe("registration screens", () => {
  it("shows the closed season message", () => {
    const html = renderToStaticMarkup(<ClosedNotice />);
    expect(html).toContain("As inscrições do 1º semestre de 2027 ainda não abriram.");
  });

  it("shows the full grid message", () => {
    const html = renderToStaticMarkup(<ClosedNotice full />);
    expect(html).toContain("Grid completo");
  });

  it("shows when registrations open in Brasília time", () => {
    const html = renderToStaticMarkup(<ClosedNotice opensAt="2026-12-10T03:00:00.000Z" />);
    expect(html).toContain("Inscrições abrem 10/12 às 00h00");
  });

  it("data step has the personal fields and never asks for a kart number", () => {
    const html = renderToStaticMarkup(
      <DataStep
        form={EMPTY_FORM}
        minor={false}
        shownError={() => undefined}
        onText={() => undefined}
        onGuardian={() => undefined}
        onTouch={() => undefined}
      />,
    ).toLowerCase();
    for (const label of DATA_FIELD_LABELS) expect(html).toContain(label.toLowerCase());
    expect(html).not.toContain("número do kart");
    expect(html).not.toContain("numero do kart");
    expect(html).not.toContain("responsável legal");
  });

  it("shows the guardian block for minors", () => {
    const html = renderToStaticMarkup(
      <DataStep
        form={{ ...EMPTY_FORM, birthDate: "2015-01-01" }}
        minor
        shownError={() => undefined}
        onText={() => undefined}
        onGuardian={() => undefined}
        onTouch={() => undefined}
      />,
    );
    expect(html).toContain("Responsável legal");
    for (const label of GUARDIAN_FIELD_LABELS) expect(html).toContain(label);
  });

  it("keeps the data step valid only with every personal field filled", () => {
    expect(Object.keys(dataErrors(EMPTY_FORM, new Date("2026-11-27T12:00:00-03:00"))).length).toBeGreaterThan(0);
  });

  it("formats the fee in pt-BR without decimals for whole reais", () => {
    expect(formatBrl(40000)).toBe("R$ 400");
  });

  it("shows the promo deadline as the last minute of 20/12", () => {
    expect(promoLastMinute("2026-12-21T03:00:00.000Z")).toBe("20/12 às 23h59");
    expect(formatBrDateTime("2026-12-21T03:00:00.000Z")).toBe("21/12 às 00h00");
  });
});
