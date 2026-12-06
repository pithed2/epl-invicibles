"use client";

import { useMemo, useState } from "react";
import {
  canSkipClub, canSkipSeason, choose, defaultSlot, eligible, isComplete, openSlots, skipClub, skipSeason, slotsFor, spin,
  type DraftPlayer, type DraftPool, type DraftState,
} from "@/lib/engine/draft";
import type { HostSeason } from "@/lib/engine/season";
import { Button, Display, FormationStrip, GROUP_NAMES, Pitch, PlayerCard, seasonLabel, type ClubName, type Info } from "./ui";

export function DraftRoom({ pool, draft, setDraft, info, clubName, host, onKickOff }: {
  pool: DraftPool; draft: DraftState; setDraft: (d: DraftState) => void; info: Info; clubName: ClubName; host: HostSeason; onKickOff: () => void;
}) {
  const [card, setCard] = useState<{ p: DraftPlayer; draftable: boolean; slot?: string } | null>(null);
  const complete = isComplete(draft);
  const offers = useMemo(() => (draft.spin ? eligible(pool, draft, draft.spin.club, draft.spin.season) : []), [pool, draft]);

  // Amber: the open slots the player on the card can go in, or else every open slot this squad can fill.
  const highlight = useMemo(() => {
    if (card?.draftable) return new Set(slotsFor(draft, card.p).map((sl) => sl.id));
    return new Set(openSlots(draft).filter((sl) => offers.some((p) => sl.groups.includes(p.group))).map((sl) => sl.id));
  }, [card, draft, offers]);

  const open = (p: DraftPlayer) => setCard({ p, draftable: true, slot: defaultSlot(draft, p)?.id });
  const draftIt = () => {
    if (!card?.slot) return;
    const next = choose(pool, draft, card.p.id, card.slot);
    setDraft(isComplete(next) ? next : spin(pool, next)); // the next decision is ready at once
    setCard(null);
  };
  const viewPicked = (p: DraftPlayer) => setCard({ p, draftable: false });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      <div className="hidden lg:block">
        <Pitch draft={draft} info={info} clubName={clubName} onSlot={viewPicked} highlight={highlight} />
      </div>
      <div className="flex flex-col gap-4">
        {complete ? (
          <KickOffPanel host={host} onKickOff={onKickOff} />
        ) : (
          <PickPanel pool={pool} draft={draft} setDraft={setDraft} info={info} clubName={clubName} offers={offers} onOpen={open} />
        )}
        {/* Phones: the decision comes first, the XI so far sits below it. */}
        <section className="lg:hidden">
          <Display className="text-sm font-semibold text-muted">Your XI · {draft.formation.replace(/-/g, "–")}</Display>
          <div className="mt-2"><FormationStrip draft={draft} onSlot={viewPicked} highlight={highlight} /></div>
        </section>
      </div>
      {card && (
        <PlayerCard p={card.p} draft={draft} info={info} clubName={clubName}
          onDraft={card.draftable ? draftIt : undefined} onClose={() => setCard(null)}
          slot={card.slot} setSlot={(id) => setCard({ ...card, slot: id })} />
      )}
    </div>
  );
}

function PickPanel({ pool, draft, setDraft, info, clubName, offers, onOpen }: {
  pool: DraftPool; draft: DraftState; setDraft: (d: DraftState) => void; info: Info; clubName: ClubName; offers: DraftPlayer[]; onOpen: (p: DraftPlayer) => void;
}) {
  const sp = draft.spin;
  const players = useMemo(
    () => (info === "stats" ? [...offers].sort((a, b) => b.overall - a.overall) : [...offers].sort((a, b) => a.name.localeCompare(b.name))),
    [offers, info],
  );
  if (!sp) return null;
  const pickNo = Object.keys(draft.picks).length + 1;
  const left = openSlots(draft).length;

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-panel p-4 sm:p-6">
      <div className="order-0">
        <Display className="text-sm font-semibold text-amber">Pick {pickNo} · {left} {left === 1 ? "slot" : "slots"} open</Display>
        <h2 className="mt-1 font-display text-4xl font-bold uppercase leading-none tracking-wide sm:text-5xl">
          {clubName(sp.club)}
        </h2>
        <Display className="text-3xl font-semibold text-muted sm:text-4xl">{seasonLabel(sp.season)}</Display>
        <p className="mt-2 text-sm text-muted">Pick anyone who fits an open slot. A player can only play the position he played that season.</p>
      </div>
      <ul className="order-2 flex flex-col gap-1.5">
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
      {/* Phones: skips sit above a long roster so they stay in reach. Desktop: below, as in the mock. */}
      <div className="order-1 flex flex-wrap gap-2 lg:order-3">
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
