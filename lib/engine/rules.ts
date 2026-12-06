// Draft rules for the Classic ruleset (docs/PLAN.md section 6, "Difficulty").
// Tuned with `npm run bot-sim` so a bot that always takes the highest-rated
// player goes unbeaten in about 1% of runs or less (Andy, 2026-12-06).
export const CLASSIC_RULES = {
  /** Spin gives a club + one season (D5 proposal). */
  spinUnit: "season" as "season" | "decade",
  /** Each spin also names which open slot must be filled. */
  slotLocked: true,
  clubSkips: 2,
  seasonSkips: 2,
};
