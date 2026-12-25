// The team's advice. A manager reads an offer the way the business does: the
// chances, what a win or a loss does to the ranking, the money against the
// market, the camp, the cut, the body, and the contract. Without a manager the
// head coach talks about the fight but not the money. A better manager reads
// the odds and the promotion's ceiling more accurately; a bold one leans
// towards yes, a careful one towards no.

import { assists } from "./difficulty";
import { Rng, hashString } from "../core/rng";
import { aAn, clamp, lowerStart, money, plural, withA } from "../core/util";
import { ageAt } from "../core/time";
import { countryOf } from "../data/countries";
import { DIVISIONS, neighbourDivisions } from "../data/divisions";
import { makeName } from "../data/names";
import { PROMOTIONS, PROMO_IDS, TIER_RANK, type PromoId, the, The } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Bout, ContractOffer, FightOffer, Fighter, World } from "../model/types";
import { firstName, fullName, isChampion, isInterim, rankOf } from "../world/core";
import { outlookRoom } from "../world/development";
import { betterGyms } from "./gymfit";
import { preview, winProb } from "../world/odds";
import { managerQuality } from "../story/standing";
import { boutLimit, cutCheck, noticeHurt, onNight, sizeGap } from "./shortnotice";
import { INJURY } from "../data/injuries";

const INJURY_FOR = (id?: string) => (id ? INJURY[id] : undefined);
import { valueOf } from "./offers";
import { perFight } from "./standing";
import { headCoachOf } from "./staff";
import { readerWords, wordsFor } from "./clientwords";


export type Verdict = "take" | "pass" | "think" | "sign" | "counter" | "wait";

export interface Reason {
  /** true helps the case, false hurts it, null is just information. */
  good: boolean | null;
  text: string;
  weight: number;
}

export interface Advice {
  who: string;
  role: "manager" | "coach" | "analyst";
  verdict: Verdict;
  label: string;
  headline: string;
  reasons: Reason[];
  counter?: { show: number; win: number; fights: number };
  /** The adviser's read of the chance of winning, when it's a fight. */
  chance?: number;
}

export interface Adviser {
  name: string;
  role: Advice["role"];
  quality: number;
  style: "bold" | "careful" | "steady";
}

const LABEL: Record<Verdict, string> = { take: "Take it", pass: "Pass", think: "Your call", sign: "Sign it", counter: "Counter", wait: "Wait" };

/** Who's giving the advice: the manager, or without one the head coach (or, running an agency, the analyst). */
export function adviserOf(w: World, f: Fighter): Adviser {
  if (w.career.mode === "manager") {
    const a = w.career.agency;
    return { name: "Your analyst", role: "analyst", quality: clamp(45 + (a?.staff ?? 0) * 10 + (a?.rep ?? 20) / 4, 30, 90), style: "steady" };
  }
  const m = w.career.fc[f.id]?.manager;
  if (m) return { name: m.person ?? m.name, role: "manager", quality: managerQuality(w, f), style: m.style ?? "steady" };
  // The head coach who runs the camp: your own, or the gym's.
  const h = headCoachOf(w, f);
  return { name: h.name, role: "coach", quality: clamp(h.own ? 40 + 3 * h.tactics : h.q, 20, 90), style: "steady" };
}

/** A stable error for one adviser on one question: the same every time it's asked. */
function err(key: string, quality: number): number {
  const u = (hashString(key) % 10007) / 10007;
  return (u - 0.5) * 2 * (1 - quality / 100);
}

/** Pick a manager's name and temperament when one is hired. */
export function managerPerson(rng: Rng, f: Fighter): { person: string; style: Adviser["style"] } {
  const n = makeName(rng, countryOf(f.country).culture, rng.chance(0.3) ? "F" : "M");
  return { person: `${n.first} ${n.last}`, style: rng.pick(["bold", "careful", "steady"] as const) };
}

function rankText(r: number | null): string {
  return r === 0 ? "the champion" : r ? `#${r}` : "unranked";
}

/** `names`: what a reason may start with that keeps its capital inside a sentence. */
function finish(verdict: Verdict, reasons: Reason[], adv: Adviser, extra: Partial<Advice> = {}, names: string[] = []): Advice {
  reasons.sort((a, b) => b.weight - a.weight);
  // "Don't sign yet" is followed by what they'd still pay, not by what's good about the offer.
  const top = reasons.find((r) => (verdict === "pass" || verdict === "wait" || verdict === "counter" ? r.good === false : r.good === true)) ?? reasons[0];
  const lead = verdict === "take" ? "Take it." : verdict === "pass" ? "I'd pass." : verdict === "sign" ? "Sign it." : verdict === "counter" ? "Don't sign yet." : verdict === "wait" ? "Wait." : "Your call.";
  let headline = top ? `${lead} ${top.text}` : lead;
  if (verdict === "think") {
    // A split decision: the best case for it, and the main thing against it.
    const pro = reasons.find((r) => r.good === true);
    const con = reasons.find((r) => r.good === false);
    headline = [lead, pro?.text, con ? `Against it: ${lowerStart(con.text, ...names)}` : ""].filter(Boolean).join(" ");
  }
  return {
    who: adv.role === "manager" ? `${adv.name}, your manager` : adv.role === "coach" ? (adv.name === "Your head coach" ? adv.name : `${adv.name}, head coach`) : adv.name,
    role: adv.role,
    verdict,
    label: LABEL[verdict],
    headline,
    reasons: reasons.slice(0, adv.role === "coach" ? 4 : 6),
    ...extra,
  };
}

/** The pending bout behind a fight offer. */
export function boutOfOffer(w: World, o: FightOffer): Bout | undefined {
  return Object.values(w.bouts).find((x) => x.pending === o.id);
}

/** Should we take this fight? */
export function adviseFight(w: World, f: Fighter, o: FightOffer): Advice {
  const adv = adviserOf(w, f);
  const opp = w.fighters[o.opp];
  const b = boutOfOffer(w, o);
  const days = Math.max(0, o.day - w.day);
  const limit = boutLimit(b ?? o);
  const reasons: Reason[] = [];
  const say = wordsFor(w, f);
  const add = (good: boolean | null, weight: number, text: string) => reasons.push({ good, text: say(text), weight: Math.abs(weight) });
  let score = 0;

  // The chances, as this adviser reads them.
  let pw = winProb(w, onNight(f, { div: o.div, limit: o.limit, promo: o.promo, shortNotice: o.shortNotice && !o.stay, sub: f.id }), opp, o.day);
  if (o.shortNotice && !o.stay) pw -= 0.02 + 0.06 * noticeHurt(days);
  if (o.shortNotice && o.stay) pw += 0.01 + 0.03 * noticeHurt(days);
  pw += 0.08 * (sizeGap(f, opp, o.div, limit) ?? 0);
  const est = clamp(pw + err(`${o.id}:p:${adv.name}`, adv.quality) * 0.12, 0.05, 0.95);
  const pct = Math.round(est * 100);
  score += (est - 0.5) * 6;
  // Hard and Very hard: the adviser gives a feeling, not a number.
  const num = assists(w).odds;
  if (est >= 0.6) add(true, (est - 0.5) * 6, num ? `You should win this: I make it about ${pct}%.` : "You should win this.");
  else if (est >= 0.45) add(null, 0.5, num ? `It's an even fight: about ${pct}% for you.` : "It looks an even fight.");
  else if (est >= 0.32) add(false, (0.5 - est) * 6, num ? `${opp.surname} is the favourite: you're about ${aAn(pct)} ${pct}% shot.` : `${opp.surname} looks the favourite.`);
  else add(false, (0.5 - est) * 6, num ? `A long shot: maybe ${pct}%. ${opp.surname} is a level above right now.` : `A long shot: ${opp.surname} is a level above right now.`);

  // What it does for the career.
  const title = o.kind === "title" || o.kind === "vacant" || o.kind === "interim";
  const rf = f.promo === o.promo ? rankOf(w, f) : null;
  const ro = rankOf(w, opp);
  if (title) {
    score += 3;
    add(true, 3, o.kind === "interim" ? "An interim belt is a belt: it puts you next in line." : "It's a title fight. They don't always come twice.");
  } else if (o.kind === "eliminator") {
    score += 1.4;
    add(true, 1.4, "Win this and you're next for the title.");
  } else if (ro !== null && ro > 0 && (rf === null || ro < rf)) {
    const w2 = ro <= 5 ? 1.8 : ro <= 10 ? 1.3 : 0.9;
    score += w2;
    add(true, w2, `${opp.surname} is ${rankText(ro)}: beat ${opp.sex === "F" ? "her" : "him"} and you take the spot${rf === null ? " and you're ranked" : ""}.`);
  } else if (rf !== null && rf <= 10 && (ro === null || ro > rf + 5)) {
    score -= 1;
    add(false, 1, `You're ${rankText(rf)} and ${opp.surname} is ${rankText(ro)}: little to gain, a lot to lose.`);
  }
  if (o.debut) {
    score += 2.5;
    const back = o.debut === "ufc" && f.tags?.includes("ufc-alum");
    add(true, 2.5, `It's a way ${back ? "back " : ""}into ${the(o.debut)}: one fight now, and the contract talk after it.${back ? "" : " A debut on short notice is how plenty of careers started."}`);
    // A promotion without the fighter's own weight: signing is a move, too.
    if (!PROMOTIONS[o.debut].divisions.includes(f.div)) {
      score -= 0.8;
      add(false, 0.8, `${The(o.debut)} has no ${DIVISIONS[f.div].name.toLowerCase()} division: sign, and you fight at ${DIVISIONS[o.div].name.toLowerCase()} from then on.`);
    }
  }

  // The money (the coach leaves that to others).
  if (adv.role !== "coach" && o.show > 0) {
    const value = valueOf(w, f, o.promo);
    const ratio = o.show / Math.max(1, value);
    if (ratio >= 1.15) {
      score += Math.min(1.2, (ratio - 1) * 2);
      add(true, Math.min(1.2, (ratio - 1) * 2), `${money(o.show)} to show is more than they'd normally pay you (${money(value)}).`);
    } else if (ratio < 0.85) {
      score -= Math.min(1.2, (1 - ratio) * 2);
      add(false, Math.min(1.2, (1 - ratio) * 2), `The money's light: ${money(o.show)} when you're worth about ${money(value)}.`);
    }
    if (f.contract && f.contract.promo === o.promo && f.contract.left === 1 && est >= 0.5) {
      score += 0.4;
      add(true, 0.4, "It's the last fight on your deal: a win here and we negotiate from strength.");
    }
  }

  // The camp and the scale.
  if (!o.stay && days < 28) {
    const pen = (1 - days / 28) * 1.2;
    score -= pen;
    add(false, pen, days <= 3 ? `${days <= 1 ? "Tomorrow" : `${plural(days, "day")}`}: no camp at all.` : `${plural(days, "day")} to get ready: no real camp.`);
  }
  const cut = cutCheck(f, limit, Math.max(1, days));
  if (f.div !== o.div) {
    const up = neighbourDivisions(f.div).up === o.div;
    const z = sizeGap(f, opp, o.div, limit) ?? 0;
    add(up ? null : false, up ? 0.6 : 1, up ? `Up at ${limit} lb there's no real cut, but ${opp.surname} is the bigger one${z < -0.5 ? " by a lot" : ""}.` : `Down at ${limit} lb is a big ask for your body.`);
    if (up) score += z * 0.6;
  }
  if (cut.risk === "hard") {
    score -= 1;
    add(false, 1, `From ${f.walk} lb to ${limit} in ${plural(days, "day")} is a hard cut.`);
  } else if (cut.risk === "too much") {
    score -= 3;
    add(false, 3, `${f.walk} lb to ${limit} in ${plural(days, "day")} can't be done safely. You'd miss weight.`);
  } else if (o.shortNotice && (cut.risk === "none" || cut.risk === "easy")) {
    add(true, 0.4, `The weight's no problem from ${f.walk} lb.`);
  }

  // The body.
  if (f.injury && f.injury.until > o.day) {
    score -= 2;
    add(false, 2, `The ${lowerStart(f.injury.name)} won't be healed by then.`);
  } else if (f.injury && f.injury.until > w.day) {
    add(null, 0.3, `The ${lowerStart(f.injury.name)} should be healed in time.`);
  }
  if (f.dmg > 120 && ageAt(f.birth, w.day) > 32) {
    score -= 0.5;
    add(false, 0.5, "You've taken a lot of damage over the years. Pick the fights that matter.");
  }
  if (f.fatigue > 65) {
    score -= 0.4;
    add(false, 0.4, "You're worn down from training: ease off if you take it.");
  }

  // Activity.
  const idle = f.lastFight === null ? 0 : w.day - f.lastFight;
  if (idle > 300) {
    score += 0.6;
    add(true, 0.6, `You haven't fought in ${plural(Math.round(idle / 30), "month")}. You need to stay active.`);
  }
  if (o.shortNotice && !o.stay) {
    score += 0.4;
    add(true, 0.4, "Saying yes on short notice keeps the matchmaker on your side, and a loss is forgiven.");
  }

  // The style.
  if (b && b.a && b.b) {
    const pv = preview(w, b);
    const theirs = pv.keys[b.a === opp.id ? 0 : 1][0];
    // "Take it down: takedowns 17 against…" is said to them; to you it's the way they win.
    if (theirs) add(null, 0.2, `The way ${opp.surname} wins it: ${lowerStart(theirs, opp.surname).replace(": ", ", ")}`);
  }

  // Temperament.
  score += adv.style === "bold" ? 0.3 : adv.style === "careful" ? -0.3 : 0;
  const verdict: Verdict = score >= 0.5 ? "take" : score <= -0.5 ? "pass" : "think";
  return finish(verdict, reasons, adv, { chance: est }, [opp.surname, f.surname, firstName(f)]);
}

/** The manager's read of how far the promotion will go: the better the manager, the closer. */
export function ceilingRead(w: World, f: Fighter, o: ContractOffer): number {
  const adv = adviserOf(w, f);
  return Math.round((o.limit * (1 + err(`${o.id}:c:${adv.name}`, adv.quality) * 0.15)) / 100) * 100;
}

/** Should we sign this contract, and if not, what do we ask for? */
export function adviseContract(w: World, f: Fighter, o: ContractOffer): Advice {
  const adv = adviserOf(w, f);
  const p = PROMOTIONS[o.promo];
  const reasons: Reason[] = [];
  const say = wordsFor(w, f);
  const add = (good: boolean | null, weight: number, text: string) => reasons.push({ good, text: say(text), weight: Math.abs(weight) });
  const value = valueOf(w, f, o.promo);
  const curTier = f.promo ? TIER_RANK[PROMOTIONS[f.promo].tier] : 0;
  const newTier = TIER_RANK[p.tier];
  if (adv.role === "coach") {
    // A coach doesn't do numbers.
    if (newTier > curTier) add(true, 2, `${The(o.promo)} is a step up. That's what we've been training for.`);
    else if (newTier < curTier) add(false, 1, `${The(o.promo)} is a step down from where you are.`);
    add(null, 1, "I'm a coach, not an agent: a manager would know what they'd really pay.");
    return finish(newTier >= curTier ? "sign" : "think", reasons, adv);
  }
  const ceiling = ceilingRead(w, f, o);
  const target = Math.max(o.show, Math.round((ceiling * 0.97) / 100) * 100);
  const opening = o.show;
  if (newTier > curTier) add(true, 2, o.promo === "ufc" ? "It's the UFC: the stage that makes careers." : `${The(o.promo)} is a step up.`);
  if (o.renewal) add(null, 0.5, `${The(o.promo)} wants to keep you.`);
  const rank = f.promo === o.promo ? rankOf(w, f) : null;
  const leverage = (rank !== null && rank <= 10 ? 1 : 0) + (f.streak >= 3 ? 1 : 0) + (f.pop >= 50 ? 1 : 0) + (isChampion(w, f) ? 2 : 0);
  if (leverage >= 2) add(true, 1, `You have leverage: ${[rank === 0 ? (isInterim(w, f) ? "the interim belt" : "the belt") : rank !== null && rank <= 10 ? `ranked ${rankText(rank)}` : "", f.streak >= 3 ? `${f.streak} wins in a row` : "", f.pop >= 50 ? "a following" : ""].filter(Boolean).join(", ")}.`);
  if (opening >= value * 1.05) add(true, 1, `${money(opening)} a fight is above your market value (${money(value)}).`);
  else if (opening < value * 0.9) add(false, 1, `${money(opening)} a fight is under your market value (${money(value)}).`);
  if (o.signBonus) add(true, 0.6, `There's ${withA(money(o.signBonus))} signing bonus.`);
  const rising = ageAt(f.birth, w.day) < 28 && outlookRoom(f, w.day) > 4;
  if (rising && o.fights > 3) add(null, 0.5, `You're still improving: a shorter deal (${plural(o.fights - 1, "fight")}) lets us renegotiate sooner.`);
  if (o.approach && f.promo && f.promo !== o.promo && f.contract && f.contract.left > 0) add(null, 0.8, `Sign it and the move is done: it starts after your last ${PROMOTIONS[f.promo].short} fight.`);
  if (o.matches) add(true, 0.8, `They matched ${the(o.matches)}: the money is the same, so it's about the stage.`);
  if (o.last && o.last.how === "rejected") add(null, 0.6, `They came back after you said no; push too hard and they may walk this time.`);
  // The other offers on the table, a fight all in.
  const rivals = w.career.contractOffers.filter((x) => x.fighter === f.id && x.status === "open" && x.id !== o.id);
  for (const x of rivals) {
    const mine = perFight(o.show, o.win);
    const theirs = perFight(x.show, x.win);
    add(theirs > mine * 1.05 ? false : theirs < mine * 0.95 ? true : null, 1, `${The(x.promo)} is offering too: about ${money(theirs)} a fight all in, against ${money(mine)} here.`);
  }
  // A better offer elsewhere?
  const other = (["ufc", "pfl"] as PromoId[]).filter((x) => x !== o.promo).map((x) => ({ x, v: valueOf(w, f, x) })).sort((a, b) => b.v - a.v)[0];
  const freeAgency = o.renewal && f.contract && f.contract.left <= 0;
  let verdict: Verdict;
  let counter: Advice["counter"];
  const yes = o.table?.agreed;
  if (freeAgency && !rivals.length && other && other.v > Math.max(opening, ceiling) * 1.35 && !isChampion(w, f) && TIER_RANK[PROMOTIONS[other.x].tier] >= newTier) {
    verdict = "wait";
    add(false, 1.5, `${The(other.x)} would pay about ${money(other.v)}. Test free agency.`);
  } else if (opening >= target || (yes && (o.patience <= 1 || opening >= target * 0.93))) {
    verdict = "sign";
    add(true, yes ? 2.2 : 1.2, yes ? "They said yes to your number, and asking again costs their patience." : `I don't think they'll go much higher than ${money(Math.max(opening, ceiling))}.`);
  } else {
    verdict = "counter";
    counter = { show: target, win: o.win ? target : 0, fights: rising && o.fights > 3 ? o.fights - 1 : o.fights };
    add(false, yes ? 1.6 : 1.2, `${yes ? "They said yes too quickly: they'd" : "They'd"} go to about ${money(ceiling)}. Ask for ${money(target)}${o.win ? ` and ${money(target)}` : ""}.`);
  }
  return finish(verdict, reasons, adv, { counter }, [...PROMO_IDS.map((x) => PROMOTIONS[x].short), f.surname, firstName(f)]);
}

/** What the team thinks about an injury decision (hurt in camp, or the belt). */
export function adviseInjury(w: World, f: Fighter, actions: string[], ref?: string): Advice | null {
  const adv = adviserOf(w, f);
  const inj = f.injury;
  if (!inj) return null;
  const reasons: Reason[] = [];
  const say = wordsFor(w, f);
  const add = (good: boolean | null, weight: number, text: string) => reasons.push({ good, text: say(text), weight: Math.abs(weight) });
  const left = inj.until - w.day;
  if (actions.includes("hold")) {
    const months = Math.round(left / 30.4);
    if (months <= 12) {
      add(true, 2, `${plural(months, "month")} is a long time, but champions have held belts through longer. Keep it and unify when you're back.`);
      add(null, 1, "The interim champion will be waiting: your first fight back is for both belts.");
      const a = finish("take", reasons, adv);
      return { ...a, label: "Keep it", headline: `Keep it. ${reasons[0].text}` };
    }
    add(false, 2, `${plural(months, "month")} out: the division can't wait that long. Vacate, and you're first in line when you're fit.`);
    const a = finish("pass", reasons, adv);
    return { ...a, label: "Vacate", headline: `Vacate it. ${reasons[0].text}` };
  }
  const b = ref ? w.bouts[ref] : undefined;
  if (!b) return null;
  const late = inj.until - b.day;
  const title = b.kind === "title" || b.kind === "interim" || b.kind === "vacant";
  const d = INJURY_FOR(inj.id);
  const hurt = late > 0 && d ? Math.round(Math.min(1, (d.fightable ?? 0.3) * 3) * 22) : 0;
  let pick: string;
  if (actions.includes("camp-on")) {
    // Fit again before the fight: is what's left of the camp enough?
    const clear = -late;
    const left = clear < 7 ? "a few days" : plural(Math.round(clear / 7), "week");
    if (actions.includes("camp-later") && (inj.id === "concussion" || clear < 21)) {
      add(true, 2, inj.id === "concussion" ? "A concussion isn't one to rush. Ask for a later date: if they say no, the fight is still yours." : `You'd have ${left} of full training. Ask for a later date: a no costs nothing.`);
      add(false, 1, `Carry on and it's ${left} of full training before the fight.`);
      pick = "camp-later";
    } else {
      add(true, 2, clear < 21 ? `It's ${left} of full training, and the date won't move. You'll be fit: fight the fight that's there.` : `You'll be fit with ${left} to spare. The camp loses some work, nothing more.`);
      pick = "camp-on";
    }
  } else if (actions.includes("fight-hurt") && late <= 0) {
    add(true, 2, "It'll be healed by fight night. The camp loses some work, but fight.");
    pick = "fight-hurt";
  } else if (actions.includes("fight-hurt") && late <= 10 && hurt <= 15 && !title) {
    add(true, 1.5, `It's nearly healed: you'd be about ${hurt}% down where it hurts. Fighters go in with worse.`);
    add(false, 0.8, "There's a chance it gets worse in the fight.");
    pick = "fight-hurt";
  } else if (actions.includes("postpone")) {
    add(true, 2, title ? "A title fight is worth waiting for: ask them to move it." : "Ask to move it: if they say no, you're out anyway, with no harm done.");
    if (actions.includes("fight-hurt")) add(false, 1.2, `Fighting on it, you'd be about ${hurt}% down where it hurts, and it could get worse.`);
    pick = "postpone";
  } else {
    add(true, 2, "Pull out and heal properly. There'll be other fights.");
    pick = "pull-out";
  }
  const verdict: Verdict = pick === "pull-out" ? "pass" : "take";
  const label = pick === "fight-hurt" ? "Fight" : pick === "postpone" || pick === "camp-later" ? "Ask to postpone" : pick === "camp-on" ? "Carry on" : "Pull out";
  const a = finish(verdict, reasons, adv);
  return { ...a, label, headline: `${label}. ${reasons.find((r) => r.good === true)?.text ?? reasons[0].text}` };
}

export interface Answer {
  q: string;
  a: string;
}

export const QUESTIONS: { id: string; q: string }[] = [
  { id: "worth", q: "What am I worth?" },
  { id: "ready", q: "Am I ready for the next level?" },
  { id: "weight", q: "Should I change weight class?" },
  { id: "short", q: "Should I take short-notice fights?" },
  { id: "plan", q: "What's the plan from here?" },
];

/** A question as it's asked: by the fighter, or by the agency about its client. */
export function questionOf(w: World, f: Fighter, id: string): string {
  const q = QUESTIONS.find((x) => x.id === id)?.q ?? id;
  if (w.career.mode !== "manager") return q;
  const name = firstName(f);
  return q.replace("What am I", `What is ${name}`).replace("Am I", `Is ${name}`).replace("Should I", `Should ${name}`);
}

/** A conversation with the team about the career. */
export function ask(w: World, f: Fighter, id: string): Answer {
  const adv = adviserOf(w, f);
  const q = questionOf(w, f, id);
  const o = ovrOf(f.attrs);
  const rank = rankOf(w, f);
  const age = ageAt(f.birth, w.day);
  const tier = f.promo ? PROMOTIONS[f.promo].tier : null;
  const coach = adv.role === "coach";
  let a = "";
  if (id === "worth") {
    if (coach) a = "That's a question for a manager. I can tell you you're worth more every week you train like this.";
    else {
      const ufc = valueOf(w, f, "ufc");
      const pfl = valueOf(w, f, "pfl");
      const here = f.promo && f.promo !== "ufc" && f.promo !== "pfl" && f.promo !== "one" ? valueOf(w, f, f.promo) : 0;
      a = `Per fight, to show: the UFC would value you at about ${money(ufc)}, ${the("pfl")} at ${money(pfl)}${here ? `, ${PROMOTIONS[f.promo!].short} at ${money(here)}` : ""}. ${f.streak >= 3 ? `The ${f.streak}-fight run is pushing that up.` : f.streak <= -2 ? "The losses are costing us at the table; a win fixes that." : "Win and finish, and it goes up."}`;
    }
  } else if (id === "ready") {
    const next = tier === "amateur" ? { n: "turning pro", lvl: 50 } : tier === "local" ? { n: "a regional promotion", lvl: 60 } : tier === "regional" ? { n: "the UFC", lvl: 68 } : tier === "league" ? { n: "the UFC", lvl: 76 } : { n: rank === 0 ? "defending the belt" : "the title", lvl: 85 };
    const gap = next.lvl - o;
    a = gap <= 0
      ? `Yes. You're at the level for ${next.n}. ${tier === "regional" ? "A title here, or a run of three or four, and they'll call." : tier === "major" ? (rank !== null && rank <= 5 ? "Ask for the title shot after the next win." : "Beat ranked men and the shot comes.") : "Keep winning and the offers come."}`
      : gap <= 4
      ? `Close. You're a few months of good training from ${next.n}. Win the fights in front of you.`
      : `Not yet. ${next.n === "the UFC" ? "The UFC" : "The next level"} would be a step too far right now; another year or so of work.`;
  } else if (id === "weight") {
    const lim = DIVISIONS[f.div].limit;
    const cut = (f.walk - lim) / f.walk;
    const nb = neighbourDivisions(f.div);
    a = cut > 0.12
      ? `You walk at ${f.walk} lb for a ${lim} lb limit: ${aAn((cut * 100).toFixed(0))} ${(cut * 100).toFixed(0)}% cut. It's draining you on fight night.${nb.up ? ` Moving up to ${DIVISIONS[nb.up].name.toLowerCase()} is worth thinking about.` : ""}`
      : cut < 0.06 && nb.down
      ? `${cut <= 0 ? `You walk at ${f.walk} lb, inside the ${lim} lb limit: nothing to cut.` : `You're barely cutting (${(cut * 100).toFixed(0)}%).`} If you can slim down your walking weight, ${DIVISIONS[nb.down].name.toLowerCase()} would make you the bigger one.`
      : cut <= 0
      ? `Nothing to cut: ${f.walk} lb is inside the ${lim} lb limit. Stay where you are.`
      : `The cut's fine: ${f.walk} lb to ${lim} is ${(cut * 100).toFixed(0)}%. Stay where you are.`;
  } else if (id === "short") {
    const on = w.career.fc[f.id]?.shortNotice;
    a = rank !== null && rank <= 5
      ? `You're ${rankText(rank)}: short notice is a gamble with a lot to lose. Only for a title shot.${on ? "" : " For now you're not taking calls."}`
      : `Yes${rank === null ? ", while you're making your name" : ""}. Most replacements lose, but they get paid, get seen, and a short-notice loss is forgiven. The weight's the thing: from ${f.walk} lb, keep your walking weight sensible.${on ? " You're down as available." : " You're not taking calls right now; say the word and I'll tell the matchmakers."}`;
  } else {
    const room = outlookRoom(f, w.day);
    const g = w.gyms[f.gym];
    const steps: string[] = [];
    if (isInterim(w, f)) steps.push("You hold the interim belt, so every fight is for it now: a defence while the champion is out, the unification when the champion is back. Win that and the belt is yours outright.");
    else if (tier === "amateur" || tier === "local") steps.push("Build the record: a few more wins and the regional shows will call.");
    else if (tier === "regional") steps.push(isChampion(w, f) ? `Defend the belt once, and the UFC or ${the("pfl")} will want you.` : "Get the regional title, or a run of wins, for the call-up.");
    else if (tier === "league") steps.push("Win the league fights in front of you; when the deal is done, the UFC can talk.");
    else if (rank === null) steps.push("Get a ranked name on the record and you're in the top fifteen.");
    else if (rank > 5) steps.push(`From ${rankText(rank)}, beat someone above you and call out the next one.`);
    else if (rank > 0) steps.push("One more big win and ask for the title shot.");
    else steps.push("Defend the belt and build the legacy.");
    if (room > 6) steps.push("You're still improving fast: train hard and don't rush into the wrong fights.");
    else if (age > 32) steps.push("The clock's running: take the fights that matter.");
    // A better room, named: the move that would do the most (career/gymfit.ts).
    // Not for a fighter who moved in the last eighteen months: give the new room time.
    const settled = w.career.fc[f.id]?.gymSince === undefined || w.day - (w.career.fc[f.id]?.gymSince ?? 0) >= 540;
    const move = g && settled && (room > 1.5 || age < 30) ? betterGyms(w, f, 1)[0] : undefined;
    if (move) steps.push(`${move.opt.g.name} would do more for you than ${g!.name}: training ${move.growth >= 0 ? "+" : ""}${Math.round(move.growth * 100)}%, a ceiling ${move.ceiling >= 0 ? "+" : ""}${move.ceiling} higher. Look at it in Training, under The gym.`);
    a = steps.join(" ");
  }
  return { q, a: readerWords(w, f, a) };
}

export { fullName };
