import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
type Entry = {
  slug: string;
  category: string;
  position: number;
  status: string;
  laps: number;
  total_time_ms: number;
  best_lap_ms: number;
  penalty_points: number;
  pole: boolean;
  fastest_lap: boolean;
  best_pit: boolean;
  expected_points: number;
  pit_stops_ms: number[];
  lap_times: { number: number; time_ms: number }[];
};
const { entries }: { entries: Entry[] } = JSON.parse(
  fs.readFileSync(path.join(root, "docs/results/2026-12-12-stage-5.json"), "utf8"),
);
const classified = entries.filter((e) => e.status === "classified");
const disqualified = entries.filter((e) => e.status === "disqualified");

describe("12 December 2026 final Endurance import", () => {
  it("keeps every driver and every recorded lap", () => {
    expect(entries.map((e) => e.position)).toEqual(Array.from({ length: 27 }, (_, i) => i + 1));
    expect(entries.reduce((sum, e) => sum + e.laps, 0)).toBe(1290);
    for (const e of entries) {
      expect(e.lap_times.map((lap) => lap.number)).toEqual(Array.from({ length: e.laps }, (_, i) => i + 1));
      expect(Math.min(...e.lap_times.map((lap) => lap.time_ms))).toBe(e.best_lap_ms);
    }
  });

  it("orders classified drivers by laps and then time", () => {
    const sorted = [...classified].sort((a, b) => b.laps - a.laps || a.total_time_ms - b.total_time_ms);
    expect(sorted.map((e) => e.slug)).toEqual(classified.map((e) => e.slug));
  });

  it("applies Endurance points, bonuses and penalties", () => {
    for (const e of classified) {
      const base =
        ({ 1: 150, 2: 145, 3: 142, 4: 140, 5: 138 } as Record<number, number>)[e.position] ?? 143 - e.position;
      const bonus = Number(e.pole) + Number(e.fastest_lap) + 10 * Number(e.best_pit);
      expect(e.expected_points).toBe(base + bonus - e.penalty_points);
      expect(e.pit_stops_ms.filter((pit) => pit >= 300_000)).toHaveLength(2);
    }
    expect(entries.filter((e) => e.pole).map((e) => e.slug)).toEqual(["guilherme-faria"]);
    expect(entries.filter((e) => e.fastest_lap).map((e) => e.slug)).toEqual(["enzo-camara"]);
    expect(entries.filter((e) => e.best_pit).map((e) => e.slug)).toEqual(["anderson-silveira"]);
  });

  it("disqualifies only irregular pit stops, at -20 points each", () => {
    expect(disqualified.map((e) => e.slug)).toEqual([
      "pablo-fonseca",
      "vitor-hugo",
      "rafael-soares",
      "toninho-da-prata",
      "pedro-guilherme",
    ]);
    for (const e of disqualified) {
      expect(e.expected_points).toBe(-20);
      expect(e.pit_stops_ms.filter((pit) => pit >= 300_000).length).toBeLessThan(2);
    }
  });
});
