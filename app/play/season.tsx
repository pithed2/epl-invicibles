"use client";

import { useEffect, useState } from "react";
import type { HostSeason, SeasonResult } from "@/lib/engine/season";
import { Button, Display, type ClubName } from "./ui";

export const outcome = (m: { userGoals: number; oppGoals: number }) => (m.userGoals > m.oppGoals ? "W" : m.userGoals === m.oppGoals ? "D" : "L");
export const venue = (m: { home: boolean; opponent: string }, clubName: ClubName) => (m.home ? `at home to ${clubName(m.opponent)}` : `away at ${clubName(m.opponent)}`);
export function longestUnbeaten(result: SeasonResult) {
  let best = 0, run = 0;
  for (const m of result.matches) { run = outcome(m) === "L" ? 0 : run + 1; best = Math.max(best, run); }
  return best;
}

const STEP_MS = 160;

/** Matchday ticker: 38 markers light up one by one. The first defeat gets its own moment. */
export function SeasonTicker({ result, host, clubName, onDone }: { result: SeasonResult; host: HostSeason; clubName: ClubName; onDone: () => void }) {
  const [shown, setShown] = useState(0);
  const [moment, setMoment] = useState(false);
  const total = result.matches.length;
  const lossAt = result.firstLoss; // 1-based

  useEffect(() => {
    if (moment) return;
    if (shown >= total) { const t = setTimeout(onDone, 1200); return () => clearTimeout(t); }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => {
      const next = shown + 1;
      setShown(next);
      if (next === lossAt) setMoment(true);
    }, reduce ? 0 : STEP_MS);
    return () => clearTimeout(t);
  }, [shown, moment, total, lossAt, onDone]);

  const played = result.matches.slice(0, shown);
  const tally = { W: 0, D: 0, L: 0 };
  played.forEach((m) => tally[outcome(m)]++);
  const unbeatenRun = lossAt && shown >= lossAt ? lossAt - 1 : shown;
  const last = played[played.length - 1];
  const lossMatch = lossAt ? result.matches[lossAt - 1] : null;

  return (
    <section className="relative flex flex-col gap-6 overflow-hidden rounded-2xl border border-line bg-panel p-5 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Display className={`text-sm font-semibold ${lossAt && shown >= lossAt ? "text-muted" : "text-amber"}`}>
            {lossAt && shown >= lossAt ? "Unbeaten run ended" : "Unbeaten"}
          </Display>
          <div className={`font-display text-8xl font-bold leading-none tabular-nums sm:text-9xl ${lossAt && shown >= lossAt ? "text-warm" : "text-amber"}`}>{unbeatenRun}</div>
        </div>
        <div className="text-right">
          <Display className="text-sm font-semibold text-muted">{host.season.replace("-", "–")} · Match {shown} of {total}</Display>
          <div className="font-display text-4xl font-bold tabular-nums">{tally.W}–{tally.D}–{tally.L}</div>
        </div>
      </div>
      <div className="grid grid-cols-10 gap-1.5 sm:grid-cols-19 sm:gap-2">
        {result.matches.map((m, i) => {
          const o = outcome(m);
          const on = i < shown;
          return (
            <div key={i} title={on ? `${i + 1}. ${m.userGoals}-${m.oppGoals} ${venue(m, clubName)}` : `Match ${i + 1}`}
              className={`flex aspect-square items-center justify-center rounded-md font-display text-sm font-bold ${
                !on ? "bg-panel-2 text-line" : o === "L" ? "marker-in bg-loss text-warm" : o === "D" ? "marker-in bg-warm/80 text-charcoal" : "marker-in bg-win text-charcoal"
              }`}>
              {on ? o : i + 1}
            </div>
          );
        })}
      </div>
      <p className="min-h-6 text-lg">
        {last && <>Match {shown}: <b className="tabular-nums">{last.userGoals}–{last.oppGoals}</b> {venue(last, clubName)}</>}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button kind="ghost" onClick={onDone}>Skip to results</Button>
      </div>

      {moment && lossMatch && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-panel p-6 text-center">
          <Display className="text-base font-semibold text-loss">Full time · {lossMatch.userGoals}–{lossMatch.oppGoals}</Display>
          <p className="max-w-xl font-display text-4xl font-bold uppercase leading-tight tracking-wide sm:text-5xl">
            {lossAt === 1 ? "Beaten on the opening day." : `Unbeaten through ${lossAt! - 1} ${lossAt === 2 ? "match" : "matches"}.`}
          </p>
          <p className="text-xl text-muted">The run ended {venue(lossMatch, clubName)}.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button onClick={() => setMoment(false)}>Play out the season</Button>
            <Button kind="ghost" onClick={onDone}>Skip to results</Button>
          </div>
        </div>
      )}
    </section>
  );
}
