// Shape of public/data/game.json (built by scripts/build-game-data.mts) and helpers to unpack it.
import type { ClubSeason, Match } from "./types";
import type { Group } from "../engine/ratings";
import type { DraftPlayer } from "../engine/draft";
import type { HostSeason } from "../engine/season";

/** [id, club, season, group, overall, minutes, apps, goals, assists (no penalties won)] */
export type PlayerRow = [string, string, string, Group, number, number, number, number, number];
/** [date, home, away, hg, ag] */
export type MatchRow = [string, string, string, number, number];

export interface GameData {
  version: 1;
  clubs: Record<string, string>; // id -> display name
  names: Record<string, string>; // player id -> name
  players: PlayerRow[];
  hosts: { season: string; clubs: ClubSeason[]; matches: MatchRow[] }[];
}

export function unpackPlayers(d: GameData): DraftPlayer[] {
  return d.players.map(([id, club, season, group, overall, minutes, apps, goals, assists]) => ({
    id, name: d.names[id] ?? id, club, season, group, overall, minutes, apps, goals, assists,
  }));
}

export function unpackHost(h: GameData["hosts"][number]): HostSeason {
  return {
    season: h.season,
    clubs: h.clubs,
    matches: h.matches.map(([date, home, away, hg, ag], i): Match => ({ id: i, date, home, away, hg, ag })),
  };
}
