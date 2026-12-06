// Draft bot playing the real Classic rules (lib/engine/draft.ts, free slots), then the season.
// Each run: seed -> host season, spins, skips, picks exactly as the /play page does.
// Run: npm run bot-sim -- [--runs 1000] [--luck 0.6] [--skips 2] [--bot best|top3] [--out file.json] [--quiet]
//   --bot best  takes the highest-rated player on offer, placed in his most specific open slot;
//               uses a skip when the best on offer is below SKIP_BELOW (season skip first)
//   --bot top3  a weaker drafter: random pick among the 3 best on offer
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  buildPool, canSkipClub, canSkipSeason, choose, defaultSlot, eligible, isComplete, newDraft, skipClub,
  skipSeason, slotsOf, spin, type DraftPool, type DraftState,
} from "../lib/engine/draft.ts";
import { simulateSeason } from "../lib/engine/season.ts";
import { createRng, pick } from "../lib/engine/rng.ts";
import { unpackHost, unpackPlayers, type GameData } from "../lib/data/game.ts";
import { GAME_TUNING } from "../lib/engine/calibration.ts";

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const runs = Number(opt("runs") ?? 1000);
const luck = opt("luck") !== undefined ? Number(opt("luck")) : GAME_TUNING.luck;
const skips = opt("skips") !== undefined ? Number(opt("skips")) : undefined;
const bot = (opt("bot") ?? "best") as "best" | "top3";
const out = opt("out");
const SKIP_BELOW = 80;

const data = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "..", "public", "data", "game.json"), "utf8")) as GameData;
const pool: DraftPool = buildPool(unpackPlayers(data));
const hosts = data.hosts.map(unpackHost);

function draft(seed: string) {
  let st: DraftState = newDraft(seed, "4-4-2");
  if (skips !== undefined) st = { ...st, clubSkips: skips, seasonSkips: skips };
  const rng = createRng(`${seed}|bot`);
  const offers = (s: DraftState) => eligible(pool, s, s.spin!.club, s.spin!.season).sort((a, b) => b.overall - a.overall);
  while (!isComplete(st)) {
    st = spin(pool, st);
    while (offers(st)[0].overall < SKIP_BELOW && (canSkipSeason(pool, st) || canSkipClub(pool, st))) {
      st = canSkipSeason(pool, st) ? skipSeason(pool, st) : skipClub(pool, st);
    }
    const list = offers(st);
    const p = bot === "best" ? list[0] : pick(rng, list.slice(0, 3));
    st = choose(pool, st, p.id, defaultSlot(st, p)!.id);
  }
  return st;
}

const results: { run: number; host: string; avg: number; w: number; d: number; l: number; pts: number; opening: number; unbeaten: boolean }[] = [];
for (let run = 0; run < runs; run++) {
  const seed = `bot-${run}`;
  const host = pick(createRng(`${seed}|host`), hosts); // same rule as the /play page
  const st = draft(seed);
  const xi = slotsOf(st).map((sl) => st.picks[sl.id]);
  const r = simulateSeason({ xi: xi.map((rating) => ({ rating })), host, seed, luck });
  results.push({ run, host: host.season, avg: xi.reduce((t, p) => t + p.overall, 0) / 11, w: r.won, d: r.drawn, l: r.lost, pts: r.points, opening: r.firstLoss ? r.firstLoss - 1 : 38, unbeaten: r.unbeaten });
  if (run < 2 && !args.includes("--quiet")) console.log(`run ${run} (${host.season}): ` + xi.map((p) => `${p.id} ${p.season} ${p.overall}`).join(", ") + `  -> ${r.won}-${r.drawn}-${r.lost}`);
}
const n = results.length, mean = (f: (x: typeof results[0]) => number) => results.reduce((t, x) => t + f(x), 0) / n;
const ub = results.filter((x) => x.unbeaten).length;
const sorted = results.map((x) => x.opening).sort((a, b) => a - b);
console.log(`bot ${bot}, ${n} runs, skips ${skips ?? "default"}, luck ${luck}`);
console.log(`unbeaten ${ub} (${(100 * ub / n).toFixed(2)}%)  avg record ${mean((x) => x.w).toFixed(1)}-${mean((x) => x.d).toFixed(1)}-${mean((x) => x.l).toFixed(1)}  avg XI ${mean((x) => x.avg).toFixed(1)}  opening run median ${sorted[Math.floor(n / 2)]}, 90th pct ${sorted[Math.floor(n * 0.9)]}`);
if (out) writeFileSync(out, JSON.stringify(results));
