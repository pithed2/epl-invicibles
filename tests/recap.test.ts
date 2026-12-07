import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { unpackHost, unpackPlayers, type GameData } from "@/lib/data/game";
import { simulateSeason } from "@/lib/engine/season";
import { USER_CLUB, compareWithReplaced, finalTable, playerLines, seasonLeaders } from "@/lib/engine/recap";
import type { DraftPlayer } from "@/lib/engine/draft";

const data = JSON.parse(readFileSync(path.resolve(__dirname, "../public/data/game.json"), "utf8")) as GameData;
const players = unpackPlayers(data);
const hostOf = (season: string) => unpackHost(data.hosts.find((h) => h.season === season)!);

const xiOf = (club: string, season: string): DraftPlayer[] => {
  const squad = players.filter((p) => p.club === club && p.season === season).sort((a, b) => b.minutes - a.minutes);
  return [squad.find((p) => p.group === "GK")!, ...squad.filter((p) => p.group !== "GK").slice(0, 10)];
};
const run = (season: string, seed: string, xi = xiOf("arsenal", "2003-04")) => {
  const host = hostOf(season);
  const result = simulateSeason({ xi: xi.map((rating) => ({ rating })), host, seed });
  return { host, result, xi };
};

describe("final table", () => {
  it("has 20 clubs, 38 matches each, your XI in place of the champion", () => {
    const { host, result } = run("2003-04", "t1");
    const table = finalTable(host, result);
    expect(table).toHaveLength(20);
    expect(table.every((r) => r.played === 38)).toBe(true);
    expect(table.some((r) => r.club === result.replaced)).toBe(false);
    const you = table.find((r) => r.club === USER_CLUB)!;
    expect([you.won, you.drawn, you.lost, you.pts]).toEqual([result.won, result.drawn, result.lost, result.points]);
    // Every goal scored is a goal conceded somewhere.
    expect(table.reduce((s, r) => s + r.gf, 0)).toBe(table.reduce((s, r) => s + r.ga, 0));
    // Sorted by points.
    for (let i = 1; i < table.length; i++) expect(table[i - 1].pts).toBeGreaterThanOrEqual(table[i].pts);
  });

  it("applies real points deductions (Portsmouth 2009-10: -9)", () => {
    const { host, result } = run("2009-10", "t2");
    const pompey = finalTable(host, result).find((r) => r.club === "portsmouth")!;
    expect(pompey.deduction).toBe(-9);
    expect(pompey.pts).toBe(3 * pompey.won + pompey.drawn - 9);
  });
});

describe("champion check", () => {
  it("uses the replaced club's real record", () => {
    const { host, result } = run("2003-04", "t3");
    const c = compareWithReplaced(host, result);
    expect(c.club).toBe("arsenal");
    expect([c.real.won, c.real.drawn, c.real.lost, c.real.pts]).toEqual([26, 12, 0, 90]);
    expect(c.pointsDiff).toBe(result.points - 90);
    expect(c.verdict).toBe(c.pointsDiff > 0 || (c.pointsDiff === 0 && c.gdDiff > 0) ? "beat" : c.pointsDiff === 0 && c.gdDiff === 0 ? "matched" : "fell-short");
  });
});

describe("player lines and leaders", () => {
  it("gives out every goal, never assists his own goal, and is seeded", () => {
    const { result, xi } = run("2003-04", "t4");
    const lines = playerLines(xi, result, "t4");
    expect(lines.reduce((s, l) => s + l.goals, 0)).toBe(result.gf);
    expect(lines.reduce((s, l) => s + l.assists, 0)).toBeLessThanOrEqual(result.gf);
    expect(lines.find((l) => l.player.group === "GK")!.goals).toBe(0);
    expect(playerLines(xi, result, "t4")).toEqual(lines);
  });

  it("strikers outscore defenders over many seasons", () => {
    let st = 0, cb = 0;
    for (let i = 0; i < 50; i++) {
      const { result, xi } = run("2003-04", `s${i}`);
      for (const l of playerLines(xi, result, `s${i}`)) {
        if (l.player.group === "ST") st += l.goals;
        if (l.player.group === "CB") cb += l.goals;
      }
    }
    expect(st).toBeGreaterThan(5 * cb);
  });

  it("leaders mix your players with the other clubs' real ones", () => {
    const { host, result, xi } = run("2003-04", "t5");
    const lines = playerLines(xi, result, "t5");
    const hostPlayers = players.filter((p) => p.season === host.season);
    const leaders = seasonLeaders(lines, hostPlayers, result.replaced);
    expect(leaders.goals).toHaveLength(5);
    expect(leaders.goals.some((e) => e.club === result.replaced)).toBe(false);
    for (let i = 1; i < 5; i++) expect(leaders.goals[i - 1].value).toBeGreaterThanOrEqual(leaders.goals[i].value);
  });
});
