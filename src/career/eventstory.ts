// Around an unexpected event's decision: what the team thinks of each choice, the odds and
// how long an effect lasts, said plainly; after it, what changed, number by number, kept on
// the message and in the career's story; and, for the events that leave a thread hanging,
// a second message weeks later that closes it.

import { fmtDate } from "../core/time";
import { money } from "../core/util";
import { type PromoId, the } from "../data/promotions";
import { TECHNIQUES, type TechId } from "../data/techniques";
import { ATTR_INFO, type AttrKey } from "../model/attributes";
import type { Fact, Fighter, FighterCareer, Message, MessageAction, World } from "../model/types";
import { firstName, fullName } from "../world/core";
import { readerWords } from "./clientwords";
import { notify } from "./inbox";
import { ledger } from "./money";
import { adjustRapport, rapport, rapportLabel } from "./promoter";
import { addPop } from "./rivals";
import { staffName } from "./people";
import { moraleBump } from "./trust";

// ---------- before: the team's view and the odds ----------

export interface TeamView {
  who: string;
  lines: Record<string, string>;
}

const NO_IDS = new Set(["no", "skip", "stay", "sit", "quiet", "later", "decline", "wait", "accept", "rest", "out", "keep", "never", "none", "loyal"]);

/** Who speaks for the team: a coach of the fighter's own (people the game made up), or the manager. Never a real gym's head coach. */
function voiceOf(w: World, f: Fighter, fc: FighterCareer): { who: string; bold: boolean } {
  const staff = Object.values(fc.staff ?? {}).filter(Boolean).sort((a, b) => (b!.q ?? 0) - (a!.q ?? 0))[0];
  if (staff) return { who: staffName(staff), bold: staff.temper === "fiery" || (staff.ego ?? 10) >= 14 };
  const mgr = fc.manager;
  if (mgr) return { who: mgr.person ?? mgr.name ?? "Your manager", bold: (mgr.cut ?? 15) >= 20 };
  return { who: "Your manager", bold: false };
}

/** A one-line opinion on each choice, in the voice of a cautious or a bold adviser. */
export function teamView(w: World, m: Message): TeamView | null {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const fc = f ? w.career.fc[f.id] : undefined;
  if (!f || !fc || !m.actions?.length || m.kind !== "life") return null;
  const { who, bold } = voiceOf(w, f, fc);
  const broke = w.career.mode === "fighter" && w.career.money < 3000;
  const b = f.booked ? w.bouts[f.booked] : undefined;
  const camp = !!b && b.status === "booked" && b.day - w.day < 60;
  const lines: Record<string, string> = {};
  for (const a of m.actions) {
    const id = a.id.replace(/^(life|tw):/, "");
    const h = a.hint ?? "";
    const chance = /\d+% chance/.test(h);
    // A dollar sign on a choice that pays (a fee, a purse) isn't a cost.
    const costs = !a.gain && (/\$[\d,]+/.test(h) || /\$/.test(a.label));
    const tiring = /tiring|sharpness|fatigue/i.test(h);
    let line: string;
    if (a.danger && chance) line = bold ? "It's a gamble, but gambles are how careers move." : "Too much can go wrong here. I'd leave it.";
    else if (a.danger) line = bold ? "Do it. You only get so many chances to be talked about." : "I don't like this one. It's the kind of thing you regret.";
    else if (a.gain && broke) line = bold ? "Take it. The bank needs it." : "The money would help right now.";
    else if (costs && broke) line = bold ? "We'll find the money. It's worth it." : "We can't really afford it right now.";
    else if (tiring && camp) line = bold ? "A day off the plan won't kill the camp." : "Not in the middle of a camp. The fight comes first.";
    else if (/Nothing changes|Nothing gained|nothing lost/i.test(h)) line = bold ? "Safe, and forgettable." : "The safe call. Nothing lost.";
    // A no with a price of its own is no safe call.
    else if (NO_IDS.has(id)) line = !h ? (bold ? "Safe, and forgettable." : "The quiet way.") : bold ? "The quiet way. Quiet doesn't get remembered." : "The quiet way, but it isn't free either.";
    else if (chance) line = bold ? "I like the odds." : "Know the odds before you pick this.";
    else if (costs) line = bold ? "Money well spent." : w.career.mode === "manager" ? `Worth it, if ${firstName(f)} can afford it.` : "Worth it, if the bank can take it.";
    else if (a.primary) line = bold ? "This one. Easy." : "This is the sensible one.";
    else line = bold ? "Not my pick, but it's your career." : "Fine either way.";
    lines[a.id] = line;
  }
  return { who, lines };
}

/** The odds in a choice's hint, as a word, and how long its effect lasts, if the hint says. */
export function choiceOdds(hint: string | undefined): { pct?: number; band?: string; lasts?: string } {
  if (!hint) return {};
  const m = /(\d+)% chance/.exec(hint);
  const pct = m ? Number(m[1]) : undefined;
  const band = pct === undefined ? undefined : pct >= 60 ? "likely" : pct >= 35 ? "even" : "long shot";
  const d = /\b(?:for|until|over) (?:the next )?((?:a|one|two|three|four|five|six|eight|nine|ten|twelve|\d+) (?:days?|weeks?|months?|years?))/i.exec(hint);
  return { pct, band, lasts: d ? d[1] : undefined };
}

/** Where the fighter stands, as the choice is made: the numbers events move. */
export function situation(w: World, f: Fighter): Fact[] {
  const out: Fact[] = [];
  const b = f.booked ? w.bouts[f.booked] : undefined;
  const days = b && b.status === "booked" && !b.pending ? b.day - w.day : null;
  out.push({ k: "Morale", v: `${Math.round(f.morale)}`, tone: f.morale < 40 ? "bad" : f.morale >= 70 ? "good" : undefined });
  out.push({ k: "Fatigue", v: `${Math.round(f.fatigue)}`, tone: f.fatigue >= 70 ? "bad" : f.fatigue >= 50 ? "warn" : undefined });
  out.push({ k: "Sharpness", v: `${Math.round(f.sharp)}` });
  out.push({ k: "Popularity", v: `${Math.round(f.pop)}` });
  if (w.career.mode === "fighter") out.push({ k: "Bank", v: money(w.career.money), tone: w.career.money < 0 ? "bad" : w.career.money < 3000 ? "warn" : undefined });
  out.push({ k: "Next fight", v: days === null ? "None booked" : `${days} days`, tone: days !== null && days <= 14 ? "warn" : undefined });
  if (f.promo) out.push({ k: "Matchmaker", v: rapportLabel(rapport(w, f.id, f.promo)) });
  return out;
}

// ---------- after: what changed ----------

export interface Snap {
  morale: number;
  fatigue: number;
  sharp: number;
  pop: number;
  money: number;
  attrs: Record<AttrKey, number>;
  tech: Partial<Record<TechId, number>>;
  injury: string | null;
  susp: number;
  tainted: number;
  rapport: number | null;
}

export function snap(w: World, f: Fighter): Snap {
  const fc = w.career.fc[f.id];
  return {
    morale: f.morale,
    fatigue: f.fatigue,
    sharp: f.sharp,
    pop: f.pop,
    money: w.career.money,
    attrs: { ...f.attrs },
    tech: { ...f.tech },
    injury: f.injury && f.injury.until > w.day ? f.injury.name : null,
    susp: f.susp ?? 0,
    tainted: fc?.tainted ?? 0,
    rapport: f.promo ? rapport(w, f.id, f.promo) : null,
  };
}

const sign = (d: number, digits = 0) => `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(digits)}`;

/** Each change between two snapshots, with its number. */
export function changes(w: World, f: Fighter, a: Snap): Fact[] {
  const b = snap(w, f);
  const out: Fact[] = [];
  const num = (k: string, x: number, y: number, digits = 0, min = 0.5, goodUp = true) => {
    const d = y - x;
    if (Math.abs(d) < min) return;
    out.push({ k, v: `${sign(d, digits)} (${x.toFixed(digits)} → ${y.toFixed(digits)})`, tone: (d > 0) === goodUp ? "good" : "bad" });
  };
  num("Morale", a.morale, b.morale);
  num("Popularity", a.pop, b.pop, 1, 0.1);
  num("Sharpness", a.sharp, b.sharp);
  num("Fatigue", a.fatigue, b.fatigue, 0, 0.5, false);
  if (w.career.mode === "fighter" && Math.abs(b.money - a.money) >= 1) out.push({ k: "Bank", v: `${b.money > a.money ? "+" : "−"}${money(Math.abs(b.money - a.money))}`, tone: b.money > a.money ? "good" : "bad" });
  for (const k of Object.keys(b.attrs) as AttrKey[]) {
    const d = b.attrs[k] - a.attrs[k];
    if (Math.abs(d) >= 0.05) out.push({ k: ATTR_INFO[k].name, v: `${sign(d, 1)} (${a.attrs[k].toFixed(1)} → ${b.attrs[k].toFixed(1)})`, tone: d > 0 ? "good" : "bad" });
  }
  for (const t of Object.keys(b.tech) as TechId[]) if ((b.tech[t] ?? 0) !== (a.tech[t] ?? 0)) out.push({ k: TECHNIQUES[t].name, v: `level ${a.tech[t] ?? 0} → ${b.tech[t]}`, tone: (b.tech[t] ?? 0) > (a.tech[t] ?? 0) ? "good" : "bad" });
  if (b.injury && b.injury !== a.injury) out.push({ k: "Injury", v: `${b.injury}, until ${fmtDate(f.injury!.until)}`, tone: "bad" });
  if (b.susp > a.susp && b.susp > w.day) out.push({ k: "Suspended", v: `until ${fmtDate(b.susp)}`, tone: "bad" });
  if (b.tainted > a.tainted && b.tainted > w.day) out.push({ k: "Positive-test risk", v: `until ${fmtDate(b.tainted)}`, tone: "warn" });
  if (a.rapport !== null && b.rapport !== null && Math.abs(b.rapport - a.rapport) >= 0.5) out.push({ k: "Matchmaker", v: `${sign(b.rapport - a.rapport)} (${rapportLabel(b.rapport).toLowerCase()} terms)`, tone: b.rapport > a.rapport ? "good" : "bad" });
  return out;
}

/** The story so far: each event, what was chosen and what came of it (the fighter page's timeline). */
export function addStory(w: World, f: Fighter, m: Message, pick: string, text: string): void {
  const fc = w.career.fc[f.id];
  if (!fc) return;
  const list = (fc.story ??= []);
  list.unshift({ day: w.day, title: m.subject, pick, text: text.length > 220 ? `${text.slice(0, 217)}...` : text });
  if (list.length > 200) list.length = 200;
}

// ---------- weeks later: the follow-ups ----------

interface Follow {
  days: number;
  run: (w: World, f: Fighter, fc: FighterCareer, data: Record<string, string | number>) => { subject: string; body: string; facts?: Fact[] } | null;
}

function mor(f: Fighter, fc: FighterCareer, d: number): Fact {
  moraleBump(f, fc, d);
  return { k: "Morale", v: `${d > 0 ? "+" : "−"}${Math.abs(d)}`, tone: d > 0 ? "good" : "bad" };
}

function popUp(f: Fighter, d: number): Fact {
  addPop(f, d);
  return { k: "Popularity", v: `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)}`, tone: d > 0 ? "good" : "bad" };
}

function cash(w: World, f: Fighter, amount: number, what: string): Fact | null {
  if (w.career.mode !== "fighter" || !amount) return null;
  ledger(w, { amount, what, cat: "sponsor", fighter: f.id });
  return { k: "Bank", v: `${amount > 0 ? "+" : "−"}${money(Math.abs(amount))}`, tone: amount > 0 ? "good" : "bad" };
}

const FOLLOWS: Record<string, Follow> = {
  "supplement:take": {
    days: 121,
    run: (w, f, fc) =>
      (f.susp ?? 0) > w.day ? null : { subject: "The four months are up", body: `No test came back positive. The tub is empty, and nobody at the gym is asking where to buy another. You got away with it, this time.`, facts: [mor(f, fc, 2)] },
  },
  "supplement:test": {
    days: 14,
    run: (w, f, fc) => ({ subject: "The training partner asks about the lab", body: "The training partner who swore by the powder wants to know what the lab said. Whatever the answer, half the gym has stopped taking it.", facts: [mor(f, fc, 1)] }),
  },
  "fans:go": {
    days: 21,
    run: (w, f) => ({ subject: "The fan club's video", body: "The fan club puts out a video of the meet-and-greet: the queue, the signed gloves, a kid who wouldn't let go of the belt replica. It does better than anything they have posted.", facts: [popUp(f, 0.3)] }),
  },
  "hospital:visit": {
    days: 35,
    run: (w, f, fc) => ({ subject: "A letter from the ward", body: `A letter in a child's handwriting, with a drawing of you in the cage holding a belt. "I'm out of hospital now. I watched your fight." It goes up on the gym wall.`, facts: [mor(f, fc, 3)] }),
  },
  "hospital:donate": {
    days: 60,
    run: (w, f) => ({ subject: "The new playroom opens", body: `The donation paid for part of a new playroom on the children's ward. There's a small plaque by the door with your name on it, and a photo in the local paper.`, facts: [popUp(f, 0.3)] }),
  },
  "viral:merch": {
    days: 30,
    run: (w, f) => {
      const amount = Math.round((300 + f.pop * 40) / 50) * 50;
      const c = cash(w, f, amount, "T-shirt sales, the final count");
      return { subject: "T-shirt sales: the final count", body: `The shirts from the viral clip have sold out twice. The final count from the printer: ${money(amount)} after costs.`, facts: c ? [c] : [] };
    },
  },
  "podcast:open": {
    days: 18,
    run: (w, f) => ({ subject: "The podcast clip keeps going", body: "Two weeks on, the clip from the podcast is still doing the rounds: other shows are reacting to it, and people who never watched a fight of yours now know the name.", facts: [popUp(f, 0.3)] }),
  },
  "shadysponsor:take": {
    days: 110,
    run: (w, f, fc) => {
      const bad = (f.id.length + w.day) % 2 === 0;
      if (bad) return { subject: "The sponsor is in the news", body: "The sponsor with a reputation is in the news for the wrong reasons, and the articles mention the fighters it paid. Your name is in the third paragraph.", facts: [popUp(f, -0.5), mor(f, fc, -2)] };
      const c = cash(w, f, 1500, "The sponsor renews");
      return { subject: "The sponsor renews", body: "The sponsor nobody trusted pays on time again, and quietly renews for another six months.", facts: c ? [c] : [] };
    },
  },
  "family:home": {
    days: 30,
    run: (w, f, fc) => ({ subject: "Things are better at home", body: "A month on, things at home are steadier. The trip was the right call: everyone says so, and the training has been better for it.", facts: [mor(f, fc, 3)] }),
  },
  "family:stay": {
    days: 30,
    run: (w, f, fc) => ({ subject: "A calmer call from home", body: "Another call from home, calmer this time. It worked out without you there. It still sits a little heavy.", facts: [mor(f, fc, 1)] }),
  },
  "documentary:camp": {
    days: 150,
    run: (w, f, fc) => ({ subject: "The documentary airs", body: `The documentary about the camp is out. The early mornings, the cut, the fight. People who have never watched MMA are writing to you about it.`, facts: [popUp(f, 1.2), mor(f, fc, 2)] }),
  },
  "celebrity:yes": {
    days: 40,
    run: (w, f) => ({ subject: "The celebrity posts the session", body: "The famous visitor posts a video of the session, sweating and laughing, with your name in the caption. Millions of people who don't watch fights see it.", facts: [popUp(f, 0.6)] }),
  },
  "gamecover:yes": {
    days: 180,
    run: (w, f) => ({ subject: "The game comes out", body: `The game is out, with you on the cover. It's in shop windows and on adverts at bus stops; kids at the gym pick you in it and lose on purpose.`, facts: [popUp(f, 0.8)] }),
  },
  "baby:home": {
    days: 60,
    run: (w, f, fc) => ({ subject: "Sleepless nights, happy ones", body: "Two months of broken sleep. The baby is well, the house is loud, and the gym has a new picture on the wall.", facts: [mor(f, fc, 2)] }),
  },
  "wedding:big": {
    days: 120,
    run: (w, f, fc) => ({ subject: "The wedding", body: "The big wedding happens: family from everywhere, teammates in suits, a first dance that nobody will let you forget.", facts: [mor(f, fc, 5), popUp(f, 0.3)] }),
  },
  "wedding:small": {
    days: 60,
    run: (w, f, fc) => ({ subject: "The wedding", body: "A small wedding, the people who matter, back in the gym on Monday.", facts: [mor(f, fc, 4)] }),
  },
  "emergency:home": {
    days: 21,
    run: (w, f, fc) => ({ subject: "Steadier at home", body: "Three weeks on, the worst has passed at home. Nobody regrets the time away.", facts: [mor(f, fc, 3)] }),
  },
  "hometown:go": {
    days: 21,
    run: (w, f) => ({ subject: `A mural in ${f.hometown}`, body: `Somebody painted a mural of you on a wall in ${f.hometown}, from a photo taken on the day. It's the background of half the town's pictures now.`, facts: [popUp(f, 0.4)] }),
  },
  "sponsorwar:brand": {
    days: 180,
    run: (w, f) => {
      const c = cash(w, f, 3000, "The brand sponsor renews");
      return { subject: "The brand renews", body: "Six months on, the brand you picked over the money renews, with a little more, and a shoot for its new line.", facts: c ? [c] : [] };
    },
  },
  "sibling:gym": {
    days: 180,
    run: (w, f, fc) => ({ subject: "Your sibling's first bout", body: "Your sibling has the first amateur bout, with you in the corner. Win or lose, they walk out of the cage wanting the next one.", facts: [mor(f, fc, 3)] }),
  },
  "sparclash:spar": {
    days: 45,
    run: (w, f, fc) => ({ subject: "The gym after the sparring war", body: "A month and a half on, the gym has picked sides. The coaches pair you apart, and every session with that group of teammates is a little colder.", facts: [mor(f, fc, -1)] }),
  },
  "fixer:block": {
    days: 50,
    run: (w, f, fc, data) => {
      // Not every fixer is caught.
      if ((f.id.length + w.day) % 2 === 0) return null;
      const promo = typeof data.promo === "string" ? (data.promo as PromoId) : null;
      if (promo) adjustRapport(w, f, promo, -1, "Never reported an approach to fix a fight");
      return {
        subject: "The investigators call",
        body: `The people who offered money to lose a fight have been caught, and your number is in their phone. The investigators want to know why it was never reported. Nobody thinks the money was taken; ${promo ? the(promo) : "the promotion"} still wishes somebody had said something.`,
        facts: [mor(f, fc, -1), ...(promo ? [{ k: "Promotion", v: "Likes you a little less", tone: "bad" as const }] : [])],
      };
    },
  },
  "fixer:report": {
    days: 90,
    run: (w, f, fc) => ({ subject: "Charges in the fixing case", body: "Two men are charged over the approach that was reported. The integrity team sends a short note: thank you, again.", facts: [mor(f, fc, 2)] }),
  },
  "burnout:psych": {
    days: 60,
    run: (w, f, fc) => ({ subject: "Two months of sessions", body: "Two months with the sports psychologist. The coaches have stopped asking whether everything is all right; the answer shows in the gym.", facts: [mor(f, fc, 2)] }),
  },
  "homeflood:go": {
    days: 40,
    run: (w, f) => ({ subject: `A letter from ${f.hometown}`, body: `The town hall in ${f.hometown} writes: the houses that were cleared are lived in again, and the school wants you back to open its new gym floor.`, facts: [popUp(f, 0.3)] }),
  },
  "hacked:own": {
    days: 30,
    run: (w, f, fc, data) => {
      const t = typeof data.t === "string" ? w.fighters[data.t] : undefined;
      if (!t) return null;
      return { subject: `${t.surname} answers`, body: `A month on, ${fullName(t)} finally answers the hacked posts on a podcast: "Hacked? Sure. Then why stand by it?" The clip does the rounds. Nobody believes the feud is going away.`, facts: [popUp(f, 0.3)] };
    },
  },
  "badclip:sorry": {
    days: 30,
    run: (w, f) => ({ subject: "The apology, a month on", body: "A month on, the clip is forgotten by most, and the apology is what people quote when it comes up.", facts: [popUp(f, 0.3)] }),
  },
};

/** After an event's answer: the follow-up, if there is one, waits its weeks. */
export function scheduleFollow(w: World, f: Fighter, ev: string, opt: string, data: Record<string, string | number>): void {
  const fol = FOLLOWS[`${ev}:${opt}`];
  const fc = w.career.fc[f.id];
  if (!fol || !fc) return;
  (fc.follow ??= []).push({ day: w.day + fol.days, key: `${ev}:${opt}`, data });
}

/** Weekly: the follow-ups that are due. */
export function followWeekly(w: World): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc?.follow?.length) continue;
    const due = fc.follow.filter((x) => x.day <= w.day);
    if (!due.length) continue;
    fc.follow = fc.follow.filter((x) => x.day > w.day);
    if (f.status !== "active") continue;
    for (const x of due) {
      const fol = FOLLOWS[x.key];
      const out = fol?.run(w, f, fc, x.data ?? {});
      if (!out) continue;
      notify(w, { kind: "life", fighter: f.id, from: "Follow-up", subject: out.subject, body: out.body, facts: out.facts?.length ? out.facts : undefined });
      const fcs = (fc.story ??= []);
      fcs.unshift({ day: w.day, title: readerWords(w, f, out.subject), pick: "", text: readerWords(w, f, out.body) });
    }
  }
}

export type { MessageAction };
