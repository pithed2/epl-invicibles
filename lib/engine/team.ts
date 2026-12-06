// Team strength from an XI (docs/PLAN.md section 4.8).

import type { Group, PlayerRating } from "./ratings";

// Share of each group's rating that goes to Attack and to Defence.
export const SPLIT: Record<Group, { att: number; def: number }> = {
  GK: { att: 0, def: 1 },
  CB: { att: 0.1, def: 0.9 },
  FB: { att: 0.3, def: 0.7 },
  CM: { att: 0.5, def: 0.5 },
  AM: { att: 0.8, def: 0.2 },
  ST: { att: 0.95, def: 0.05 },
};
export const GK_DEFENCE_MULTIPLIER = 2; // one player, big effect

export interface TeamStrength {
  attack: number; // on the Overall scale (70 = average PL player)
  defence: number;
}

export interface XiPlayer {
  rating: Pick<PlayerRating, "overall" | "group">;
  /** Multiplier on this player's rating, e.g. fatigue (Full Season) or out-of-position penalty. */
  factor?: number;
}

export function teamStrength(xi: readonly XiPlayer[]): TeamStrength {
  if (xi.length !== 11) throw new Error(`XI must have 11 players, got ${xi.length}`);
  let att = 0, attW = 0, def = 0, defW = 0;
  for (const { rating, factor = 1 } of xi) {
    const s = SPLIT[rating.group];
    const r = rating.overall * factor;
    const dw = s.def * (rating.group === "GK" ? GK_DEFENCE_MULTIPLIER : 1);
    att += r * s.att;
    attW += s.att;
    def += r * dw;
    defW += dw;
  }
  return { attack: att / attW, defence: def / defW };
}
