import {
  adminClient,
  describeError,
  json,
  requireUser,
  UNAVAILABLE_MESSAGE,
} from "../../../../lib/registration/server";
import { handleCredential } from "../../../../lib/registration/credential";
import { createSupabaseStore } from "../../../../lib/registration/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = adminClient();
  if (!admin) return json({ error: UNAVAILABLE_MESSAGE }, 503);

  try {
    return await handleCredential(request, {
      store: createSupabaseStore(admin),
      authenticate: async (req) => {
        const user = await requireUser(req, admin);
        if (user instanceof Response) return user;
        return { id: user.id, email: user.email ?? null };
      },
    });
  } catch (error) {
    console.error("[inscricao/credencial]", describeError(error));
    return json({ error: "Não foi possível gerar a sua credencial. Tente de novo." }, 500);
  }
}
