"use client";

import { useState } from "react";
import { slotsOf, type DraftPlayer, type DraftState } from "@/lib/engine/draft";
import type { HostSeason, SeasonResult } from "@/lib/engine/season";
import { ChampionCheck, SeasonRecap } from "./recap";
import { recordRun, type Progress } from "./progress";
import { longestUnbeaten, outcome } from "./season";
import { Button, Display, seasonLabel, surname, type ClubName, type Info } from "./ui";

export function Scorecard({ result, draft, host, hostPlayers, clubName, info, onAgain }: {
  result: SeasonResult; draft: DraftState; host: HostSeason; hostPlayers: readonly DraftPlayer[]; clubName: ClubName; info: Info; onAgain: () => void;
}) {
  const opening = result.firstLoss ? result.firstLoss - 1 : result.matches.length;
  // The scorecard only renders after a played season, never on the server, so localStorage is there.
  // The id makes recording idempotent; the attack value tells apart two runs on one seed.
  const [{ bestBefore, after }] = useState(() => recordRun(`${draft.seed}|${draft.formation}|${result.attack.toFixed(3)}`, opening));
  const lossMatch = result.firstLoss ? result.matches[result.firstLoss - 1] : null;
  const longest = longestUnbeaten(result);
  const newBest = opening > bestBefore && after.runs > 1;

  return (
    <div className="flex flex-col gap-8">
      <section className={`overflow-hidden rounded-2xl border bg-panel ${result.unbeaten ? "border-amber" : "border-line"}`}>
        <div className={`flex flex-wrap items-center justify-between gap-2 px-5 py-3 ${result.unbeaten ? "bg-amber text-charcoal" : "bg-panel-2"}`}>
          <Display className="text-lg font-bold">{result.unbeaten ? "Invincible" : "Full time"}</Display>
          <Display className="text-sm font-semibold opacity-80">Classic · {draft.formation.replace(/-/g, "–")} · {seasonLabel(host.season)}</Display>
        </div>

        <div className="grid gap-6 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:p-8">
          <div>
            <Display className="text-sm font-semibold text-amber">{result.unbeaten ? "Unbeaten all season" : "Unbeaten run"}</Display>
            <div className="font-display text-8xl font-bold leading-none tabular-nums text-amber sm:text-9xl">{opening}</div>
            {lossMatch ? (
              <p className="mt-2 text-lg">
                Ended in match {result.firstLoss} by <b>{clubName(lossMatch.opponent)}</b>, {lossMatch.userGoals}–{lossMatch.oppGoals} {lossMatch.home ? "at home" : "away"}.
              </p>
            ) : (
              <p className="mt-2 text-lg">38 matches, no defeats.</p>
            )}
          </div>
          <BestPanel opening={opening} bestBefore={bestBefore} after={after} newBest={newBest} unbeaten={result.unbeaten} />
        </div>

        <dl className="flex flex-wrap gap-x-8 gap-y-3 border-t border-line px-5 py-4 sm:px-8">
          <Stat label="Record" value={`${result.won}–${result.drawn}–${result.lost}`} />
          <Stat label="Points" value={result.points} />
          <Stat label="Goals" value={`${result.gf}–${result.ga}`} />
          {longest > opening && <Stat label="Longest run, any point" value={longest} />}
        </dl>

        <ChampionCheck result={result} host={host} clubName={clubName} />

        <ol className="grid grid-cols-2 gap-x-4 gap-y-1 border-t border-line px-5 py-4 text-sm sm:grid-cols-4 sm:px-8">
          {slotsOf(draft).map((sl) => {
            const p = draft.picks[sl.id];
            return (
              <li key={sl.id} className="flex gap-2 truncate">
                <span className="w-8 font-display font-bold text-muted">{sl.label}</span>
                <span className="truncate">{surname(p.name)} <span className="text-muted">{p.season.slice(2)}</span></span>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <Button onClick={onAgain} className="sm:self-start">Draft again</Button>
        <Challenge draft={draft} info={info} host={host} />
      </div>

      <SeasonRecap result={result} draft={draft} host={host} hostPlayers={hostPlayers} clubName={clubName} />

      <section>
        <Display className="text-sm font-semibold text-muted">All 38 matches</Display>
        <ol className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line">
          {result.matches.map((m, i) => {
            const o = outcome(m);
            return (
              <li key={i} className={`flex items-center gap-3 px-3 py-1.5 text-sm ${o === "L" ? "bg-loss/15" : ""}`}>
                <span className="w-6 tabular-nums text-muted">{i + 1}</span>
                <span className="flex-1 truncate">{clubName(m.opponent)} <span className="text-muted">({m.home ? "H" : "A"})</span></span>
                <span className="font-semibold tabular-nums">{m.userGoals}–{m.oppGoals}</span>
                <span className={`w-5 text-center font-display font-bold ${o === "W" ? "text-win" : o === "L" ? "text-loss" : "text-muted"}`}>{o}</span>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div><dd className="font-display text-3xl font-bold tabular-nums">{value}</dd><dt className="text-xs text-muted">{label}</dt></div>;
}

/** Personal best on this device, the next target, and the last few runs as bars. */
function BestPanel({ opening, bestBefore, after, newBest, unbeaten }: { opening: number; bestBefore: number; after: Progress; newBest: boolean; unbeaten: boolean }) {
  const target = Math.min(38, after.best + 1);
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-panel-2 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <Display className="text-sm font-semibold text-muted">Your best on this device</Display>
        <Display className="text-xs text-muted">Run {after.runs}</Display>
      </div>
      <div className="flex items-baseline gap-3">
        <span className="font-display text-5xl font-bold tabular-nums">{after.best}</span>
        {newBest && <span className="rounded bg-amber px-2 py-0.5 font-display text-sm font-bold uppercase text-charcoal">New best</span>}
      </div>
      <p className="text-sm">
        {unbeaten
          ? "The full 38. Now do it in Football IQ."
          : newBest
            ? `Up from ${bestBefore}. Next target: ${target}.`
            : opening === after.best
              ? `You matched your best. Next target: ${target}.`
              : `${after.best - opening + 1} more to beat your best. Next target: ${target}.`}
      </p>
      {after.recent.length > 1 && (
        <div className="flex h-12 items-end gap-1" aria-label={`Last ${after.recent.length} runs: ${after.recent.join(", ")} matches unbeaten`}>
          {after.recent.map((r, i) => (
            <div key={i} title={`${r} unbeaten`} className={`flex-1 rounded-sm ${i === after.recent.length - 1 ? "bg-amber" : "bg-line"}`} style={{ height: `${Math.max(6, (r / 38) * 100)}%` }} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Copy challenge link: same seed, formation and host season for a friend. */
function Challenge({ draft, info, host }: { draft: DraftState; info: Info; host: HostSeason }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const url = () => `${window.location.origin}/play?seed=${encodeURIComponent(draft.seed)}&f=${draft.formation}${info === "iq" ? "&info=iq" : ""}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(url()); setState("copied"); } catch { setState("failed"); }
  };
  return (
    <div className="flex flex-1 flex-col gap-2 rounded-xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button kind="ghost" onClick={copy}>Copy challenge link</Button>
        {state === "copied" && <span className="text-sm text-win">Copied. Send it to a friend.</span>}
      </div>
      <p className="text-sm text-muted">
        Your friend starts with the same first spin, the same {draft.formation.replace(/-/g, "–")} and the same {seasonLabel(host.season)} host season{info === "iq" ? ", in Football IQ" : ""}.
        Their picks and skips can change the offers that come after.
      </p>
      {state === "failed" && <input readOnly value={url()} onFocus={(e) => e.currentTarget.select()} className="rounded border border-line bg-charcoal px-2 py-1 text-sm" />}
    </div>
  );
}
