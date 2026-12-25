// A card that lost its main event, and the player's champion already booked for a later one: the
// promotion asks to bring that title fight forward to headline this card, as the UFC has moved
// title fights between cards to save one. (A champion with nothing booked is offered a new fight
// instead: world/matchmaking.ts, champRescue.) It's a favour: a no changes nothing, and a yes pays
// more and is remembered.

import type { Rng } from "../core/rng";
import { clamp, money, plural } from "../core/util";
import { fmtDate } from "../core/time";
import { DIVISIONS, type DivisionId } from "../data/divisions";
import { PROMOTIONS, The, the } from "../data/promotions";
import type { Bout, Fighter, Message, MMAEvent, World } from "../model/types";
import { addNews, availableFrom, fullName } from "../world/core";
import { orderCard } from "../world/matchmaking";
import { setOdds } from "../world/odds";
import { notify } from "./inbox";
import { adjustRapport } from "./promoter";
import { classLimit, cutCheck } from "./shortnotice";
import { tripMoved } from "./trip";

/** The least time to get ready for a title fight brought forward, and how far ahead the old date has to be. */
const READY_DAYS = 14;
const SOONER = [14, 100] as const;

/** The player's champion whose booked defence could be brought forward to this card. */
function movable(w: World, ev: MMAEvent, gone: Bout, days: number, rest: (f: Fighter) => number): { c: Fighter; o: Fighter; b: Bout; d: DivisionId }[] {
  const out: { c: Fighter; o: Fighter; b: Bout; d: DivisionId }[] = [];
  const ps = w.promos[ev.promo];
  if (days < READY_DAYS) return out;
  for (const d of Object.keys(ps.champs) as DivisionId[]) {
    const c = ps.champs[d] ? w.fighters[ps.champs[d]!] : undefined;
    if (!c?.ctrl || c.promo !== ev.promo || c.div !== d || !c.booked) continue;
    const b = w.bouts[c.booked];
    const from = b ? w.events[b.ev] : undefined;
    if (!b || !from || b.status !== "booked" || b.pending || b.kind !== "title" || b.promo !== ev.promo || b.id === gone.id) continue;
    if (from.real || from.day - ev.day < SOONER[0] || from.day - ev.day > SOONER[1]) continue;
    // A card chosen for its city stays the card.
    if (from.home === c.id || w.career.fc[c.id]?.life?.flags?.homeEv === from.id) continue;
    const o = w.fighters[b.a === c.id ? b.b : b.a];
    if (!o || o.ctrl || [c, o].some((x) => availableFrom(x) > ev.day - 3 || (x.lastFight !== null && ev.day - x.lastFight < rest(x)))) continue;
    const lim = classLimit(ev.promo, b.div);
    if ([c, o].some((x) => ["too much", "hard"].includes(cutCheck(x, lim, days).risk))) continue;
    out.push({ c, o, b, d });
  }
  return out;
}

/** Ask the champion to bring the booked defence forward. True if the question was sent. */
export function askMoveUp(w: World, rng: Rng, ev: MMAEvent, gone: Bout, days: number, why: string, odds: (f: Fighter) => number, rest: (f: Fighter) => number): boolean {
  const picks = movable(w, ev, gone, days, rest).filter((x) => rng.chance(clamp(odds(x.c), 0.02, 0.95)));
  const x = picks[0];
  if (!x) return false;
  const { c, o, b } = x;
  const p = PROMOTIONS[ev.promo];
  const from = w.events[b.ev];
  const manager = w.career.mode === "manager";
  const sooner = Math.round((from.day - ev.day) / 7);
  const pu = b.purses?.[b.a === c.id ? "a" : "b"];
  notify(w, {
    kind: "title",
    fighter: c.id,
    ref: b.id,
    from: `${p.short} matchmaker`,
    subject: `Save ${ev.name}? Your title fight, ${plural(sooner, "week")} sooner`,
    body: `${why}, and ${ev.name} needs a main event. ${o.surname} has said yes already: ${p.name} asks ${manager ? fullName(c) : "you"} to bring the title fight forward from ${from.name} to the top of this card, ${fmtDate(ev.day)} in ${ev.city}. That leaves ${plural(days, "day")} to get ready instead of ${plural(from.day - w.day, "day")}, and the purse goes up a fifth. It's a favour: say no and the fight stays where it is.`,
    facts: [
      { k: "Now", v: `${from.name}, ${fmtDate(from.day)}` },
      { k: "Brought forward", v: `${ev.name}, ${fmtDate(ev.day)} in ${ev.city}` },
      { k: "To get ready", v: plural(days, "day"), tone: days < 28 ? "warn" : undefined },
      { k: "Opponent", v: `${fullName(o)}, ready to go` },
      ...(pu ? [{ k: "Purse", v: `${money(up(pu.show))} + ${money(up(pu.win))} to win, up from ${money(pu.show)}`, tone: "good" as const }] : []),
    ],
    needs: true,
    actions: [
      { id: "moveup:yes", label: "Bring it forward", primary: true, hint: `${plural(days, "day")} to get ready, for a fifth more money and a favour owed.` },
      { id: "moveup:no", label: `Keep ${fmtDate(from.day, { year: false })}`, hint: "Nothing changes: the date and the belt are safe." },
    ],
    data: { kind: "moveup", ev: ev.id },
  });
  return true;
}

const up = (n: number) => Math.round((n * 1.2) / 100) * 100;

/** "moveup:yes" or "moveup:no". */
export function answerMoveUp(w: World, m: Message, action: string): string {
  const c = m.fighter ? w.fighters[m.fighter] : undefined;
  const b = m.ref ? w.bouts[m.ref] : undefined;
  const ev = w.events[String(m.data?.ev ?? "")];
  if (!c || !b || b.status !== "booked") return "That fight is no longer on.";
  const from = w.events[b.ev];
  const o = w.fighters[b.a === c.id ? b.b : b.a];
  const p = PROMOTIONS[b.promo];
  if (action === "moveup:no") return `The title fight stays at ${from.name}, ${fmtDate(from.day)}. ${The(p.id)} finds another way to fill the card, and nobody holds it against ${w.career.mode === "manager" ? c.surname : "you"}.`;
  if (!ev || ev.status !== "booked" || ev.day <= w.day) return "Too late: that card is set.";
  from.bouts = from.bouts.filter((x) => x !== b.id);
  ev.bouts.push(b.id);
  b.ev = ev.id;
  b.day = ev.day;
  tripMoved(w, b);
  for (const id of ev.bouts) if (w.bouts[id]?.headline) w.bouts[id].headline = undefined;
  b.headline = true;
  const pu = b.purses?.[b.a === c.id ? "a" : "b"];
  if (pu) {
    pu.show = up(pu.show);
    pu.win = up(pu.win);
  }
  setOdds(w, b);
  orderCard(w, from);
  orderCard(w, ev);
  const fc = w.career.fc[c.id];
  if (fc) {
    fc.lastCall = w.day;
    fc.favour = { promo: b.promo, day: w.day, opp: o.id, ev: ev.id };
  }
  adjustRapport(w, c, b.promo, 4, `Brought the title fight forward to save ${ev.name}`);
  const weeks = Math.max(1, Math.round((from.day - ev.day) / 7));
  addNews(w, { kind: "booking", promo: b.promo, ev: ev.id, fighters: [c.id, o.id], big: true, text: `${fullName(c)} saves ${ev.name}: the ${DIVISIONS[b.div].name.toLowerCase()} title fight with ${fullName(o)} moves up ${plural(weeks, "week")} to headline the card.` });
  return `Done: ${fullName(c)} vs. ${fullName(o)} headlines ${ev.name} on ${fmtDate(ev.day)}, ${plural(ev.day - w.day, "day")} from now. The purse goes up a fifth, and ${the(p.id)} owes ${w.career.mode === "manager" ? c.surname : "you"} one.`;
}
