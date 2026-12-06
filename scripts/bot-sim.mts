// Draft bot for the Classic ruleset. Each run: random host season, then 11 spins.
// Each spin gives a club + season (or club + decade). The bot picks the highest-rated
// player who fits an open slot in a 4-4-2, using its 2 club skips and 2 season skips
// when the best player on offer is below SKIP_BELOW. Then it plays the 38-match season.
// Run: npm run bot-sim -- [--runs 1000] [--unit season|decade] [--luck 0.6] [--skips 2]
//        [--locked] [--bot best|top3] [--out file.json]
//   --skips N   N club skips and N season skips
//   --locked / --free   slot-locked spins on or off (default: CLASSIC_RULES.slotLocked)
//   Defaults for unit, skips and locked come from lib/engine/rules.ts.
//   --bot top3  a weaker drafter: random pick among the 3 best options
//   --spin-by club   every club equally likely (default: every club-season equally likely)
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { rateSeason, type PositionInfo, type PlayerRating, type Group } from "../lib/engine/ratings.ts";
import { simulateSeason } from "../lib/engine/season.ts";
import { createRng, pick, type Rng } from "../lib/engine/rng.ts";
import type { SeasonFile } from "../lib/data/types.ts";
import { CLASSIC_RULES } from "../lib/engine/rules.ts";

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const runs = Number(opt("runs") ?? 1000);
const unit = (opt("unit") ?? CLASSIC_RULES.spinUnit) as "season" | "decade";
const out = opt("out");
const luck = opt("luck") !== undefined ? Number(opt("luck")) : undefined;
const skips = Number(opt("skips") ?? CLASSIC_RULES.clubSkips);
const locked = args.includes("--locked") || (CLASSIC_RULES.slotLocked && !args.includes("--free"));
const bot = (opt("bot") ?? "best") as "best" | "top3";
// club-season: every real club-season equally likely. club: every club equally likely, then one of its seasons.
const spinBy = (opt("spin-by") ?? "club-season") as "club-season" | "club";
const SKIP_BELOW = 80;

const root = path.resolve(import.meta.dirname, "..", "data", "epl");
const positions = JSON.parse(readFileSync(path.join(root, "positions.json"), "utf8")) as Record<string, PositionInfo>;
const seasons = readdirSync(path.join(root, "seasons")).sort()
  .map((f) => JSON.parse(readFileSync(path.join(root, "seasons", f), "utf8")) as SeasonFile);
const all = seasons.flatMap((s) => rateSeason(s, positions));
const hosts = seasons.filter((s) => s.season >= "1995-96"); // 20-club seasons

// 4-4-2: wide/central midfield slots take CM or AM.
const SLOTS: Group[][] = [["GK"], ["FB"], ["FB"], ["CB"], ["CB"], ["CM"], ["CM"], ["CM", "AM"], ["CM", "AM"], ["ST"], ["ST"]];

const decade = (season: string) => `${season.slice(0, 3)}0s`;
const unitOf = (season: string) => (unit === "season" ? season : decade(season));
const pools = new Map<string, PlayerRating[]>();
for (const r of all) {
  const k = `${r.club}|${unitOf(r.season)}`;
  if (!pools.has(k)) pools.set(k, []);
  pools.get(k)!.push(r);
}
const clubs = [...new Set(all.map((r) => r.club))];
const unitsByClub = new Map(clubs.map((c) => [c, [...new Set([...pools.keys()].filter((k) => k.startsWith(c + "|")).map((k) => k.split("|")[1]))]]));
const units = [...new Set(all.map((r) => unitOf(r.season)))];

function draft(rng: Rng) {
  const open = SLOTS.map((g, i) => ({ i, g }));
  const xi: { slot: number; r: PlayerRating }[] = [];
  const used = new Set<string>(); // a player can be picked once (any season)
  let clubSkips = skips, seasonSkips = skips, skipsUsed = 0;
  let target: { i: number; g: Group[] } | null = null; // locked mode: the slot this spin must fill
  const options = (club: string, u: string) => {
    const o: { r: PlayerRating; slot: number }[] = [];
    for (const r of pools.get(`${club}|${u}`) ?? []) {
      if (used.has(r.id)) continue;
      const s = target ? (target.g.includes(r.group) ? target : undefined) : open.find((x) => x.g.includes(r.group));
      if (s) o.push({ r, slot: s.i });
    }
    return o.sort((a, b) => b.r.overall - a.r.overall);
  };
  const best = (club: string, u: string) => options(club, u)[0] ?? null;
  // The spin: a random club-unit that exists, as 82-0 spins only real franchise-eras.
  const spin = () => {
    for (;;) {
      const club = pick(rng, clubs);
      const u = spinBy === "club" ? pick(rng, unitsByClub.get(club)!) : pick(rng, units);
      if (pools.has(`${club}|${u}`) && best(club, u)) return { club, u };
    }
  };
  while (open.length) {
    target = locked ? pick(rng, open) : null;
    let { club, u } = spin();
    let b = best(club, u)!;
    while (b.r.overall < SKIP_BELOW && (clubSkips || seasonSkips)) {
      // season skip keeps the club (good if the club is strong), club skip keeps the season.
      let next: { club: string; u: string } | null = null;
      if (seasonSkips) {
        const others = unitsByClub.get(club)!.filter((x) => x !== u && best(club, x));
        if (others.length) { seasonSkips--; next = { club, u: pick(rng, others) }; }
      }
      if (!next && clubSkips) {
        const others = clubs.filter((c) => c !== club && pools.has(`${c}|${u}`) && best(c, u));
        clubSkips--; next = { club: pick(rng, others), u };
      }
      if (!next) break;
      skipsUsed++;
      ({ club, u } = next);
      b = best(club, u)!;
    }
    if (bot === "top3") b = pick(rng, options(club, u).slice(0, 3));
    xi.push({ slot: b.slot, r: b.r });
    used.add(b.r.id);
    open.splice(open.findIndex((o) => o.i === b.slot), 1);
  }
  return { xi: xi.sort((a, b) => a.slot - b.slot).map((x) => x.r), skipsUsed };
}

const results: { run: number; host: string; avg: number; att: number; def: number; w: number; d: number; l: number; pts: number; unbeaten: boolean }[] = [];
for (let run = 0; run < runs; run++) {
  const rng = createRng(`bot-${unit}-${run}`);
  const host = pick(rng, hosts);
  const { xi } = draft(rng);
  const r = simulateSeason({ xi: xi.map((rating) => ({ rating })), host, seed: `bot-${unit}-${run}`, luck });
  results.push({ run, host: host.season, avg: xi.reduce((t, p) => t + p.overall, 0) / 11, att: r.attack, def: r.defence, w: r.won, d: r.drawn, l: r.lost, pts: r.points, unbeaten: r.unbeaten });
  if (run < 3 && !args.includes("--quiet")) console.log(`run ${run} (${host.season}): ` + xi.map((p) => `${p.group} ${p.id} ${p.season} ${p.overall}`).join(", ") + `  -> ${r.won}-${r.drawn}-${r.lost}`);
}
const n = results.length, mean = (f: (x: typeof results[0]) => number) => results.reduce((t, x) => t + f(x), 0) / n;
const ub = results.filter((x) => x.unbeaten).length;
const lossHist = new Map<number, number>();
results.forEach((x) => lossHist.set(x.l, (lossHist.get(x.l) ?? 0) + 1));
console.log(`\nunit ${unit}, ${n} runs, bot ${bot}, skips ${skips}+${skips}${locked ? ", slot-locked spins" : ""}, luck ${luck ?? "default"}`);
console.log(`unbeaten ${ub} (${(100 * ub / n).toFixed(1)}%)  avg record ${mean((x) => x.w).toFixed(1)}-${mean((x) => x.d).toFixed(1)}-${mean((x) => x.l).toFixed(1)}  avg pts ${mean((x) => x.pts).toFixed(1)}  avg XI rating ${mean((x) => x.avg).toFixed(1)}  Att ${mean((x) => x.att).toFixed(1)} Def ${mean((x) => x.def).toFixed(1)}`);
console.log("losses: " + [...lossHist.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}:${v}`).join(" "));
if (out) writeFileSync(out, JSON.stringify(results));
