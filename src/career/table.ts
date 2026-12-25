// The negotiating table: a contract talked over face to face, instead of typed into a form.
//
// The matchmaker names a number, and what you say back is one of the moves here. A sum asked for is
// judged by the promotion's own rules (offers.ts, counterOffer: how far it will go and how many times
// it will listen). The rest is the conversation: a reason that's true moves the number a little, once,
// and nobody listens to more than three; an offer that isn't there can be claimed, and can be checked;
// standing up is a gamble that brings a better number or ends the talk. What was said stays on the
// offer, so the table is as you left it.

import { clamp, countWord, money, plural } from "../core/util";
import { hashString, type Rng } from "../core/rng";
import { fmtDate, ageYears } from "../core/time";
import { PROMOTIONS, the, The } from "../data/promotions";
import type { ContractOffer, Fighter, World } from "../model/types";
import type { SceneLine } from "../story/types";
import { isChampion, isInterim, lastBout, rankOf, resultFor } from "../world/core";
import { bestMedal, medalTitle } from "../world/amateur";
import { adviseContract, adviserOf, ceilingRead } from "./advisor";
import { clauseCost, clauseLeverage, counterOffer, headlineStep, rejectContract, walksAsChampion, type Ask } from "./offers";
import { adjustRapport, rapport } from "./promoter";
import { perFight } from "./standing";

export type Step = "top" | "money" | "terms" | "case";

export interface Move {
  key: string;
  text: string;
  hint?: string;
  /** Why it can't be said now. */
  off?: string;
  /** Opens another set of answers. */
  go?: Step;
}

/** Reasons anybody at a table will listen to, before the number is the number. */
const REASONS = 3;

const pick = <T,>(key: string, list: T[]): T => list[hashString(key) % list.length];
const round = (v: number): number => (v >= 20000 ? Math.round(v / 1000) * 1000 : v >= 4000 ? Math.round(v / 250) * 250 : Math.round(v / 50) * 50);
/** "$238k and $238k", or a flat purse. */
const sum = (show: number, win: number): string => (win ? `${money(show)} and ${money(win)}` : `${money(show)} a fight`);
const word = (n: number): string => countWord(n).toLowerCase();

interface Talk {
  w: World;
  o: ContractOffer;
  f: Fighter;
  /** You run an agency, and the talk is about somebody else. */
  agency: boolean;
  /** What the other side calls the fighter: "you", or the client's surname. */
  you: string;
}

function talkOf(w: World, o: ContractOffer): Talk {
  const f = w.fighters[o.fighter];
  const agency = w.career.mode === "manager";
  return { w, o, f, agency, you: agency ? f.surname : "you" };
}

const small = (o: ContractOffer): boolean => ["local", "regional"].includes(PROMOTIONS[o.promo].tier);

/** The words before anything has been answered. Worked out, not kept: looking at an offer changes nothing. */
function opening(t: Talk): SceneLine[] {
  const { w, o, f, agency } = t;
  const k = (n: string) => `${o.id}:${n}`;
  const place = small(o)
    ? pick(k("place"), ["The promoter's office, which is also where the posters are kept.", "A plastic table behind the venue. Somebody is testing the lights.", "A café. The promoter pays for the coffee, and makes sure it's noticed."])
    : pick(k("place"), ["A meeting room with a view of a car park. There's water on the table, and nobody touches it.", "A video call. The whiteboard behind the matchmaker has been turned to the wall.", "A table at the back of a hotel restaurant. The folder is already open."]);
  const who = agency ? f.surname : "you";
  const belt = f.promo === o.promo && isChampion(w, f);
  const lead: string =
    o.trial
      ? `One fight. ${agency ? `${f.surname} wins it and` : "Win it and"} we talk properly. That's as much as I could get signed off.`
      : o.approach && f.promo && f.promo !== o.promo
      ? pick(k("lead"), [`We've been watching. When ${agency ? `${f.surname} is` : "you're"} done with ${the(f.promo)}, we'd like it to be us.`, `I know there are fights left with ${the(f.promo)}. I'm early on purpose.`])
      : o.matches
      ? `${The(o.matches)} rang you. So now I'm ringing you. It's the same money, and it's a better room to earn it in.`
      : o.last?.how === "rejected"
      ? `You said no to me on ${fmtDate(o.last.day, { year: false })}. I kept the folder.`
      : o.last?.how === "expired"
      ? "You never answered the last one. I kept the folder, so we'll call that a maybe."
      : o.renewal && belt
      ? `${agency ? `${f.surname} has` : "You've got"} our belt. I'd like this to be the easy conversation of my week.`
      : o.renewal && f.streak <= -2
      ? `I'll be straight. There were people who wanted to let this one run out, and I said I'd talk to ${who} first.`
      : o.renewal
      ? pick(k("lead"), [`We'd like to keep ${who}. Here's what that looks like.`, "Last deal's nearly history. I'd rather we did this now than in front of a phone that's ringing."])
      : pick(k("lead"), ["Sit down, sit down. I'll say the number, and then we can both stop smiling.", `I've got one of these to give out this week, and I thought of ${who}.`, "I'll go first. It saves us the part where we both pretend."]);
  const terms = o.win ? `${countWord(o.fights)} ${o.fights === 1 ? "fight" : "fights"}. ${money(o.show)} to show up, ${money(o.win)} more to win.` : `${countWord(o.fights)} ${o.fights === 1 ? "fight" : "fights"}, ${money(o.show)} each, win or lose.`;
  const rap = rapport(w, f.id, o.promo);
  const mood = rap >= 65 ? "I had to argue for that number, so be nice to it." : rap < 35 ? `${agency ? `${f.surname} hasn't` : "You haven't"} made it easy for me lately. I wanted that said before we start.` : "";
  return [
    { by: "scene", text: place },
    { by: "them", text: lead },
    { by: "them", text: `${terms}${o.signBonus ? ` And ${money(o.signBonus)} the day it's signed.` : ""}` },
    ...(mood ? [{ by: "them" as const, text: mood }] : []),
  ];
}

/** Everything said at this table so far. */
export const saidSoFar = (w: World, o: ContractOffer): SceneLine[] => o.table?.log ?? opening(talkOf(w, o));

/** How much more they'll listen to: a word and a bar. */
export function patienceOf(o: ContractOffer): { word: string; v: number } {
  if (o.status !== "open") return { word: "Gone", v: 0 };
  return o.patience >= 3 ? { word: "Plenty", v: 90 } : o.patience === 2 ? { word: "Some", v: 64 } : o.patience === 1 ? { word: "Running out", v: 34 } : { word: "That was the last word", v: 8 };
}

// ---------- the reasons ----------

interface Reason {
  key: string;
  /** 2 moves the number now, 1 how far they'd go, 0 nothing. */
  s: 0 | 1 | 2;
  text: string;
  back: string;
}

/** What can be said for the fighter, the strongest first. Each is true, from the record. */
function reasonsFor(t: Talk): Reason[] {
  const { w, o, f, agency, you } = t;
  const out: Reason[] = [];
  const N = f.surname;
  const here = f.promo === o.promo;
  const rank = here ? rankOf(w, f) : null;
  const wins = f.rec.w;
  const quick = f.rec.koW + f.rec.subW;
  const last = lastBout(w, f);
  const won = !!last && resultFor(last, f.id) === "W";
  const beaten = won && last ? w.fighters[last.a === f.id ? last.b : last.a] : undefined;
  const beatenRank = beaten && last ? (last.a === f.id ? last.rankB : last.rankA) : undefined;
  const add = (key: string, s: 0 | 1 | 2, text: string, back: string) => out.push({ key, s, text, back });

  if (here && isChampion(w, f)) add("belt", 2, agency ? `${N} is the champion. It's ${N}'s name on the poster.` : "I'm the champion. It's my name on the poster.", "It is. I signed off the poster.");
  else if (here && isInterim(w, f)) add("belt", 2, agency ? `There's an interim belt at ${N}'s house with your name on it.` : "There's an interim belt at my house with your name on it.", "There is. It was my idea, and I'd do it again.");
  const others = w.career.contractOffers.filter((x) => x.fighter === f.id && x.status === "open" && x.id !== o.id);
  const best = [...others].sort((a, b) => perFight(b.show, b.win) - perFight(a.show, a.win))[0];
  if (best) {
    const more = perFight(best.show, best.win) > perFight(o.show, o.win) * 0.98;
    add("rival", more ? 2 : 1, `${The(best.promo)} is at ${sum(best.show, best.win)}. It's in my bag, if you want to see it.`, more ? "Show me. ...All right. That's real, and I don't like it." : "Then you'd be there and not here. But I've heard you.");
  }
  if (f.streak >= 3) add("run", f.streak >= 5 ? 2 : 1, agency ? `${countWord(f.streak)} wins in a row. When did you last have one of those on the phone?` : `I've won ${word(f.streak)} in a row. When did you last have one of those on the phone?`, f.streak >= 5 ? `I know. I've been moving ${you} up the running order myself.` : `${countWord(f.streak)}'s a start. Come back with five and I'll bring a better pen.`);
  if (rank !== null && rank > 0) add("rank", rank <= 5 ? 2 : rank <= 10 ? 1 : 0, `Number ${rank} ${o.promo === "ufc" ? "in the world" : "on your own list"}. Look at what you pay the one below.`, rank <= 5 ? "I'd rather we left that drawer shut. Fine." : rank <= 10 ? "I know what I pay them. That's why I'm asking you not to." : `${rank} is a number. So is ${rank + 1}, and they all ring me.`);
  if (beaten && last!.promo === o.promo && beatenRank !== undefined && beatenRank !== null && beatenRank <= 10) add("scalp", beatenRank <= 5 ? 2 : 1, agency ? `${N} beat ${beaten.surname}. You had ${beaten.surname} ${beatenRank === 0 ? "as the champion" : `at number ${beatenRank}`}.` : `I beat ${beaten.surname}. You had ${beaten.surname} ${beatenRank === 0 ? "as the champion" : `at number ${beatenRank}`}.`, beatenRank <= 5 ? "We did. We had plans, too. That's worth something, I'll give you that." : "I was there. It was a better night for you than for me.");
  if (won && last?.promo === o.promo && last.res?.bonus?.length && (last.res.bonus.includes("fotn") || last.res.bonus.includes(last.a === f.id ? "potn-a" : "potn-b"))) add("bonus", 1, last.res.bonus.includes("fotn") ? "The last one was the fight of the night. You gave it the prize yourselves." : "The last one won performance of the night. You gave it the prize yourselves.", "We did, and we paid for it once already.");
  if (f.pop >= 40) add("name", f.pop >= 60 ? 2 : 1, agency ? `People buy a ticket when it's ${N}.` : "People buy a ticket when it's me.", f.pop >= 60 ? "They do. I've seen the numbers. I'd hoped you hadn't." : "Some do. More than last year. Fine, that counts.");
  if (wins >= 5 && quick / wins >= 0.55) add("finish", quick / wins >= 0.75 && wins >= 7 ? 2 : 1, agency ? `${countWord(quick)} of ${N}'s ${word(wins)} wins never got to the judges.` : `${countWord(quick)} of my ${word(wins)} wins never got to the judges.`, quick / wins >= 0.75 && wins >= 7 ? "That's the line I use upstairs. Don't use it on me." : "They like that upstairs. Go on, then.");
  const short = f.bouts.slice(-3).map((id) => w.bouts[id]).find((b) => b?.status === "done" && b.shortNotice && b.promo === o.promo);
  if (short) add("notice", 2, agency ? "You had a hole in a card, and we filled it. Nobody else picked up." : "You had a hole in a card, and I picked up. Nobody else did.", "I haven't forgotten. I'd have had to ring four hundred people about a refund.");
  const medal = wins + f.rec.l < 6 ? bestMedal(f) : null;
  if (medal) add("medal", small(o) ? 2 : 1, `${medalTitle(medal)}, and that was for nothing. This is the first time anybody pays for it.`, small(o) ? "I looked it up. My mother could sell that poster." : "It's a good start. There are a few of those on the list, mind.");
  const age = ageYears(f.birth, w.day);
  if (age <= 23 && wins >= 3 && f.rec.l <= 1) add("young", 1, agency ? `${N} is ${age}. You'd be buying the next ten years.` : `I'm ${age}. You'd be buying the next ten years.`, "Everybody's next ten years cost me money. But all right, I can see it.");
  if (wins + f.rec.l >= 8 && !f.misses?.length) add("scale", 0, agency ? `${N} makes weight. Every time.` : "I make weight. Every time.", "And I'm grateful, on the Friday. On the Monday it's in the contract anyway.");
  add("work", 0, agency ? `Nobody you've got works harder than ${N}.` : "Nobody you've got works harder than me.", "They all say that. I think it's painted on a wall somewhere.");
  return out.sort((a, b) => b.s - a.s);
}

/** Whether a claim about somebody else's offer would be believed. */
const bluffOdds = (t: Talk): number => clamp(0.24 + t.f.pop / 300 + rapport(t.w, t.f.id, t.o.promo) / 400 + (t.f.streak >= 3 ? 0.06 : 0), 0.22, 0.65);

/** Whether they'd stop you at the door. */
export function standOdds(w: World, o: ContractOffer): number {
  const f = w.fighters[o.fighter];
  return clamp(0.3 + (clauseLeverage(w, f, o.promo) ? 0.16 : 0) + (rapport(w, f.id, o.promo) >= 65 ? 0.08 : 0) + (f.streak >= 3 ? 0.08 : f.streak < 0 ? -0.08 : 0) + (o.limit > (o.show * 1.08) ? 0.08 : -0.12) - (o.patience <= 0 ? 0.1 : 0), 0.1, 0.72);
}

// ---------- what can be said now ----------

const gave = (o: ContractOffer): string[] => o.table?.gave ?? [];
const reasonsGiven = (o: ContractOffer): number => gave(o).filter((x) => x.startsWith("why:")).length;

/** The adviser beside you, or null: a head coach stays out of the money. */
export function besideYou(w: World, f: Fighter): { name: string; first: string } | null {
  const adv = adviserOf(w, f);
  if (adv.role === "coach") return null;
  return { name: adv.name, first: /^your\b/i.test(adv.name) ? adv.name.replace(/^Your/, "your") : adv.name.split(/[ ,]/)[0] };
}

/** What the adviser thinks of a sum before it's said; without one, only how far it is from theirs. */
export function readAsk(w: World, o: ContractOffer, ask: Ask): string {
  const f = w.fighters[o.fighter];
  const beside = besideYou(w, f);
  const now = o.show + o.win * 0.6;
  const more = Math.round(((ask.show + (o.win ? ask.win : 0) * 0.6) / Math.max(1, now) - 1) * 100);
  const by = more > 0 ? `${more}% more` : more < 0 ? `${-more}% less` : "The same money";
  if (o.patience <= 0) return `${by}. They've said their last word: hear no, and it's over`;
  if (!beside) return `${by}. No manager to say if they'd go there`;
  const lim = ceilingRead(w, f, o) * (o.win ? 1.6 : 1) * (1 + (ask.fights - o.fights) * 0.03);
  const r = ((ask.show + (o.win ? ask.win : 0) * 0.6) * clauseCost(o, ask)) / Math.max(1, lim);
  const who = beside.first.replace(/^your/, "Your");
  return `${by}. ${who}: ${r <= 0.97 ? "they'd say yes" : r <= 1.03 ? "that's right at their limit" : r <= 1.16 ? "they'd come back lower" : "too far, they won't like it"}`;
}

/** Three sums worth saying: a little more, what the adviser would ask, and a long way over. */
function sums(t: Talk): { key: string; show: number; words: string }[] {
  const { w, o, f } = t;
  const aim = adviseContract(w, f, o).counter?.show;
  const a = round(o.show * 1.06);
  const b = Math.max(round(o.show * 1.1), round(aim ?? o.show * 1.16));
  const c = Math.max(round(b * 1.14), round(o.show * 1.34));
  const say = (v: number, tail: string) => `${sum(v, o.win ? v : 0)}. ${tail}`;
  return [
    { key: "ask:a", show: a, words: say(a, "And then we're done here.") },
    ...(b > a * 1.02 ? [{ key: "ask:b", show: b, words: `Make it ${sum(b, o.win ? b : 0)}.` }] : []),
    { key: "ask:c", show: c, words: say(c, "That's what it costs.") },
  ];
}

const NO_CLAUSES = "Clauses are for champions, top-five contenders and the names that sell";

export function movesNow(w: World, o: ContractOffer, step: Step): Move[] {
  const t = talkOf(w, o);
  const { f, agency } = t;
  if (o.status !== "open") return [];
  const last = "They've said their last word: hear no, and it's over";
  if (step === "money")
    return [
      ...sums(t).map((x) => ({ key: x.key, text: x.words, hint: readAsk(w, o, { show: x.show, win: o.win ? x.show : 0, fights: o.fights }) })),
      { key: "write", text: "Give me the pen. I'll write down what I'd sign.", hint: "Your own numbers, the fights and the clauses, in one go" },
      { key: "back", text: "(Leave the money for a minute.)", go: "top" as const },
    ];
  if (step === "case") {
    const heard = reasonsGiven(o);
    const left = reasonsFor(t).filter((x) => !gave(o).includes(`why:${x.key}`)).slice(0, 4);
    const full = heard >= REASONS ? "They've heard three reasons, and that's as many as anybody hears" : undefined;
    const rivals = w.career.contractOffers.some((x) => x.fighter === f.id && x.status === "open" && x.id !== o.id);
    const p = bluffOdds(t);
    return [
      ...left.map((x) => ({ key: `why:${x.key}`, text: x.text, off: full, hint: x.s === 2 ? "Their number should move" : x.s === 1 ? "They'd go a little further" : "Won't count for much" })),
      ...(rivals ? [] : [{ key: "bluff", text: "I've got somebody else on the other line.", off: gave(o).includes("bluff") ? "You've tried that one" : undefined, hint: `There's nobody. ${Math.round(p * 100)}% that they believe it; checked, it costs you their patience and their trust` }]),
      { key: "back", text: "(Say no more about it.)", go: "top" as const },
    ];
  }
  if (step === "terms") {
    const lev = clauseLeverage(w, f, o.promo);
    const big = o.promo === "ufc" || o.promo === "pfl" || o.promo === "one";
    const hint = (what: string, a: Partial<Ask>) => (o.patience <= 0 ? `${what}. ${last}` : `${what}. ${besideYou(w, f) ? readAsk(w, o, { show: o.show, win: o.win, fights: o.fights, ...a }).replace(/^[^.]*\. /, "") : "It counts as money at the table"}`);
    const stepUp = headlineStep(o.show);
    return [
      ...(o.fights > 1 ? [{ key: "fights:-1", text: `One fight fewer. ${countWord(o.fights - 1)}.`, hint: hint("Free to talk to others sooner", { fights: o.fights - 1 }) }] : []),
      ...(o.fights < 8 ? [{ key: "fights:1", text: `${countWord(o.fights + 1)} fights. ${agency ? `${f.surname} isn't` : "I'm not"} going anywhere.`, hint: hint("Safe for longer, and they like that", { fights: o.fights + 1 }) }] : []),
      ...(big && !o.rematch ? [{ key: "rematch", text: "If the belt's ever lost, the next fight is for getting it back.", off: lev ? undefined : NO_CLAUSES, hint: hint("A rematch clause, about 8% of the deal", { rematch: true }) }] : []),
      ...(o.promo === "ufc" ? [{ key: "headline", text: `${money((o.headline ?? 0) + stepUp)} on top, every time ${agency ? `${f.surname} is` : "I'm"} the main event.`, off: lev ? undefined : NO_CLAUSES, hint: hint("A headliner bonus, about 6% of the deal", { headline: (o.headline ?? 0) + stepUp }) }] : []),
      ...(big && o.champClause ? [{ key: "nochamp", text: `Take the champion's clause out. When it's over, it's over.`, off: lev ? undefined : NO_CLAUSES, hint: hint("A champion could walk when the deal is done; about 6% of the deal", { noChamp: true }) }] : []),
      ...(o.promo === "pfl" && !o.outClause ? [{ key: "out", text: "And if the UFC calls, the door's open.", off: lev ? undefined : NO_CLAUSES, hint: hint("A UFC out clause, about 12% of the deal", { out: true }) }] : []),
      { key: "back", text: "(The terms are fine.)", go: "top" as const },
    ];
  }
  const beside = besideYou(w, f);
  const read = adviseContract(w, f, o);
  const agreed = o.table?.agreed;
  const p = standOdds(w, o);
  const walks = walksAsChampion(w, f, o);
  const sign: Move = { key: "sign", text: agreed ? "Then give me the pen." : "Where do I sign?", hint: `${plural(o.fights, "fight")} at ${sum(o.show, o.win)}` };
  return [
    ...(agreed ? [sign] : []),
    { key: "money", text: "Let's talk about the money.", go: "money", hint: o.patience <= 0 ? last : agreed ? "They've said yes: asking again costs their patience" : beside && read.counter ? `${beside.first.replace(/^your/, "Your")} would ask for ${sum(read.counter.show, read.counter.win)}` : "Three sums to choose from, or your own" },
    { key: "case", text: "Let me tell you why it should be more.", go: "case", off: reasonsGiven(o) >= REASONS && gave(o).includes("bluff") ? "They've heard your reasons" : undefined, hint: !reasonsGiven(o) ? "Up to three reasons, and each one counts once" : reasonsGiven(o) >= REASONS ? "They've heard your reasons. There's a bluff left" : `${countWord(REASONS - reasonsGiven(o))} more ${REASONS - reasonsGiven(o) === 1 ? "reason" : "reasons"} before they stop listening` },
    { key: "terms", text: "There's more to it than the money.", go: "terms", hint: "How many fights, and the clauses" },
    ...(beside ? [{ key: "manager", text: `(Let ${beside.first} do the talking.)`, off: gave(o).includes("manager") ? "Already had a go" : read.counter ? undefined : "Thinks this is as good as it gets", hint: read.counter ? `Asks for ${sum(read.counter.show, read.counter.win)}, then meets them in the middle` : undefined }] : []),
    ...(agreed ? [] : [sign]),
    { key: "stand", text: "(Stand up.)", off: gave(o).includes("stand") ? "They've stopped you at the door once already" : undefined, hint: `${Math.round(p * 100)}% that they stop you with a better number. If not, the offer's gone${walks ? " and the title is vacated" : ""}` },
  ];
}

// ---------- what it does ----------

/** What they say when a sum or a clause has been answered. */
function answerTo(t: Talk, r: "accepted" | "countered" | "final" | "walked", what: "money" | "clause"): SceneLine[] {
  const { o } = t;
  const k = `${o.id}:${o.rounds}:${r}`;
  const now = sum(o.show, o.win);
  const n = plural(o.fights, "fight");
  const them = (...text: string[]): SceneLine[] => text.map((x) => (x.startsWith("> ") ? { by: "scene", text: x.slice(2) } : { by: "them", text: x }));
  if (r === "accepted")
    return what === "clause"
      ? them(...pick(k, [[`Fine. It's in. ${now}, ${n}.`], ["> The matchmaker reads it twice, then initials the margin.", "It's in. Don't tell anybody in your gym how easy that was."], ["I'll get a phone call about that one. All right, it's in."]]))
      : them(...pick(k, [[`${now}. Done. I'll have it typed up before anybody changes their mind.`], ["> The matchmaker writes the number down and puts the pen on top of it.", "That I can do."], [`All right. You've got it. ${n}, ${now}.`], ["> A long look at the ceiling.", `Yes. ${now}. Now I'm hungry.`]]));
  if (r === "walked")
    return them(...pick(k, [["Then I think we're done. No hard feelings. I've got a list, and the next one on it picks up."], ["> The folder closes. It isn't slammed, which is worse.", "Good luck. I mean that."], ["I said it was the last number, and I say that once.", "> The chair opposite is empty before the coffee is."]]));
  if (r === "final")
    return them(...pick(k, [[`${now}, ${n}. That's the last one, and I'm not saying it to say it.`], ["> The matchmaker turns the page round, so it can be read.", `${now}. This is where it stops.`], [`${now}. If I go back up there again today, they'll keep me.`]]));
  return them(...(what === "clause"
    ? pick(k, [[`Not that. But I can find some money instead: ${now}.`], ["> A shake of the head.", `I can't put that in. I can do ${now}, ${n}.`]])
    : pick(k, [[`I can't do that. I can do ${now}, ${n}.`], ["> The matchmaker writes a number on the back of a card and turns it round.", `${now}.`], [`You're not wrong. You're just expensive. ${now}.`], [`Somebody upstairs would have a heart attack. ${now}, ${n}, and nobody dies.`]])));
}

/** The first change at a table writes down what was said before it. */
function begin(t: Talk): NonNullable<ContractOffer["table"]> {
  const { o } = t;
  return (o.table ??= { log: opening(t), gave: [], from: { show: o.show, win: o.win, fights: o.fights } });
}

/** Their number up by a share, inside what they'd ever pay. */
function nudge(o: ContractOffer, share: number): boolean {
  const show = Math.min(o.limit, Math.round((o.show * (1 + share)) / 100) * 100);
  if (show <= o.show) return false;
  o.show = show;
  if (o.win) o.win = show;
  return true;
}

function putAsk(t: Talk, rng: Rng, ask: Ask, words: string, what: "money" | "clause"): void {
  const { w, o } = t;
  const tb = begin(t);
  tb.log.push({ by: "you", text: words });
  // A yes, and then more: it's heard, and it isn't liked.
  if (tb.agreed && what === "money") {
    o.patience = Math.max(0, o.patience - 1);
    tb.log.push({ by: "them", text: pick(`${o.id}:${o.rounds}:again`, ["We'd agreed. I've got it here in your own handwriting.", "I said yes a minute ago. I liked that minute."]) });
  }
  const r = counterOffer(w, rng, o.id, ask);
  tb.agreed = r.outcome === "accepted";
  tb.log.push(...answerTo(t, r.outcome, what));
}

/** The exact terms, written down and slid across. */
export function askTerms(w: World, rng: Rng, o: ContractOffer, ask: Ask): void {
  const t = talkOf(w, o);
  const extra = [ask.rematch && !o.rematch ? "a rematch clause" : "", (ask.headline ?? 0) > (o.headline ?? 0) ? `${money(ask.headline!)} for every main event` : "", ask.noChamp ? "no champion's clause" : "", ask.out && !o.outClause ? "a door open to the UFC" : ""].filter(Boolean);
  const money0 = ask.show !== o.show || (!!o.win && ask.win !== o.win);
  putAsk(t, rng, ask, `(Write it down.) ${plural(ask.fights, "fight")}, ${sum(ask.show, o.win ? ask.win : 0)}${extra.length ? `, with ${extra.join(" and ")}` : ""}.`, money0 || !extra.length ? "money" : "clause");
}

/** Something said, and what it brings. Signing and leaving are the page's. */
export function play(w: World, rng: Rng, o: ContractOffer, key: string): void {
  if (o.status !== "open") return;
  const t = talkOf(w, o);
  const { f } = t;
  const move = (["top", "money", "terms", "case"] as Step[]).flatMap((s) => movesNow(w, o, s)).find((m) => m.key === key);
  if (!move || move.off) return;
  const same: Ask = { show: o.show, win: o.win, fights: o.fights };
  if (key.startsWith("ask:")) {
    const x = sums(t).find((s) => s.key === key)!;
    return putAsk(t, rng, { ...same, show: x.show, win: o.win ? x.show : 0 }, x.words, "money");
  }
  if (key.startsWith("fights:")) return putAsk(t, rng, { ...same, fights: o.fights + Number(key.slice(7)) }, move.text, "clause");
  if (key === "rematch") return putAsk(t, rng, { ...same, rematch: true }, move.text, "clause");
  if (key === "headline") return putAsk(t, rng, { ...same, headline: (o.headline ?? 0) + headlineStep(o.show) }, move.text, "clause");
  if (key === "nochamp") return putAsk(t, rng, { ...same, noChamp: true }, move.text, "clause");
  if (key === "out") return putAsk(t, rng, { ...same, out: true }, move.text, "clause");

  const tb = begin(t);
  tb.agreed = false;
  if (key.startsWith("why:")) {
    const x = reasonsFor(t).find((r) => `why:${r.key}` === key);
    if (!x) return;
    tb.gave.push(key);
    tb.log.push({ by: "you", text: x.text }, { by: "them", text: x.back });
    if (x.s) o.limit = Math.round(o.limit * (x.s === 2 ? 1.025 : 1.015));
    if (x.s === 2 && nudge(o, 0.03)) tb.log.push({ by: "them", text: `${sum(o.show, o.win)}.` });
    return;
  }
  if (key === "bluff") {
    const p = bluffOdds(t);
    tb.gave.push("bluff");
    tb.log.push({ by: "you", text: move.text });
    if (rng.chance(p)) {
      o.limit = Math.round(o.limit * 1.04);
      const up = nudge(o, 0.05);
      tb.log.push({ by: "scene", text: "The matchmaker looks at you for a second too long." }, { by: "them", text: up ? `Don't tell me which one. ${sum(o.show, o.win)}.` : "Don't tell me which one. I can't put more in the envelope, but I'll listen a while longer." });
      if (!up) o.patience = Math.min(3, o.patience + 1);
      return;
    }
    o.patience = Math.max(0, o.patience - 1);
    adjustRapport(w, f, o.promo, -4, "Claimed an offer that wasn't there");
    tb.log.push({ by: "scene", text: "The matchmaker picks up a phone, there and then, and asks. It takes twenty seconds." }, { by: "them", text: `They send their regards. ${o.patience ? "Shall we start again?" : `${sum(o.show, o.win)}. I won't say it a third time.`}` });
    return;
  }
  if (key === "manager") {
    const beside = besideYou(w, f)!;
    const who = beside.name;
    const a = adviseContract(w, f, o);
    tb.gave.push("manager");
    tb.log.push({ by: "scene", text: `${who} puts a hand flat on the table, which means it's time for you to stop talking.` });
    if (!a.counter) return;
    tb.log.push({ by: "other", who, text: `${sum(a.counter.show, a.counter.win)}, ${plural(a.counter.fights, "fight")}. We both know you can.` });
    const r = counterOffer(w, rng, o.id, a.counter);
    tb.log.push(...answerTo(t, r.outcome, "money"));
    tb.agreed = r.outcome === "accepted";
    if (r.outcome === "countered") {
      // One more step towards the middle, never past the ceiling the adviser reads.
      const mid = Math.round((o.show + a.counter.show) / 2 / 100) * 100;
      if (mid > o.show) {
        tb.log.push({ by: "other", who, text: `Meet in the middle, then. ${sum(mid, o.win ? mid : 0)}, and I'll stop.` });
        const r2 = counterOffer(w, rng, o.id, { show: mid, win: o.win ? mid : 0, fights: a.counter.fights });
        tb.log.push(...answerTo(t, r2.outcome, "money"));
        tb.agreed = r2.outcome === "accepted";
      }
    }
    return;
  }
  if (key === "stand") {
    const p = standOdds(w, o);
    tb.gave.push("stand");
    tb.log.push({ by: "you", text: move.text });
    if (rng.chance(p)) {
      const up = Math.max(0.03, Math.min(0.16, (o.limit / Math.max(1, o.show) - 1) * (0.55 + rng.next() * 0.3)));
      o.limit = Math.max(o.limit, Math.round(o.show * (1 + up)));
      nudge(o, up);
      tb.log.push({ by: "scene", text: "Your hand is on the door." }, { by: "them", text: `Wait. Sit down. ${sum(o.show, o.win)}, and that's everything I brought with me.` });
      o.patience = 0;
      return;
    }
    tb.log.push({ by: "scene", text: "Nobody says anything. The lift takes a long time to come." });
    tb.end = rejectContract(w, o.id);
  }
}
