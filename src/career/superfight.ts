// Champion against champion: a champion calls for the belt a weight up (or down),
// the promotion makes it when the names are big enough, and a double champion
// keeps one belt and gives the other up, as the UFC's have (Conor McGregor was
// stripped at featherweight; Henry Cejudo, Daniel Cormier and Amanda Nunes held
// two for a while). Only the player's champions make these calls: the world's
// champions defend at home, which keeps the belts moving.

import type { Rng } from "../core/rng";
import { clamp, plural } from "../core/util";
import { DIVISIONS, neighbourDivisions, type DivisionId } from "../data/divisions";
import { PROMOTIONS, the, The } from "../data/promotions";
import type { Bout, Fighter, Message, MMAEvent, World } from "../model/types";
import { addNews, fullName, titleWeights, touch, weightsText } from "../world/core";
import { currentReign } from "../world/belts";
import { readyFor } from "../world/matchmaking";
import { vacateOne } from "../world/titles";
import { notify } from "./inbox";
import { ageAt } from "../core/time";
import { frameRange, shiftWeight, shortText, sizeAt } from "./moves";
import { frameFit, TOO_SHORT, walkRange as bodyWalkRange } from "../data/body";
import { addHeat, addMoment } from "./rivals";
import { lostToRecently } from "../world/rankings";
import { adjustRapport } from "./promoter";

/** The champion one weight up (else down) that a champion could fight for a second belt. */
export function superfightTarget(w: World, f: Fighter): { t: Fighter; div: DivisionId } | null {
  if (!f.promo || f.status !== "active") return null;
  const p = PROMOTIONS[f.promo];
  const ps = w.promos[f.promo];
  if (!p.rankSize || p.tier === "amateur" || ps.champs[f.div] !== f.id) return null;
  const n = neighbourDivisions(f.div);
  for (const d of [n.up, n.down]) {
    if (!d || !p.divisions.includes(d)) continue;
    const id = ps.champs[d];
    const t = id ? w.fighters[id] : null;
    if (!t || t.id === f.id || t.status !== "active" || t.ctrl || t.gym === f.gym) continue;
    // Down a weight only when the cut can be made.
    if (d === n.down && f.walk > DIVISIONS[d].limit * 1.16) continue;
    return { t, div: d };
  }
  return null;
}

/** The belt a weight up with nobody holding it, and the best contender there to fight for it. */
export function vacantTarget(w: World, f: Fighter): { t: Fighter; div: DivisionId } | null {
  if (!f.promo || f.status !== "active") return null;
  const p = PROMOTIONS[f.promo];
  const ps = w.promos[f.promo];
  if (!p.rankSize || ps.champs[f.div] !== f.id) return null;
  const up = neighbourDivisions(f.div).up;
  if (!up || !p.divisions.includes(up) || ps.champs[up] || ps.interim[up]) return null;
  const t = (ps.ranks[up] ?? []).slice(0, 3).map((id) => w.fighters[id]).find((x) => x && x.status === "active" && !x.ctrl && x.div === up && x.gym !== f.gym);
  return t ? { t, div: up } : null;
}

/** A champion with a name can make the call: a defence behind them, or a star already. */
export function canCallSuperfight(w: World, f: Fighter): boolean {
  if (!f.promo || !superfightTarget(w, f)) return false;
  const r = currentReign(w, f.promo, f.div, f.id);
  return (r?.defenses ?? 0) >= 1 || f.pop >= 55;
}

/** How keen the promotion is: stars sell it, so do defences; a waiting division doesn't. */
export function superfightOdds(w: World, f: Fighter, t: Fighter): number {
  const r = f.promo ? currentReign(w, f.promo, f.div, f.id) : undefined;
  const defs = Math.min(3, r?.defenses ?? 0);
  return clamp(0.3 + (f.pop >= 65 ? 0.25 : f.pop >= 50 ? 0.12 : 0) + (t.pop >= 60 ? 0.12 : 0) + defs * 0.08, 0.2, 0.85);
}

/** The call, from the cage or the press conference. */
export function callSuperfight(w: World, f: Fighter): string {
  const sf = superfightTarget(w, f);
  const fc = w.career.fc[f.id];
  if (!sf || !fc || !f.promo) return "";
  const { t, div } = sf;
  const dn = DIVISIONS[div].name.toLowerCase();
  fc.superfight = { target: t.id, div, until: w.day + 240 };
  f.pop = clamp(f.pop + 1.2, 0, 100);
  addHeat(w, f, t, 10, "Called for the champion-versus-champion fight");
  addMoment(w, f, "callout", `"${t.surname}, champion against champion, at ${dn}. Let's make history."`, t.id);
  addNews(w, { kind: "booking", promo: f.promo, fighters: [f.id, t.id], big: PROMOTIONS[f.promo].tier !== "local", text: `${fullName(f)} calls for a champion-versus-champion fight with ${fullName(t)}, the ${PROMOTIONS[f.promo].short} ${dn} champion.` });
  const odds = superfightOdds(w, f, t);
  const mood = odds >= 0.6 ? "The promotion loves the idea" : odds >= 0.4 ? "The promotion will think about it" : "The promotion is lukewarm: another defence or two would help";
  return `${w.career.mode === "manager" ? `${f.surname} calls` : "You call"} out ${fullName(t)}, the ${dn} champion. ${mood}; when the next fight is due, it could be for the ${dn} belt.`;
}

/**
 * When the champion's next fight is due: the champion-versus-champion fight, if it was
 * called, both are free, and the promotion says yes. Used by the matchmaker.
 */
export function superfightOpp(w: World, rng: Rng, f: Fighter, ev: MMAEvent): { t: Fighter; div: DivisionId } | null {
  const fc = w.career.fc[f.id];
  const c = fc?.superfight;
  if (!c) return null;
  const sf = c.vacant ? vacantTarget(w, f) : superfightTarget(w, f);
  if (c.until < w.day || !sf || (!c.vacant && sf.t.id !== c.target) || sf.div !== c.div) {
    // The call went stale, or the other belt changed hands.
    fc.superfight = undefined;
    return null;
  }
  // The promotion's own idea is booked as soon as both are free; a call has to sell itself.
  if (!readyFor(w, sf.t, ev) || (!c.asked && !rng.chance(superfightOdds(w, f, sf.t)))) return null;
  fc.superfight = undefined;
  return sf;
}

/** How thoroughly a champion has run through the division: defences, the top five beaten, and the finishes in title fights won. */
function dominance(w: World, f: Fighter): { defs: number; beaten: number; finishes: number } {
  const ps = w.promos[f.promo!];
  const r = currentReign(w, f.promo!, f.div, f.id);
  const top = (ps.ranks[f.div] ?? []).slice(0, 5).map((id) => w.fighters[id]).filter((x): x is Fighter => !!x && x.id !== f.id);
  const beaten = top.filter((x) => lostToRecently(w, x, f.id, 1460)).length;
  let finishes = 0;
  let seen = 0;
  for (let k = f.bouts.length - 1; k >= 0 && seen < 3; k--) {
    const b = w.bouts[f.bouts[k]];
    if (!b?.res || (b.kind !== "title" && b.kind !== "vacant")) continue;
    seen++;
    const won = b.res.winner === (b.a === f.id ? "a" : "b");
    if (won && (b.res.method === "KO" || b.res.method === "TKO" || b.res.method === "SUB")) finishes++;
  }
  return { defs: r?.defenses ?? 0, beaten, finishes };
}

/** How many fighters have been a promotion's champion at three weights, this one aside. */
function threeWeights(w: World, f: Fighter): number {
  const by = new Map<string, Set<DivisionId>>();
  for (const r of w.promos[f.promo!].reigns) if (!r.interim && r.fighter !== f.id) by.set(r.fighter, (by.get(r.fighter) ?? new Set()).add(r.div));
  return [...by.values()].filter((x) => x.size >= 3).length;
}

/**
 * The promotion's own idea: a champion who has cleared the division (three defences, or two with
 * most of the top five beaten, the finishes or the fame to sell it) is asked to go for the belt a
 * weight up, or down, keeping this one meanwhile. Asked between fights, about once a year at most.
 * A champion who has won belts at two weights already is a double champion: never asked to go back
 * for one of them, and a belt at a third weight is a rarer idea with a question of its own, for a
 * long reign and a frame that fits there.
 */
export function secondBeltMonthly(w: World, rng: Rng): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc || f.status !== "active" || !f.promo || !f.ctrl) continue;
    if (fc.superfight || (fc.sbAsk !== undefined && w.day - fc.sbAsk < 330)) continue;
    if (f.booked && w.bouts[f.booked]?.status === "booked") continue;
    if (beltsHeld(w, f).length !== 1) continue;
    const held = superfightTarget(w, f);
    const sf = held ?? vacantTarget(w, f);
    if (!sf) continue;
    const vacant = !held;
    const dm = dominance(w, f);
    const dominant = dm.defs >= 3 || (dm.defs >= 2 && (dm.beaten >= 3 || dm.finishes >= 2 || f.pop >= 70));
    const won = titleWeights(w, f);
    const third = won.length >= 2;
    if (won.includes(sf.div) || (third && (dm.defs < 4 || (fc.sbAsk !== undefined && w.day - fc.sbAsk < 900)))) continue;
    if (!dominant || !rng.chance(third ? 0.15 : 0.35)) continue;
    // Up a weight, the frame has to carry it: a champion too small for the next division is
    // pitched it only as a star's gamble.
    const upward = DIVISIONS[sf.div].order > DIVISIONS[f.div].order;
    const reach = upward ? Math.min(frameRange(f, ageAt(f.birth, w.day)).hi, bodyWalkRange(sf.div)[1]) : f.walk;
    const size = sizeAt(f, sf.div, reach);
    const small = size.kind === "small" || (upward && frameFit(f, sf.div) < TOO_SHORT);
    if (small && (f.pop < 75 || third)) continue;
    if (w.inbox.some((m) => m.fighter === f.id && m.data?.kind === "secondbelt" && m.needs && !m.done)) continue;
    fc.sbAsk = w.day;
    const p = PROMOTIONS[f.promo];
    const { t, div } = sf;
    const home = DIVISIONS[f.div].name.toLowerCase();
    const dn = DIVISIONS[div].name.toLowerCase();
    const up = DIVISIONS[div].order > DIVISIONS[f.div].order;
    const why = [`${dm.defs} defence${dm.defs === 1 ? "" : "s"}`, dm.beaten ? `${dm.beaten} of the top five beaten` : "", dm.finishes >= 2 ? `${dm.finishes} of the last three title fights finished` : ""].filter(Boolean).join(", ");
    notify(w, {
      kind: "title",
      fighter: f.id,
      from: `${p.short} matchmaker`,
      subject: third ? "A belt at a third weight?" : "Go for the second belt?",
      body: `${why.replace(/^./, (c) => c.toUpperCase())}: ${the(p.id)} thinks you've cleared out ${home}. ${third ? `A champion at ${weightsText(won)} already, you could try for what ${threeWeights(w, f) ? "almost nobody" : "nobody"} has done here: a title at a third weight. ` : ""}${vacant ? `The ${dn} title is vacant, and it wants you in the fight for it, against ${fullName(t)}, the best of the ${dn}s` : `It wants champion against champion: ${fullName(t)}, ${dn} champion, for the ${dn} title`}, ${up ? `up at ${DIVISIONS[div].limit} lb` : `down at ${DIVISIONS[div].limit} lb`}. The ${home} belt stays with you until the fight; win, and there are two belts to choose between. Say yes, and it's the next fight once both are free.`,
      needs: true,
      actions: [
        { id: "sbelt:yes", label: `Go for the ${dn} belt`, primary: true, hint: `The next fight is for the title at ${DIVISIONS[div].limit} lb. Win, and there are two belts to choose between.` },
        { id: "sbelt:no", label: `Stay and defend at ${home}`, hint: "The next contender here is next." },
      ],
      data: { kind: "secondbelt", target: t.id, div, vacant: vacant ? 1 : 0 },
      facts: [
        ...(third ? [{ k: "Champion at", v: weightsText(won), tone: "good" as const }] : []),
        { k: "Defences", v: String(dm.defs), tone: "good" },
        { k: "Top five beaten", v: `${dm.beaten} of 5` },
        { k: vacant ? `For the vacant title` : `${DIVISIONS[div].name} champion`, v: `${fullName(t)}, ${t.rec.w}-${t.rec.l}${t.rec.d ? `-${t.rec.d}` : ""}` },
        { k: "Weight", v: `${DIVISIONS[div].limit} lb (${up ? "up" : "down"} from ${DIVISIONS[f.div].limit})`, tone: up ? undefined : "warn" },
        { k: "Size there", v: up ? `${size.kind === "small" ? `Small: the frame carries about ${reach} lb, giving away around ${size.give} lb.` : `The frame carries about ${reach} lb.`} ${shortText(f, div) || "The height and the reach fit."}` : "A harder cut", tone: small ? "bad" : undefined },
      ],
    });
  }
}

/** A champion fit and sitting out nine months: the promotion wants a defence, and says what a year will cost. */
export function idleChampMonthly(w: World): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc || f.status !== "active" || !f.promo || beltsHeld(w, f).length === 0) continue;
    const p = PROMOTIONS[f.promo];
    if (!p.rankSize || (f.injury && f.injury.until > w.day) || (f.booked && w.bouts[f.booked]?.status === "booked")) continue;
    const idle = f.lastFight === null ? 0 : w.day - f.lastFight;
    if (idle < 270 || idle > 380 || (fc.idleWarn !== undefined && w.day - fc.idleWarn < 150)) continue;
    fc.idleWarn = w.day;
    notify(w, {
      kind: "title",
      fighter: f.id,
      from: `${p.short} matchmaker`,
      subject: "The belt needs defending",
      body: `Nine months without a fight, and fit: ${the(p.id)} wants a defence booked. Past a year out, it makes an interim title and the ${DIVISIONS[f.div].name.toLowerCase()} division moves on without you. Take the next title offer, or pick a busier plan on your profile, under Champion's plan.`,
      facts: [
        { k: "Last fight", v: `${plural(Math.round(idle / 30.4), "month")} ago`, tone: "warn" },
        { k: "Interim title", v: "Made after a year out", tone: "bad" },
      ],
    });
  }
}

/** "sbelt:yes" or "sbelt:no": the champion's answer to the promotion's second-belt idea. */
export function answerSecondBelt(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const fc = f ? w.career.fc[f.id] : undefined;
  if (!f || !fc || !f.promo) return "";
  const t = w.fighters[String(m.data?.target ?? "")];
  const div = m.data?.div as DivisionId | undefined;
  const vacant = !!m.data?.vacant;
  const sf = vacant ? vacantTarget(w, f) : superfightTarget(w, f);
  if (action === "sbelt:no") {
    adjustRapport(w, f, f.promo, -1, "Turned down the second belt");
    return `You stay at ${DIVISIONS[f.div].name.toLowerCase()}. The matchmaker books the next defence as usual.`;
  }
  if (!t || !div || !sf || (!vacant && sf.t.id !== t.id) || sf.div !== div) return `The ${DIVISIONS[div ?? f.div].name.toLowerCase()} belt has changed hands since: the idea is off for now.`;
  fc.superfight = { target: sf.t.id, div, until: w.day + 300, asked: true, vacant: vacant || undefined };
  adjustRapport(w, f, f.promo, 2, "Said yes to the second belt");
  f.pop = clamp(f.pop + 1.5, 0, 100);
  addHeat(w, f, t, 8, "Champion against champion, the promotion's idea");
  addNews(w, { kind: "booking", promo: f.promo, fighters: [f.id, t.id], big: true, text: `${The(f.promo)} wants champion against champion: ${fullName(f)} will challenge ${fullName(t)} for the ${DIVISIONS[div].name.toLowerCase()} title.` });
  return `Yes it is. When the next fight is due and ${t.surname} is free, it's champion against champion for the ${DIVISIONS[div].name.toLowerCase()} belt, with the ${DIVISIONS[f.div].name.toLowerCase()} title kept meanwhile.`;
}

/**
 * The world's double champions: a few months with both belts, then the old one is given up and
 * the champion stays at the weight just won, as the UFC's have.
 */
export function aiDoubleChampsMonthly(w: World): void {
  for (const f of Object.values(w.fighters)) {
    if (f.ctrl || f.status !== "active" || !f.promo) continue;
    const held = beltsHeld(w, f);
    if (held.length < 2) continue;
    const ps = w.promos[f.promo];
    const reigns = held.map((d) => ({ d, r: currentReign(w, f.promo!, d, f.id) })).sort((a, b) => (b.r?.won ?? 0) - (a.r?.won ?? 0));
    const newest = reigns[0];
    if (!newest.r || w.day - newest.r.won < 150) continue;
    for (const { d } of reigns.slice(1)) {
      vacateOne(w, f, f.promo, d, "weight", newest.d);
      addNews(w, { kind: "title", promo: f.promo, fighters: [f.id], big: true, text: `${fullName(f)} gives up the ${PROMOTIONS[f.promo].short} ${DIVISIONS[d].name.toLowerCase()} title to stay at ${DIVISIONS[newest.d].name.toLowerCase()}.` });
    }
    if (f.div !== newest.d) shiftWeight(w, f, newest.d);
    void ps;
  }
}

/** The belts a fighter holds in a promotion, outright. */
function beltsHeld(w: World, f: Fighter): DivisionId[] {
  if (!f.promo) return [];
  const ps = w.promos[f.promo];
  return (Object.keys(ps.champs) as DivisionId[]).filter((d) => ps.champs[d] === f.id);
}

/** After a second belt is won: keep one, give the other up. */
export function offerTwoBelts(w: World, f: Fighter, b: Bout): void {
  const held = beltsHeld(w, f);
  if (held.length < 2 || !f.promo) return;
  if (w.inbox.some((m) => m.fighter === f.id && m.data?.kind === "twobelts" && m.needs && !m.done)) return;
  const home = f.div;
  const other = held.find((d) => d !== home)!;
  const p = PROMOTIONS[f.promo];
  const up = DIVISIONS[other].order > DIVISIONS[home].order;
  const name = (d: DivisionId) => DIVISIONS[d].name.toLowerCase();
  notify(w, {
    kind: "title",
    fighter: f.id,
    ref: b.id,
    from: `${p.short} matchmaker`,
    subject: "Two belts: which one do you keep?",
    body: `You hold the ${p.short} ${name(home)} and ${name(other)} titles. Two divisions can't wait on one champion, so the promotion wants a decision. Keep the ${name(other)} belt and you fight at ${name(other)} (${DIVISIONS[other].limit} lb) from now on, with the ${name(home)} title vacated; keep the ${name(home)} belt and the ${name(other)} title is vacant again.`,
    needs: true,
    actions: [
      { id: `belts:keep:${other}`, label: `Keep the ${name(other)} belt`, primary: up, hint: `Fights at ${DIVISIONS[other].limit} lb from now on. The ${name(home)} title is vacated.` },
      { id: `belts:keep:${home}`, label: `Keep the ${name(home)} belt`, primary: !up, hint: `Stays at ${DIVISIONS[home].limit} lb. The ${name(other)} title is vacated.` },
    ],
    facts: [
      { k: "Holds", v: `${p.short} ${DIVISIONS[home].name} and ${DIVISIONS[other].name}`, tone: "good" },
    ],
    data: { kind: "twobelts" },
  });
}

/** "belts:keep:<division>": the other belt is given up, and the fighter fights where the kept one is. */
export function answerTwoBelts(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const keep = action.split(":")[2] as DivisionId;
  return f && DIVISIONS[keep] ? keepBelt(w, f, keep) : "";
}

/** A champion of two weights settles for one belt: the answer to the promotion's question, or a move to the other belt's weight. */
export function keepBelt(w: World, f: Fighter, keep: DivisionId): string {
  const held = beltsHeld(w, f);
  if (!f.promo || !held.includes(keep)) return "";
  const promo = f.promo;
  const gone = held.filter((d) => d !== keep);
  for (const d of gone) vacateOne(w, f, promo, d, "weight", keep);
  if (keep !== f.div) shiftWeight(w, f, keep);
  const name = (d: DivisionId) => DIVISIONS[d].name.toLowerCase();
  for (const d of gone) addNews(w, { kind: "title", promo, fighters: [f.id], big: true, text: `${fullName(f)} gives up the ${PROMOTIONS[promo].short} ${name(d)} title to stay the ${name(keep)} champion.` });
  touch(w);
  return `${w.career.mode === "manager" ? `${f.surname} keeps` : "You keep"} the ${name(keep)} belt; the ${gone.map(name).join(" and ")} title is vacant. ${w.career.mode === "manager" ? `${f.surname} fights` : "You fight"} at ${name(keep)} (${DIVISIONS[keep].limit} lb).`;
}
