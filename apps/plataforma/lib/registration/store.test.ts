import { describe, expect, it } from "vitest";
import { canEnterBeforeOpening } from "./store";

const now = Date.parse("2026-11-28T12:00:00Z");

describe("canEnterBeforeOpening", () => {
  it("libera admin, organização e testador", () => {
    for (const role of ["admin", "organization", "tester"]) {
      expect(canEnterBeforeOpening([{ role, expires_at: null }], now)).toBe(true);
    }
  });

  it("bloqueia piloto comum e outros papéis", () => {
    expect(canEnterBeforeOpening([{ role: "driver", expires_at: null }], now)).toBe(false);
    expect(canEnterBeforeOpening([{ role: "judge", expires_at: null }], now)).toBe(false);
    expect(canEnterBeforeOpening([], now)).toBe(false);
  });

  it("bloqueia testador vencido", () => {
    expect(canEnterBeforeOpening([{ role: "tester", expires_at: "2026-11-28T11:59:59Z" }], now)).toBe(false);
    expect(canEnterBeforeOpening([{ role: "tester", expires_at: "2026-11-29T00:00:00Z" }], now)).toBe(true);
  });
});
