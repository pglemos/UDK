import { InfinitePayError } from "@udk/payments";
import {
  adminClient,
  describeError,
  confirmPayment,
  json,
  paymentConfig,
  parseConfirmation,
  UNAVAILABLE_MESSAGE,
} from "../../../../lib/registration/server";
import { createSupabaseStore } from "../../../../lib/registration/store";

export const dynamic = "force-dynamic";

/** Confirmação feita pela própria página de retorno. Não exige sessão: o pagamento é conferido na InfinitePay. */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const fields = parseConfirmation(body, ["slug"]);
  if (!fields) return json({ error: "Dados do pagamento incompletos." }, 400);

  const admin = adminClient();
  const infinitePay = paymentConfig();
  if (!admin || !infinitePay) return json({ error: UNAVAILABLE_MESSAGE }, 503);

  try {
    const status = await confirmPayment(
      { store: createSupabaseStore(admin), infinitePay, now: () => new Date() },
      fields,
    );
    return json({ status });
  } catch (error) {
    console.error("[inscricao/confirmar]", describeError(error));
    if (error instanceof InfinitePayError) {
      return json({ error: "Não foi possível conferir o pagamento agora. Tente de novo." }, 502);
    }
    return json({ error: "Não foi possível conferir o pagamento agora. Tente de novo." }, 500);
  }
}
