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

/**
 * Webhook da InfinitePay. O corpo não é confiável: só os identificadores são lidos e o pagamento
 * é conferido com payment_check antes de qualquer escrita. Não logar o corpo nem a chave.
 * 200 para approved, already_approved e not_paid; 400 para corpo inválido ou pedido desconhecido;
 * 500 em falha, para a InfinitePay reenviar.
 */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const fields = parseConfirmation(body, ["invoice_slug", "slug"]);
  if (!fields) return json({ error: "Dados do pagamento incompletos." }, 400);

  const admin = adminClient();
  const infinitePay = paymentConfig();
  if (!admin || !infinitePay) return json({ error: UNAVAILABLE_MESSAGE }, 503);

  try {
    const status = await confirmPayment(
      { store: createSupabaseStore(admin), infinitePay, now: () => new Date() },
      fields,
    );
    if (status === "unknown_order") return json({ error: "Pedido não encontrado." }, 400);
    return json({ status });
  } catch (error) {
    console.error("[inscricao/webhook]", describeError(error));
    return json({ error: "Falha ao conferir o pagamento." }, 500);
  }
}
