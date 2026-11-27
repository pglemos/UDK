import type { Metadata } from "next";
import { RaceShell } from "../../components/race/race-shell";
import { RegistrationWizard } from "../../components/registration/registration-wizard";

export const metadata: Metadata = {
  title: "Inscrição",
  description:
    "Inicie sua inscrição na temporada UDK 2027 e acompanhe cada etapa pela plataforma oficial.",
  alternates: { canonical: "/inscricao" },
};

export default function RegistrationPage() {
  return (
    <RaceShell showFooterCallout={false}>
      <main id="conteudo" tabIndex={-1} className="udk-reg-page">
        <RegistrationWizard />
      </main>
    </RaceShell>
  );
}
