// Match model constants, fitted by `npm run calibrate` on 526 real club-seasons
// (1992-93 to 2017-18). Re-run calibrate and paste its output here when ratings change.
//   log(GF per match / league avg) = attackIntercept + attackSlope * Attack     (R2 0.755)
//   log(GA per match / league avg) = defenceIntercept + defenceSlope * Defence  (R2 0.815)
//   homeAdvantage = sqrt(home goals / away goals)
export const CALIBRATION = {
  attackIntercept: -3.2443,
  attackSlope: 0.04503,
  defenceIntercept: 3.0170,
  defenceSlope: -0.04272,
  homeAdvantage: 1.1674,
} as const;

// Game feel, not realism (D7: "seeded, low variance"). With luck 1 the model is a plain
// Poisson and realistic, and real football makes unbeaten seasons near impossible: the
// Arsenal 2003-04 XI goes unbeaten in under 1% of runs. luck squeezes each side's random
// draw toward its median scoreline. Expected goals stay the same, so scorelines stay
// believable. 0.6 gave the real Arsenal 2003-04 XI about 19% unbeaten. With free slots
// (D19) a best-pick draft bot needs 0.8 to stay near 1% (`npm run bot-sim`): 0.7% unbeaten,
// and the Arsenal 2003-04 XI drops to a few percent (docs/PLAN.md section 6).
export const GAME_TUNING = {
  luck: 0.8,
} as const;
