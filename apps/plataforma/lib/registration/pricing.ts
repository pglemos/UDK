/**
 * Abertura e preço da inscrição pelo relógio, sem ninguém mexer no banco na hora.
 * - Abre quando status = 'registration' e já passou registration_opens_at (se houver).
 * - Cobra early_fee_cents de early_fee_from (se houver) até early_fee_until (exclusivo); fora disso, registration_fee_cents.
 */

export type SeasonPricing = {
  status: string;
  /** Taxa cheia, cobrada depois do lote promocional. */
  feeCents: number;
  earlyFeeCents: number | null;
  /** ISO. A taxa promocional começa neste instante; null = desde a abertura. */
  earlyFeeFrom: string | null;
  /** ISO. A taxa promocional vale até este instante (exclusivo). */
  earlyFeeUntil: string | null;
  /** ISO. Antes deste instante a inscrição fica fechada, mesmo com status 'registration'. */
  opensAt: string | null;
};

function time(iso: string | null): number | null {
  if (!iso) return null;
  const value = Date.parse(iso);
  return Number.isNaN(value) ? null : value;
}

function earlyActive(season: SeasonPricing, now: Date): boolean {
  const from = time(season.earlyFeeFrom);
  const until = time(season.earlyFeeUntil);
  return (
    season.earlyFeeCents !== null &&
    until !== null &&
    now.getTime() < until &&
    (from === null || now.getTime() >= from)
  );
}

export function currentFeeCents(season: SeasonPricing, now: Date): number {
  return earlyActive(season, now) ? (season.earlyFeeCents as number) : season.feeCents;
}

/** Próxima taxa e quando passa a valer, enquanto o lote promocional estiver ativo. */
export function upcomingFee(season: SeasonPricing, now: Date): { cents: number; from: string } | null {
  if (!earlyActive(season, now) || season.earlyFeeCents === season.feeCents) return null;
  return { cents: season.feeCents, from: new Date(time(season.earlyFeeUntil) as number).toISOString() };
}

export function isRegistrationOpen(season: SeasonPricing, now: Date): boolean {
  if (season.status !== "registration") return false;
  const opens = time(season.opensAt);
  return opens === null || now.getTime() >= opens;
}

/** Data de abertura ainda no futuro (para avisar quando abre); null se já abriu ou não há data. */
export function pendingOpening(season: SeasonPricing, now: Date): string | null {
  const opens = time(season.opensAt);
  if (season.status !== "registration" || opens === null || now.getTime() >= opens) return null;
  return new Date(opens).toISOString();
}
