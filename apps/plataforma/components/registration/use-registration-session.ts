"use client";

import { useCallback, useEffect, useState } from "react";
import type { RegistrationState } from "../../lib/registration/server";
import { supabase } from "../../lib/supabase";

export type Session = {
  phase: "loading" | "ready" | "error";
  hasSession: boolean;
  token: string | null;
  state: RegistrationState | null;
};

/** Carrega sessão e estado da inscrição. Sem sessão, `hasSession` é falso e o estado fica nulo. */
export function useRegistrationSession(): { session: Session; reload: () => Promise<void> } {
  const [session, setSession] = useState<Session>({ phase: "loading", hasSession: false, token: null, state: null });

  const load = useCallback(async () => {
    const client = supabase();
    const token = client ? ((await client.auth.getSession()).data.session?.access_token ?? null) : null;
    if (!token) {
      setSession({ phase: "ready", hasSession: false, token: null, state: null });
      return;
    }
    try {
      const response = await fetch("/api/inscricao/estado", { headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error(`estado ${response.status}`);
      const state = (await response.json()) as RegistrationState;
      setSession({ phase: "ready", hasSession: true, token, state });
    } catch {
      setSession({ phase: "error", hasSession: true, token, state: null });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { session, reload: load };
}
