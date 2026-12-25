// An argument in public, a line at a time. It opens with a call-out (career/social.ts): the words are
// there to be read before they're said. What comes back can be answered: push it, make a joke of it, ask
// for the contract, or put the phone away. Every round brings heat; every round after the first brings
// the day closer when the fans have had enough of it.

import { hashString, type Rng } from "../core/rng";
import { chanceOf, clamp } from "../core/util";
import { PROMOTIONS } from "../data/promotions";
import type { Fighter, World } from "../model/types";
import type { SceneLine } from "../story/types";
import { addNews, fullName, rankOf } from "../world/core";
import { assists } from "./difficulty";
import { addHeat, addMoment, addPop, fcOf, followers, heatOf, stageMul } from "./rivals";
import { calloutCheck, calloutChoices, callOut, callWords, fireOdds, yesOdds, type CalloutCheck, type CallTone } from "./social";

export interface Feud {
  /** Who it's with. */
  with: string;
  day: number;
  log: SceneLine[];
  /** What the exchange itself has done: a press conference on the same day has its own books. */
  got: { heat: number; fans: number };
  /** How many times they've come back. */
  round: number;
  /** Something can still be said. */
  open?: boolean;
}

export interface FeudMove {
  key: string;
  text: string;
  hint: string;
}

/** Days before an argument nobody answers is over by itself. */
const LASTS = 3;
const MOST = 4;

const pickBy = <T,>(key: string, list: T[]): T => list[hashString(key) % list.length];
const him = (t: Fighter) => (t.sex === "F" ? "her" : "him");
const pct = (p: number) => `${Math.round(p * 100)}%`;

export interface CallName {
  t: Fighter;
  ck: CalloutCheck;
  heat: number;
  /** The champion 0, then the ranking; null outside it. */
  rank: number | null;
  /** A yes, once you've asked. */
  yes: number;
}

/** Who's worth calling out, the best first: a fight that can be made, that the fans would take seriously, with somebody likely to say yes. */
export function callNames(w: World, f: Fighter): CallName[] {
  return calloutChoices(w, f)
    .map((t) => ({ t, ck: calloutCheck(w, f, t, true), heat: heatOf(w, f.id, t.id), rank: t.promo === f.promo && t.div === f.div ? rankOf(w, t) : null, yes: yesOdds(w, f, t) * (1 - fireOdds(t, "callout")) }))
    .filter((x) => x.ck.ok)
    .sort((a, b) => worth(b) - worth(a));
}

const worth = (x: CallName): number => (x.ck.credible ? 60 : 0) + (x.ck.bookable ? 30 : 0) + x.heat * 0.5 + x.yes * 30 - (x.rank ?? 18) * 1.4;

/** How somebody takes being called out, in a sentence. */
export function howTheyAre(w: World, f: Fighter, t: Fighter): string {
  const fire = fireOdds(t, "callout");
  const yes = yesOdds(w, f, t);
  const show = assists(w).odds;
  if (show) return fire > 0.4 ? `Hits back more often than not. ${chanceOf(fire)} of it here.` : yes > 0.5 ? `Takes most fights that are asked for. ${chanceOf(yes * (1 - fire))} of a yes.` : `Not one to answer in public. ${chanceOf(yes * (1 - fire))} of a yes.`;
  return fire > 0.4 ? "Hits back more often than not." : yes > 0.5 ? "Takes most fights that are asked for." : "Not one to answer in public.";
}

/** The argument there is, still open or the last one of the last ten days. */
export function feudOf(w: World, f: Fighter): Feud | null {
  const x = fcOf(w, f)?.feud;
  return x && w.fighters[x.with] && w.day - x.day <= 10 ? x : null;
}

export const feudOpen = (w: World, x: Feud | null): boolean => !!x?.open && w.day - x.day <= LASTS;

/** The three ways to start one, each with the words as they'd be said today. */
export function openers(w: World, f: Fighter, t: Fighter): FeudMove[] {
  const ck = calloutCheck(w, f, t);
  const show = assists(w).odds;
  const odds = (tone: CallTone) => {
    if (!ck.credible) return "The fans would laugh";
    const fire = fireOdds(t, tone);
    const yes = yesOdds(w, f, t) * (1 - fire);
    return show ? `${pct(fire)} that ${t.surname} hits back, ${pct(yes)} for a yes` : fire > 0.45 ? `${t.surname} will hit back` : yes > 0.4 ? `${t.surname} might say yes` : `${t.surname} may not answer at all`;
  };
  const does: Record<CallTone, string> = { respect: "A little heat, and the fans respect it", callout: "Heat and hype, and the matchmaker hears it", trash: "The most heat; the fans can turn on you" };
  return (["respect", "callout", "trash"] as CallTone[]).map((k) => ({ key: k, text: callWords(w, f, t, k), hint: `${does[k]}. ${odds(k)}` }));
}

/** Counts what a line said does: the heat between the two, and who follows. */
function counted(w: World, f: Fighter, t: Fighter, x: Feud | null, say: () => Feud | null): Feud | null {
  const heat = heatOf(w, f.id, t.id);
  const fans = followers(f.pop);
  const out = say() ?? x;
  if (out) {
    out.got.heat += heatOf(w, f.id, t.id) - heat;
    out.got.fans += followers(f.pop) - fans;
  }
  return out;
}

/** Say it. The answer comes the same evening, or it doesn't. */
export function startFeud(w: World, rng: Rng, f: Fighter, t: Fighter, tone: CallTone): Feud | null {
  return counted(w, f, t, null, () => sayFirst(w, rng, f, t, tone));
}

function sayFirst(w: World, rng: Rng, f: Fighter, t: Fighter, tone: CallTone): Feud | null {
  const fc = fcOf(w, f);
  if (!fc || !calloutCheck(w, f, t).ok) return null;
  const words = callWords(w, f, t, tone);
  const r = callOut(w, rng, f, t, tone, { words });
  const log: SceneLine[] = [{ by: "you", text: words }];
  if (r.back) log.push(r.back);
  const x: Feud = { with: t.id, day: w.day, got: { heat: 0, fans: 0 }, log, round: r.how === "fire" ? 1 : 0, open: r.how === "fire" };
  if (r.how === "laughed") log.push({ by: "scene", text: "The fans side with the bigger name. That one goes nowhere until the ranking says otherwise." });
  else if (r.how === "yes") log.push({ by: "scene", text: calloutCheck(w, f, t, true).bookable ? "Two yeses in public. The matchmaker has both names on the same piece of paper." : "Two yeses in public. It still takes a promotion that has you both." });
  else if (r.how === "silent") log.push({ by: "scene", text: calloutCheck(w, f, t, true).bookable ? "The matchmaker heard it, even so." : "It gets shared for a day, and that's that." });
  fc.feud = x;
  return x;
}

const jokeOdds = (f: Fighter): number => clamp(0.42 + f.pop / 300 + (f.pers.temperament - 10) / 60, 0.3, 0.74);
const tired = (x: Feud): number => clamp(0.08 + (x.round - 1) * 0.17, 0.08, 0.7);
const backOdds = (t: Fighter): number => clamp(fireOdds(t, "trash") * 0.8, 0.1, 0.75);

/** What can be said now. */
export function feudMoves(w: World, f: Fighter): FeudMove[] {
  const x = feudOf(w, f);
  if (!feudOpen(w, x) || !x) return [];
  const t = w.fighters[x.with];
  const key = `${x.with}:${x.day}:${x.round}`;
  const show = assists(w).odds;
  const N = t.surname;
  const ck = calloutCheck(w, f, t, true);
  const out: FeudMove[] = [];
  if (x.round < MOST)
    out.push({
      key: "back",
      text: pickBy(`${key}:b`, [`Keep typing, ${N}. I'll keep training.`, `That took you all evening, ${N}? Imagine what you'd do in fifteen minutes.`, `Say it again at the weigh-in, ${N}. I'll be standing close enough.`, `${N}, I've heard better from the back row. Sign something.`, `Good. Now everybody knows you can read, ${N}.`]),
      hint: show ? `More heat. ${pct(backOdds(t))} that it comes back, ${pct(tired(x))} that the fans have had enough` : x.round > 1 ? "More heat, and the fans are getting tired of it" : "More heat, and it may well come back",
    });
  out.push({
    key: "joke",
    text: pickBy(`${key}:j`, [`I read that out at training. Everybody liked the part about me.`, `Somebody take the phone off ${him(t)}, it's past bedtime.`, `I've had that printed. It's on the fridge, next to the diet plan.`, `My phone thought that was an advert and hid it.`]),
    hint: show ? `${pct(jokeOdds(f))} that it lands. If not, it sits there all night` : jokeOdds(f) > 0.55 ? "It should land" : "It might not land",
  });
  if (ck.bookable)
    out.push({
      key: "sign",
      text: pickBy(`${key}:s`, ["Enough. Send the contract to both of us and see who signs first.", "I'm done typing. Matchmaker, you've got my yes.", "No more posts. A date, a cage, and the two of us."]),
      hint: show ? `${pct(yesOdds(w, f, t))} for a yes in front of everybody. The matchmaker hears it either way` : "The matchmaker hears it either way",
    });
  out.push({ key: "leave", text: "(Put the phone away.)", hint: "It ends here. A little of the heat goes with it" });
  return out;
}

const quote = (t: Fighter, key: string, list: string[], told: string[]): SceneLine => (t.real ? { by: "scene", text: pickBy(key, told) } : { by: "other", who: t.surname, text: pickBy(key, list) });

/** Say it, and see what it does. */
export function answerFeud(w: World, rng: Rng, f: Fighter, move: string): void {
  const x = feudOf(w, f);
  if (x) counted(w, f, w.fighters[x.with], x, () => (answerNow(w, rng, f, move), null));
}

function answerNow(w: World, rng: Rng, f: Fighter, move: string): void {
  const x = feudOf(w, f);
  const mv = feudMoves(w, f).find((m) => m.key === move);
  if (!x || !mv) return;
  const t = w.fighters[x.with];
  const N = t.surname;
  const key = `${x.with}:${x.day}:${x.round}:r`;
  const tm = stageMul(f);
  const done = (text?: string) => {
    x.open = false;
    if (text) x.log.push({ by: "scene", text });
    if (x.round >= 2) addMoment(w, f, "talk", `Went back and forth with ${N} in public for a whole evening.`, t.id);
    const big = f.promo && (PROMOTIONS[f.promo].tier === "major" || PROMOTIONS[f.promo].tier === "league");
    if (x.round >= 2 && (big || t.pop > 40)) addNews(w, { kind: "booking", promo: f.promo ?? undefined, fighters: [f.id, t.id], text: `${fullName(f)} and ${fullName(t)} are at it in public, and nobody has blinked yet.` });
  };
  if (move === "leave") {
    addHeat(w, f, t, -2);
    x.log.push({ by: "you", text: mv.text });
    done(pickBy(key, [`${N} has the last word. By the morning nobody can remember what it was.`, "The phone goes in a drawer, and the evening gets its evening back.", "It's quiet by ten. The gym doesn't even mention it."]));
    return;
  }
  x.log.push({ by: "you", text: mv.text });
  if (move === "joke") {
    if (rng.chance(jokeOdds(f))) {
      addPop(f, 0.8 * tm);
      addHeat(w, f, t, 3, `Made a joke of ${N}'s answer`);
      done(pickBy(key, ["It's shared more than the insult was. That one's yours.", "People who don't watch fights are laughing at it. Your phone doesn't stop until midnight.", `Even ${N}'s own fans are quoting it.`]));
    } else {
      addPop(f, -0.4);
      done(pickBy(key, ["Nobody laughs. It just sits there all night.", "It read better in your head. The first comment says exactly that.", "Somebody asks whether you're all right."]));
    }
    return;
  }
  if (move === "sign") {
    const fc = fcOf(w, f)!;
    if (rng.chance(yesOdds(w, f, t))) {
      fc.callout = { target: t.id, until: w.day + 180, ok: true };
      addPop(f, 0.5 * tm);
      x.log.push(quote(t, key, ["Mine's signed already. Bring yours.", "Fine. Tell them to make it.", "You've got it. Don't pull out."], [`${N} says yes, in front of everybody, and names the promotion.`, `${N} answers within a minute this time: a yes, and nothing after it.`]));
      done("The matchmaker has two yeses. That's more than most fights start with.");
    } else {
      if (!fc.callout?.ok) fc.callout = { target: t.id, until: w.day + 150 };
      done(pickBy(key, [`At the word contract, ${N} goes quiet. The fans notice.`, `${N} says it's up to the manager. The fans have a word for that.`]));
      addPop(f, 0.3 * tm);
    }
    return;
  }
  // Push it: heat every time, and one evening in so many the fans have had enough.
  addHeat(w, f, t, 6, `Went at it with ${N} in public`);
  if (rng.chance(tired(x))) {
    addPop(f, -0.7);
    done(pickBy(key, ["Halfway down, the comments have stopped being about the fight. People are tired of it.", "Somebody posts a clock, and four thousand people like the clock.", "The promotion's own account asks the two of you to save some for the press conference."]));
    return;
  }
  addPop(f, 0.35 * tm);
  if (rng.chance(backOdds(t))) {
    x.round++;
    addHeat(w, f, t, 3, `${N} came back again`);
    x.log.push(quote(t, key, [`${f.surname} wants to be famous. I'm happy to help, from above.`, "I've got sparring partners who'd beat you, and they pay to be there.", "You're loud for somebody I had to look up.", "Tell your coach I said good luck. Somebody has to."], [`${N} is back within the hour, and it's longer this time.`, `${N} answers with a picture of an empty cage and your name on one side of it.`, `${N} answers on camera, walking to the car, and doesn't sound tired of it.`]));
    if (x.round >= MOST) x.log.push({ by: "scene", text: "The team is asking you to put the phone down." });
  } else done(pickBy(key, [`${N} doesn't come back. The fans give you that one.`, `Nothing. An hour, two hours. ${N} has left the conversation.`, `${N} deletes something before most people have read it. That's an answer too.`]));
}
