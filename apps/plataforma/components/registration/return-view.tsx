"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ConfirmedPane } from "./confirmed-pane";
import { Credential3D } from "./credential-3d";
import { rippleOnPress } from "./ripple";
import { Layout } from "./registration-layout";
import { useRegistrationSession } from "./use-registration-session";
import { asSlug, categoryName, formatBrl } from "./wizard-logic";

/** Página de retorno da InfinitePay: confere o pagamento e mostra a confirmação. */
export function RegistrationReturn() {
  const { session } = useRegistrationSession();
  const [outcome, setOutcome] = useState<"checking" | "paid" | "pending">("checking");

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const body = {
      order_nsu: query.get("order_nsu"),
      transaction_nsu: query.get("transaction_nsu"),
      slug: query.get("slug"),
      receipt_url: query.get("receipt_url"),
    };
    if (!body.order_nsu || !body.transaction_nsu || !body.slug) {
      setOutcome("pending");
      return;
    }
    const controller = new AbortController();
    fetch("/api/inscricao/confirmar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { status?: string } | null) =>
        setOutcome(data?.status === "approved" || data?.status === "already_approved" ? "paid" : "pending"),
      )
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setOutcome("pending");
      });
    return () => controller.abort();
  }, []);

  const state = session.state;
  const name = state?.prefill.sportName?.trim() ?? "";
  const category = categoryName(asSlug(state?.registration?.categorySlug ?? state?.prefill.categorySlug));
  const feeCents = state?.registration?.paidAmountCents ?? state?.season?.feeCents ?? 0;

  return (
    <Layout
      credential={
        <Credential3D
          name={name}
          category={category}
          paid={outcome === "paid"}
          sweep={outcome === "checking"}
          stampFee={feeCents > 0 ? formatBrl(feeCents) : undefined}
        />
      }
    >
      {outcome === "checking" && (
        <div className="udk-reg-standalone">
          <h2 className="udk-reg-title" tabIndex={-1}>
            Confirmando com a InfinitePay…
          </h2>
          <p className="udk-reg-sub">Isso leva alguns segundos. Não feche esta página.</p>
        </div>
      )}
      {outcome === "paid" && (
        <div className="udk-reg-standalone">
          <ConfirmedPane token={session.token} />
        </div>
      )}
      {outcome === "pending" && (
        <div className="udk-reg-standalone">
          <h2 className="udk-reg-title" tabIndex={-1}>
            Ainda não recebemos a confirmação do pagamento.
          </h2>
          <p className="udk-reg-sub">Se você já pagou, aguarde alguns minutos e tente de novo.</p>
          <div className="udk-reg-foot">
            <Link className="udk-reg-btn" href="/inscricao" onPointerDown={rippleOnPress}>
              Tentar de novo
            </Link>
          </div>
        </div>
      )}
    </Layout>
  );
}
