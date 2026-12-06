"use client";

import { useEffect, useMemo, useState } from "react";
import {
  canSkipClub, canSkipSeason, choose, defaultSlot, eligible, isComplete, openSlots, roster, skipClub, skipSeason, slotsFor, slotsOf, spin,
  type DraftPlayer, type DraftPool, type DraftState,
} from "@/lib/engine/draft";
import type { HostSeason } from "@/lib/engine/season";
import { Button, Display, GROUP_NAMES, MiniPitch, Pitch, PlayerCard, seasonLabel, type ClubName, type Info } from "./ui";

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

  // Each new spin starts at the top, so the club and season are the first thing you see,
  // not the middle of the last roster.
  const spinKey = `${draft.spinCount}|${draft.spin?.club}|${draft.spin?.season}`;
  useEffect(() => { window.scrollTo({ top: 0 }); }, [spinKey]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      <div className="hidden lg:block">
        <Pitch draft={draft} info={info} clubName={clubName} onSlot={viewPicked} highlight={highlight} />
      </div>
      <div className="flex flex-col gap-4">
        {/* Phones: the XI so far stays in view at the top while you scroll the roster. */}
        <div className="sticky top-0 z-30 -mx-4 bg-charcoal/95 px-4 pb-2 pt-2 backdrop-blur lg:hidden">
          <MobileXI draft={draft} info={info} clubName={clubName} onSlot={viewPicked} highlight={highlight} />
        </div>
        {complete ? (
          <KickOffPanel host={host} onKickOff={onKickOff} />
        ) : (
          <PickPanel pool={pool} draft={draft} setDraft={setDraft} info={info} clubName={clubName} onOpen={open} />
        )}
      </div>
      {card && (
        <PlayerCard p={card.p} draft={draft} info={info} clubName={clubName}
          onDraft={card.draftable ? draftIt : undefined} onClose={() => setCard(null)}
          slot={card.slot} setSlot={(id) => setCard({ ...card, slot: id })} />
      )}
    </div>
  );
}

function PickPanel({ pool, draft, setDraft, info, clubName, onOpen }: {
  pool: DraftPool; draft: DraftState; setDraft: (d: DraftState) => void; info: Info; clubName: ClubName; onOpen: (p: DraftPlayer) => void;
}) {
  const sp = draft.spin;
  // The whole squad: players whose position is already filled stay on the list, greyed out.
  const players = useMemo(() => {
    if (!sp) return [];
    const list = roster(pool, draft, sp.club, sp.season);
    return info === "stats"
      ? list.sort((a, b) => b.player.overall - a.player.overall)
      : list.sort((a, b) => a.player.name.localeCompare(b.player.name));
  }, [pool, draft, sp, info]);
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
        {players.map(({ player: p, unavailable }) => (
          <li key={p.id}>
            <button
              onClick={() => onOpen(p)}
              disabled={!!unavailable}
              title={unavailable === "position-filled" ? `No open ${GROUP_NAMES[p.group]} slot left` : unavailable ? "Already in your XI" : undefined}
              className="flex w-full items-center gap-3 rounded-xl bg-panel-2 px-3 py-2.5 text-left transition enabled:hover:bg-line disabled:cursor-not-allowed disabled:bg-panel disabled:opacity-45"
            >
              {info === "stats" && <span className={`w-10 font-display text-3xl font-bold tabular-nums ${unavailable ? "text-muted" : "text-amber"}`}>{p.overall}</span>}
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-base font-semibold ${unavailable ? "line-through decoration-muted/70" : ""}`}>{p.name}</span>
                {info === "stats" && <span className="block text-xs text-muted">{p.apps} apps · {p.goals} G · {p.assists} A · {p.minutes.toLocaleString("en-GB")} min</span>}
              </span>
              <span className="text-right">
                <Display className="block text-sm font-semibold text-muted">{GROUP_NAMES[p.group]}</Display>
                {unavailable && <span className="block text-[11px] text-muted">{unavailable === "position-filled" ? "Filled" : "In your XI"}</span>}
              </span>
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

/** Phones: a "Your XI" bar with the mini-pitch, and a button that opens the full list of picks. */
function MobileXI({ draft, info, clubName, onSlot, highlight }: {
  draft: DraftState; info: Info; clubName: ClubName; onSlot: (p: DraftPlayer) => void; highlight: ReadonlySet<string>;
}) {
  const [showList, setShowList] = useState(false);
  const slots = slotsOf(draft);
  const filled = slots.filter((sl) => draft.picks[sl.id]).length;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Display className="text-sm font-semibold text-warm">Your XI · {filled}/{slots.length}</Display>
        <button onClick={() => setShowList((v) => !v)} aria-expanded={showList}
          className="rounded-md border border-line px-2.5 py-1 font-display text-sm font-semibold uppercase tracking-wide text-amber">
          {showList ? "Hide list" : "Show list"}
        </button>
      </div>
      <MiniPitch draft={draft} onSlot={onSlot} highlight={highlight} />
      {showList && (
        <ul className="flex max-h-[45vh] flex-col gap-1 overflow-y-auto rounded-xl bg-panel p-2">
          {slots.map((sl) => {
            const p = draft.picks[sl.id];
            return (
              <li key={sl.id}>
                <button disabled={!p} onClick={() => p && onSlot(p)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left enabled:hover:bg-line">
                  <span className="w-8 font-display text-sm font-bold text-muted">{sl.label}</span>
                  {p ? (
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{p.name}</span>
                        <span className="block truncate text-[11px] text-muted">{clubName(p.club)} · {seasonLabel(p.season)}</span>
                      </span>
                      {info === "stats" && <span className="font-display text-xl font-bold tabular-nums text-amber">{p.overall}</span>}
                    </>
                  ) : (
                    <span className={`flex-1 text-sm ${highlight.has(sl.id) ? "text-amber" : "text-muted"}`}>Open</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
