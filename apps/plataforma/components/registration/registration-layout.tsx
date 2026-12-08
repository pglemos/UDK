import type { ReactNode, RefObject } from "react";
import { formatBrDateTime } from "./wizard-logic";

/** Moldura do wizard: coluna do formulário à esquerda e palco 3D à direita (empilhados no celular). */
export function Layout({
  children,
  credential,
  formRef,
}: {
  children: ReactNode;
  credential: ReactNode;
  formRef?: RefObject<HTMLElement | null>;
}) {
  return (
    <div className="udk-reg">
      <div className="udk-reg-layout">
        <section className="udk-reg-form" ref={formRef}>
          {children}
        </section>
        {credential}
      </div>
    </div>
  );
}

export function ClosedNotice({ opensAt }: { opensAt?: string | null }) {
  return (
    <div className="udk-reg-standalone">
      <h2 className="udk-reg-title" tabIndex={-1}>
        {opensAt ? `Inscrições abrem ${formatBrDateTime(opensAt)}` : "Inscrições fechadas"}
      </h2>
      <p className="udk-reg-sub">
        {opensAt
          ? "Volte nesse horário para garantir a vaga no 1º semestre de 2027."
          : "As inscrições do 1º semestre de 2027 ainda não abriram."}
      </p>
    </div>
  );
}
