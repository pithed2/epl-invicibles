// Classic ruleset: the user's XI replaces one club in a real host season and plays
// that club's 38 league fixtures in date order. Unbeaten = no losses (draws are fine).
import type { SeasonFile } from "../data/types";
import { playMatch, type MatchResult, type OpponentProfile } from "./match.ts";
import { createRng } from "./rng.ts";
import { GAME_TUNING } from "./calibration.ts";
import { teamStrength, type XiPlayer } from "./team.ts";

/** What a host season needs: the clubs' records and the fixtures. */
export type HostSeason = Pick<SeasonFile, "season" | "clubs" | "matches">;

export interface SeasonInput {
  xi: readonly XiPlayer[];
  host: HostSeason;
  /** The club whose fixtures the user plays. Default: the host season's champion. */
  replaceClub?: string;
  seed: string;
  /** Override GAME_TUNING.luck. Use 1 for the realistic model (calibration). */
  luck?: number;
}

export interface SeasonResult {
  season: string;
  replaced: string;
  attack: number;
  defence: number;
  matches: MatchResult[];
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
  unbeaten: boolean;
  /** 1-based match number of the first defeat, or null. */
  firstLoss: number | null;
}

export function opponentProfiles(host: HostSeason) {
  const avg = host.matches.reduce((t, m) => t + m.hg + m.ag, 0) / (2 * host.matches.length);
  const profiles = new Map<string, OpponentProfile>();
  for (const c of host.clubs) {
    profiles.set(c.id, { id: c.id, attack: c.gf / c.played / avg, defence: c.ga / c.played / avg });
  }
  return { avg, profiles };
}

export function simulateSeason(input: SeasonInput): SeasonResult {
  const { host, seed } = input;
  const replaced = input.replaceClub ?? host.clubs[0].id;
  if (!host.clubs.some((c) => c.id === replaced)) throw new Error(`${replaced} not in ${host.season}`);
  const luck = input.luck ?? GAME_TUNING.luck;
  const strength = teamStrength(input.xi);
  const { avg, profiles } = opponentProfiles(host);
  const rng = createRng(`${seed}|${host.season}|${replaced}`);

  const matches: MatchResult[] = [];
  for (const m of host.matches) {
    if (m.home !== replaced && m.away !== replaced) continue;
    const userAtHome = m.home === replaced;
    const opp = profiles.get(userAtHome ? m.away : m.home)!;
    matches.push(playMatch(rng, strength, opp, { leagueGoalsPerTeamMatch: avg, userAtHome, luck }));
  }

  let won = 0, drawn = 0, lost = 0, gf = 0, ga = 0, firstLoss: number | null = null;
  matches.forEach((r, i) => {
    gf += r.userGoals;
    ga += r.oppGoals;
    if (r.userGoals > r.oppGoals) won++;
    else if (r.userGoals === r.oppGoals) drawn++;
    else {
      lost++;
      firstLoss ??= i + 1;
    }
  });
  return {
    season: host.season, replaced, attack: strength.attack, defence: strength.defence,
    matches, won, drawn, lost, gf, ga, points: 3 * won + drawn, unbeaten: lost === 0, firstLoss,
  };
}
