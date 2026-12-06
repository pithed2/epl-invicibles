"use client";

import { useEffect, useMemo, useState } from "react";
import {
  FORMATIONS, FORMATION_IDS, buildPool, canSkipClub, canSkipSeason, choose, eligible, isComplete,
  newDraft, skipClub, skipSeason, slotsOf, spin, type DraftPlayer, type DraftPool, type DraftState,
  type FormationId,
} from "@/lib/engine/draft";
import { simulateSeason, type HostSeason, type SeasonResult } from "@/lib/engine/season";
import { createRng, pick } from "@/lib/engine/rng";
import { unpackHost, unpackPlayers, type GameData } from "@/lib/data/game";

type Info = "stats" | "iq";
interface Loaded { data: GameData; pool: DraftPool; hosts: HostSeason[] }

const newSeed = () => Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join("").slice(0, 10);
const hostFor = (hosts: HostSeason[], seed: string) => pick(createRng(`${seed}|host`), hosts);

export default function Game() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formation, setFormation] = useState<FormationId>("4-4-2");
  const [info, setInfo] = useState<Info>("stats");
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [result, setResult] = useState<SeasonResult | null>(null);

  useEffect(() => {
    fetch("/data/game.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data: GameData) => {
        setLoaded({ data, pool: buildPool(unpackPlayers(data)), hosts: data.hosts.map(unpackHost) });
        // A shared link (?seed=...&f=4-3-3&info=iq) replays the same spins and season.
        const q = new URLSearchParams(window.location.search);
        const f = q.get("f") as FormationId | null;
        if (f && f in FORMATIONS) setFormation(f);
        if (q.get("info") === "iq") setInfo("iq");
        const seed = q.get("seed");
        if (seed) setDraft(newDraft(seed, f && f in FORMATIONS ? f : "4-4-2"));
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="text-red-600">Could not load game data: {error}</p>;
  if (!loaded) return <p className="text-zinc-500">Loading 26 seasons of players...</p>;

  const { data, pool, hosts } = loaded;
  const clubName = (id: string) => data.clubs[id] ?? id;

  if (!draft) {
    return (
      <Setup
        formation={formation} setFormation={setFormation} info={info} setInfo={setInfo}
        onStart={() => { setResult(null); setDraft(newDraft(newSeed(), formation)); }}
      />
    );
  }

  const host = hostFor(hosts, draft.seed);
  const replaced = host.clubs[0];
  const restart = () => { setDraft(null); setResult(null); window.history.replaceState(null, "", "/play"); };

  if (result) {
    return <Results result={result} draft={draft} host={host} clubName={clubName} info={info} onAgain={restart} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold">Classic draft</h1>
        <p className="text-sm text-zinc-500">
          Host season <b>{host.season}</b>: you replace {replaced.name} and play their 38 fixtures. {info === "iq" ? "Football IQ: stats hidden." : ""}
        </p>
      </header>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Pitch draft={draft} info={info} clubName={clubName} />
        {isComplete(draft) ? (
          <div className="flex flex-col items-start gap-4 rounded-xl border border-zinc-200 p-6 dark:border-zinc-800">
            <h2 className="text-xl font-semibold">Your XI is complete</h2>
            <p className="text-zinc-600 dark:text-zinc-400">38 league matches against the real {host.season} fixtures. Lose once and the run is over.</p>
            <button
              className="rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800"
              onClick={() => {
                const xi = slotsOf(draft).map((sl) => ({ rating: draft.picks[sl.id] }));
                setResult(simulateSeason({ xi, host, seed: draft.seed }));
              }}
            >
              Play the season
            </button>
          </div>
        ) : (
          <SpinPanel pool={pool} draft={draft} setDraft={setDraft} info={info} clubName={clubName} />
        )}
      </div>
      <button className="self-start text-sm text-zinc-500 underline" onClick={restart}>Start over</button>
    </div>
  );
}

function Setup(props: { formation: FormationId; setFormation: (f: FormationId) => void; info: Info; setInfo: (i: Info) => void; onStart: () => void }) {
  const chip = (on: boolean) =>
    `rounded-lg border px-4 py-2 text-sm font-medium ${on ? "border-emerald-700 bg-emerald-700 text-white" : "border-zinc-300 hover:border-zinc-500 dark:border-zinc-700"}`;
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 py-8">
      <h1 className="text-3xl font-bold tracking-tight">Classic</h1>
      <ol className="list-decimal space-y-1 pl-5 text-zinc-600 dark:text-zinc-400">
        <li>Each spin gives a club, a season and the position you must fill.</li>
        <li>Pick one player from that squad. Each player can be picked once.</li>
        <li>You have 2 club skips (same season, new club) and 2 season skips (same club, new season).</li>
        <li>Your XI then plays a random host season&apos;s 38 league fixtures. Draws are fine. One defeat ends the dream.</li>
      </ol>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">Formation</span>
        <div className="flex flex-wrap gap-2">
          {FORMATION_IDS.map((f) => <button key={f} className={chip(props.formation === f)} onClick={() => props.setFormation(f)}>{f}</button>)}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">Info</span>
        <div className="flex flex-wrap gap-2">
          <button className={chip(props.info === "stats")} onClick={() => props.setInfo("stats")}>Stats shown</button>
          <button className={chip(props.info === "iq")} onClick={() => props.setInfo("iq")}>Football IQ (stats hidden)</button>
        </div>
      </div>
      <button className="self-start rounded-lg bg-emerald-700 px-6 py-3 text-lg font-semibold text-white hover:bg-emerald-800" onClick={props.onStart}>
        Start draft
      </button>
    </div>
  );
}

function Pitch({ draft, info, clubName }: { draft: DraftState; info: Info; clubName: (id: string) => string }) {
  return (
    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-emerald-800 shadow-inner">
      <div className="absolute inset-3 rounded-md border-2 border-white/30" />
      <div className="absolute left-3 right-3 top-1/2 border-t-2 border-white/30" />
      <div className="absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/30" />
      <div className="absolute bottom-3 left-1/2 h-[14%] w-[44%] -translate-x-1/2 border-2 border-b-0 border-white/30" />
      <div className="absolute left-1/2 top-3 h-[14%] w-[44%] -translate-x-1/2 border-2 border-t-0 border-white/30" />
      {slotsOf(draft).map((sl) => {
        const p = draft.picks[sl.id];
        const active = draft.spin?.slotId === sl.id;
        return (
          <div key={sl.id} className="absolute flex w-[23%] -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center" style={{ left: `${sl.x}%`, top: `${sl.y}%` }}>
            <div className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold shadow ${p ? "bg-white text-emerald-900" : active ? "bg-amber-400 text-emerald-950 ring-4 ring-amber-200" : "bg-emerald-950/60 text-white/80"}`}>
              {p && info === "stats" ? p.overall : sl.label}
            </div>
            {p && (
              <div className="mt-1 rounded bg-black/40 px-1 text-[11px] leading-tight text-white">
                <div className="font-semibold">{p.name}</div>
                <div className="text-white/70">{clubName(p.club)} {p.season}</div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SpinPanel({ pool, draft, setDraft, info, clubName }: { pool: DraftPool; draft: DraftState; setDraft: (d: DraftState) => void; info: Info; clubName: (id: string) => string }) {
  const sp = draft.spin;
  const slot = sp ? slotsOf(draft).find((x) => x.id === sp.slotId)! : null;
  const players = useMemo(() => {
    if (!sp) return [];
    const list = eligible(pool, draft, sp.club, sp.season, sp.slotId);
    return info === "stats" ? [...list].sort((a, b) => b.overall - a.overall) : [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [pool, draft, sp, info]);
  const picked = Object.keys(draft.picks).length;

  if (!sp || !slot) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-xl border border-zinc-200 p-6 dark:border-zinc-800">
        <p className="text-sm text-zinc-500">Pick {picked + 1} of 11</p>
        <button className="rounded-lg bg-emerald-700 px-6 py-3 text-lg font-semibold text-white hover:bg-emerald-800" onClick={() => setDraft(spin(pool, draft))}>
          Spin
        </button>
      </div>
    );
  }
  const skipBtn = "rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium enabled:hover:border-zinc-500 disabled:opacity-40 dark:border-zinc-700";
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-4 sm:p-6 dark:border-zinc-800">
      <div>
        <p className="text-sm text-zinc-500">Pick {picked + 1} of 11</p>
        <h2 className="text-2xl font-bold">{clubName(sp.club)} <span className="font-normal text-zinc-500">{sp.season}</span></h2>
        <p className="mt-1">Fill: <span className="rounded bg-amber-300 px-2 py-0.5 font-semibold text-emerald-950">{slot.label}</span> <span className="text-sm text-zinc-500">({slot.groups.join(" or ")})</span></p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={skipBtn} disabled={!canSkipClub(pool, draft)} onClick={() => setDraft(skipClub(pool, draft))}>Skip club ({draft.clubSkips})</button>
        <button className={skipBtn} disabled={!canSkipSeason(pool, draft)} onClick={() => setDraft(skipSeason(pool, draft))}>Skip season ({draft.seasonSkips})</button>
      </div>
      <ul className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {players.map((p) => <PlayerRow key={p.id} p={p} info={info} onPick={() => setDraft(choose(pool, draft, p.id))} />)}
      </ul>
    </div>
  );
}

function PlayerRow({ p, info, onPick }: { p: DraftPlayer; info: Info; onPick: () => void }) {
  return (
    <li>
      <button className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-emerald-50 dark:hover:bg-emerald-950" onClick={onPick}>
        {info === "stats" && <span className="w-9 rounded bg-emerald-700 py-1 text-center text-sm font-bold text-white">{p.overall}</span>}
        <span className="flex-1 font-medium">{p.name}</span>
        <span className="text-xs text-zinc-500">{p.group}</span>
        {info === "stats" && (
          <span className="hidden w-48 text-right text-xs tabular-nums text-zinc-500 sm:inline">
            {p.apps} apps, {p.goals} G, {p.assists} A, {p.minutes} min
          </span>
        )}
      </button>
    </li>
  );
}

function Results({ result, draft, host, clubName, info, onAgain }: { result: SeasonResult; draft: DraftState; host: HostSeason; clubName: (id: string) => string; info: Info; onAgain: () => void }) {
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/play?seed=${draft.seed}&f=${draft.formation}${info === "iq" ? "&info=iq" : ""}`;
  const dates = host.matches.filter((m) => m.home === result.replaced || m.away === result.replaced).map((m) => m.date);
  return (
    <div className="flex flex-col gap-6">
      <div className={`rounded-xl p-6 ${result.unbeaten ? "bg-amber-300 text-emerald-950" : "bg-zinc-100 dark:bg-zinc-900"}`}>
        <p className="text-sm font-semibold uppercase tracking-wide">{result.unbeaten ? "Invincible" : `First defeat in match ${result.firstLoss}`}</p>
        <p className="text-5xl font-bold tabular-nums">{result.won}-{result.drawn}-{result.lost}</p>
        <p className="mt-1">{result.points} points, goals {result.gf}-{result.ga}. Host {host.season}, in place of {host.clubs[0].name}. Team Attack {result.attack.toFixed(1)}, Defence {result.defence.toFixed(1)}.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Pitch draft={draft} info="stats" clubName={clubName} />
        <table className="w-full text-sm">
          <thead><tr className="text-left text-zinc-500"><th className="py-1">#</th><th>Date</th><th>Opponent</th><th></th><th className="text-right">Score</th></tr></thead>
          <tbody>
            {result.matches.map((m, i) => {
              const r = m.userGoals > m.oppGoals ? "W" : m.userGoals === m.oppGoals ? "D" : "L";
              return (
                <tr key={i} className={`border-t border-zinc-200 dark:border-zinc-800 ${r === "L" ? "bg-red-50 dark:bg-red-950" : ""}`}>
                  <td className="py-1 tabular-nums text-zinc-500">{i + 1}</td>
                  <td className="tabular-nums text-zinc-500">{dates[i]}</td>
                  <td>{clubName(m.opponent)}</td>
                  <td className="text-zinc-500">{m.home ? "H" : "A"}</td>
                  <td className="text-right font-semibold tabular-nums">{m.userGoals}-{m.oppGoals} <span className={r === "W" ? "text-emerald-700" : r === "L" ? "text-red-600" : "text-zinc-500"}>{r}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button className="rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800" onClick={onAgain}>Play again</button>
        <span className="text-sm text-zinc-500">Same spins and season for a friend: <code className="select-all break-all">{link}</code></span>
      </div>
    </div>
  );
}
