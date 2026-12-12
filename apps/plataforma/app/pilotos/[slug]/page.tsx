import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Flag, MapPin, Trophy } from "lucide-react";
import { DriverPlaceholder } from "../../../components/race/driver-placeholder";
import { EditorialEmpty, EditorialHeading } from "../../../components/race/editorial-primitives";
import { Reveal } from "../../../components/race/motion";
import { RaceShell } from "../../../components/race/race-shell";
import { localizeRaceText } from "../../../components/race/ui";
import { getRequestedResult, selectDriverLapSessions } from "../../../lib/driver-lap-sessions";
import { officialResultPdfForResult } from "../../../lib/official-result-links";
import {
  formatLapTime,
  getDriverBySlug,
  getDriverHistory,
  getDriverLaps,
  getResultEntries,
} from "../../../lib/public-data";
import { resultHeadingLabel } from "../../../lib/public-result-labels";
import { driverVisual, premiumVisuals, resolveVisualSource } from "../../../lib/visual-assets";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const driver = await getDriverBySlug(slug);
  // O notFound() precisa acontecer aqui: com loading.tsx na raiz a resposta já
  // começa a ser transmitida antes do corpo da página, e o 200 sairia junto.
  if (!driver) notFound();
  const coverSource = resolveVisualSource(
    driver.heroImageUrl ?? driver.avatarUrl,
    premiumVisuals.manifesto,
  );
  return {
    title: driver.name,
    description: `Perfil esportivo de ${driver.name} na temporada UDK 2026.`,
    alternates: { canonical: `/pilotos/${driver.slug}` },
    openGraph: {
      title: `${driver.name} • UDK`,
      description: `${driver.points} pontos, ${winsLabel(driver.wins)} e ${driver.podiums} pódios na temporada.`,
      images: [coverSource],
    },
  };
}

const speedFormatter = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function winsLabel(value: number): string {
  return `${value} ${value === 1 ? "vitória" : "vitórias"}`;
}

function formatSpeed(speedKph: number | null): string {
  return speedKph == null ? "—" : `${speedFormatter.format(speedKph)} km/h`;
}

export default async function DriverProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ resultado?: string | string[] }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const requestedResultId =
    query.resultado === undefined
      ? undefined
      : typeof query.resultado === "string"
        ? query.resultado.toLowerCase()
        : "";
  const [driver, history, laps, selectedResult] = await Promise.all([
    getDriverBySlug(slug),
    getDriverHistory(slug),
    getDriverLaps(slug),
    getRequestedResult(requestedResultId),
  ]);
  if (!driver) notFound();

  // A requested race may be older than the profile's ten-entry history window.
  const selectedEntries = selectedResult
    ? (await getResultEntries(selectedResult.id)).filter((entry) => entry.driverSlug === slug)
    : [];
  const lapSessions = selectDriverLapSessions(
    requestedResultId === undefined ? history : selectedEntries,
    laps,
    requestedResultId,
  );
  const selectedRaceLabel = selectedResult ? resultHeadingLabel(selectedResult) : null;
  const selectedPdf = selectedResult
    ? officialResultPdfForResult(selectedResult.sessionName, selectedResult.title)
    : null;
  const selectedResultsHref = selectedResult
    ? `/resultados#resultado-${selectedResult.id}`
    : "/resultados";

  const portraitFallback = driverVisual(driver.position ?? 0);
  const heroSource = resolveVisualSource(
    driver.heroImageUrl ?? driver.avatarUrl,
    premiumVisuals.manifesto,
  );
  const portraitSource = resolveVisualSource(driver.avatarUrl, portraitFallback);
  const hasPublishedHero =
    Boolean(driver.heroImageUrl || driver.avatarUrl) && heroSource !== premiumVisuals.manifesto.src;
  const hasPublishedPortrait = Boolean(driver.avatarUrl) && portraitSource !== portraitFallback.src;

  return (
    <RaceShell showMobileCta={false}>
      <main id="conteudo" tabIndex={-1} className="tg-driver-profile">
        <section className="tg-driver-profile-hero">
          <div className="tg-driver-profile-media" aria-hidden="true">
            {hasPublishedHero ? (
              <Image
                src={heroSource}
                unoptimized={heroSource.startsWith("/media/official/drivers/uniforme/")}
                alt=""
                fill
                priority
                quality={90}
                sizes="(max-width: 760px) 100vw, 45vw"
                style={{ objectPosition: "50% center" }}
              />
            ) : (
              <DriverPlaceholder name={driver.name} className="is-hero" decorative />
            )}
          </div>
          <div className="race-container tg-driver-profile-hero-inner">
            <Link className="tg-arrow-link" href="/pilotos">
              <ArrowLeft aria-hidden="true" /> Voltar ao grid
            </Link>
            <div className="tg-driver-profile-copy">
              <h1>{driver.name}</h1>
              <span>{driver.category}</span>
              <p>{[driver.teamName, driver.city].filter(Boolean).join(" • ")}</p>
              <div className="tg-hero-actions">
                <Link className="race-button race-button-primary" href="#volta-a-volta">
                  Ver volta a volta <ArrowRight aria-hidden="true" />
                </Link>
                <Link className="race-button race-button-ghost" href="/classificacao">
                  Ver classificação <ArrowRight aria-hidden="true" />
                </Link>
                <Link className="race-button race-button-ghost" href="/resultados">
                  Resultados
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="tg-driver-profile-stats">
          <div className="race-container">
            <article>
              <span>Posição</span>
              <strong>{driver.position ? `P${driver.position}` : "—"}</strong>
            </article>
            <article>
              <span>Pontos</span>
              <strong>{driver.points}</strong>
            </article>
            <article>
              <span>Vitórias</span>
              <strong>{driver.wins}</strong>
            </article>
            <article>
              <span>Pódios</span>
              <strong>{driver.podiums}</strong>
            </article>
            <article>
              <span>Largadas na pole</span>
              <strong>{driver.poles}</strong>
            </article>
          </div>
        </section>

        <section className="tg-profile-story">
          <div className="race-container tg-profile-story-grid">
            <Reveal className="tg-profile-bio">
              <h2>Sobre o piloto</h2>
              <p>
                {driver.bio ??
                  `${driver.name} compete na categoria ${driver.category}. A trajetória e os objetivos serão publicados quando o piloto autorizar.`}
              </p>
              <div>
                <span>
                  <Trophy aria-hidden="true" /> {driver.category}
                </span>
                <span>
                  <MapPin aria-hidden="true" /> {driver.city ?? "Cidade não publicada"}
                </span>
              </div>
            </Reveal>
            <div className={`tg-profile-portrait${hasPublishedPortrait ? "" : " is-fallback"}`}>
              {hasPublishedPortrait ? (
                <Image
                  src={portraitSource}
                  unoptimized={portraitSource.startsWith("/media/official/drivers/uniforme/")}
                  alt={`Retrato de ${driver.name}`}
                  fill
                  quality={88}
                  sizes="(max-width: 760px) 100vw, 42vw"
                  style={{ objectPosition: "50% center" }}
                />
              ) : (
                <DriverPlaceholder name={driver.name} className="is-profile" />
              )}
            </div>
          </div>
        </section>

        <section className="tg-profile-history">
          <div className="race-container">
            <EditorialHeading
              index="02"
              title="Histórico de corridas."
              description="Histórico esportivo publicado pela organização."
              inverse
            />
            {history.length ? (
              <div className="tg-history-list">
                {history.map((entry, index) => (
                  <Reveal key={entry.id} delay={index * 45}>
                    <article>
                      <span>{entry.status.toLowerCase() === "disqualified" ? "DSQ" : `P${entry.position}`}</span>
                      <div>
                        <h3>{localizeRaceText(entry.stageTitle) || "Sessão oficial"}</h3>
                        <p>
                          Kart {entry.kartNumber ?? "—"} • {entry.laps} {entry.laps === 1 ? "volta" : "voltas"} • melhor volta{" "}
                          {formatLapTime(entry.bestLapMs)}
                        </p>
                      </div>
                      <strong>{entry.points} pts</strong>
                    </article>
                  </Reveal>
                ))}
              </div>
            ) : (
              <EditorialEmpty
                index="02"
                title="Nenhuma sessão individual publicada."
                description="O histórico aparecerá quando os resultados oficiais forem disponibilizados."
              />
            )}

            <section id="volta-a-volta" className="tg-profile-laps">
              <EditorialHeading
                index="03"
                title={
                  selectedRaceLabel ? `Volta a volta: ${selectedRaceLabel}` : "Tempos por volta."
                }
                description="Tempos, velocidade e tempo acumulado conforme o relatório oficial do sistema de cronometragem."
                {...(requestedResultId !== undefined
                  ? { action: { href: selectedResultsHref, label: "Voltar aos resultados" } }
                  : {})}
                inverse
              />
              {lapSessions.length ? (
                <div className="tg-lap-sessions">
                  {lapSessions.map(({ entry, laps: sessionLaps }) => (
                    <article className="tg-lap-session" key={entry.id}>
                      <header className="tg-lap-session-header">
                        <div>
                          <span>
                            {selectedRaceLabel ||
                              localizeRaceText(entry.stageTitle) ||
                              "Sessão oficial"}
                          </span>
                          <h3>{sessionLaps.length} {sessionLaps.length === 1 ? "volta registrada" : "voltas registradas"}</h3>
                        </div>
                        <p>Melhor volta {formatLapTime(entry.bestLapMs)}</p>
                      </header>
                      <div className="tg-laps-table-wrap">
                        <table className="udk-data-table tg-laps-table">
                          <caption className="sr-only">
                            Volta a volta de {driver.name} em{" "}
                            {selectedRaceLabel ||
                              localizeRaceText(entry.stageTitle) ||
                              "sessão oficial"}
                          </caption>
                          <thead>
                            <tr>
                              <th scope="col">Volta</th>
                              <th scope="col">Tempo da volta</th>
                              <th scope="col">Tempo acumulado</th>
                              <th scope="col">Velocidade</th>
                              <th scope="col">Situação</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sessionLaps.map((lap) => (
                              <tr key={lap.id}>
                                <td data-label="Volta">{lap.lapNumber}</td>
                                <td data-label="Tempo da volta">{formatLapTime(lap.lapTimeMs)}</td>
                                <td data-label="Tempo acumulado">
                                  {formatLapTime(lap.elapsedTimeMs)}
                                </td>
                                <td data-label="Velocidade">{formatSpeed(lap.speedKph)}</td>
                                <td data-label="Situação">
                                  <span className={lap.valid ? "" : "is-invalid"}>
                                    {lap.valid ? "Registrada" : (lap.invalidReason ?? "Não válida")}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EditorialEmpty
                  index="03"
                  title={
                    requestedResultId !== undefined && !selectedResult
                      ? "Prova não encontrada."
                      : selectedResult && !selectedEntries.length
                        ? "Piloto sem resultado nesta prova."
                        : "Volta a volta ainda não publicada."
                  }
                  description={
                    selectedRaceLabel && !selectedEntries.length
                      ? `Não há resultado publicado de ${driver.name} em ${selectedRaceLabel}. Consulte a classificação desta prova ou escolha outra corrida.`
                      : selectedRaceLabel
                        ? `Os tempos de cada volta de ${driver.name} em ${selectedRaceLabel} ainda não estão disponíveis. Consulte o resultado oficial desta prova.`
                        : requestedResultId !== undefined
                          ? "O link não corresponde a uma prova publicada. Volte aos resultados para selecionar a corrida."
                          : "Os detalhes individuais aparecerão aqui quando o relatório oficial for importado."
                  }
                  {...(selectedPdf
                    ? { action: { href: selectedPdf, label: "Abrir PDF desta prova" } }
                    : requestedResultId !== undefined
                      ? { action: { href: selectedResultsHref, label: "Escolher uma prova" } }
                      : {})}
                />
              )}
            </section>
          </div>
        </section>

        <section className="tg-inline-cta">
          <div className="race-container">
            <Flag aria-hidden="true" />
            <div>
              <h2>Próximas etapas</h2>
            </div>
            <Link href="/calendario" className="race-button race-button-primary">
              Ver calendário <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>
    </RaceShell>
  );
}
