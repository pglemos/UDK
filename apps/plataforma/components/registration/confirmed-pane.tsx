"use client";

import Link from "next/link";
import { useState } from "react";
import { rippleOnPress } from "./ripple";

/** Confirmação da inscrição paga, com baixar a credencial e ir para o painel. */
export function ConfirmedPane({ token }: { token: string | null }) {
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setError(null);
    if (!token) return;
    const response = await fetch("/api/inscricao/credencial", { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) {
      setError("Não foi possível baixar a credencial agora. Tente de novo.");
      return;
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = "credencial-udk-2027-1.png";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <h2 className="udk-reg-title" tabIndex={-1}>
        Você está no grid.
      </h2>
      <p className="udk-reg-sub">Inscrição paga. A organização confirma sua categoria pelo painel.</p>
      <div className="udk-reg-done">
        <span>
          <i>✓</i>
          Pagamento confirmado
        </span>
        <span>
          <i>✓</i>
          Regulamento aceito
        </span>
        <span>
          <i>✓</i>
          Credencial pronta
        </span>
      </div>
      {error && (
        <p className="udk-reg-error" role="alert">
          {error}
        </p>
      )}
      <div className="udk-reg-foot">
        <Link className="udk-reg-btn ghost" href="/painel" onPointerDown={rippleOnPress}>
          Ir para o painel
        </Link>
        <button className="udk-reg-btn" type="button" onPointerDown={rippleOnPress} onClick={() => void download()}>
          Baixar credencial
        </button>
      </div>
    </>
  );
}
