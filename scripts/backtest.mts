// Backtest for the Classic match engine. Plays real XIs through simulateSeason many times
// and prints unbeaten rates and average points next to the real outcome.
// Run: npm run backtest [-- runs]
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { rateSeason, type PositionInfo, type PlayerRating, type Group } from "../lib/engine/ratings.ts";
import { mostUsedXi } from "../lib/engine/xi.ts";
import { simulateSeason } from "../lib/engine/season.ts";
import { GAME_TUNING } from "../lib/engine/calibration.ts";
import { createRng, pick } from "../lib/engine/rng.ts";
import type { SeasonFile } from "../lib/data/types.ts";

const runs = Number(process.argv[2] ?? 1000);
const root = path.resolve(import.meta.dirname, "..", "data", "epl");
const positions = JSON.parse(readFileSync(path.join(root, "positions.json"), "utf8")) as Record<string, PositionInfo>;
const seasons = readdirSync(path.join(root, "seasons")).sort()
  .map((f) => JSON.parse(readFileSync(path.join(root, "seasons", f), "utf8")) as SeasonFile);
const bySeason = new Map(seasons.map((s) => [s.season, s]));
const ratingsBySeason = new Map(seasons.map((s) => [s.season, rateSeason(s, positions)]));

function run(label: string, xi: PlayerRating[], host: SeasonFile, replaceClub: string, real?: string) {
  let unbeaten = 0, pts = 0, losses = 0;
  for (let i = 0; i < runs; i++) {
    const r = simulateSeason({ xi: xi.map((rating) => ({ rating })), host, replaceClub, seed: `bt-${i}` });
    if (r.unbeaten) unbeaten++;
    pts += r.points;
    losses += r.lost;
  }
  const first = simulateSeason({ xi: xi.map((rating) => ({ rating })), host, replaceClub, seed: "bt-0" });
  console.log(
    `${label.padEnd(34)} Att ${first.attack.toFixed(1)} Def ${first.defence.toFixed(1)}  ` +
    `unbeaten ${(100 * unbeaten / runs).toFixed(1).padStart(5)}%  avg pts ${(pts / runs).toFixed(1)}  avg L ${(losses / runs).toFixed(1)}` +
    (real ? `   real: ${real}` : ""),
  );
}

// 1. Realism check (luck 1): every club-season's XI plays its own real fixtures.
const realPts: number[] = [], simPts: number[] = [];
const realismRuns = Math.min(runs, 200);
for (const s of seasons) {
  const ratings = ratingsBySeason.get(s.season)!;
  for (const c of s.clubs) {
    const xi = mostUsedXi(ratings, c.id);
    if (!xi) continue;
    let pts = 0;
    for (let i = 0; i < realismRuns; i++) {
      pts += simulateSeason({ xi: xi.map((rating) => ({ rating })), host: s, replaceClub: c.id, seed: `real-${i}`, luck: 1 }).points;
    }
    realPts.push((c.pts / c.played) * 38);
    simPts.push(pts / realismRuns);
  }
}
const mean = (a: number[]) => a.reduce((t, x) => t + x, 0) / a.length;
const [mr, ms] = [mean(realPts), mean(simPts)];
let sxy = 0, sxx = 0, syy = 0, se = 0;
realPts.forEach((r, i) => { sxy += (r - mr) * (simPts[i] - ms); sxx += (r - mr) ** 2; syy += (simPts[i] - ms) ** 2; se += Math.abs(r - simPts[i]); });
console.log(`Realism (luck 1, ${realismRuns} runs each): ${realPts.length} club-seasons, points correlation ${(sxy / Math.sqrt(sxx * syy)).toFixed(3)} (target >= 0.8), mean abs error ${(se / realPts.length).toFixed(1)} pts per 38 games`);

console.log(`\nGame tuning: luck ${GAME_TUNING.luck}. ${runs} seeded seasons each.\n\n-- Real champions' most-used XIs in their own season --`);
for (const s of seasons.filter((s) => s.season >= "1995-96")) {
  const champ = s.clubs[0];
  const xi = mostUsedXi(ratingsBySeason.get(s.season)!, champ.id);
  if (!xi) continue;
  const real = s.matches.filter((m) => m.home === champ.id || m.away === champ.id);
  const lost = real.filter((m) => (m.home === champ.id ? m.hg < m.ag : m.ag < m.hg)).length;
  run(`${s.season} ${champ.id}`, xi, s, champ.id, `${champ.pts} pts, ${lost} L`);
}

console.log("\n-- Mid-table and relegated real XIs (2003-04) --");
const s0304 = bySeason.get("2003-04")!;
for (const pos of [10, 18]) {
  const club = s0304.clubs[pos - 1];
  run(`2003-04 ${club.id} (${pos}th)`, mostUsedXi(ratingsBySeason.get("2003-04")!, club.id)!, s0304, s0304.clubs[0].id, `${club.pts} pts`);
}

console.log("\n-- Random 4-4-2 drafts from all seasons, playing Arsenal's 2003-04 fixtures --");
const all = [...ratingsBySeason.values()].flat();
const pool = (gs: Group[]) => all.filter((r) => gs.includes(r.group));
const shape: Group[][] = [["GK"], ["FB"], ["CB"], ["CB"], ["FB"], ["CM", "AM"], ["CM"], ["CM"], ["CM", "AM"], ["ST"], ["ST"]];
const pools = shape.map(pool);
const rng = createRng("random-xi");
for (let k = 0; k < 5; k++) {
  const xi = pools.map((p) => pick(rng, p));
  const avg = xi.reduce((t, r) => t + r.overall, 0) / 11;
  run(`random XI #${k + 1} (avg ${avg.toFixed(1)})`, xi, s0304, "arsenal");
}

console.log("\n-- Best-per-slot dream XI (ceiling) --");
const used = new Set<string>();
const dream = pools.map((p) => {
  const best = [...p].sort((a, b) => b.overall - a.overall).find((r) => !used.has(r.id))!;
  used.add(best.id);
  return best;
});
console.log("  " + dream.map((r) => `${r.id} ${r.season} ${r.overall}`).join(", "));
run("dream XI vs 2003-04", dream, s0304, "arsenal");
