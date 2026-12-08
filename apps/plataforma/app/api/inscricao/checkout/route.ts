import { InfinitePayError } from "@udk/payments";
import {
  adminClient,
  describeError,
  clientIp,
  json,
  paymentConfig,
  requireUser,
  siteOrigin,
  startCheckout,
  UNAVAILABLE_MESSAGE,
} from "../../../../lib/registration/server";
import { createSupabaseStore } from "../../../../lib/registration/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const admin = adminClient();
  if (!admin) return json({ error: UNAVAILABLE_MESSAGE }, 503);
  const user = await requireUser(request, admin);
  if (user instanceof Response) return user;
  const infinitePay = paymentConfig();
  if (!infinitePay) return json({ error: UNAVAILABLE_MESSAGE }, 503);

  const body: unknown = await request.json().catch(() => null);
  try {
    const result = await startCheckout(
      { store: createSupabaseStore(admin), infinitePay, now: () => new Date() },
      { id: user.id, email: user.email ?? null },
      body,
      siteOrigin(request),
      { ip: clientIp(request), userAgent: request.headers.get("user-agent") },
    );
    if ("closed" in result) return json({ closed: true, full: result.full === true }, 409);
    if ("errors" in result) return json({ errors: result.errors }, 422);
    if ("alreadyPaid" in result) return json({ alreadyPaid: true });
    return json({ url: result.url });
  } catch (error) {
    console.error("[inscricao/checkout]", describeError(error));
    if (error instanceof InfinitePayError) {
      return json({ error: "Não foi possível gerar o pagamento agora. Tente de novo." }, 502);
    }
    return json({ error: "Não foi possível fazer a inscrição agora. Tente de novo." }, 500);
  }
}
