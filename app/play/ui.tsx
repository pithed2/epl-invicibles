"use client";

import type { ReactNode } from "react";
import { slotImpact, slotsFor, slotsOf, type DraftPlayer, type DraftState, type Slot } from "@/lib/engine/draft";

export type Info = "stats" | "iq";
export type ClubName = (id: string) => string;

export const SLOT_NAMES: Record<string, string> = {
  GK: "Goalkeeper", LB: "Left back", RB: "Right back", CB: "Centre back", LWB: "Left wing back", RWB: "Right wing back",
  CM: "Central midfield", LM: "Left midfield", RM: "Right midfield", AM: "Attacking midfield", LW: "Left wing", RW: "Right wing", ST: "Striker",
};
export const GROUP_NAMES: Record<string, string> = { GK: "GK", CB: "CB", FB: "FB", CM: "CM", AM: "AM", ST: "ST" };
export const surname = (name: string) => name.split(" ").slice(-1)[0];
export const seasonLabel = (s: string) => s.replace("-", "–");

export function Display({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`font-display uppercase tracking-wide ${className}`}>{children}</span>;
}

export function Button({ children, onClick, kind = "primary", disabled, className = "" }: { children: ReactNode; onClick?: () => void; kind?: "primary" | "ghost"; disabled?: boolean; className?: string }) {
  const base = "rounded-lg px-5 py-3 font-display text-lg font-bold uppercase tracking-wide transition disabled:cursor-not-allowed disabled:opacity-35";
  const look = kind === "primary"
    ? "bg-amber text-charcoal enabled:hover:bg-amber-soft"
    : "border border-line bg-panel-2 text-warm enabled:hover:border-muted";
  return <button className={`${base} ${look} ${className}`} onClick={onClick} disabled={disabled}>{children}</button>;
}

/** The floodlit pitch with the XI taking shape. */
export function Pitch({ draft, info, clubName, onSlot, highlight, children }: { draft: DraftState; info: Info; clubName: ClubName; onSlot?: (p: DraftPlayer) => void; highlight?: ReadonlySet<string>; children?: ReactNode }) {
  return (
    <div className="pitch-floodlit relative aspect-[4/5] w-full overflow-hidden rounded-2xl shadow-2xl ring-1 ring-black/40">
      <div className="absolute inset-4 rounded-md border-2 border-white/25" />
      <div className="absolute left-4 right-4 top-1/2 border-t-2 border-white/25" />
      <div className="absolute left-1/2 top-1/2 h-[18%] w-[22%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/25" />
      <div className="absolute bottom-4 left-1/2 h-[15%] w-[46%] -translate-x-1/2 border-2 border-b-0 border-white/25" />
      <div className="absolute left-1/2 top-4 h-[15%] w-[46%] -translate-x-1/2 border-2 border-t-0 border-white/25" />
      <div className="absolute left-0 right-0 top-6 text-center">
        <Display className="text-sm font-semibold text-warm/70">Your XI</Display>
        <div><Display className="text-2xl font-bold text-warm">{draft.formation.replace(/-/g, "–")}</Display></div>
      </div>
      {children ?? slotsOf(draft).map((sl) => <PitchSlot key={sl.id} sl={sl} draft={draft} info={info} clubName={clubName} onSlot={onSlot} active={!!highlight?.has(sl.id)} />)}
    </div>
  );
}

function PitchSlot({ sl, draft, info, clubName, onSlot, active }: { sl: Slot; draft: DraftState; info: Info; clubName: ClubName; onSlot?: (p: DraftPlayer) => void; active: boolean }) {
  const p = draft.picks[sl.id];
  return (
    <div className="absolute flex w-[24%] -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center" style={{ left: `${sl.x}%`, top: `${14 + sl.y * 0.8}%` }}>
      <button
        disabled={!p}
        onClick={() => p && onSlot?.(p)}
        className={`flex h-11 w-11 items-center justify-center rounded-full font-display text-base font-bold shadow-lg sm:h-12 sm:w-12 ${
          p ? "bg-warm text-pitch-deep" : active ? "slot-active bg-amber text-charcoal" : "border-2 border-dashed border-warm/40 bg-pitch-deep/50 text-warm/70"
        }`}
      >
        {p && info === "stats" ? p.overall : sl.label}
      </button>
      {p && (
        <div className="mt-1 max-w-full rounded bg-charcoal/75 px-1.5 py-0.5 leading-tight">
          <div className="truncate text-[11px] font-semibold text-warm sm:text-xs">{surname(p.name)}</div>
          <div className="truncate text-[10px] text-warm/60">{clubName(p.club)} {seasonLabel(p.season).slice(2)}</div>
        </div>
      )}
    </div>
  );
}

/** Player card: season numbers, what they bring, and the one decision. */
export function PlayerCard({ p, draft, info, clubName, onDraft, onClose, slot, setSlot }: {
  p: DraftPlayer; draft: DraftState; info: Info; clubName: ClubName; onDraft?: () => void; onClose: () => void;
  slot?: string; setSlot?: (id: string) => void;
}) {
  const impact = slotImpact(draft.formation, p);
  // Two identical slots (both CBs, say) are one choice: show the first.
  const fits = (onDraft ? slotsFor(draft, p) : []).filter((sl, i, all) => all.findIndex((x) => x.label === sl.label && x.groups.join() === sl.groups.join()) === i);
  const fmt = (x: number) => (Math.abs(x) < 0.05 ? "0.0" : `${x > 0 ? "+" : "−"}${Math.abs(x).toFixed(1)}`);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-2xl border border-line bg-panel p-5 shadow-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-4">
          {info === "stats" && <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-amber font-display text-4xl font-bold text-charcoal">{p.overall}</div>}
          <div className="min-w-0">
            <h3 className="text-xl font-semibold">{p.name}</h3>
            <p className="text-muted">{GROUP_NAMES[p.group]} · {clubName(p.club)} · {seasonLabel(p.season)}</p>
          </div>
        </div>
        {info === "stats" ? (
          <>
            <dl className="mt-5 grid grid-cols-4 gap-2 text-center">
              {[["Apps", p.apps], ["Goals", p.goals], ["Assists", p.assists], ["Minutes", p.minutes.toLocaleString("en-GB")]].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-panel-2 py-2">
                  <dd className="font-display text-2xl font-bold tabular-nums">{v}</dd>
                  <dt className="text-xs text-muted">{k}</dt>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm text-muted">
              What he brings to your XI, compared with an average Premier League player here:
              <span className="mt-1 flex gap-4 text-base text-warm">
                <span>Attack <b className={impact.attack > 0.05 ? "text-win" : impact.attack < -0.05 ? "text-loss" : "text-warm"}>{fmt(impact.attack)}</b></span>
                <span>Defence <b className={impact.defence > 0.05 ? "text-win" : impact.defence < -0.05 ? "text-loss" : "text-warm"}>{fmt(impact.defence)}</b></span>
              </span>
            </p>
          </>
        ) : (
          <p className="mt-4 text-sm text-muted">Football IQ: no numbers. Trust what you remember.</p>
        )}
        {fits.length > 0 && (
          <div className="mt-5">
            <Display className="text-sm font-semibold text-muted">{fits.length > 1 ? "Place him in" : "Goes in"}</Display>
            <div className="mt-2 flex flex-wrap gap-2">
              {fits.map((sl) => (
                <button key={sl.id} onClick={() => setSlot?.(sl.id)}
                  className={`rounded-lg px-3 py-1.5 font-display text-lg font-bold ${slot === sl.id ? "bg-amber text-charcoal" : "border border-line bg-panel-2 text-warm hover:border-muted"}`}>
                  {sl.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="mt-5 flex gap-3">
          {onDraft && <Button onClick={onDraft} className="flex-1">Draft player{slot ? ` · ${slotsOf(draft).find((x) => x.id === slot)?.label}` : ""}</Button>}
          <Button kind="ghost" onClick={onClose} className={onDraft ? "" : "flex-1"}>{onDraft ? "Back" : "Close"}</Button>
        </div>
      </div>
    </div>
  );
}

/** Phones: a slim floodlit mini-pitch that stays at the top while you scroll the roster. */
export function MiniPitch({ draft, onSlot, highlight }: { draft: DraftState; onSlot: (p: DraftPlayer) => void; highlight?: ReadonlySet<string> }) {
  const rows = new Map<number, Slot[]>();
  for (const sl of slotsOf(draft)) {
    const band = sl.y < 30 ? 0 : sl.y < 45 ? 1 : sl.y < 66 ? 2 : sl.y < 85 ? 3 : 4; // attack -> goal
    rows.set(band, [...(rows.get(band) ?? []), sl]);
  }
  return (
    <div className="pitch-floodlit flex flex-col gap-1 rounded-xl px-2 py-2 shadow-lg ring-1 ring-black/40">
      {[...rows.entries()].sort((a, b) => a[0] - b[0]).map(([band, slots]) => (
        <div key={band} className="flex justify-center gap-1">
          {[...slots].sort((a, b) => a.x - b.x).map((sl) => {
            const p = draft.picks[sl.id];
            const active = !!highlight?.has(sl.id);
            return (
              <button key={sl.id} disabled={!p} onClick={() => p && onSlot(p)}
                className={`flex min-w-0 max-w-[25%] flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[11px] leading-none ${
                  p ? "bg-warm text-pitch-deep" : active ? "bg-amber font-semibold text-charcoal" : "border border-dashed border-warm/40 text-warm/70"
                }`}>
                <span className="font-display font-bold">{sl.label}</span>
                {p && <span className="truncate font-semibold">{surname(p.name)}</span>}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
