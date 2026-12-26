// Between two fights: whom the matchmaker would look at next for a fighter with nothing booked, and
// which cards an offer could still come for. It reads the matchmaker's own sums
// (world/matchmaking.ts) and rolls nothing: looking at the page changes nothing in the world.

import type { Fighter, MMAEvent, World } from "../model/types";
import { fmtDate } from "../core/time";
import { countWord, plural } from "../core/util";
import { availableFrom, rankOf, resultFor, rosterOf, signedFight } from "../world/core";
import { cardFrom, MIN_CAMP_DAYS, pairCost } from "../world/matchmaking";
import { headToHead } from "../world/odds";
import { storyOf } from "../world/stories";
import { upcomingOf } from "../world/calendar";
import { calloutFor } from "./fightweek";
import { passedOn } from "./promoter";
import { waitingForTitle } from "./standing";
import { cardSizeOf, leadOf, offeredOn } from "../world/oneseries";

export interface Likely {
  o: Fighter;
  /** Why this name, the strongest reason first. */
  why: string[];
  /** Free for the next card, or what stands in the way. */
  state: string;
  free: boolean;
  /** The belt is part of it. */
  title?: boolean;
}

const RESULT: Record<string, string> = { W: "you won", L: "you lost", D: "a draw", NC: "a no contest" };

/** "Booked, 14 Mar", "Hurt until 2 Apr", "Free". */
function stateOf(w: World, o: Fighter): { state: string; free: boolean } {
  const b = signedFight(w, o);
  if (b) return { state: `Fights ${fmtDate(b.day, { year: false })}`, free: false };
  const out = availableFrom(o);
  if (out > w.day + 7) return { state: `${o.injury && o.injury.until >= (o.susp || 0) ? "Hurt" : "Suspended"} until ${fmtDate(out, { year: false })}`, free: false };
  return { state: "Free", free: true };
}

/** Where the other one stands from here: "two places above you". */
function placeOf(mine: number | null, theirs: number | null): string | null {
  if (theirs === null) return mine !== null && mine > 0 ? "Unranked" : null;
  if (theirs === 0) return "Holds the belt";
  if (mine === null) return `Ranked #${theirs}: a way in`;
  if (mine === 0) return `#${theirs} in line`;
  const gap = mine - theirs;
  return gap === 0 ? null : `${countWord(Math.abs(gap))} ${Math.abs(gap) === 1 ? "place" : "places"} ${gap > 0 ? "above" : "below"} you`;
}

/** The names the matchmaker would look at first, best fit first. */
export function likelyNext(w: World, f: Fighter, n = 6): Likely[] {
  const promo = f.promo;
  if (!promo || f.status !== "active") return [];
  const ps = w.promos[promo];
  const passed = passedOn(w, f, promo);
  const champ = ps.champs[f.div];
  const holder = champ === f.id || ps.interim[f.div] === f.id;
  const named = !!champ && ps.contender[f.div] === f.id;
  const called = calloutFor(w, f);
  const mine = rankOf(w, f);
  // The one already offered stands above the list, with the answer still to give.
  const onOffer = new Set(w.career.fightOffers.filter((x) => x.fighter === f.id && x.status === "open").map((x) => x.opp));
  const list = rosterOf(w, promo, f.div)
    .filter((o) => o.id !== f.id && !o.ctrl && o.status === "active" && !passed.has(o.id) && !onOffer.has(o.id))
    .map((o) => {
      const theirs = rankOf(w, o);
      let cost = pairCost(w, f, o, promo);
      // A belt holder fights the ones in line; the one named for the belt fights the holder. Holders
      // and whoever waits for a title fight are nobody else's opponents.
      if (holder) cost = theirs === null || theirs > 6 ? 999 : theirs + (ps.contender[f.div] === o.id ? -20 : 0);
      else if (o.id === champ) cost = named ? -20 : 999;
      else if (o.id === ps.interim[f.div] || ps.contender[f.div] === o.id || waitingForTitle(w, o)) cost = 999;
      if (called === o.id && cost < 900) cost -= 6;
      return { o, theirs, cost };
    })
    .filter((x) => x.cost < 60)
    .sort((x, y) => x.cost - y.cost)
    .slice(0, n);
  return list.map(({ o, theirs }) => {
    const met = headToHead(w, f.id, o.id);
    const last = met[met.length - 1];
    const story = storyOf(w, f.id, o.id);
    const r = last ? resultFor(last, f.id) : null;
    const why = [
      champ && ps.contender[f.div] === o.id && holder ? "Named to fight you for the belt" : "",
      named && o.id === champ ? "You're named for the belt" : "",
      called === o.id ? "You called this name out" : "",
      last ? `${met.length > 1 ? `${countWord(met.length)} fights already, the last in` : "You fought in"} ${fmtDate(last.day).split(" ").slice(1).join(" ")}: ${r ? RESULT[r] : "no result"}` : "",
      story && !last ? "There's a story between you" : "",
      placeOf(mine, theirs) ?? "",
      o.streak >= 3 ? `Won ${countWord(o.streak).toLowerCase()} in a row` : o.streak <= -2 ? `Lost ${countWord(-o.streak).toLowerCase()} in a row` : "",
    ].filter(Boolean);
    return { o, why, ...stateOf(w, o), title: (holder && theirs !== null) || (named && o.id === champ) };
  });
}

export interface Door {
  ev: MMAEvent;
  made: number;
  size: number;
  /** An ordinary offer can still come for it. */
  open: boolean;
  /** What an offer for it waits for, or why there won't be one. */
  say: string;
}

/** The promotion's next cards, and whether an offer for this fighter could still come for each. */
export function nextDoors(w: World, f: Fighter, n = 5): Door[] {
  const promo = f.promo;
  if (!promo || f.status !== "active") return [];
  const from = cardFrom(w, f, promo);
  // At ONE, the cards of the series this fighter is on.
  return upcomingOf(w, promo).filter((ev) => !ev.series || offeredOn(w, f, ev)).slice(0, n).map((ev) => {
    const days = ev.day - w.day;
    const made = ev.bouts.filter((id) => w.bouts[id]?.status !== "cancelled").length;
    const size = cardSizeOf(ev);
    const due = ev.day - leadOf(ev);
    if (from.day > ev.day) {
      const why = from.why === "injury" ? "The injury and a camp come first" : from.why === "suspension" ? "The suspension and a camp come first" : "Too soon after your last one";
      return { ev, made, size, open: false, say: why };
    }
    if (days < MIN_CAMP_DAYS) return { ev, made, size, open: false, say: "Under four weeks: only a short-notice call" };
    if (ev.status !== "planned") return { ev, made, size, open: false, say: made >= size ? "The card is full: only if somebody falls out" : `${plural(size - made, "place")} left, filled as somebody falls out` };
    return { ev, made, size, open: true, say: due <= w.day ? "Being made now" : `The fights are made around ${fmtDate(due, { year: false })}` };
  });
}
