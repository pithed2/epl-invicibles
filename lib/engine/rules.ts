// Draft rules for the Classic ruleset (docs/PLAN.md section 6, "Difficulty").
// Free slots (Andy, 2026-12-06): a spin offers the whole club-season roster; the player
// goes into any open slot that takes the position he played that season.
// Difficulty is tuned with GAME_TUNING.luck (lib/engine/calibration.ts) and `npm run bot-sim`.
export const CLASSIC_RULES = {
  /** Spin gives a club + one season (D5 proposal). */
  spinUnit: "season" as "season" | "decade",
  clubSkips: 2,
  seasonSkips: 2,
};
