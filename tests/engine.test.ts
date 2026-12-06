import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { rateSeason, type PositionInfo } from "@/lib/engine/ratings";
import { mostUsedXi } from "@/lib/engine/xi";
import { teamStrength } from "@/lib/engine/team";
import { simulateSeason } from "@/lib/engine/season";
import { poissonQuantile } from "@/lib/engine/poisson";
import { sampleGoals } from "@/lib/engine/match";
import { createRng } from "@/lib/engine/rng";
import type { SeasonFile } from "@/lib/data/types";

const root = path.resolve(__dirname, "../data/epl");
const positions = JSON.parse(readFileSync(path.join(root, "positions.json"), "utf8")) as Record<string, PositionInfo>;
const host = JSON.parse(readFileSync(path.join(root, "seasons", "2003-04.json"), "utf8")) as SeasonFile;
const ratings = rateSeason(host, positions);
const xiOf = (club: string) => mostUsedXi(ratings, club)!.map((rating) => ({ rating }));
const unbeatenRate = (club: string, runs: number) => {
  let n = 0;
  for (let i = 0; i < runs; i++) if (simulateSeason({ xi: xiOf(club), host, seed: `t${i}` }).unbeaten) n++;
  return n / runs;
};

describe("poisson quantile", () => {
  it("luck 1 keeps the Poisson mean", () => {
    const rng = createRng("mean");
    let sum = 0;
    for (let i = 0; i < 20000; i++) sum += sampleGoals(rng, 1.4, 1);
    expect(sum / 20000).toBeCloseTo(1.4, 1);
  });
  it("luck 0 always gives the median", () => {
    const rng = createRng("median");
    for (let i = 0; i < 100; i++) expect(sampleGoals(rng, 1.4, 0)).toBe(poissonQuantile(1.4, 0.5));
    expect(poissonQuantile(1.4, 0.5)).toBe(1);
  });
});

describe("team strength", () => {
  it("needs exactly 11 players", () => {
    expect(() => teamStrength(xiOf("arsenal").slice(0, 10))).toThrow();
  });
});

describe("season simulation (Classic)", () => {
  it("plays the replaced club's 38 real fixtures, champion by default", () => {
    const r = simulateSeason({ xi: xiOf("arsenal"), host, seed: "a" });
    expect(r.replaced).toBe(host.clubs[0].id);
    expect(r.matches).toHaveLength(38);
    expect(r.matches.filter((m) => m.home)).toHaveLength(19);
    expect(r.won + r.drawn + r.lost).toBe(38);
    expect(r.points).toBe(3 * r.won + r.drawn);
    expect(r.unbeaten).toBe(r.lost === 0);
  });
  it("is deterministic for a seed and changes with the seed", () => {
    const a = simulateSeason({ xi: xiOf("arsenal"), host, seed: "same" });
    const b = simulateSeason({ xi: xiOf("arsenal"), host, seed: "same" });
    const c = simulateSeason({ xi: xiOf("arsenal"), host, seed: "other" });
    expect(b).toEqual(a);
    expect(c.matches.map((m) => `${m.userGoals}-${m.oppGoals}`)).not.toEqual(a.matches.map((m) => `${m.userGoals}-${m.oppGoals}`));
  });
  it("Arsenal 2003-04's own XI goes unbeaten now and then, but rarely (luck 0.8: about 3%)", () => {
    const rate = unbeatenRate("arsenal", 1000);
    expect(rate).toBeGreaterThan(0.005);
    expect(rate).toBeLessThan(0.08);
  });
  it("a mid-table XI never goes unbeaten", () => {
    expect(unbeatenRate(host.clubs[9].id, 200)).toBe(0);
  });
});
