import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { SeasonFile } from "@/lib/data/types";

const dir = path.resolve(__dirname, "../data/epl/seasons");
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const load = (f: string) => JSON.parse(readFileSync(path.join(dir, f), "utf8")) as SeasonFile;

describe("season files", () => {
  it("has 34 seasons: epldata 1992-93 to 2017-18, FBref totals 2018-19 to 2025-26", () => {
    expect(files.length).toBe(34);
    expect(files[0]).toBe("1992-93.json");
    expect(files.at(-1)).toBe("2025-26.json");
    for (const f of files) {
      const s = load(f);
      expect(s.source).toBe(s.season < "2018-19" ? "epldata" : "fbref");
      expect(s.hasOnOff === false).toBe(s.source === "fbref"); // D15: totals-only seasons rate from the team record
    }
  });

  it.each(files)("%s: every club plays every other club home and away", (f) => {
    const s = load(f);
    const n = s.clubs.length;
    expect(s.matches.length).toBe(n * (n - 1));
    for (const c of s.clubs) expect(c.played).toBe(2 * (n - 1));
  });

  it.each(files)("%s: team totals match the match list", (f) => {
    const s = load(f);
    const gf = new Map<string, number>();
    for (const m of s.matches) {
      gf.set(m.home, (gf.get(m.home) ?? 0) + m.hg);
      gf.set(m.away, (gf.get(m.away) ?? 0) + m.ag);
    }
    for (const c of s.clubs) expect(gf.get(c.id)).toBe(c.gf);
  });

  it("Arsenal 2003-04 went unbeaten: 26 W, 12 D, 0 L, 90 pts", () => {
    const s = load("2003-04.json");
    let w = 0, d = 0, l = 0;
    for (const m of s.matches) {
      if (m.home !== "arsenal" && m.away !== "arsenal") continue;
      const [us, them] = m.home === "arsenal" ? [m.hg, m.ag] : [m.ag, m.hg];
      if (us > them) w++; else if (us === them) d++; else l++;
    }
    expect([w, d, l]).toEqual([26, 12, 0]);
    expect(s.clubs[0]).toMatchObject({ id: "arsenal", pts: 90 });
  });

  it("known player seasons look right", () => {
    const shearer = load("1994-95.json").players.find((p) => p.id === "SHEAREA");
    expect(shearer?.goals).toBe(34);
    const henry = load("2003-04.json").players.find((p) => p.club === "arsenal" && p.goals === 30);
    expect(henry).toBeDefined();
    const salah = load("2017-18.json").players.find((p) => p.club === "liverpool" && p.goals === 32);
    expect(salah).toBeDefined();
    // FBref seasons keep the epldata id of players who were already in the league.
    expect(load("2018-19.json").players.find((p) => p.id === "SALAHM")?.goals).toBe(22);
    expect(load("2017-18.json").players.find((p) => p.id === "KANEH")?.goals).toBe(30);
    expect(load("2018-19.json").players.find((p) => p.id === "KANEH")?.goals).toBe(17);
  });

  it("FBref seasons: real champions, and players' goals never exceed their club's", () => {
    const champs: Record<string, [string, number]> = {
      "2018-19": ["manchester-city", 98], "2019-20": ["liverpool", 99], "2020-21": ["manchester-city", 86],
      "2021-22": ["manchester-city", 93], "2022-23": ["manchester-city", 89], "2023-24": ["manchester-city", 91],
      "2024-25": ["liverpool", 84],
    };
    for (const [season, [id, pts]] of Object.entries(champs)) expect(load(`${season}.json`).clubs[0]).toMatchObject({ id, pts });
    for (const f of files.filter((f) => f >= "2018-19")) {
      const s = load(f);
      for (const c of s.clubs) {
        const goals = s.players.filter((p) => p.club === c.id).reduce((t, p) => t + p.goals, 0);
        expect(c.gf - goals).toBeGreaterThanOrEqual(0); // the gap is own goals
        expect(c.gf - goals).toBeLessThanOrEqual(8);
      }
    }
  });
});
