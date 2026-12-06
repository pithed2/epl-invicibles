import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  FORMATION_IDS, buildPool, choose, defaultSlot, eligible, isComplete, newDraft, openSlots, skipClub, skipSeason,
  slotsFor, slotsOf, spin, type DraftState,
} from "@/lib/engine/draft";
import { simulateSeason } from "@/lib/engine/season";
import { unpackHost, unpackPlayers, type GameData } from "@/lib/data/game";

const data = JSON.parse(readFileSync(path.resolve(__dirname, "../public/data/game.json"), "utf8")) as GameData;
const pool = buildPool(unpackPlayers(data));

function autoDraft(seed: string, formation = FORMATION_IDS[0]): DraftState {
  let st = newDraft(seed, formation);
  while (!isComplete(st)) {
    st = spin(pool, st);
    const best = eligible(pool, st, st.spin!.club, st.spin!.season).sort((a, b) => b.overall - a.overall)[0];
    st = choose(pool, st, best.id, defaultSlot(st, best)!.id);
  }
  return st;
}

describe("game data", () => {
  it("has every rated player-season and 31 host seasons (1995-96 to 2025-26)", () => {
    expect(data.players.length).toBeGreaterThan(8000);
    expect(data.hosts).toHaveLength(31);
    expect(data.hosts.every((h) => h.matches.length === 380)).toBe(true);
  });
});

describe("Classic draft", () => {
  it("fills all 11 slots in every formation with fitting, unique players", () => {
    for (const f of FORMATION_IDS) {
      const st = autoDraft(`f-${f}`, f);
      const picks = slotsOf(st).map((sl) => ({ sl, p: st.picks[sl.id] }));
      expect(picks.every(({ sl, p }) => p && sl.groups.includes(p.group))).toBe(true);
      expect(new Set(picks.map(({ p }) => p.id)).size).toBe(11);
    }
  });
  it("is the same for the same seed", () => {
    expect(autoDraft("same")).toEqual(autoDraft("same"));
    expect(autoDraft("same")).not.toEqual(autoDraft("other"));
  });
  it("offers only players who fit an open slot, and places them only in a slot for their position", () => {
    let st = spin(pool, newDraft("x", "4-3-3"));
    const offers = eligible(pool, st, st.spin!.club, st.spin!.season);
    expect(offers.length).toBeGreaterThan(0);
    const p = offers[0];
    const wrong = openSlots(st).find((sl) => !sl.groups.includes(p.group))!;
    expect(choose(pool, st, p.id, wrong.id)).toBe(st);
    st = choose(pool, st, p.id, slotsFor(st, p)[0].id);
    expect(Object.values(st.picks)).toHaveLength(1);
  });
  it("after the GK slot is filled, no goalkeeper is offered again", () => {
    let st = newDraft("gk", "4-4-2");
    while (!st.picks.gk) {
      st = spin(pool, st);
      const offers = eligible(pool, st, st.spin!.club, st.spin!.season);
      const gk = offers.find((p) => p.group === "GK");
      const p = gk ?? offers[0];
      st = choose(pool, st, p.id, gk ? "gk" : defaultSlot(st, p)!.id);
    }
    for (let i = 0; i < 20 && !isComplete(st); i++) {
      st = spin(pool, st);
      expect(eligible(pool, st, st.spin!.club, st.spin!.season).some((p) => p.group === "GK")).toBe(false);
      const p = eligible(pool, st, st.spin!.club, st.spin!.season)[0];
      st = choose(pool, st, p.id, defaultSlot(st, p)!.id);
    }
  });
  it("club skip keeps the season, season skip keeps the club, 2 of each", () => {
    let st = spin(pool, newDraft("skips", "4-4-2"));
    const first = st.spin!;
    st = skipClub(pool, st);
    expect(st.spin!.season).toBe(first.season);
    expect(st.spin!.club).not.toBe(first.club);
    const second = st.spin!;
    st = skipSeason(pool, st);
    expect(st.spin!.club).toBe(second.club);
    expect(st.spin!.season).not.toBe(second.season);
    st = skipClub(pool, skipSeason(pool, st));
    expect([st.clubSkips, st.seasonSkips]).toEqual([0, 0]);
    expect(skipClub(pool, st)).toBe(st);
  });
  it("a drafted XI plays a 38-match host season", () => {
    const st = autoDraft("play");
    const r = simulateSeason({ xi: slotsOf(st).map((sl) => ({ rating: st.picks[sl.id] })), host: unpackHost(data.hosts[8]), seed: st.seed });
    expect(r.matches).toHaveLength(38);
  });
});

describe("roster view", () => {
  it("lists the whole squad and marks filled positions and picked players as unavailable", async () => {
    const { roster } = await import("@/lib/engine/draft");
    let st = spin(pool, newDraft("roster", "4-4-2"));
    const all = roster(pool, st, st.spin!.club, st.spin!.season);
    expect(all.every((r) => r.unavailable === null)).toBe(true);
    const p = all[0].player;
    st = choose(pool, st, p.id, defaultSlot(st, p)!.id);
    const again = roster(pool, st, p.club, p.season);
    expect(again.find((r) => r.player.id === p.id)!.unavailable).toBe("already-picked");
    expect(again.length).toBe(all.length);
  });
});
