import { readFileSync } from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";
import { json, type RegistrationUser } from "./server";
import type { RegistrationStore } from "./store";

/**
 * Credencial PNG da inscrição 2027·1 paga. A rota monta as dependências reais; os testes
 * passam um armazenamento em memória e uma autenticação falsa.
 */

export const CREDENTIAL_NOT_PAID_MESSAGE = "Credencial disponível após o pagamento.";

export type CredentialDeps = {
  store: RegistrationStore;
  authenticate: (request: Request) => Promise<RegistrationUser | Response>;
};

const CATEGORY_LABELS: Record<string, string> = {
  insanos: "Ultras Insanos",
  rapidos: "Ultras Rápidos",
};

export async function handleCredential(request: Request, deps: CredentialDeps): Promise<Response> {
  const user = await deps.authenticate(request);
  if (user instanceof Response) return user;

  const season = await deps.store.findSeason2027();
  const driver = season ? await deps.store.findDriverForSeason(user.id, season.id) : null;
  const registration = driver ? await deps.store.findSeasonRegistration(driver.id) : null;
  const payment = registration ? await deps.store.findPendingOrApprovedPayment(registration.id) : null;
  if (!driver || !registration || payment?.status !== "approved") {
    return json({ error: CREDENTIAL_NOT_PAID_MESSAGE }, 404);
  }

  const slug = registration.requestedCategoryId
    ? await deps.store.findCategorySlug(registration.requestedCategoryId)
    : null;
  const category = slug ? (CATEGORY_LABELS[slug] ?? null) : null;

  return new ImageResponse(
    <Credential
      name={driver.sportName}
      category={category}
      fee={formatFee(payment.amountCents)}
      wordmark={wordmarkDataUrl()}
    />,
    {
      width: 1080,
      height: 1350,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

let cachedWordmark: string | null = null;

/** Lê a marca oficial uma vez e devolve como data URL para o Satori embutir na imagem. */
function wordmarkDataUrl(): string {
  if (!cachedWordmark) {
    const svg = readFileSync(path.join(process.cwd(), "public", "brand", "udk-wordmark-white.svg"));
    cachedWordmark = `data:image/svg+xml;base64,${svg.toString("base64")}`;
  }
  return cachedWordmark;
}

/** R$ 400 para valor inteiro, sem casas decimais; mesmo formato do wizard. */
export function formatFee(cents: number): string {
  return `R$ ${(cents / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`;
}

type CredentialProps = {
  name: string;
  category: string | null;
  fee: string;
  wordmark: string;
};

const INK = "#f7fafb";
const MUTED = "#b9c9d1";
const CYAN = "#28cce5";
const STAMP = "#2fd27a";

function Credential({ name, category, fee, wordmark }: CredentialProps) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        padding: "80px 72px",
        backgroundImage: "linear-gradient(160deg, #081116 0%, #152731 100%)",
        color: INK,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        <img src={wordmark} alt="UDK" width={520} height={105} />
        <div
          style={{
            display: "flex",
            marginTop: 40,
            fontSize: 34,
            letterSpacing: 4,
            color: "#69e9ff",
          }}
        >
          CREDENCIAL DE PILOTO · 1º SEMESTRE
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          marginTop: 56,
          padding: "64px",
          borderRadius: 40,
          border: "2px solid rgba(40, 204, 229, 0.45)",
          backgroundColor: "rgba(8, 17, 22, 0.72)",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", fontSize: 230, fontWeight: 700, lineHeight: 1 }}>
          <span>20</span>
          <span style={{ color: CYAN }}>27</span>
        </div>
        <div style={{ display: "flex", width: 160, height: 6, marginTop: 24, backgroundColor: CYAN }} />

        <div
          style={{
            display: "flex",
            marginTop: 56,
            fontSize: 92,
            fontWeight: 700,
            lineHeight: 1.05,
          }}
        >
          {name.toUpperCase()}
        </div>

        {category ? (
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              marginTop: 40,
              padding: "14px 28px",
              borderRadius: 999,
              backgroundColor: CYAN,
              color: "#081116",
              fontSize: 40,
              fontWeight: 700,
            }}
          >
            {category.toUpperCase()}
          </div>
        ) : null}

        <div style={{ display: "flex", flexGrow: 1 }} />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignSelf: "flex-end",
            marginBottom: 40,
            padding: "14px 24px",
            borderRadius: 16,
            border: `5px solid ${STAMP}`,
            color: STAMP,
            transform: "rotate(-6deg)",
          }}
        >
          <div style={{ display: "flex", fontSize: 50, fontWeight: 700, letterSpacing: 2 }}>INSCRIÇÃO PAGA</div>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 700 }}>{`${fee} · 2027.1`}</div>
        </div>

        <div style={{ display: "flex", fontSize: 40, color: MUTED }}>Kartódromo de Betim</div>
      </div>
    </div>
  );
}
