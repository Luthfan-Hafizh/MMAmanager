// Promises to clients, as managers make them: "the UFC within eighteen months", "a title
// shot this year", "you'll stay busy". A promise wins a signature (or a sulking client's
// faith) now; kept, the client is loyal; broken, the trust goes, and an unhappy client
// may walk to another agency. One open promise per client at a time.

import { fmtDate } from "../core/time";
import { clamp } from "../core/util";
import { PROMOTIONS, TIER_RANK } from "../data/promotions";
import type { ClientPromise, Fighter, World } from "../model/types";
import { fullName, nextId } from "../world/core";
import { notify } from "./inbox";

export type PromiseKind = ClientPromise["kind"];

export const PROMISE: Record<PromiseKind, { label: string; months: number; lift: number }> = {
  ufc: { label: "A UFC contract within 18 months", months: 18, lift: 0.12 },
  bigger: { label: "A bigger promotion within 12 months", months: 12, lift: 0.08 },
  title: { label: "A title fight within 12 months", months: 12, lift: 0.1 },
  active: { label: "Three fights in the next 12 months", months: 12, lift: 0.06 },
};

const tierOf = (f: Fighter) => (f.promo ? TIER_RANK[PROMOTIONS[f.promo].tier] : 0);

/** Why a promise can't be made to this fighter, or null. */
export function cantPromise(w: World, f: Fighter, kind: PromiseKind): string | null {
  if (w.career.mode !== "manager") return "Promises are an agency's to make.";
  if (openPromise(w, f)) return "There's already a promise running with this client.";
  if (kind === "ufc" && f.promo === "ufc") return "Already in the UFC.";
  if (kind === "ufc" && f.amateur) return "An amateur first has to turn pro.";
  if (kind === "bigger" && (f.promo === "ufc" || f.promo === "pfl" || f.promo === "one")) return "There's nowhere bigger to go.";
  if (kind === "title" && (!f.promo || PROMOTIONS[f.promo].rankSize === 0)) return "The promotion has no belts to fight for.";
  return null;
}

export function openPromise(w: World, f: Fighter): ClientPromise | undefined {
  return (w.career.promises ?? []).find((p) => p.fighter === f.id && p.state === "open");
}

export function promisesOf(w: World, f: Fighter): ClientPromise[] {
  return (w.career.promises ?? []).filter((p) => p.fighter === f.id).reverse();
}

/** Make a promise: the client takes heart now. */
export function makePromise(w: World, f: Fighter, kind: PromiseKind): string {
  const why = cantPromise(w, f, kind);
  if (why) return why;
  const def = PROMISE[kind];
  const p: ClientPromise = {
    id: nextId(w, "prom"),
    fighter: f.id,
    kind,
    made: w.day,
    due: w.day + Math.round(def.months * 30.4),
    state: "open",
    ...(kind === "active" ? { target: 3, base: fightsDone(f) } : {}),
    ...(kind === "bigger" ? { base: tierOf(f) } : {}),
  };
  w.career.promises = [...(w.career.promises ?? []), p].slice(-120);
  const fc = w.career.fc[f.id];
  if (fc) fc.morale = clamp((fc.morale ?? 60) + 6, 0, 100);
  return `Promised ${fullName(f)}: ${def.label.toLowerCase()}, by ${fmtDate(p.due)}.`;
}

function fightsDone(f: Fighter): number {
  return f.rec.w + f.rec.l + f.rec.d + f.am.w + f.am.l + f.am.d;
}

/** Whether a promise has been kept. */
function kept(w: World, f: Fighter, p: ClientPromise): boolean {
  const fc = w.career.fc[f.id];
  if (p.kind === "ufc") return f.promo === "ufc" || fc?.next?.promo === "ufc";
  if (p.kind === "bigger") return tierOf(f) > (p.base ?? 0) || (!!fc?.next && TIER_RANK[PROMOTIONS[fc.next.promo].tier] > (p.base ?? 0));
  if (p.kind === "active") return fightsDone(f) - (p.base ?? 0) >= (p.target ?? 3);
  // A title fight since the promise.
  return f.bouts.some((id) => {
    const b = w.bouts[id];
    return !!b && b.day >= p.made && b.status === "done" && (b.kind === "title" || b.kind === "interim" || b.kind === "vacant");
  });
}

/** Monthly: promises kept and broken, and what the clients make of it. */
export function monthlyPromises(w: World): void {
  for (const p of w.career.promises ?? []) {
    if (p.state !== "open") continue;
    const f = w.fighters[p.fighter];
    const fc = w.career.fc[p.fighter];
    if (!f || !fc || !w.career.fighters.includes(f.id)) {
      p.state = "broken";
      continue;
    }
    if (kept(w, f, p)) {
      p.state = "kept";
      fc.morale = clamp((fc.morale ?? 60) + 8, 0, 100);
      if (w.career.agency) w.career.agency.rep = clamp(w.career.agency.rep + 1, 0, 100);
      notify(w, { kind: "client", fighter: f.id, from: fullName(f), subject: "A promise kept", body: `${PROMISE[p.kind].label}: done. ${fullName(f)} won't forget it.` });
    } else if (w.day > p.due) {
      p.state = "broken";
      fc.morale = clamp((fc.morale ?? 60) - 15, 0, 100);
      fc.trust = (fc.trust ?? 0) - 2;
      notify(w, { kind: "client", fighter: f.id, from: fullName(f), subject: "A promise broken", body: `${PROMISE[p.kind].label}, the agency said. It didn't happen, and ${fullName(f)} is asking what else won't. An unhappy client listens when other agencies call.` });
    }
  }
}
