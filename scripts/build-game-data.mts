// Builds public/data/game.json: everything the browser needs to draft and simulate.
// Ratings are computed here once, so the page does not ship the raw season files.
// Run: npm run game-data (re-run after any change to ratings or data)
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { rateSeason, type PositionInfo } from "../lib/engine/ratings.ts";
import type { SeasonFile, PlayerInfo } from "../lib/data/types.ts";
import type { GameData } from "../lib/data/game.ts";

const root = path.resolve(import.meta.dirname, "..");
const dataDir = path.join(root, "data", "epl");
const positions = JSON.parse(readFileSync(path.join(dataDir, "positions.json"), "utf8")) as Record<string, PositionInfo>;
const names = new Map((JSON.parse(readFileSync(path.join(dataDir, "players.json"), "utf8")) as PlayerInfo[]).map((p) => [p.id, p.name]));
const seasons = readdirSync(path.join(dataDir, "seasons")).sort()
  .map((f) => JSON.parse(readFileSync(path.join(dataDir, "seasons", f), "utf8")) as SeasonFile);

const data: GameData = { version: 1, clubs: {}, names: {}, players: [], hosts: [] };
for (const s of seasons) {
  for (const c of s.clubs) data.clubs[c.id] = c.name;
  const stats = new Map(s.players.map((p) => [`${p.id}|${p.club}`, p]));
  for (const r of rateSeason(s, positions)) {
    const p = stats.get(`${r.id}|${r.club}`)!;
    data.names[r.id] = names.get(r.id) ?? r.id;
    data.players.push([r.id, r.club, r.season, r.group, r.overall, r.minutes, p.apps, p.goals, p.assists - p.penAssists]);
  }
  if (s.season >= "1995-96") {
    data.hosts.push({
      season: s.season,
      clubs: s.clubs.map(({ id, name, played, gf, ga, pts }) => ({ id, name, played, gf, ga, pts })),
      matches: s.matches.map((m) => [m.date, m.home, m.away, m.hg, m.ag]),
    });
  }
}
mkdirSync(path.join(root, "public", "data"), { recursive: true });
const out = path.join(root, "public", "data", "game.json");
writeFileSync(out, JSON.stringify(data));
console.log(`${out}: ${data.players.length} player-seasons, ${data.hosts.length} host seasons, ${(JSON.stringify(data).length / 1024).toFixed(0)} KB`);
