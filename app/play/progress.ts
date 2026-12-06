// Progress on this device (until accounts exist): opening unbeaten run per Classic run.
// The opening run is matches played before the first defeat (38 = invincible).
const KEY = "epl-invincibles:classic:progress:v1";

export interface Progress {
  runs: number;
  best: number;
  recent: number[]; // last 12 opening runs, oldest first
  lastId: string | null; // guards against recording the same run twice
  bestBeforeLast: number; // best before the last recorded run, to show "new best" again on a refresh
}

const empty: Progress = { runs: 0, best: 0, recent: [], lastId: null, bestBeforeLast: 0 };

export function readProgress(): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "null") as Progress | null;
    return p && typeof p.best === "number" ? p : empty;
  } catch {
    return empty;
  }
}

/** Adds a finished run (once per id). Returns the best before this run and the progress after it. */
export function recordRun(id: string, openingRun: number): { bestBefore: number; after: Progress } {
  const stored = readProgress();
  if (stored.lastId === id) return { bestBefore: stored.bestBeforeLast, after: stored }; // React dev double call
  const after: Progress = {
    runs: stored.runs + 1,
    best: Math.max(stored.best, openingRun),
    recent: [...stored.recent, openingRun].slice(-12),
    lastId: id,
    bestBeforeLast: stored.best,
  };
  try { localStorage.setItem(KEY, JSON.stringify(after)); } catch { /* private mode: progress just isn't kept */ }
  return { bestBefore: stored.best, after };
}
