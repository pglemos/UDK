import { describe, expect, it } from "vitest";
import { currentFeeCents, isRegistrationOpen, pendingOpening, upcomingFee, type SeasonPricing } from "./pricing";

// Calendário 2027·1 (horário de Brasília). Os testes de abertura usam opensAt em 10/12;
// o calendário real abre em 08/12 a R$ 450, R$ 400 de 10/12 00:00 até 20/12 23:59:59, depois R$ 450.
const season: SeasonPricing = {
  status: "registration",
  feeCents: 45000,
  earlyFeeCents: 40000,
  earlyFeeFrom: null,
  earlyFeeUntil: "2026-12-21T00:00:00-03:00",
  opensAt: "2026-12-10T00:00:00-03:00",
};

const at = (iso: string) => new Date(iso);

describe("abertura", () => {
  it("fechada antes de 10/12 00:00 e aberta a partir dele", () => {
    expect(isRegistrationOpen(season, at("2026-12-09T23:59:59-03:00"))).toBe(false);
    expect(isRegistrationOpen(season, at("2026-12-10T00:00:00-03:00"))).toBe(true);
    expect(isRegistrationOpen(season, at("2027-01-15T12:00:00-03:00"))).toBe(true);
  });

  it("rascunho nunca abre, mesmo depois da data", () => {
    expect(isRegistrationOpen({ ...season, status: "draft" }, at("2026-12-15T12:00:00-03:00"))).toBe(false);
  });

  it("sem data de abertura, vale só o status", () => {
    expect(isRegistrationOpen({ ...season, opensAt: null }, at("2026-12-01T00:00:00-03:00"))).toBe(true);
  });

  it("informa a abertura só enquanto ela está no futuro", () => {
    expect(pendingOpening(season, at("2026-12-08T10:00:00-03:00"))).toBe("2026-12-10T03:00:00.000Z");
    expect(pendingOpening(season, at("2026-12-10T00:00:01-03:00"))).toBeNull();
    expect(pendingOpening({ ...season, status: "draft" }, at("2026-12-08T10:00:00-03:00"))).toBeNull();
  });
});

describe("calendário real: abre hoje sem desconto", () => {
  const real: SeasonPricing = {
    ...season,
    opensAt: "2026-12-08T15:00:00-03:00",
    earlyFeeFrom: "2026-12-10T00:00:00-03:00",
  };

  it("R$ 450 de 08/12 até 09/12 23:59:59", () => {
    expect(isRegistrationOpen(real, at("2026-12-08T15:00:00-03:00"))).toBe(true);
    expect(currentFeeCents(real, at("2026-12-08T15:00:00-03:00"))).toBe(45000);
    expect(currentFeeCents(real, at("2026-12-09T23:59:59-03:00"))).toBe(45000);
    expect(upcomingFee(real, at("2026-12-09T12:00:00-03:00"))).toBeNull();
  });

  it("R$ 400 de 10/12 00:00 até 20/12 23:59:59", () => {
    expect(currentFeeCents(real, at("2026-12-10T00:00:00-03:00"))).toBe(40000);
    expect(currentFeeCents(real, at("2026-12-20T23:59:59-03:00"))).toBe(40000);
    expect(upcomingFee(real, at("2026-12-15T12:00:00-03:00"))).toEqual({ cents: 45000, from: "2026-12-21T03:00:00.000Z" });
  });

  it("R$ 450 a partir de 21/12 00:00", () => {
    expect(currentFeeCents(real, at("2026-12-21T00:00:00-03:00"))).toBe(45000);
  });
});

describe("taxa", () => {
  it("R$ 400 durante todo o período promocional", () => {
    expect(currentFeeCents(season, at("2026-12-10T00:00:00-03:00"))).toBe(40000);
    expect(currentFeeCents(season, at("2026-12-20T23:59:00-03:00"))).toBe(40000);
    expect(currentFeeCents(season, at("2026-12-20T23:59:59-03:00"))).toBe(40000);
  });

  it("R$ 450 a partir de 21/12 00:00", () => {
    expect(currentFeeCents(season, at("2026-12-21T00:00:00-03:00"))).toBe(45000);
    expect(currentFeeCents(season, at("2027-02-01T10:00:00-03:00"))).toBe(45000);
  });

  it("avisa a próxima taxa só durante o lote promocional", () => {
    expect(upcomingFee(season, at("2026-12-15T10:00:00-03:00"))).toEqual({
      cents: 45000,
      from: "2026-12-21T03:00:00.000Z",
    });
    expect(upcomingFee(season, at("2026-12-21T00:00:00-03:00"))).toBeNull();
  });

  it("sem lote promocional cobra a taxa cheia", () => {
    const flat = { ...season, earlyFeeCents: null, earlyFeeUntil: null };
    expect(currentFeeCents(flat, at("2026-12-15T10:00:00-03:00"))).toBe(45000);
    expect(upcomingFee(flat, at("2026-12-15T10:00:00-03:00"))).toBeNull();
  });
});
