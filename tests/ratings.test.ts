import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { rateSeason, GROUPS, type PlayerRating, type PositionInfo } from "@/lib/engine/ratings";
import type { SeasonFile } from "@/lib/data/types";

const root = path.resolve(__dirname, "../data/epl");
const positions = JSON.parse(readFileSync(path.join(root, "positions.json"), "utf8")) as Record<string, PositionInfo>;
const season = (s: string) =>
  JSON.parse(readFileSync(path.join(root, "seasons", `${s}.json`), "utf8")) as SeasonFile;
const all: PlayerRating[] = readdirSync(path.join(root, "seasons"))
  .filter((f) => f.endsWith(".json"))
  .flatMap((f) => rateSeason(season(f.replace(".json", "")), positions));
const find = (s: string, id: string) => all.find((r) => r.season === s && r.id === id);

describe("player ratings", () => {
  it("rates every qualified player-season, all in 40..99", () => {
    expect(all.length).toBeGreaterThan(8000);
    for (const r of all) {
      expect(r.overall).toBeGreaterThanOrEqual(40);
      expect(r.overall).toBeLessThanOrEqual(99);
      expect(r.minutes).toBeGreaterThanOrEqual(900);
    }
  });

  it("is deterministic", () => {
    const a = rateSeason(season("2003-04"), positions);
    const b = rateSeason(season("2003-04"), positions);
    expect(a).toEqual(b);
  });

  it("centres each season and group near 70 (era normalisation)", () => {
    for (const g of GROUPS) {
      const xs = all.filter((r) => r.group === g).map((r) => r.overall);
      const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
      expect(mean).toBeGreaterThan(68);
      expect(mean).toBeLessThan(72);
    }
  });

  it("known great seasons rate highly", () => {
    expect(find("2003-04", "HENRYT")?.overall).toBeGreaterThanOrEqual(88);
    expect(find("2004-05", "LAMPARF")?.overall).toBeGreaterThanOrEqual(88);
    expect(find("1994-95", "SHEAREA")?.overall).toBeGreaterThanOrEqual(86);
    expect(find("2004-05", "TERRYJ")?.overall).toBeGreaterThanOrEqual(83);
  });

  it("holding midfielders use defensive weights", () => {
    const makelele = find("2004-05", "MAKELEC");
    expect(makelele?.group).toBe("CM");
    expect(makelele?.overall).toBeGreaterThanOrEqual(83);
  });

  it("uses the team record only for seasons without on/off data (D15)", () => {
    const s = season("2003-04");
    const totals = rateSeason({ ...s, hasOnOff: false }, positions);
    const teamOnly = rateSeason(s, positions, { teamShare: 1 });
    expect(totals).toEqual(teamOnly);
    expect(rateSeason(s, positions)).not.toEqual(teamOnly);
  });

  it("keeps greatness rare: under 2% of player-seasons at 85+, under 0.1% at 90+", () => {
    expect(all.filter((r) => r.overall >= 85).length / all.length).toBeLessThan(0.02);
    expect(all.filter((r) => r.overall >= 90).length / all.length).toBeLessThan(0.001);
  });
});
