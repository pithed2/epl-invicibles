// One match: expected goals from team strengths, then Poisson scorelines (docs/PLAN.md section 5).
import { CALIBRATION } from "./calibration.ts";
import { poissonQuantile } from "./poisson.ts";
import type { Rng } from "./rng";
import type { TeamStrength } from "./team";

/** How a real club performed in its season, relative to the league average (1 = average). */
export interface OpponentProfile {
  id: string;
  attack: number; // GF per match / league goals per team-match
  defence: number; // GA per match / league goals per team-match (lower = better)
}

export interface MatchContext {
  leagueGoalsPerTeamMatch: number;
  userAtHome: boolean;
  /** How much of the Poisson spread to keep, 0..1 (see GAME_TUNING). 1 = realistic. */
  luck?: number;
}

export function expectedGoals(team: TeamStrength, opp: OpponentProfile, ctx: MatchContext) {
  const c = CALIBRATION;
  const avg = ctx.leagueGoalsPerTeamMatch;
  const home = ctx.userAtHome ? c.homeAdvantage : 1 / c.homeAdvantage;
  const userAttack = Math.exp(c.attackIntercept + c.attackSlope * team.attack);
  const userDefence = Math.exp(c.defenceIntercept + c.defenceSlope * team.defence);
  return {
    user: avg * userAttack * opp.defence * home,
    opp: avg * opp.attack * userDefence / home,
  };
}

// Goals for one side. The uniform draw is squeezed toward the median by `luck`,
// so luck 1 is a plain Poisson draw and luck 0 always gives the median scoreline.
export function sampleGoals(rng: Rng, lambda: number, luck: number): number {
  return poissonQuantile(lambda, 0.5 + luck * (rng() - 0.5));
}

export interface MatchResult {
  opponent: string;
  home: boolean;
  userGoals: number;
  oppGoals: number;
  xgUser: number;
  xgOpp: number;
}

export function playMatch(rng: Rng, user: TeamStrength, opp: OpponentProfile, ctx: MatchContext): MatchResult {
  const xg = expectedGoals(user, opp, ctx);
  const luck = ctx.luck ?? 1;
  return {
    opponent: opp.id,
    home: ctx.userAtHome,
    userGoals: sampleGoals(rng, xg.user, luck),
    oppGoals: sampleGoals(rng, xg.opp, luck),
    xgUser: xg.user,
    xgOpp: xg.opp,
  };
}
