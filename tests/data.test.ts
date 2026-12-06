import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { SeasonFile } from "@/lib/data/types";

const dir = path.resolve(__dirname, "../data/epl/seasons");
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const load = (f: string) => JSON.parse(readFileSync(path.join(dir, f), "utf8")) as SeasonFile;

describe("epldata season files", () => {
  it("has 26 seasons, 1992-93 to 2017-18", () => {
    expect(files.length).toBe(26);
    expect(files[0]).toBe("1992-93.json");
    expect(files.at(-1)).toBe("2017-18.json");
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
  });
});
