const DEFAULT_BASE_URL = "https://api.checkout.infinitepay.io";
const REQUEST_TIMEOUT_MS = 10_000;

export type InfinitePayConfig = {
  apiKey: string;
  handle: string;
  fetch?: typeof fetch;
  baseUrl?: string;
};

export type CheckoutLinkInput = {
  orderNsu: string;
  priceCents: number;
  description: string;
  customer?: { name: string; email?: string; phoneNumber?: string };
  redirectUrl: string;
  webhookUrl: string;
};

export type PaymentCheckInput = {
  orderNsu: string;
  transactionNsu: string;
  slug: string;
};

export type PaymentCheckResult = {
  success: boolean;
  paid: boolean;
  amount: number;
  paidAmount: number;
  installments: number;
  captureMethod: "pix" | "credit_card" | null;
};

export class InfinitePayError extends Error {
  status?: number | undefined;

  constructor(message: string, status?: number | undefined) {
    super(message);
    this.name = "InfinitePayError";
    this.status = status;
  }
}

export function buildCheckoutLinkBody(
  handle: string,
  input: CheckoutLinkInput,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    handle,
    order_nsu: input.orderNsu,
    items: [
      {
        quantity: 1,
        price: input.priceCents,
        description: input.description,
      },
    ],
  };

  if (input.customer) {
    const customer: Record<string, string> = { name: input.customer.name };
    if (input.customer.email) customer.email = input.customer.email;
    if (input.customer.phoneNumber) customer.phone_number = input.customer.phoneNumber;
    body.customer = customer;
  }

  body.redirect_url = input.redirectUrl;
  body.webhook_url = input.webhookUrl;
  return body;
}

export async function createCheckoutLink(
  config: InfinitePayConfig,
  input: CheckoutLinkInput,
): Promise<{ url: string }> {
  const json = await postJson(config, "/links", buildCheckoutLinkBody(config.handle, input));
  const url = (json as { url?: unknown } | null)?.url;
  if (typeof url !== "string" || url.length === 0) {
    throw new InfinitePayError("InfinitePay: resposta de /links sem url");
  }
  return { url };
}

export async function checkPayment(
  config: InfinitePayConfig,
  input: PaymentCheckInput,
): Promise<PaymentCheckResult> {
  const json = (await postJson(config, "/payment_check", {
    handle: config.handle,
    order_nsu: input.orderNsu,
    transaction_nsu: input.transactionNsu,
    slug: input.slug,
  })) as Record<string, unknown>;

  return {
    success: json.success === true,
    paid: json.paid === true,
    amount: Number(json.amount),
    paidAmount: Number(json.paid_amount),
    installments: Number(json.installments),
    captureMethod: toCaptureMethod(json.capture_method),
  };
}

export function isConfirmedPayment(result: PaymentCheckResult, expectedCents: number): boolean {
  return (
    result.success &&
    result.paid &&
    result.amount === expectedCents &&
    result.paidAmount >= expectedCents
  );
}

function toCaptureMethod(value: unknown): PaymentCheckResult["captureMethod"] {
  return value === "pix" || value === "credit_card" ? value : null;
}

async function postJson(config: InfinitePayConfig, path: string, body: unknown): Promise<unknown> {
  const baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;
  const doFetch = config.fetch ?? fetch;

  let response: Response;
  try {
    response = await doFetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        "X-Api-Key": config.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new InfinitePayError(`InfinitePay ${path}: falha de rede ou tempo esgotado`);
  }

  if (!response.ok) {
    throw new InfinitePayError(`InfinitePay ${path}: HTTP ${response.status}`, response.status);
  }

  try {
    return await response.json();
  } catch {
    throw new InfinitePayError(`InfinitePay ${path}: resposta não é JSON válido`, response.status);
  }
}
