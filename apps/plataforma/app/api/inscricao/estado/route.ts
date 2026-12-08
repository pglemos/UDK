import {
  adminClient,
  describeError,
  getRegistrationState,
  json,
  requireUser,
  UNAVAILABLE_MESSAGE,
} from "../../../../lib/registration/server";
import { createSupabaseStore } from "../../../../lib/registration/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = adminClient();
  if (!admin) return json({ error: UNAVAILABLE_MESSAGE }, 503);
  const user = await requireUser(request, admin);
  if (user instanceof Response) return user;

  try {
    const state = await getRegistrationState(
      { store: createSupabaseStore(admin), now: () => new Date() },
      { id: user.id, email: user.email ?? null },
    );
    return json(state);
  } catch (error) {
    console.error("[inscricao/estado]", describeError(error));
    return json({ error: "Não foi possível carregar a sua inscrição. Tente de novo." }, 500);
  }
}
