// Fight night around the fight: the walkout and the crowd, the broadcast booth's call, and the
// judges' cards when they go wrong (a controversial decision, the appeal, the rematch call).

import { clamp, money } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import { endKind, type FightOutcome } from "../engine/sim";
import type { Bout, Fighter, Message, Method, World } from "../model/types";
import { addNews, fullName, rankOf, recordText, touch } from "../world/core";
import { stakeLabel } from "../world/belts";
import { notify } from "./inbox";
import { ledger } from "./money";
import { fansIn } from "./fans";
import { checkRecords } from "../world/legacy";
import { youOr } from "./clientwords";

export type Walkout = "calm" | "crowd" | "stare";

export const WALKOUTS: { v: Walkout; label: string; what: string }[] = [
  { v: "calm", label: "Walk out calm", what: "Headphones on, eyes down: the plan stays in the head. A little sharper at the start." },
  { v: "crowd", label: "Play to the crowd", what: "Slap the hands, soak it up: the fans remember it, win or lose." },
  { v: "stare", label: "Stare across the cage", what: "Make the other side feel it before the bell. It rattles some fighters, and builds the bad blood." },
];

/** How the arena takes a fighter: home, a following, nobody's, or against them. */
export function crowdFor(w: World, b: Bout, f: Fighter): { mood: "home" | "warm" | "cold" | "hostile"; text: string } {
  const ev = w.events[b.ev];
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const here = ev?.country;
  if (here && f.country === here) return { mood: "home", text: `${ev!.city} is on its feet before the music starts: a home crowd, and the judges hear it too.` };
  // A following built here over the years (career/fans.ts): flags in the stands, even abroad.
  const fans = here ? fansIn(w, f, here) : 0;
  if (opp && here && opp.country === here) {
    if (fans >= 55) return { mood: "warm", text: `${ev!.city} is here for ${opp.surname}, but not all of it: ${w.career.mode === "manager" ? `${f.surname}'s` : "your"} fans from the fights here make themselves heard.` };
    return { mood: "hostile", text: `${ev!.city} is here for ${opp.surname}. The boos start with the first bars of the walkout song.` };
  }
  if (fans >= 50 && ev) return { mood: "warm", text: `${ev.city} remembers ${w.career.mode === "manager" ? f.surname : "you"}: flags in the stands and the song sung back, a following built here fight by fight.` };
  if (f.pop >= 55) return { mood: "warm", text: `A big name walking out: the arena knows the song and sings along.` };
  if (f.pop >= 30) return { mood: "warm", text: `A good part of the arena knows who this is: some cheers, a few flags.` };
  return { mood: "cold", text: `Polite applause from the early crowd: most of them came for the main event.` };
}

export function setWalkout(w: World, b: Bout, f: Fighter, v: Walkout): void {
  const side = b.a === f.id ? "a" : "b";
  b.walkout = { ...(b.walkout ?? {}), [side]: v };
  touch(w);
}

/** How a fighter walks out: the way picked, and for one of yours nobody picked for, calm, as the page shows it. */
export const walkoutOf = (b: Bout, f: Fighter): Walkout | undefined => b.walkout?.[b.a === f.id ? "a" : "b"] ?? (f.ctrl ? "calm" : undefined);

/** The walkout's effect on the night: calm sharpens, a stare across the cage rattles the other side. */
export function walkoutPrep(b: Bout, f: Fighter): number {
  const side = b.a === f.id ? "a" : "b";
  const mine = walkoutOf(b, f);
  const theirs = b.walkout?.[side === "a" ? "b" : "a"];
  return (mine === "calm" ? 0.04 : 0) - (theirs === "stare" ? 0.03 : 0);
}

// ---------- the booth ----------

const BOOTH = ["Dan Carver", "Mick Rhodes"] as const;

/** The booth's call before the bell: two voices, the stakes, the records, the line. */
export function boothIntro(w: World, b: Bout): { who: string; text: string }[] {
  const A = w.fighters[b.a];
  const B = w.fighters[b.b];
  const ev = w.events[b.ev];
  const out: { who: string; text: string }[] = [];
  const stake = stakeLabel(b, true);
  const ra = rankOf(w, A);
  const rb = rankOf(w, B);
  const tag = (f: Fighter, r: number | null) => `${f.surname}, ${recordText(f)}${r === 0 ? ", the champion" : r ? `, ranked #${r}` : ""}${f.streak >= 3 ? `, on ${f.streak} straight` : f.streak <= -2 ? `, needing a win after ${-f.streak} losses` : ""}`;
  out.push({ who: BOOTH[0], text: `${stake ? `${stake}. ` : ""}${tag(A, ra)}. Across the cage, ${tag(B, rb)}.${ev ? ` Live from ${ev.venue}, ${ev.city}.` : ""}` });
  const fav = b.odds === undefined ? null : b.odds >= 0.5 ? A : B;
  const p = b.odds === undefined ? 0.5 : Math.max(b.odds, 1 - b.odds);
  const facts: string[] = [];
  if (fav && p >= 0.72) facts.push(`The books have ${fav.surname} a heavy favourite. Big favourites lose in this sport more than people think.`);
  else if (fav && p <= 0.56) facts.push(`The line is close to even: nobody in Vegas wants to call this one.`);
  const fcA = w.career.fc[A.id];
  const fcB = w.career.fc[B.id];
  if (fcA?.nemesis?.id === B.id && !fcA.nemesis.beaten) facts.push(`${B.surname} has had ${A.surname}'s number. That's the story of this fight.`);
  else if (fcB?.nemesis?.id === A.id && !fcB.nemesis.beaten) facts.push(`${A.surname} has had ${B.surname}'s number. That's the story of this fight.`);
  const heat = Math.max(fcA?.rivals?.[B.id]?.heat ?? 0, fcB?.rivals?.[A.id]?.heat ?? 0);
  if (heat >= 60) facts.push(`There's real dislike here. Watch the touch of gloves, if there is one.`);
  const sig = (f: Fighter) => w.career.fc[f.id]?.signature;
  const sg = sig(A) ?? sig(B);
  if (sg) facts.push(`And remember the ${sg.name}: if it lands, it's over.`);
  // Two heavyweights can be fifty pounds apart: speed against size is the story of the fight.
  const lb = b.div === "HW" && !b.limit ? (b.weighIn ? b.weighIn.a - b.weighIn.b : A.walk - B.walk) : 0;
  if (Math.abs(lb) >= 18) {
    const [big, light] = lb > 0 ? [A, B] : [B, A];
    facts.push(`${light.surname} gives away ${Math.round(Math.abs(lb))} pounds tonight. ${light.surname} is the quicker one, and the longer it goes the better that is. ${big.surname} only needs to land.`);
  }
  if (A.div !== b.div || B.div !== b.div) facts.push(`A weight class apart, too: ${DIVISIONS[b.div].name.toLowerCase()} for this one.`);
  if (ev?.special === "stadium") facts.push(`Look at this crowd. A stadium. Nobody here will forget tonight.`);
  if (!facts.length) facts.push(`${PROMOTIONS[b.promo].short} matchmaking at its best: a fight where both have a clear way to win.`);
  out.push({ who: BOOTH[1], text: facts.slice(0, 2).join(" ") });
  return out;
}

/** The booth on the result. */
export function boothCall(w: World, b: Bout, res: { winner: "a" | "b" | null; method: Method; detail?: string; round: number; verdict?: string }): string {
  if (!res.winner) return `${BOOTH[0]}: "A draw. Neither of them will be happy with that."`;
  const W = w.fighters[res.winner === "a" ? b.a : b.b];
  const L = w.fighters[res.winner === "a" ? b.b : b.a];
  const up = b.odds !== undefined && (res.winner === "a" ? b.odds : 1 - b.odds) < 0.35;
  const end = endKind(res.method, res.detail ?? "");
  if (end === "injury") return `${BOOTH[1]}: "Nobody wants it to end like that. An injury stops it in round ${res.round}, and ${W.surname} gets the win."`;
  if (end === "doctor") return `${BOOTH[1]}: "The doctor says that's enough. The cut ends it after round ${res.round}, and ${W.surname} gets the win."`;
  if (end === "corner") return `${BOOTH[1]}: "${L.surname}'s corner has seen enough after round ${res.round}. It takes courage to make that call. ${W.surname} wins it."`;
  if (res.method === "KO" || res.method === "TKO") return `${BOOTH[0]}: "${up ? "UPSET! " : ""}${W.surname} puts ${L.surname} away in round ${res.round}! It's all over!"`;
  if (res.method === "SUB") return `${BOOTH[1]}: "${up ? "What an upset! " : ""}The tap! ${W.surname} finds the submission in round ${res.round}."`;
  if (res.verdict === "split") return `${BOOTH[1]}: "A split decision for ${W.surname}. I'm not sure the arena agrees."`;
  return `${BOOTH[0]}: "${W.surname} takes the decision${up ? ", and that's an upset" : ""}. A clear night's work."`;
}

// ---------- the cards ----------

const sum = (o: FightOutcome, i: 0 | 1) => o.stats[i].sigL;

/** A decision where the loser landed clearly more, or a split one close on the strikes. */
export function controversial(o: FightOutcome): boolean {
  if (o.method !== "DEC" || !o.winner) return false;
  const wi = o.winner === "a" ? 0 : 1;
  const ws = sum(o, wi as 0 | 1);
  const ls = sum(o, (1 - wi) as 0 | 1);
  const tds = o.stats[wi].tdL ?? 0;
  return (ls >= ws * 1.18 + 6 && tds <= 2) || (o.verdict === "split" && ls >= ws);
}

export function verdictAfterFight(w: World, b: Bout, o: FightOutcome): void {
  if (!controversial(o)) return;
  const tier = PROMOTIONS[b.promo].tier;
  if (tier === "amateur") return;
  const W = w.fighters[o.winner === "a" ? b.a : b.b];
  const L = w.fighters[o.winner === "a" ? b.b : b.a];
  const ev = w.events[b.ev];
  addNews(w, { kind: "result", promo: b.promo, ev: b.ev, fighters: [W.id, L.id], big: tier === "major" || tier === "league", text: `Controversy at ${ev?.name ?? "the card"}: ${fullName(W)} gets the ${o.verdict ?? ""} decision over ${fullName(L)}, who landed ${sum(o, o.winner === "a" ? 1 : 0)} significant strikes to ${sum(o, o.winner === "a" ? 0 : 1)}. The scorecards are trending.`.replace("the  decision", "the decision") });
  if (L.ctrl) {
    // An agency pays its share of the lawyers, as it does of a camp.
    const client = w.career.mode === "manager";
    const fee = Math.round(((tier === "major" ? 15_000 : tier === "league" ? 8_000 : 3_000) * (client ? 0.35 : 1)) / 50) * 50;
    notify(w, {
      kind: "result",
      fighter: L.id,
      ref: `verdict:${b.id}`,
      from: "The team",
      subject: "Robbed?",
      body: `${youOr(w, L)} landed more than ${fullName(W)}, ${sum(o, o.winner === "a" ? 1 : 0)} to ${sum(o, o.winner === "a" ? 0 : 1)}, and still lost the ${o.verdict ?? ""} decision. The media is on ${client ? "the fighter's" : "your"} side. An appeal to the commission costs ${client ? `the agency ${money(fee)} as its share` : money(fee)} and rarely works, but it has. Or ask for the rematch while everyone is talking.`,
      data: { bout: b.id, fee },
      actions: [
        { id: "verdict:appeal", label: `Appeal (${money(fee)})`, hint: "About one in eight ends in a no contest, and the loss comes off the record." },
        { id: "verdict:rematch", label: "Call for the rematch", primary: true, hint: `${W.surname} is the name the matchmaker hears for the next eight months.` },
        { id: "verdict:move", label: "Move on", hint: "Nothing changes: the loss stays, and so does the public's sympathy." },
      ],
    });
    L.pop = clamp(L.pop + 1.5, 0, 100);
  }
  if (W.ctrl) W.pop = clamp(W.pop - 1, 0, 100);
}

/** The appeal: about one in eight is overturned to a no contest. */
export function answerVerdict(w: World, m: Message, action: string): string {
  const b = w.bouts[String(m.data?.bout)];
  const L = m.fighter ? w.fighters[m.fighter] : null;
  if (!b || !b.res || !L) return "";
  const W = w.fighters[b.a === L.id ? b.b : b.a];
  if (action === "verdict:move") return "On to the next one.";
  if (action === "verdict:rematch") {
    const fc = w.career.fc[L.id];
    if (fc) fc.callout = { target: W.id, until: w.day + 240 };
    addNews(w, { kind: "other", fighters: [L.id, W.id], text: `${fullName(L)} wants ${fullName(W)} again after the disputed decision: "Everyone saw who won that fight."` });
    return `The rematch call is out. The matchmaker knows ${W.surname} is the name.`;
  }
  const fee = Number(m.data?.fee ?? 0);
  ledger(w, { amount: -fee, what: "Appeal to the athletic commission", cat: "fees", fighter: L.id });
  const won = (b.id.charCodeAt(b.id.length - 1) + w.day) % 8 === 0;
  if (!won) return "The commission reviewed it and the result stands. It was worth asking.";
  // Overturned: a no contest, the records put right.
  const winSide = b.res.winner;
  const wr = W.rec;
  const lr = L.rec;
  wr.w = Math.max(0, wr.w - 1);
  wr.decW = Math.max(0, wr.decW - 1);
  wr.nc = (wr.nc ?? 0) + 1;
  lr.l = Math.max(0, lr.l - 1);
  lr.decL = Math.max(0, lr.decL - 1);
  lr.nc = (lr.nc ?? 0) + 1;
  b.res = { ...b.res, winner: null, method: "NC", detail: "Overturned on appeal", verdict: undefined };
  void winSide;
  // A win that counted toward a record doesn't any more.
  checkRecords(w, b.promo, undefined, true);
  addNews(w, { kind: "result", promo: b.promo, fighters: [L.id, W.id], big: true, text: `The athletic commission overturns ${fullName(W)}'s decision over ${fullName(L)}: a scoring error on the cards. It goes in the books as a no contest.` });
  touch(w);
  return "Overturned! The loss is wiped: a no contest.";
}

/** After the fight: playing to the crowd earns fans. */
export function walkoutAfter(w: World, b: Bout, o: FightOutcome): void {
  for (const side of ["a", "b"] as const) {
    if (b.walkout?.[side] !== "crowd") continue;
    const f = w.fighters[side === "a" ? b.a : b.b];
    if (f) f.pop = clamp(f.pop + (o.winner === side ? 2 : 1), 0, 100);
  }
}
