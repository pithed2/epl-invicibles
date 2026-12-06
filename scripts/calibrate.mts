// Fits the match model to real seasons: builds each club-season's most-used XI,
// rates it, and regresses the club's real goals for/against on the XI's
// Attack/Defence. Prints the constants for lib/engine/calibration.ts.
// Run: npm run calibrate
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { rateSeason, type PositionInfo } from "../lib/engine/ratings.ts";
import { teamStrength } from "../lib/engine/team.ts";
import { mostUsedXi } from "../lib/engine/xi.ts";
import type { SeasonFile } from "../lib/data/types.ts";

const root = path.resolve(import.meta.dirname, "..", "data", "epl");
const positions = JSON.parse(readFileSync(path.join(root, "positions.json"), "utf8")) as Record<string, PositionInfo>;

const rows: { season: string; club: string; att: number; def: number; gfRel: number; gaRel: number }[] = [];
let homeGoals = 0, awayGoals = 0;
for (const f of readdirSync(path.join(root, "seasons")).sort()) {
  const s = JSON.parse(readFileSync(path.join(root, "seasons", f), "utf8")) as SeasonFile;
  const ratings = rateSeason(s, positions);
  const goalsPerTeamMatch = s.matches.reduce((t, m) => t + m.hg + m.ag, 0) / (2 * s.matches.length);
  for (const m of s.matches) { homeGoals += m.hg; awayGoals += m.ag; }
  for (const c of s.clubs) {
    const xi = mostUsedXi(ratings, c.id);
    if (!xi) continue;
    const t = teamStrength(xi.map((rating) => ({ rating })));
    rows.push({
      season: s.season, club: c.id, att: t.attack, def: t.defence,
      gfRel: Math.log(c.gf / c.played / goalsPerTeamMatch),
      gaRel: Math.log(c.ga / c.played / goalsPerTeamMatch),
    });
  }
}

function ols(x: number[], y: number[]) {
  const mx = x.reduce((a, b) => a + b) / x.length, my = y.reduce((a, b) => a + b) / y.length;
  let sxy = 0, sxx = 0, syy = 0;
  x.forEach((xi, i) => { sxy += (xi - mx) * (y[i] - my); sxx += (xi - mx) ** 2; syy += (y[i] - my) ** 2; });
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx, r2: (sxy * sxy) / (sxx * syy) };
}

const a = ols(rows.map((r) => r.att), rows.map((r) => r.gfRel));
const d = ols(rows.map((r) => r.def), rows.map((r) => r.gaRel));
const homeRatio = homeGoals / awayGoals;
console.log(`club-seasons: ${rows.length}`);
console.log(`attack:  log(GF/avg) = ${a.intercept.toFixed(4)} + ${a.slope.toFixed(5)} * Attack   R2 ${a.r2.toFixed(3)}`);
console.log(`defence: log(GA/avg) = ${d.intercept.toFixed(4)} + ${d.slope.toFixed(5)} * Defence  R2 ${d.r2.toFixed(3)}`);
console.log(`home goals / away goals: ${homeRatio.toFixed(4)}`);
console.log(`\nexport const CALIBRATION = {\n  attackIntercept: ${a.intercept.toFixed(4)},\n  attackSlope: ${a.slope.toFixed(5)},\n  defenceIntercept: ${d.intercept.toFixed(4)},\n  defenceSlope: ${d.slope.toFixed(5)},\n  homeAdvantage: ${Math.sqrt(homeRatio).toFixed(4)},\n};`);
