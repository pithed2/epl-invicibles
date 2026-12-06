// Classic draft (docs/PLAN.md sections 3 and 6, decisions D5, D16-D18).
// Pure functions over an immutable state, so the browser, the bot and a future
// server-side replay check all draft the same way from the same seed.
import type { Group } from "./ratings";
import { createRng, pick } from "./rng.ts";
import { CLASSIC_RULES } from "./rules.ts";
import { GK_DEFENCE_MULTIPLIER, SPLIT } from "./team.ts";

export interface DraftPlayer {
  id: string;
  name: string;
  club: string;
  season: string;
  group: Group;
  overall: number;
  minutes: number;
  apps: number;
  goals: number;
  assists: number;
}

export interface Slot {
  id: string;
  label: string;
  groups: readonly Group[];
  /** Pitch position in %, x left to right, y own goal (100) to attack (0). */
  x: number;
  y: number;
}

const s = (id: string, label: string, groups: Group[], x: number, y: number): Slot => ({ id, label, groups, x, y });
const back4 = [s("gk", "GK", ["GK"], 50, 92), s("lb", "LB", ["FB"], 14, 72), s("lcb", "CB", ["CB"], 38, 76), s("rcb", "CB", ["CB"], 62, 76), s("rb", "RB", ["FB"], 86, 72)];

export const FORMATIONS = {
  "4-4-2": [...back4, s("lm", "LM", ["AM", "CM"], 14, 45), s("lcm", "CM", ["CM"], 38, 50), s("rcm", "CM", ["CM"], 62, 50), s("rm", "RM", ["AM", "CM"], 86, 45), s("ls", "ST", ["ST"], 38, 18), s("rs", "ST", ["ST"], 62, 18)],
  "4-3-3": [...back4, s("lcm", "CM", ["CM"], 28, 52), s("cm", "CM", ["CM"], 50, 56), s("rcm", "CM", ["CM"], 72, 52), s("lw", "LW", ["AM", "ST"], 16, 24), s("st", "ST", ["ST"], 50, 16), s("rw", "RW", ["AM", "ST"], 84, 24)],
  "3-5-2": [s("gk", "GK", ["GK"], 50, 92), s("lcb", "CB", ["CB"], 28, 76), s("cb", "CB", ["CB"], 50, 78), s("rcb", "CB", ["CB"], 72, 76), s("lwb", "LWB", ["FB"], 10, 50), s("lcm", "CM", ["CM"], 34, 56), s("rcm", "CM", ["CM"], 66, 56), s("rwb", "RWB", ["FB"], 90, 50), s("am", "AM", ["AM"], 50, 36), s("ls", "ST", ["ST"], 38, 16), s("rs", "ST", ["ST"], 62, 16)],
  "4-2-3-1": [...back4, s("ldm", "CM", ["CM"], 38, 58), s("rdm", "CM", ["CM"], 62, 58), s("lam", "LW", ["AM", "ST"], 16, 34), s("am", "AM", ["AM"], 50, 36), s("ram", "RW", ["AM", "ST"], 84, 34), s("st", "ST", ["ST"], 50, 14)],
} satisfies Record<string, Slot[]>;
export type FormationId = keyof typeof FORMATIONS;
export const FORMATION_IDS = Object.keys(FORMATIONS) as FormationId[];

/** Players grouped by club-season, built once from the game data. */
export interface DraftPool {
  byClubSeason: Map<string, DraftPlayer[]>;
  clubSeasons: string[]; // "club|season" keys
}

export function buildPool(players: readonly DraftPlayer[]): DraftPool {
  const byClubSeason = new Map<string, DraftPlayer[]>();
  for (const p of players) {
    const k = `${p.club}|${p.season}`;
    if (!byClubSeason.has(k)) byClubSeason.set(k, []);
    byClubSeason.get(k)!.push(p);
  }
  return { byClubSeason, clubSeasons: [...byClubSeason.keys()].sort() };
}

export interface Spin {
  club: string;
  season: string;
}

export interface DraftState {
  seed: string;
  formation: FormationId;
  picks: Record<string, DraftPlayer>; // slot id -> player
  spin: Spin | null;
  spinCount: number; // random draws used so far; each draw gets its own seeded RNG
  clubSkips: number;
  seasonSkips: number;
}

export function newDraft(seed: string, formation: FormationId): DraftState {
  return { seed, formation, picks: {}, spin: null, spinCount: 0, clubSkips: CLASSIC_RULES.clubSkips, seasonSkips: CLASSIC_RULES.seasonSkips };
}

export const slotsOf = (st: DraftState): Slot[] => FORMATIONS[st.formation];
export const openSlots = (st: DraftState) => slotsOf(st).filter((x) => !st.picks[x.id]);
export const isComplete = (st: DraftState) => openSlots(st).length === 0;
const usedIds = (st: DraftState) => new Set(Object.values(st.picks).map((p) => p.id));

/** Open slots this player can fill: the slot must take the position he played that season. */
export function slotsFor(st: DraftState, p: Pick<DraftPlayer, "group">): Slot[] {
  return openSlots(st).filter((sl) => sl.groups.includes(p.group));
}

/** Players in a club-season who fit at least one open slot and are not already picked (any season). */
export function eligible(pool: DraftPool, st: DraftState, club: string, season: string): DraftPlayer[] {
  const used = usedIds(st);
  const groups = new Set(openSlots(st).flatMap((sl) => sl.groups));
  return (pool.byClubSeason.get(`${club}|${season}`) ?? []).filter((p) => groups.has(p.group) && !used.has(p.id));
}

export type Unavailable = "position-filled" | "already-picked";

/** The whole club-season roster, with why a player can't be drafted (null = he can). */
export function roster(pool: DraftPool, st: DraftState, club: string, season: string): { player: DraftPlayer; unavailable: Unavailable | null }[] {
  const used = usedIds(st);
  const groups = new Set(openSlots(st).flatMap((sl) => sl.groups));
  return (pool.byClubSeason.get(`${club}|${season}`) ?? []).map((p) => ({
    player: p,
    unavailable: used.has(p.id) ? "already-picked" : groups.has(p.group) ? null : "position-filled",
  }));
}

const rngFor = (st: DraftState) => createRng(`${st.seed}|draft|${st.spinCount}`);
const keyHas = (pool: DraftPool, st: DraftState) => (k: string) => {
  const [club, season] = k.split("|");
  return eligible(pool, st, club, season).length > 0;
};

/** Spin: a random club-season (all equally likely, D18) with at least one player for an open slot. */
export function spin(pool: DraftPool, st: DraftState): DraftState {
  if (isComplete(st) || st.spin) return st;
  const [club, season] = pick(rngFor(st), pool.clubSeasons.filter(keyHas(pool, st))).split("|");
  return { ...st, spin: { club, season }, spinCount: st.spinCount + 1 };
}

export function canSkipClub(pool: DraftPool, st: DraftState) {
  return !!st.spin && st.clubSkips > 0 && clubOptions(pool, st).length > 0;
}
export function canSkipSeason(pool: DraftPool, st: DraftState) {
  return !!st.spin && st.seasonSkips > 0 && seasonOptions(pool, st).length > 0;
}
const clubOptions = (pool: DraftPool, st: DraftState) =>
  pool.clubSeasons.filter((k) => k.endsWith(`|${st.spin!.season}`) && !k.startsWith(`${st.spin!.club}|`)).filter(keyHas(pool, st));
const seasonOptions = (pool: DraftPool, st: DraftState) =>
  pool.clubSeasons.filter((k) => k.startsWith(`${st.spin!.club}|`) && !k.endsWith(`|${st.spin!.season}`)).filter(keyHas(pool, st));

/** Club skip: same season, another club. */
export function skipClub(pool: DraftPool, st: DraftState): DraftState {
  if (!canSkipClub(pool, st)) return st;
  const [club, season] = pick(rngFor(st), clubOptions(pool, st)).split("|");
  return { ...st, spin: { club, season }, spinCount: st.spinCount + 1, clubSkips: st.clubSkips - 1 };
}

/** Season skip: same club, another season. */
export function skipSeason(pool: DraftPool, st: DraftState): DraftState {
  if (!canSkipSeason(pool, st)) return st;
  const [club, season] = pick(rngFor(st), seasonOptions(pool, st)).split("|");
  return { ...st, spin: { club, season }, spinCount: st.spinCount + 1, seasonSkips: st.seasonSkips - 1 };
}

/** Pick a player from the current spin and place him in an open slot that takes his position. */
export function choose(pool: DraftPool, st: DraftState, playerId: string, slotId: string): DraftState {
  if (!st.spin) return st;
  const p = eligible(pool, st, st.spin.club, st.spin.season).find((x) => x.id === playerId);
  if (!p || !slotsFor(st, p).some((sl) => sl.id === slotId)) return st;
  return { ...st, picks: { ...st.picks, [slotId]: p }, spin: null };
}

/** Default slot for a player: the most specific open slot (fewest accepted positions) that fits. */
export function defaultSlot(st: DraftState, p: Pick<DraftPlayer, "group">): Slot | undefined {
  return [...slotsFor(st, p)].sort((a, b) => a.groups.length - b.groups.length)[0];
}

/**
 * What a player adds to the XI's Attack and Defence compared with an average (70) player
 * in that slot, on the team-strength scale (lib/engine/team.ts). Shown on the player card.
 */
export function slotImpact(formation: FormationId, player: Pick<DraftPlayer, "group" | "overall">) {
  const slots = FORMATIONS[formation];
  const defW = (g: Group) => SPLIT[g].def * (g === "GK" ? GK_DEFENCE_MULTIPLIER : 1);
  const attTotal = slots.reduce((t, sl) => t + SPLIT[sl.groups[0]].att, 0);
  const defTotal = slots.reduce((t, sl) => t + defW(sl.groups[0]), 0);
  const diff = player.overall - 70;
  return { attack: (diff * SPLIT[player.group].att) / attTotal, defence: (diff * defW(player.group)) / defTotal };
}
