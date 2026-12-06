// Prints the best player-seasons in each position group, for a sanity check.
// Run: npm run ratings:report -- [count per group]
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { rateSeason, GROUPS } from "../lib/engine/ratings.ts";
import type { PositionInfo, PlayerRating } from "../lib/engine/ratings.ts";
import type { SeasonFile, PlayerInfo } from "../lib/data/types.ts";

const root = path.resolve(import.meta.dirname, "..", "data", "epl");
const positions = JSON.parse(readFileSync(path.join(root, "positions.json"), "utf8")) as Record<string, PositionInfo>;
const names = new Map(
  (JSON.parse(readFileSync(path.join(root, "players.json"), "utf8")) as PlayerInfo[]).map((p) => [p.id, p.name]),
);
const n = Number(process.argv[2] ?? 10);

const all: PlayerRating[] = [];
for (const f of readdirSync(path.join(root, "seasons")).sort()) {
  const s = JSON.parse(readFileSync(path.join(root, "seasons", f), "utf8")) as SeasonFile;
  all.push(...rateSeason(s, positions));
}
for (const g of GROUPS) {
  console.log(`\n== ${g}`);
  all
    .filter((r) => r.group === g)
    .sort((a, b) => b.overall - a.overall || b.minutes - a.minutes)
    .slice(0, n)
    .forEach((r) =>
      console.log(
        `${r.overall}  ${names.get(r.id)} (${r.club}, ${r.season})  ` +
          Object.entries(r.z).map(([k, v]) => `${k.slice(0, 4)} ${v.toFixed(1)}`).join(" "),
      ),
    );
}
console.log(`\n${all.length} rated player-seasons`);
