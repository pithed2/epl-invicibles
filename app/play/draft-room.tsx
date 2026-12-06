"use client";

import { useMemo, useState } from "react";
import {
  canSkipClub, canSkipSeason, choose, eligible, isComplete, skipClub, skipSeason, slotsOf, spin,
  type DraftPlayer, type DraftPool, type DraftState,
} from "@/lib/engine/draft";
import type { HostSeason } from "@/lib/engine/season";
import { Button, Display, FormationStrip, GROUP_NAMES, Pitch, PlayerCard, SLOT_NAMES, seasonLabel, type ClubName, type Info } from "./ui";

export function DraftRoom({ pool, draft, setDraft, info, clubName, host, onKickOff }: {
  pool: DraftPool; draft: DraftState; setDraft: (d: DraftState) => void; info: Info; clubName: ClubName; host: HostSeason; onKickOff: () => void;
}) {
  const [card, setCard] = useState<{ p: DraftPlayer; draftable: boolean } | null>(null);
  const complete = isComplete(draft);
  const draftIt = (p: DraftPlayer) => {
    const next = choose(pool, draft, p.id);
    setDraft(isComplete(next) ? next : spin(pool, next)); // the next decision is ready at once
    setCard(null);
  };
  const viewPicked = (p: DraftPlayer) => setCard({ p, draftable: false });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      <div className="hidden lg:block">
        <Pitch draft={draft} info={info} clubName={clubName} onSlot={viewPicked} />
      </div>
      <div className="flex flex-col gap-4">
        {complete ? (
          <KickOffPanel host={host} onKickOff={onKickOff} />
        ) : (
          <PickPanel pool={pool} draft={draft} setDraft={setDraft} info={info} clubName={clubName} onOpen={(p) => setCard({ p, draftable: true })} />
        )}
        {/* Phones: the decision comes first, the XI so far sits below it. */}
        <section className="lg:hidden">
          <Display className="text-sm font-semibold text-muted">Your XI · {draft.formation.replace(/-/g, "–")}</Display>
          <div className="mt-2"><FormationStrip draft={draft} onSlot={viewPicked} /></div>
        </section>
      </div>
      {card && (
        <PlayerCard p={card.p} draft={draft} info={info} clubName={clubName}
          onDraft={card.draftable ? () => draftIt(card.p) : undefined} onClose={() => setCard(null)} />
      )}
    </div>
  );
}

function PickPanel({ pool, draft, setDraft, info, clubName, onOpen }: {
  pool: DraftPool; draft: DraftState; setDraft: (d: DraftState) => void; info: Info; clubName: ClubName; onOpen: (p: DraftPlayer) => void;
}) {
  const sp = draft.spin;
  const players = useMemo(() => {
    if (!sp) return [];
    const list = eligible(pool, draft, sp.club, sp.season, sp.slotId);
    return info === "stats" ? [...list].sort((a, b) => b.overall - a.overall) : [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [pool, draft, sp, info]);
  if (!sp) return null;
  const slot = slotsOf(draft).find((x) => x.id === sp.slotId)!;
  const pickNo = Object.keys(draft.picks).length + 1;

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-panel p-4 sm:p-6">
      <div>
        <Display className="text-sm font-semibold text-amber">Pick {pickNo} · Fill {SLOT_NAMES[slot.label] ?? slot.label}</Display>
        <h2 className="mt-1 font-display text-4xl font-bold uppercase leading-none tracking-wide sm:text-5xl">
          {clubName(sp.club)}
        </h2>
        <Display className="text-3xl font-semibold text-muted sm:text-4xl">{seasonLabel(sp.season)}</Display>
      </div>
      <ul className="flex flex-col gap-1.5">
        {players.map((p) => (
          <li key={p.id}>
            <button onClick={() => onOpen(p)} className="flex w-full items-center gap-3 rounded-xl bg-panel-2 px-3 py-2.5 text-left transition hover:bg-line">
              {info === "stats" && <span className="w-10 font-display text-3xl font-bold tabular-nums text-amber">{p.overall}</span>}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold">{p.name}</span>
                {info === "stats" && <span className="block text-xs text-muted">{p.apps} apps · {p.goals} G · {p.assists} A · {p.minutes.toLocaleString("en-GB")} min</span>}
              </span>
              <Display className="text-sm font-semibold text-muted">{GROUP_NAMES[p.group]}</Display>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button kind="ghost" className="flex-1 text-base" disabled={!canSkipClub(pool, draft)} onClick={() => setDraft(skipClub(pool, draft))}>Skip club ({draft.clubSkips})</Button>
        <Button kind="ghost" className="flex-1 text-base" disabled={!canSkipSeason(pool, draft)} onClick={() => setDraft(skipSeason(pool, draft))}>Skip year ({draft.seasonSkips})</Button>
      </div>
    </section>
  );
}

function KickOffPanel({ host, onKickOff }: { host: HostSeason; onKickOff: () => void }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-panel p-6">
      <Display className="text-sm font-semibold text-amber">XI complete</Display>
      <h2 className="font-display text-4xl font-bold uppercase leading-none tracking-wide">{seasonLabel(host.season)} season</h2>
      <p className="text-muted">You take {host.clubs[0].name}&apos;s place and play their 38 league fixtures. Draws are fine. One defeat ends the unbeaten bid, and the season still plays out to the end.</p>
      <Button onClick={onKickOff} className="self-start px-8 text-2xl">Kick off</Button>
    </section>
  );
}
