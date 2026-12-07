"use client";

import { useMemo } from "react";
import { slotsOf, type DraftPlayer, type DraftState } from "@/lib/engine/draft";
import type { HostSeason, SeasonResult } from "@/lib/engine/season";
import { USER_CLUB, compareWithReplaced, finalTable, playerLines, seasonLeaders, type ChampionComparison, type LeaderEntry, type TableRow } from "@/lib/engine/recap";
import { Display, seasonLabel, surname, type ClubName } from "./ui";

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** One line on the hero card: did your XI beat the real champion it replaced? */
export function ChampionCheck({ result, host, clubName }: { result: SeasonResult; host: HostSeason; clubName: ClubName }) {
  const c = useMemo(() => compareWithReplaced(host, result), [host, result]);
  return <ChampionLine c={c} result={result} host={host} clubName={clubName} />;
}

function ChampionLine({ c, result, host, clubName }: { c: ChampionComparison; result: SeasonResult; host: HostSeason; clubName: ClubName }) {
  const them = `${seasonLabel(host.season)} ${clubName(c.club)}`;
  const theirs = `${c.real.won}–${c.real.drawn}–${c.real.lost}, ${c.real.pts} pts`;
  const head = c.verdict === "beat" ? `You beat ${them}` : c.verdict === "matched" ? `Dead level with ${them}` : `${them} did it better`;
  const by = c.pointsDiff !== 0
    ? `${signed(c.pointsDiff)} pts`
    : c.gdDiff !== 0 ? `level on points, ${signed(c.gdDiff)} goal difference` : "same points and goal difference";
  const lostLess = result.unbeaten && c.real.lost > 0;
  return (
    <div className={`flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line px-5 py-3 sm:px-8 ${c.verdict === "beat" ? "bg-win/10" : ""}`}>
      <Display className={`text-lg font-bold ${c.verdict === "beat" ? "text-win" : c.verdict === "matched" ? "text-amber" : "text-loss"}`}>{head}</Display>
      <span className="text-sm">
        {by}. Their real season: {theirs}{c.real.deduction ? ` (${c.real.deduction} deducted)` : ""}.
        {lostLess && " You did what they could not: no defeats."}
      </span>
    </div>
  );
}

/** Season leaders, your squad's numbers and the final table. */
export function SeasonRecap({ result, draft, host, hostPlayers, clubName }: {
  result: SeasonResult; draft: DraftState; host: HostSeason; hostPlayers: readonly DraftPlayer[]; clubName: ClubName;
}) {
  const xi = useMemo(() => slotsOf(draft).map((sl) => draft.picks[sl.id]), [draft]);
  const lines = useMemo(() => playerLines(xi, result, draft.seed), [xi, result, draft.seed]);
  const leaders = useMemo(() => seasonLeaders(lines, hostPlayers, result.replaced), [lines, hostPlayers, result.replaced]);
  const table = useMemo(() => finalTable(host, result), [host, result]);
  const name = (club: string) => (club === USER_CLUB ? "Your XI" : clubName(club));
  const labels = slotsOf(draft).map((sl) => sl.label);

  return (
    <section className="flex flex-col gap-4">
      <Display className="text-sm font-semibold text-muted">Season recap · {seasonLabel(host.season)}</Display>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <LeaderBoard title="Golden Boot race" unit="goals" entries={leaders.goals} name={name} />
            <LeaderBoard title="Most assists" unit="assists" entries={leaders.assists} name={name} />
          </div>
          <div className="rounded-xl border border-line bg-panel">
            <div className="flex items-baseline justify-between border-b border-line px-4 py-2">
              <Display className="text-sm font-semibold">Your squad</Display>
              <span className="text-xs text-muted">{leaders.cleanSheets} clean sheets</span>
            </div>
            <table className="w-full text-sm tabular-nums">
              <thead className="text-xs text-muted">
                <tr><th className="px-4 py-1 text-left font-normal">Player</th><th className="w-12 font-normal">G</th><th className="w-12 font-normal">A</th></tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={l.player.id} className="border-t border-line/60">
                    <td className="truncate px-4 py-1"><span className="mr-2 inline-block w-8 font-display font-bold text-muted">{labels[i]}</span>{surname(l.player.name)} <span className="text-muted">{l.player.season.slice(2)}</span></td>
                    <td className={`text-center ${l.goals ? "font-semibold" : "text-muted"}`}>{l.goals}</td>
                    <td className={`text-center ${l.assists ? "font-semibold" : "text-muted"}`}>{l.assists}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">
            Your goals and assists go to players by their real scoring rate in the season you drafted them from. Other clubs&apos; players show their real totals for {seasonLabel(host.season)}.
          </p>
        </div>
        <LeagueTable rows={table} name={name} />
      </div>
    </section>
  );
}

function LeaderBoard({ title, unit, entries, name }: { title: string; unit: string; entries: LeaderEntry[]; name: (club: string) => string }) {
  return (
    <div className="rounded-xl border border-line bg-panel">
      <Display className="block border-b border-line px-4 py-2 text-sm font-semibold">{title}</Display>
      <ol className="px-4 py-2 text-sm">
        {entries.map((e, i) => (
          <li key={`${e.playerId}|${e.club}`} className={`flex items-baseline gap-2 py-0.5 ${e.club === USER_CLUB ? "text-amber" : ""}`}>
            <span className="w-4 tabular-nums text-muted">{i + 1}</span>
            <span className="flex-1 truncate">{e.name} <span className="text-xs text-muted">{name(e.club)}</span></span>
            <span className="font-semibold tabular-nums" title={unit}>{e.value}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function LeagueTable({ rows, name }: { rows: TableRow[]; name: (club: string) => string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel">
      <Display className="block border-b border-line px-4 py-2 text-sm font-semibold">Final table</Display>
      <table className="w-full text-sm tabular-nums">
        <thead className="text-xs text-muted">
          <tr>
            <th className="w-8 py-1 font-normal">#</th><th className="text-left font-normal">Club</th>
            <th className="w-8 font-normal">P</th><th className="w-8 font-normal">W</th><th className="w-8 font-normal">D</th><th className="w-8 font-normal">L</th>
            <th className="hidden w-14 font-normal sm:table-cell">Goals</th><th className="w-10 font-normal">GD</th><th className="w-10 pr-3 font-normal">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const you = r.club === USER_CLUB;
            return (
              <tr key={r.club} className={`border-t border-line/60 ${you ? "bg-amber font-semibold text-charcoal" : ""}`}>
                <td className="py-1 text-center">{i + 1}</td>
                <td className="truncate">{name(r.club)}</td>
                <td className="text-center">{r.played}</td>
                <td className="text-center">{r.won}</td>
                <td className="text-center">{r.drawn}</td>
                <td className="text-center">{r.lost}</td>
                <td className="hidden text-center sm:table-cell">{r.gf}–{r.ga}</td>
                <td className="text-center">{signed(r.gf - r.ga)}</td>
                <td className="pr-3 text-center font-semibold" title={r.deduction ? `${r.deduction} points deducted` : undefined}>{r.pts}{r.deduction ? "*" : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.some((r) => r.deduction) && <p className="px-4 py-2 text-xs text-muted">* Real points deduction that season.</p>}
    </div>
  );
}
