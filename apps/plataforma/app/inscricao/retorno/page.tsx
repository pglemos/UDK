import type { Metadata } from "next";
import { RaceShell } from "../../../components/race/race-shell";
import { RegistrationReturn } from "../../../components/registration/registration-wizard";

export const metadata: Metadata = {
  title: "Confirmação da inscrição",
  robots: { index: false, follow: false },
};

export default function RegistrationReturnPage() {
  return (
    <RaceShell showFooterCallout={false}>
      <main id="conteudo" tabIndex={-1} className="udk-reg-page">
        <RegistrationReturn />
      </main>
    </RaceShell>
  );
}
