"use client";

import { useCallback, useEffect, useState } from "react";
import { FORMATION_IDS, buildPool, newDraft, slotsOf, spin, type DraftPool, type DraftState, type FormationId } from "@/lib/engine/draft";
import { simulateSeason, type HostSeason, type SeasonResult } from "@/lib/engine/season";
import { createRng, pick } from "@/lib/engine/rng";
import { unpackHost, unpackPlayers, type GameData } from "@/lib/data/game";
import { DraftRoom } from "./draft-room";
import { SeasonTicker } from "./season";
import { Scorecard } from "./scorecard";
import { Button, Display, type Info } from "./ui";

interface Loaded { data: GameData; pool: DraftPool; hosts: HostSeason[] }
type Phase = "draft" | "season" | "result";

const newSeed = () => Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join("").slice(0, 10);
const hostFor = (hosts: HostSeason[], seed: string) => pick(createRng(`${seed}|host`), hosts);

export default function Game() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formation, setFormation] = useState<FormationId>("4-3-3");
  const [info, setInfo] = useState<Info>("stats");
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [phase, setPhase] = useState<Phase>("draft");
  const [result, setResult] = useState<SeasonResult | null>(null);

  useEffect(() => {
    fetch("/data/game.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data: GameData) => {
        const pool = buildPool(unpackPlayers(data));
        setLoaded({ data, pool, hosts: data.hosts.map(unpackHost) });
        // A challenge link (?seed=...&f=4-3-3&info=iq) replays the same spins and season.
        const q = new URLSearchParams(window.location.search);
        const f = q.get("f");
        // Exact match only: an `in` check would also accept inherited names such as "constructor".
        const fm = FORMATION_IDS.find((id) => id === f) ?? "4-3-3";
        setFormation(fm);
        if (q.get("info") === "iq") setInfo("iq");
        const seed = q.get("seed")?.slice(0, 40);
        if (seed) setDraft(spin(pool, newDraft(seed, fm)));
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const toResults = useCallback(() => setPhase("result"), []);

  if (error) return <p className="text-loss">Could not load game data: {error}</p>;
  if (!loaded) return <Shell right="Loading"><p className="text-muted">Loading 34 seasons of players...</p></Shell>;

  const { data, pool, hosts } = loaded;
  const clubName = (id: string) => data.clubs[id] ?? id;
  const restart = () => { setDraft(null); setResult(null); setPhase("draft"); window.history.replaceState(null, "", "/play"); };

  if (!draft) {
    return (
      <Shell right="Classic">
        <Setup formation={formation} setFormation={setFormation} info={info} setInfo={setInfo}
          onStart={() => { setResult(null); setPhase("draft"); setDraft(spin(pool, newDraft(newSeed(), formation))); }} />
      </Shell>
    );
  }

  const host = hostFor(hosts, draft.seed);
  const hostPlayers = [...pool.byClubSeason].filter(([k]) => k.endsWith(`|${host.season}`)).flatMap(([, ps]) => ps);
  const picked = Object.keys(draft.picks).length;
  const kickOff = () => {
    setResult(simulateSeason({ xi: slotsOf(draft).map((sl) => ({ rating: draft.picks[sl.id] })), host, seed: draft.seed }));
    setPhase("season");
  };

  return (
    <Shell right={phase === "draft" ? `Classic · ${picked} of 11 picked` : `Classic · ${host.season.replace("-", "–")} season`} onHome={restart}>
      {phase === "draft" && <DraftRoom pool={pool} draft={draft} setDraft={setDraft} info={info} clubName={clubName} host={host} onKickOff={kickOff} />}
      {phase === "season" && result && <SeasonTicker result={result} host={host} clubName={clubName} onDone={toResults} />}
      {phase === "result" && result && <Scorecard result={result} draft={draft} host={host} hostPlayers={hostPlayers} clubName={clubName} info={info} onAgain={restart} />}
    </Shell>
  );
}

function Shell({ right, children, onHome }: { right: string; children: React.ReactNode; onHome?: () => void }) {
  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center justify-between gap-4 border-b border-line pb-3">
        <button onClick={onHome} disabled={!onHome} className="font-display text-2xl font-bold uppercase tracking-wider text-warm">
          EPL <span className="text-amber">Invincibles</span>
        </button>
        <Display className="text-sm font-semibold text-muted sm:text-base">{right}</Display>
      </header>
      {children}
    </div>
  );
}

function Setup(props: { formation: FormationId; setFormation: (f: FormationId) => void; info: Info; setInfo: (i: Info) => void; onStart: () => void }) {
  const chip = (on: boolean) => `rounded-lg px-4 py-2 font-display text-xl font-bold tracking-wide ${on ? "bg-amber text-charcoal" : "border border-line bg-panel-2 text-warm hover:border-muted"}`;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-7 py-6">
      <div>
        <Display className="text-sm font-semibold text-amber">Classic</Display>
        <h1 className="font-display text-5xl font-bold uppercase leading-none tracking-wide sm:text-6xl">Draft an XI. Go 38 unbeaten.</h1>
      </div>
      <details className="group rounded-xl border border-line bg-panel px-4 py-3">
        <summary className="flex cursor-pointer list-none items-center justify-between font-display text-lg font-semibold uppercase tracking-wide text-warm">
          How to play
          <span className="text-amber transition group-open:rotate-45" aria-hidden>+</span>
        </summary>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-muted">
          <li>Each spin gives a club and a season. Pick anyone from that squad and put him in any open slot for the position he played that season.</li>
          <li>Each player can be picked once. Once a slot is filled, later spins only offer players for the slots still open.</li>
          <li>2 club skips (same season, new club) and 2 year skips (same club, new season).</li>
          <li>Your XI plays a random season&apos;s 38 league fixtures. Draws are fine. One defeat ends the unbeaten bid. The season still plays out, so you see how far you got.</li>
        </ol>
      </details>
      <div className="flex flex-col gap-2">
        <Display className="text-sm font-semibold text-muted">Formation</Display>
        <div className="flex flex-wrap gap-2">
          {FORMATION_IDS.map((f) => <button key={f} className={chip(props.formation === f)} onClick={() => props.setFormation(f)}>{f.replace(/-/g, "–")}</button>)}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Display className="text-sm font-semibold text-muted">Info</Display>
        <div className="flex flex-wrap gap-2">
          <button className={chip(props.info === "stats")} onClick={() => props.setInfo("stats")}>Stats shown</button>
          <button className={chip(props.info === "iq")} onClick={() => props.setInfo("iq")}>Football IQ</button>
        </div>
        <p className="text-sm text-muted">Football IQ hides every number. Players are listed A to Z.</p>
      </div>
      <Button onClick={props.onStart} className="self-start px-8 text-2xl">Start draft</Button>
    </div>
  );
}
