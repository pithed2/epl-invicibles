import type { PlayerRating } from "./ratings";

// A club's "typical" XI: the goalkeeper with the most minutes plus the 10 outfield
// players with the most minutes. Used for calibration and backtests.
export function mostUsedXi(ratings: readonly PlayerRating[], club: string): PlayerRating[] | null {
  const squad = ratings.filter((r) => r.club === club).sort((a, b) => b.minutes - a.minutes);
  const gk = squad.find((r) => r.group === "GK");
  const outfield = squad.filter((r) => r.group !== "GK").slice(0, 10);
  return gk && outfield.length === 10 ? [gk, ...outfield] : null;
}
