// Player ratings (docs/PLAN.md section 4).
// Pure functions: no file system, no React. Input is one season file plus
// the position map; output is one rating per player-season.

import type { PlayerSeason, SeasonFile } from "../data/types";

export type Group = "GK" | "CB" | "FB" | "CM" | "AM" | "ST";
export const GROUPS: readonly Group[] = ["GK", "CB", "FB", "CM", "AM", "ST"];

export type Category =
  | "finishing"
  | "creating"
  | "defending"
  | "winning"
  | "availability"
  | "discipline";

// Goalkeeping uses the defending formula (we have no per-player clean sheets
// yet), so GK's "defending" weight is its goalkeeping weight.
export const WEIGHTS: Record<Group, Record<Category, number>> = {
  GK: { finishing: 0, creating: 0, defending: 0.6, winning: 0.15, availability: 0.2, discipline: 0.05 },
  CB: { finishing: 0.07, creating: 0.03, defending: 0.55, winning: 0.15, availability: 0.15, discipline: 0.05 },
  FB: { finishing: 0.05, creating: 0.2, defending: 0.4, winning: 0.15, availability: 0.15, discipline: 0.05 },
  CM: { finishing: 0.15, creating: 0.25, defending: 0.25, winning: 0.15, availability: 0.15, discipline: 0.05 },
  AM: { finishing: 0.35, creating: 0.35, defending: 0.05, winning: 0.15, availability: 0.1, discipline: 0 },
  ST: { finishing: 0.6, creating: 0.15, defending: 0, winning: 0.15, availability: 0.1, discipline: 0 },
};

// Holding midfielders (Transfermarkt "Defensive Midfield") share the CM pool
// but are weighted for what they do. Otherwise Makelele and Vieira rate below
// box-to-box goal scorers.
export const DM_WEIGHTS: Record<Category, number> = {
  finishing: 0.05, creating: 0.15, defending: 0.45, winning: 0.2, availability: 0.1, discipline: 0.05,
};

export const RATING_CONFIG = {
  minMinutes: 900, // below this a player is not rated (not in the spin list)
  shrinkMinutes: 900, // on/off goals shrinkage constant (k in section 4.5)
  shrinkMatches: 10, // on/off points shrinkage constant, in matches
  teamShare: 0.5, // share of Defending/Winning from team record (rest is on/off)
  penaltyGoalWeight: 0.3,
  zClip: 2.5, // cap category z-scores so one rare stat (a full-back's free kicks) can't dominate
  per90ShrinkMinutes: 900, // per-90 categories are shrunk toward average by minutes/(minutes + k): part-timers can't be "great"
  topKnee: 80, // above this Overall, each point counts topSlope (greatness is rarer)
  topSlope: 0.6,
  overallMean: 70,
  overallPerSd: 8,
  overallMin: 40,
  overallMax: 99,
};

export interface PositionInfo {
  group: Group;
  detail: string | null;
  source: "transfermarkt" | "epldata" | "fbref" | "manual";
}

export interface PlayerRating {
  id: string;
  club: string;
  season: string;
  group: Group;
  minutes: number;
  overall: number; // 40..99
  z: Record<Category, number>; // category z-scores within (season, group)
  raw: Record<Category, number>; // raw values; defending/winning hold the on/off part
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
const sd = (xs: number[]) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))) || 1;
};

type SimpleCategory = "finishing" | "creating" | "availability" | "discipline";

/** Per-90 and share categories for one player-season. Higher is always better. */
export function simpleCategories(p: PlayerSeason): Record<SimpleCategory, number> {
  const c = RATING_CONFIG;
  const per90 = (x: number) => (x / Math.max(p.minutes, 1)) * 90;
  return {
    finishing: per90(p.goals - p.penGoals + c.penaltyGoalWeight * p.penGoals),
    // Penalty-won "assists" skew to forwards, so they are removed (section 4.4).
    creating: per90(p.assists - p.penAssists),
    availability: p.minutes / (p.teamPlayed * 90),
    discipline: -per90(p.yellows + 3 * p.reds),
  };
}

/** Team-record and on/off parts of Defending and Winning (section 4.5). */
export interface Parts {
  teamDef: number;
  defImpact: number;
  teamPpm: number;
  winImpact: number;
}

export function parts(p: PlayerSeason): Parts {
  const c = RATING_CONFIG;
  const teamMinutes = p.teamPlayed * 90;
  const offMin = Math.max(teamMinutes - p.minutes, 0);
  const onGA90 = (p.onGA / Math.max(p.minutes, 1)) * 90;
  const offGA90 = offMin > 0 ? ((p.teamGA - p.onGA) / offMin) * 90 : onGA90;
  const nonStarts = p.teamPlayed - p.starts;
  const teamPpm = p.teamPts / p.teamPlayed;
  const ppmStarts = p.starts > 0 ? p.ptsInStarts / p.starts : teamPpm;
  const ppmOther = nonStarts > 0 ? (p.teamPts - p.ptsInStarts) / nonStarts : ppmStarts;
  return {
    teamDef: -p.teamGA / p.teamPlayed,
    defImpact: (offGA90 - onGA90) * (offMin / (offMin + c.shrinkMinutes)),
    teamPpm,
    winImpact: (ppmStarts - ppmOther) * (nonStarts / (nonStarts + c.shrinkMatches)),
  };
}

const zScores = (xs: number[]) => {
  const m = mean(xs);
  const s = sd(xs);
  return xs.map((x) => (x - m) / s);
};

/** Rate every qualified player-season in one season file. */
export interface RatingOverrides {
  /** 1 = team record only, no on/off (the "totals-only" model for seasons without lineups). */
  teamShare?: number;
}

export function rateSeason(
  season: SeasonFile,
  positions: Record<string, PositionInfo>,
  overrides: RatingOverrides = {},
): PlayerRating[] {
  // D15: seasons without lineups (totals only) rate defending/winning from the team record only.
  const eraShare = season.hasOnOff === false ? 1 : RATING_CONFIG.teamShare;
  const c = { ...RATING_CONFIG, teamShare: eraShare, ...overrides };
  const pool = season.players.filter((p) => p.minutes >= c.minMinutes && positions[p.id]);
  const out: PlayerRating[] = [];

  for (const group of GROUPS) {
    const ps = pool.filter((p) => positions[p.id].group === group);
    if (ps.length < 2) continue;
    const pt = ps.map(parts);
    const raws = ps.map(simpleCategories);

    const clip = (xs: number[]) => xs.map((x) => Math.max(-c.zClip, Math.min(c.zClip, x)));
    const zOf = (vals: number[]) => clip(zScores(vals));
    // Per-90 stats from 900 minutes are much noisier than from 3,000: shrink toward the group mean.
    const shrinkOf = (vals: number[]) => {
      const m = mean(vals);
      return vals.map((v, i) => m + (v - m) * (ps[i].minutes / (ps[i].minutes + c.per90ShrinkMinutes)));
    };
    const z: Record<Category, number[]> = {
      finishing: zOf(shrinkOf(raws.map((r) => r.finishing))),
      creating: zOf(shrinkOf(raws.map((r) => r.creating))),
      availability: zOf(raws.map((r) => r.availability)),
      discipline: zOf(raws.map((r) => r.discipline)),
      defending: clip(blend(zOf(pt.map((x) => x.teamDef)), zOf(pt.map((x) => x.defImpact)), c.teamShare)),
      winning: clip(blend(zOf(pt.map((x) => x.teamPpm)), zOf(pt.map((x) => x.winImpact)), c.teamShare)),
    };

    const composite = ps.map((p, i) => {
      const w = weightsFor(group, positions[p.id]);
      return (Object.keys(w) as Category[]).reduce((sum, k) => sum + w[k] * z[k][i], 0);
    });
    const zComposite = zScores(composite);

    ps.forEach((p, i) => {
      const linear = c.overallMean + c.overallPerSd * zComposite[i];
      const stretched = linear > c.topKnee ? c.topKnee + (linear - c.topKnee) * c.topSlope : linear;
      const overall = Math.round(Math.min(c.overallMax, Math.max(c.overallMin, stretched)));
      out.push({
        id: p.id,
        club: p.club,
        season: season.season,
        group,
        minutes: p.minutes,
        overall,
        z: Object.fromEntries(
          (Object.keys(z) as Category[]).map((k) => [k, round2(z[k][i])]),
        ) as Record<Category, number>,
        raw: {
          finishing: round2(raws[i].finishing),
          creating: round2(raws[i].creating),
          availability: round2(raws[i].availability),
          discipline: round2(raws[i].discipline),
          defending: round2(pt[i].defImpact), // shrunk on/off goals-against impact per 90
          winning: round2(pt[i].winImpact), // shrunk on/off points-per-match impact
        },
      });
    });
  }
  return out.sort((a, b) => b.overall - a.overall);
}

export function weightsFor(group: Group, pos: PositionInfo): Record<Category, number> {
  return group === "CM" && pos.detail === "Defensive Midfield" ? DM_WEIGHTS : WEIGHTS[group];
}

function blend(teamZ: number[], impactZ: number[], t: number): number[] {
  return zScores(teamZ.map((v, i) => t * v + (1 - t) * impactZ[i]));
}

const round2 = (x: number) => Math.round(x * 100) / 100;
