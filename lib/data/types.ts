// Shape of the generated season files in data/epl/seasons/*.json.
// Produced by scripts/epldata/convert.py (1992-93 to 2017-18) and scripts/fbref/convert.py
// (2018-19 on). Do not edit the JSON by hand.

export type BroadPosition = "GK" | "DF" | "MF" | "FW" | "";

export interface ClubSeason {
  id: string; // slug, e.g. "manchester-united"
  name: string;
  played: number;
  gf: number;
  ga: number;
  pts: number;
}

export interface Match {
  id: number;
  date: string; // YYYY-MM-DD
  home: string; // club id
  away: string; // club id
  hg: number;
  ag: number;
  scoreFixed?: true; // score corrected from the Fjelstul database
}

export interface PlayerSeason {
  id: string; // epldata player id, e.g. "SHEAREA"
  club: string; // club id
  pos: BroadPosition;
  apps: number;
  starts: number;
  minutes: number;
  goals: number;
  penGoals: number;
  headers: number;
  assists: number; // primary assists (epldata credits up to 2 per goal)
  assists2: number; // secondary assists
  penAssists: number; // primary assists on penalty goals (won the penalty); included in assists
  yellows: number;
  reds: number;
  ownGoals: number;
  pensMissed: number;
  onGF: number; // team goals scored while he was on the pitch
  onGA: number; // team goals conceded while he was on the pitch
  ptsInStarts: number; // team points in matches he started
  teamPlayed: number;
  teamGF: number;
  teamGA: number;
  teamPts: number;
}

export interface SeasonFile {
  season: string; // "1995-96"
  source: "epldata" | "fbref"; // fbref: 2018-19 on, season totals from FBref exports (scripts/fbref/convert.py)
  /** false when the source has season totals only (no lineups), so onGF/onGA/ptsInStarts are not real.
   * Ratings then use the team record only (D15). Missing = true. */
  hasOnOff?: boolean;
  notes: { estimatedSubMinutes: number; scoreFixes: number };
  clubs: ClubSeason[]; // sorted by final table position
  matches: Match[]; // sorted by date
  players: PlayerSeason[];
}

export interface PlayerInfo {
  id: string;
  name: string;
  pos: BroadPosition;
  born: string | null;
}
