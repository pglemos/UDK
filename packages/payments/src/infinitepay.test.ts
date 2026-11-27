import { describe, expect, it } from "vitest";
import {
  InfinitePayError,
  buildCheckoutLinkBody,
  checkPayment,
  createCheckoutLink,
  isConfirmedPayment,
  type CheckoutLinkInput,
  type PaymentCheckResult,
} from "./infinitepay";

const FAKE_KEY = "test-key";

const linkInput: CheckoutLinkInput = {
  orderNsu: "pay-1",
  priceCents: 40000,
  description: "Inscrição Ultras do Kart 2027 · 1º semestre",
  customer: { name: "Ana Souza", email: "a@x.com", phoneNumber: "+5531999990000" },
  redirectUrl: "https://www.ultrasdokart.com.br/inscricao/retorno",
  webhookUrl: "https://www.ultrasdokart.com.br/api/infinitepay/webhook",
};

type FakeCall = { url: string; init: RequestInit };

function fakeFetch(status: number, body: unknown) {
  const calls: FakeCall[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  return { fn, calls };
}

describe("buildCheckoutLinkBody", () => {
  it("maps the input to the InfinitePay link body", () => {
    expect(buildCheckoutLinkBody("importcar10", linkInput)).toEqual({
      handle: "importcar10",
      order_nsu: "pay-1",
      items: [
        {
          quantity: 1,
          price: 40000,
          description: "Inscrição Ultras do Kart 2027 · 1º semestre",
        },
      ],
      customer: {
        name: "Ana Souza",
        email: "a@x.com",
        phone_number: "+5531999990000",
      },
      redirect_url: "https://www.ultrasdokart.com.br/inscricao/retorno",
      webhook_url: "https://www.ultrasdokart.com.br/api/infinitepay/webhook",
    });
  });

  it("omits customer when none is informed", () => {
    const body = buildCheckoutLinkBody("importcar10", {
      ...linkInput,
      customer: undefined,
    });
    expect(body).not.toHaveProperty("customer");
  });
});

describe("createCheckoutLink", () => {
  it("POSTs to /links with the api key header and returns the url", async () => {
    const { fn, calls } = fakeFetch(200, {
      url: "https://checkout.infinitepay.io/importcar10/abc",
    });

    const result = await createCheckoutLink(
      { apiKey: FAKE_KEY, handle: "importcar10", fetch: fn },
      linkInput,
    );

    expect(result).toEqual({ url: "https://checkout.infinitepay.io/importcar10/abc" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.checkout.infinitepay.io/links");
    expect(calls[0].init.method).toBe("POST");
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers["X-Api-Key"]).toBe(FAKE_KEY);
    expect(headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(String(calls[0].init.body))).toEqual(
      buildCheckoutLinkBody("importcar10", linkInput),
    );
  });

  it("throws InfinitePayError on 4xx without leaking the api key", async () => {
    const { fn } = fakeFetch(401, { error: "unauthorized" });

    const error = await createCheckoutLink(
      { apiKey: FAKE_KEY, handle: "importcar10", fetch: fn },
      linkInput,
    ).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(InfinitePayError);
    expect((error as InfinitePayError).status).toBe(401);
    expect((error as Error).message).not.toContain(FAKE_KEY);
  });

  it("throws InfinitePayError when the response has no url", async () => {
    const { fn } = fakeFetch(200, {});

    await expect(
      createCheckoutLink({ apiKey: FAKE_KEY, handle: "importcar10", fetch: fn }, linkInput),
    ).rejects.toBeInstanceOf(InfinitePayError);
  });
});

describe("checkPayment", () => {
  it("maps the payment_check response and sends the identifiers", async () => {
    const { fn, calls } = fakeFetch(200, {
      success: true,
      paid: true,
      amount: 40000,
      paid_amount: 41200,
      installments: 6,
      capture_method: "credit_card",
    });

    const result = await checkPayment(
      { apiKey: FAKE_KEY, handle: "importcar10", fetch: fn },
      { orderNsu: "pay-1", transactionNsu: "tx-9", slug: "slug-9" },
    );

    expect(calls[0].url).toBe("https://api.checkout.infinitepay.io/payment_check");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      handle: "importcar10",
      order_nsu: "pay-1",
      transaction_nsu: "tx-9",
      slug: "slug-9",
    });
    expect(result).toEqual({
      success: true,
      paid: true,
      amount: 40000,
      paidAmount: 41200,
      installments: 6,
      captureMethod: "credit_card",
    });
  });

  it("maps unknown capture methods to null", async () => {
    const { fn } = fakeFetch(200, {
      success: true,
      paid: true,
      amount: 40000,
      paid_amount: 40000,
      installments: 1,
      capture_method: "boleto",
    });

    const result = await checkPayment(
      { apiKey: FAKE_KEY, handle: "importcar10", fetch: fn },
      { orderNsu: "pay-1", transactionNsu: "tx-9", slug: "slug-9" },
    );

    expect(result.captureMethod).toBeNull();
  });
});

describe("isConfirmedPayment", () => {
  const base: PaymentCheckResult = {
    success: true,
    paid: true,
    amount: 40000,
    paidAmount: 40000,
    installments: 1,
    captureMethod: "pix",
  };

  it("accepts a paid amount equal to or above the expected value", () => {
    expect(isConfirmedPayment(base, 40000)).toBe(true);
    expect(isConfirmedPayment({ ...base, paidAmount: 41200 }, 40000)).toBe(true);
  });

  it("rejects unpaid, failed, or mismatched payments", () => {
    expect(isConfirmedPayment({ ...base, paid: false }, 40000)).toBe(false);
    expect(isConfirmedPayment({ ...base, success: false }, 40000)).toBe(false);
    expect(isConfirmedPayment({ ...base, amount: 100 }, 40000)).toBe(false);
    expect(isConfirmedPayment({ ...base, paidAmount: 39999 }, 40000)).toBe(false);
  });
});
