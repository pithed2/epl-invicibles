// Season recap (Classic): the final league table, the real champion your XI replaced,
// and season leaders (goals, assists, clean sheets).
//
// The table keeps every real result between the other 19 clubs and swaps in your
// 38 simulated results for the replaced club's. Real points deductions stay.
//
// Goals and assists are given out after the season with their own seeded RNG, so the
// recap never changes a scoreline. A scorer is drawn in proportion to his real
// goals per 90 in his drafted season; an assist the same way from
// assists per 90. Leaders across the league compare your players with the real
// players of the other 19 clubs in the host season (900+ minutes, real totals).
import type { DraftPlayer } from "./draft";
import type { HostSeason, SeasonResult } from "./season";
import { createRng, type Rng } from "./rng.ts";

/** Table id for your XI. Not a real club id (club ids are lowercase slugs). */
export const USER_CLUB = "__xi";

export interface TableRow {
  club: string; // club id, or USER_CLUB
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  /** Real points deduction for that season (0 or negative). */
  deduction: number;
  pts: number;
}

interface Tally { played: number; won: number; drawn: number; lost: number; gf: number; ga: number }
const empty = (): Tally => ({ played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 });
const add = (t: Tally, f: number, a: number) => {
  t.played++; t.gf += f; t.ga += a;
  if (f > a) t.won++; else if (f === a) t.drawn++; else t.lost++;
};
const points = (t: Tally) => 3 * t.won + t.drawn;

/** Real W/D/L for every club in the host season, from its matches. */
function realTallies(host: HostSeason) {
  const t = new Map(host.clubs.map((c) => [c.id, empty()]));
  for (const m of host.matches) {
    add(t.get(m.home)!, m.hg, m.ag);
    add(t.get(m.away)!, m.ag, m.hg);
  }
  return t;
}

// Real Premier League points deductions in 38-match seasons. The season files compute
// points from results only, so deductions live here.
export const POINTS_DEDUCTIONS: Record<string, Record<string, number>> = {
  "1996-97": { middlesbrough: -3 },
  "2009-10": { portsmouth: -9 },
  "2023-24": { everton: -8, "nottingham-forest": -4 },
};

function deductions(host: HostSeason) {
  const known = POINTS_DEDUCTIONS[host.season] ?? {};
  const real = realTallies(host);
  // Also honour a deduction already in the season file (listed points below points on the pitch).
  return new Map(host.clubs.map((c) => [c.id, known[c.id] ?? Math.min(0, c.pts - points(real.get(c.id)!))]));
}

/** Sort: points, goal difference, goals scored, then name order of the id for a stable result. */
const byTable = (a: TableRow, b: TableRow) =>
  b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.club.localeCompare(b.club);

export function finalTable(host: HostSeason, result: SeasonResult): TableRow[] {
  const replaced = result.replaced;
  const ded = deductions(host);
  const t = new Map<string, Tally>(host.clubs.filter((c) => c.id !== replaced).map((c) => [c.id, empty()]));
  for (const m of host.matches) {
    if (m.home === replaced || m.away === replaced) continue;
    add(t.get(m.home)!, m.hg, m.ag);
    add(t.get(m.away)!, m.ag, m.hg);
  }
  const you = empty();
  for (const r of result.matches) {
    add(you, r.userGoals, r.oppGoals);
    add(t.get(r.opponent)!, r.oppGoals, r.userGoals);
  }
  const rows: TableRow[] = [...t].map(([club, x]) => {
    const deduction = ded.get(club) ?? 0;
    return { club, ...x, deduction, pts: points(x) + deduction };
  });
  rows.push({ club: USER_CLUB, ...you, deduction: 0, pts: points(you) });
  return rows.sort(byTable);
}

export interface ChampionComparison {
  club: string; // the real club your XI replaced (the host season's champion by default)
  real: TableRow; // its real record that season
  /** Points: yours minus theirs. */
  pointsDiff: number;
  /** Goal difference: yours minus theirs. */
  gdDiff: number;
  verdict: "beat" | "matched" | "fell-short";
}

/** Your XI against the real record of the club it replaced. Points first, then goal difference. */
export function compareWithReplaced(host: HostSeason, result: SeasonResult): ChampionComparison {
  const club = result.replaced;
  const t = realTallies(host).get(club)!;
  const deduction = deductions(host).get(club) ?? 0;
  const real: TableRow = { club, ...t, deduction, pts: points(t) + deduction };
  const pointsDiff = result.points - real.pts;
  const gdDiff = (result.gf - result.ga) - (real.gf - real.ga);
  const verdict = pointsDiff > 0 || (pointsDiff === 0 && gdDiff > 0) ? "beat"
    : pointsDiff === 0 && gdDiff === 0 ? "matched" : "fell-short";
  return { club, real, pointsDiff, gdDiff, verdict };
}

export interface PlayerLine {
  player: DraftPlayer;
  apps: number;
  goals: number;
  assists: number;
  /** Clean sheets: matches where your XI conceded 0. Shown for GK and defenders. */
  cleanSheets: number;
}

/** Share of goals that get an assist. epldata 1992-2018: about 3 in 4 (primary assists). */
export const ASSIST_RATE = 0.75;

// Small floor so a centre-back with 0 goals can still score now and then.
const FLOOR_PER_90 = 0.02;
// Keepers almost never score or assist; keep them nearly out of the draw.
const GK_FACTOR: Record<"goal" | "assist", number> = { goal: 0, assist: 0.15 };

const per90 = (n: number, minutes: number) => (90 * n) / Math.max(minutes, 900);

function weighted(rng: Rng, weights: readonly number[]): number {
  const total = weights.reduce((s, w) => s + w, 0);
  let x = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i];
    if (x < 0) return i;
  }
  return weights.length - 1;
}

export function playerLines(xi: readonly DraftPlayer[], result: SeasonResult, seed: string): PlayerLine[] {
  const rng = createRng(`${seed}|${result.season}|recap`);
  const w = (p: DraftPlayer, kind: "goal" | "assist") =>
    (per90(kind === "goal" ? p.goals : p.assists, p.minutes) + FLOOR_PER_90) * (p.group === "GK" ? GK_FACTOR[kind] : 1);
  const goalW = xi.map((p) => w(p, "goal"));
  const assistW = xi.map((p) => w(p, "assist"));
  const cleanSheets = result.matches.filter((m) => m.oppGoals === 0).length;
  const lines: PlayerLine[] = xi.map((player) => ({ player, apps: result.matches.length, goals: 0, assists: 0, cleanSheets }));
  for (const m of result.matches) {
    for (let g = 0; g < m.userGoals; g++) {
      const scorer = weighted(rng, goalW);
      lines[scorer].goals++;
      if (rng() < ASSIST_RATE) lines[weighted(rng, assistW.map((x, i) => (i === scorer ? 0 : x)))].assists++;
    }
  }
  return lines;
}

export interface LeaderEntry {
  playerId: string;
  name: string;
  club: string; // club id, or USER_CLUB for your players
  value: number;
}

export interface Leaders {
  goals: LeaderEntry[];
  assists: LeaderEntry[];
  /** Your keeper's clean sheets. Real per-keeper clean sheets are not in the data. */
  cleanSheets: number;
}

/**
 * League-wide leaders: your simulated players plus the real players of the other clubs
 * in the host season. Pass the host season's real players (any club; the replaced club's
 * are dropped). Ties: higher value first, then your player, then name.
 */
export function seasonLeaders(lines: readonly PlayerLine[], hostPlayers: readonly DraftPlayer[], replaced: string, top = 5): Leaders {
  const yours = lines.map((l) => ({ playerId: l.player.id, name: l.player.name, club: USER_CLUB, goals: l.goals, assists: l.assists }));
  const others = hostPlayers.filter((p) => p.club !== replaced)
    .map((p) => ({ playerId: p.id, name: p.name, club: p.club, goals: p.goals, assists: p.assists }));
  const all = [...yours, ...others];
  const board = (k: "goals" | "assists") => all
    .filter((e) => e[k] > 0)
    .sort((a, b) => b[k] - a[k] || Number(b.club === USER_CLUB) - Number(a.club === USER_CLUB) || a.name.localeCompare(b.name))
    .slice(0, top)
    .map((e): LeaderEntry => ({ playerId: e.playerId, name: e.name, club: e.club, value: e[k] }));
  return { goals: board("goals"), assists: board("assists"), cleanSheets: lines[0]?.cleanSheets ?? 0 };
}
