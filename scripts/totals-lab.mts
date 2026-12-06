// Lab: how much do ratings change if a season has only season totals (no lineups,
// so no on/off numbers)? Uses 1992-2018, where we have both, and compares:
//   A  full model (team record + on/off)
//   B  totals-only: team record only (teamShare 1)
//   C  totals-only, weights refitted to copy A (fit on even seasons, tested on odd seasons)
// Run: npm run totals-lab
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  rateSeason, simpleCategories, parts, RATING_CONFIG,
  type PositionInfo, type PlayerRating,
} from "../lib/engine/ratings.ts";
import { mostUsedXi } from "../lib/engine/xi.ts";
import { simulateSeason } from "../lib/engine/season.ts";
import type { SeasonFile, PlayerInfo } from "../lib/data/types.ts";

const root = path.resolve(import.meta.dirname, "..", "data", "epl");
const positions = JSON.parse(readFileSync(path.join(root, "positions.json"), "utf8")) as Record<string, PositionInfo>;
const names = new Map((JSON.parse(readFileSync(path.join(root, "players.json"), "utf8")) as PlayerInfo[]).map((p) => [p.id, p.name]));
const seasons = readdirSync(path.join(root, "seasons")).sort()
  .map((f) => JSON.parse(readFileSync(path.join(root, "seasons", f), "utf8")) as SeasonFile);

const key = (r: { season: string; id: string; club: string }) => `${r.season}|${r.id}|${r.club}`;
const label = (r: PlayerRating) => {
  const pos = positions[r.id];
  return r.group === "CM" && pos.detail === "Defensive Midfield" ? "DM" : r.group;
};

// ---- A and B
const A = new Map<string, PlayerRating>(), B = new Map<string, PlayerRating>();
const ratingsA = new Map<string, PlayerRating[]>(), ratingsB = new Map<string, PlayerRating[]>();
for (const s of seasons) {
  const a = rateSeason(s, positions), b = rateSeason(s, positions, { teamShare: 1 });
  ratingsA.set(s.season, a); ratingsB.set(s.season, b);
  a.forEach((r) => A.set(key(r), r));
  b.forEach((r) => B.set(key(r), r));
}

// ---- C: per label, regress A's Overall on totals-only features (z within season+group).
const mean = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / (xs.length || 1);
const sd = (xs: number[]) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))) || 1; };
const zs = (xs: number[]) => { const m = mean(xs), s = sd(xs); return xs.map((x) => (x - m) / s); };
const FEATURES = ["finishing", "creating", "availability", "discipline", "teamDef", "teamPpm", "starterShare"] as const;
interface Row { key: string; season: string; label: string; group: string; x: number[]; yA: number; seasonIdx: number }
const rows: Row[] = [];
seasons.forEach((s, si) => {
  const pool = s.players.filter((p) => p.minutes >= RATING_CONFIG.minMinutes && positions[p.id]);
  for (const g of ["GK", "CB", "FB", "CM", "AM", "ST"]) {
    const ps = pool.filter((p) => positions[p.id].group === g);
    if (ps.length < 2) continue;
    const sc = ps.map(simpleCategories), pt = ps.map(parts);
    const cols = [
      zs(sc.map((x) => x.finishing)), zs(sc.map((x) => x.creating)), zs(sc.map((x) => x.availability)),
      zs(sc.map((x) => x.discipline)), zs(pt.map((x) => x.teamDef)), zs(pt.map((x) => x.teamPpm)),
      zs(ps.map((p) => p.starts / p.teamPlayed)),
    ];
    ps.forEach((p, i) => {
      const k = key({ season: s.season, id: p.id, club: p.club });
      const a = A.get(k);
      if (!a) return;
      rows.push({ key: k, season: s.season, label: label(a), group: g, x: cols.map((c) => Math.max(-2.5, Math.min(2.5, c[i]))), yA: a.overall, seasonIdx: si });
    });
  }
});

function ols(X: number[][], y: number[]): number[] {
  // normal equations with intercept, Gaussian elimination
  const n = X[0].length + 1;
  const M = Array.from({ length: n }, () => new Array(n + 1).fill(0));
  X.forEach((xr, i) => {
    const v = [1, ...xr];
    for (let r = 0; r < n; r++) { for (let c = 0; c < n; c++) M[r][c] += v[r] * v[c]; M[r][n] += v[r] * y[i]; }
  });
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / M[i][i]);
}

const C = new Map<string, number>();
const coefs: Record<string, number[]> = {};
for (const lab of ["GK", "CB", "FB", "DM", "CM", "AM", "ST"]) {
  const rs = rows.filter((r) => r.label === lab);
  const fitOn = (part: number) => ols(rs.filter((r) => r.seasonIdx % 2 === part).map((r) => r.x), rs.filter((r) => r.seasonIdx % 2 === part).map((r) => r.yA));
  const even = fitOn(0), odd = fitOn(1);
  coefs[lab] = ols(rs.map((r) => r.x), rs.map((r) => r.yA));
  // out-of-sample prediction: odd seasons use the even fit and vice versa
  for (const r of rs) {
    const b = r.seasonIdx % 2 === 0 ? odd : even;
    C.set(r.key, Math.max(40, Math.min(99, Math.round(b[0] + r.x.reduce((t, x, i) => t + x * b[i + 1], 0)))));
  }
}

// ---- comparison stats
function rank(xs: number[]) {
  const idx = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array(xs.length);
  for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2; i = j + 1; }
  return r as number[];
}
const pearson = (x: number[], y: number[]) => { const mx = mean(x), my = mean(y); let a = 0, b = 0, c = 0; x.forEach((v, i) => { a += (v - mx) * (y[i] - my); b += (v - mx) ** 2; c += (y[i] - my) ** 2; }); return a / Math.sqrt(b * c); };
const spearman = (x: number[], y: number[]) => pearson(rank(x), rank(y));

console.log("Rating agreement with the full model (A), 1992-2018 player-seasons\n");
console.log("group     n   | B team-only: rho   MAE  within3  max | C refit (out of sample): rho   MAE  within3  max");
const movers: Record<string, { name: string; a: number; b: number; c: number }[]> = {};
for (const lab of ["GK", "CB", "FB", "DM", "CM", "AM", "ST"]) {
  const rs = rows.filter((r) => r.label === lab);
  const a = rs.map((r) => r.yA), b = rs.map((r) => B.get(r.key)!.overall), c = rs.map((r) => C.get(r.key)!);
  const st = (x: number[]) => {
    const d = x.map((v, i) => Math.abs(v - a[i]));
    return `${spearman(a, x).toFixed(3)} ${mean(d).toFixed(2).padStart(5)} ${(100 * d.filter((v) => v <= 3).length / d.length).toFixed(0).padStart(5)}% ${String(Math.max(...d)).padStart(4)}`;
  };
  console.log(`${lab.padEnd(4)} ${String(rs.length).padStart(6)}   |              ${st(b)} |                          ${st(c)}`);
  movers[lab] = rs.map((r, i) => ({ name: `${names.get(r.key.split("|")[1]) ?? r.key} ${r.season} (${r.key.split("|")[2]})`, a: a[i], b: b[i], c: c[i] }));
}

console.log("\nBiggest movers, defensive groups (A full -> C refit):");
for (const lab of ["GK", "CB", "FB", "DM"]) {
  const m = [...movers[lab]].sort((x, y) => (y.c - y.a) - (x.c - x.a));
  const fmt = (x: { name: string; a: number; c: number }) => `${x.name} ${x.a}->${x.c}`;
  console.log(`${lab} up:   ${m.slice(0, 3).map(fmt).join("; ")}`);
  console.log(`${lab} down: ${m.slice(-3).reverse().map(fmt).join("; ")}`);
}

console.log("\nTop 10 CBs of all time under each model:");
for (const [n, f] of [["A", (x: { a: number }) => x.a], ["C", (x: { c: number }) => x.c]] as const) {
  const t = [...movers.CB].sort((x, y) => f(y as never) - f(x as never)).slice(0, 10);
  console.log(`${n}: ` + t.map((x) => `${x.name.replace(/ \(.*\)/, "")} ${f(x as never)}`).join(", "));
}

console.log("\nRefit weights (Overall points per 1 SD; intercept first):");
for (const [lab, b] of Object.entries(coefs)) console.log(`${lab.padEnd(3)} ${b.map((v) => v.toFixed(2)).join("  ")}   [${["int", ...FEATURES].join(", ")}]`);

// ---- does it change match results? each club-season's most-used XI plays its real season (luck 1).
const ratingsC = new Map<string, PlayerRating[]>();
for (const [season, rs] of ratingsA) ratingsC.set(season, rs.map((r) => ({ ...r, overall: C.get(key(r)) ?? r.overall })));
console.log("\nMatch engine with each model (most-used XI vs its real season, luck 1, 100 runs):");
for (const [n, src] of [["A", ratingsA], ["B", ratingsB], ["C", ratingsC]] as const) {
  const real: number[] = [], sim: number[] = [];
  for (const s of seasons) for (const club of s.clubs) {
    const xi = mostUsedXi(src.get(s.season)!, club.id);
    if (!xi) continue;
    let pts = 0;
    for (let i = 0; i < 100; i++) pts += simulateSeason({ xi: xi.map((rating) => ({ rating })), host: s, replaceClub: club.id, seed: `lab${i}`, luck: 1 }).points;
    real.push(club.pts / club.played * 38); sim.push(pts / 100);
  }
  console.log(`${n}: points correlation ${pearson(real, sim).toFixed(3)}, mean abs error ${mean(real.map((r, i) => Math.abs(r - sim[i]))).toFixed(1)}`);
}
