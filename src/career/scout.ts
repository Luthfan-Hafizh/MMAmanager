// The scout (roadmap item 11, team-and-camp.md stage 3): each camp's report on the opponent, what
// kind of fighter, how he fights, the weak spot, whether he fades, and the habits on tape, each line
// marked sure, likely or a hunch. A report can be wrong, and a wrong line sounds as sure as a right
// one: the confidence is the scout's feel for the tape he had, never the truth.
//
// Who writes it: your own scout (paid by the camp), the gym's analyst on Easy and Normal, or on
// Hard and Very hard nobody but you, from the tape you watch. It arrives as a first read in the camp's
// first week, an update mid-camp and the final report in fight week.
//
// What it does: the camp prepares for what it says (a right line sharpens it, a wrong one sends it
// the wrong way), the partners copy the kind of fighter it names, and on
// Easy and Normal the coach builds the plan from it. Watching his fights yourself can confirm or
// contradict a line; your read wins where you have one.

import type { Bout, Camp, Fighter, StaffMember, World } from "../model/types";
import { forOpponent } from "../engine/plan";
import { hashString } from "../core/rng";
import { clamp, money } from "../core/util";
import { fullName } from "../world/core";
import { PROMOTIONS } from "../data/promotions";
import { TELLS, tellsOf, type TellId } from "../engine/planfit";
import type { FightPlan } from "../engine/plan";
import { APPROACH_NAMES, peekIntel, tapesOf, truthOf, TYPE_NAMES, WEAK_NAMES, type Approach, type FighterType, type WeakSpot } from "./intel";
import { difficultyOf, studyGame } from "./difficulty";
import { staffName } from "./people";
import { ledger } from "./money";
import { notify } from "./inbox";
import { cantPay } from "./bank";

export type Sure = "sure" | "likely" | "hunch";
export const SURE_NAMES: Record<Sure, string> = { sure: "Sure", likely: "Likely", hunch: "A hunch" };

export type LineKey = "type" | "approach" | "weak" | "fades";
export const LINE_NAMES: Record<LineKey, string> = { type: "What kind of fighter", approach: "How he fights", weak: "The weak spot", fades: "Late in fights" };

export interface ReportLine {
  k: LineKey;
  /** What the report says, in words. */
  says: string;
  sure: Sure;
  /** The scout's own chance of being right, 0..1 (what the camp believes). */
  p: number;
  /** Whether it is right: never shown before the fight. */
  right: boolean;
  /** Your own read from the tape, where you have one: it agrees, or it says what's true. */
  mine?: { agrees: boolean; says: string };
}

export interface ReportHabit {
  tell: TellId;
  sure: Sure;
  /** A habit he really has; a false one is a misread. */
  real: boolean;
  /** Found by you in the film room. */
  mine?: boolean;
}

export interface CampReport {
  stage: 0 | 1 | 2;
  by: string;
  you: boolean;
  lines: ReportLine[];
  habits: ReportHabit[];
  /** How much tape there was, 0..1. */
  footage: number;
}

/** Who writes a fighter's reports: your own scout, the gym's analyst, or you. */
export interface Scout {
  name: string;
  n: [number, number, number];
  own: StaffMember | null;
  you: boolean;
}

export function scoutOf(w: World, f: Fighter): Scout {
  const fc = w.career.fc[f.id];
  const p = fc?.team?.scout && !fc.camp?.noScout ? fc.staff?.scout : undefined;
  if (p) return { name: staffName(p), n: p.n, own: p, you: false };
  const d = difficultyOf(w);
  // Easy: a good analyst comes with the gym; Normal, a fair one.
  if (d === "easy") return { name: "The gym's analyst", n: [14, 13, 12], own: null, you: false };
  if (d === "normal") return { name: "The gym's analyst", n: [10, 9, 8], own: null, you: false };
  // Hard and Very hard: nobody reads him for you. Your own read, as sharp as the fight IQ.
  return { name: "Your own read", n: [clamp(Math.round(f.attrs.fightIQ * 0.6), 1, 13), 4, 1], own: null, you: true };
}

/** How often a scout with these numbers gets a line right in the final report, with a fair amount of tape. */
export function scoutHit(n: [number, number, number]): number {
  return clamp(0.4 + n[0] * 0.022 + 0.12 + 0.1, 0.3, 0.96);
}

/** Where the camp is in the scout's work: 0 the first read, 1 the mid-camp update, 2 the final report. */
export function reportStage(w: World, camp: Camp, b: Bout): 0 | 1 | 2 {
  const days = b.day - w.day;
  if (days <= 7) return 2;
  const len = Math.max(7, b.day - camp.start);
  return len >= 21 && days <= len / 2 ? 1 : 0;
}

/** How much tape there is on him, 0..1: his fights, filmed more the bigger the stage; the network finds the rest. */
function footageOf(w: World, opp: Fighter, s: Scout): number {
  const it = peekIntel(w, opp.id);
  if (s.you) return clamp(((it?.tapes.length ?? 0) + (it?.reel ? 0.5 : 0)) / 4, 0, 1);
  const tier = opp.promo ? PROMOTIONS[opp.promo].tier : "local";
  const filmed = tier === "major" || tier === "league" ? 1 : tier === "regional" || tier === "tryout" ? 0.75 : 0.45;
  const pro = opp.rec.w + opp.rec.l + opp.rec.d;
  const tape = Math.max(tapesOf(w, opp).length, Math.min(8, pro) * filmed);
  return clamp((tape + s.n[2] * 0.3) / 6, 0.1, 1);
}

const unit = (key: string) => (hashString(key) % 10000) / 10000;
const sureOf = (c: number): Sure => (c >= 0.8 ? "sure" : c >= 0.62 ? "likely" : "hunch");
/** How hard each line is to read: the kind of fighter shows, the weak spot hides. */
const EASE: Record<LineKey, number> = { type: 0.06, approach: -0.04, weak: -0.08, fades: 0 };

function pickOther<T>(all: T[], truth: T, key: string): T {
  const rest = all.filter((x) => x !== truth);
  return rest[hashString(key) % rest.length];
}

/** The fighter a report is about, in a camp for this bout. */
export function campReport(w: World, f: Fighter, opp: Fighter, b: Bout, stage: 0 | 1 | 2): CampReport {
  const s = scoutOf(w, f);
  const foot = footageOf(w, opp, s);
  const short = !!b.shortNotice && b.sub === f.id;
  const who = s.own ? s.own.id : s.you ? "you" : "gym";
  const key = `${b.id}:${opp.id}:${who}`;
  const truth = truthOf(opp);
  const it = peekIntel(w, opp.id);
  const watched = (it?.tapes.length ?? 0) + (it?.reel ? 1 : 0);
  const lines: ReportLine[] = [];
  // Nothing watched, nobody to watch it: no report, only what the numbers show.
  if (!(s.you && foot <= 0)) {
    for (const k of ["type", "approach", "weak", "fades"] as LineKey[]) {
      const p = clamp(0.4 + s.n[0] * 0.022 + foot * 0.2 + stage * 0.05 - (short ? 0.05 : 0) + EASE[k], 0.3, 0.96);
      // The same draw at every stage: as the read improves a wrong line can come right, a right one stays right.
      const right = unit(`${key}:${k}`) < p;
      const says =
        k === "type" ? TYPE_NAMES[right ? truth.type : pickOther(Object.keys(TYPE_NAMES) as FighterType[], truth.type, `${key}:x:${k}`)]
        : k === "approach" ? APPROACH_NAMES[right ? truth.approach : pickOther(Object.keys(APPROACH_NAMES) as Approach[], truth.approach, `${key}:x:${k}`)]
        : k === "weak" ? WEAK_NAMES[right ? truth.weak : pickOther(Object.keys(WEAK_NAMES) as WeakSpot[], truth.weak, `${key}:x:${k}`)]
        : (right ? truth.fades : !truth.fades) ? "Fades" : "Keeps his pace";
      const line: ReportLine = { k, says, sure: sureOf(p + (unit(`${key}:c:${k}`) - 0.5) * 0.16), p, right };
      // Your own tape: a smart fighter who has watched him can check a line.
      if (watched > 0 && !s.you && unit(`${key}:me:${k}:${watched}`) < clamp(0.2 + f.attrs.fightIQ * 0.02 + watched * 0.08, 0, 0.85)) {
        const real = k === "type" ? TYPE_NAMES[truth.type] : k === "approach" ? APPROACH_NAMES[truth.approach] : k === "weak" ? WEAK_NAMES[truth.weak] : truth.fades ? "Fades" : "Keeps his pace";
        line.mine = { agrees: right, says: real };
      }
      lines.push(line);
    }
  }
  // The habits: the scout finds his real ones as the tape is watched; a thin read adds one that isn't there.
  const habits: ReportHabit[] = [];
  const seen = new Set(it?.seen ?? []);
  const real = tellsOf(opp);
  if (!s.you) {
    const q = clamp(0.2 + s.n[1] * 0.03 + foot * 0.25 + stage * 0.15 - (short ? 0.1 : 0), 0.05, 0.95);
    for (const t of real) if (!seen.has(t) && unit(`${key}:h:${t}`) < q) habits.push({ tell: t, sure: sureOf(q + (unit(`${key}:hc:${t}`) - 0.5) * 0.2), real: true });
    const avg = lines.length ? lines.reduce((a, l) => a + l.p, 0) / lines.length : 0.5;
    const fake = (Object.keys(TELLS) as TellId[]).filter((t) => !real.includes(t));
    if (fake.length && unit(`${key}:fake`) < (1 - avg) * (stage ? 0.9 : 0.6)) {
      const t = fake[hashString(`${key}:fk`) % fake.length];
      habits.push({ tell: t, sure: sureOf(avg - 0.1 + (unit(`${key}:fc`) - 0.5) * 0.16), real: false });
    }
  }
  // What you found yourself is on tape: sure, and true.
  for (const t of real) if (seen.has(t)) habits.push({ tell: t, sure: "sure", real: true, mine: true });
  return { stage, by: s.name, you: s.you, lines, habits, footage: foot };
}

/** The report for the camp under way: its stage today. */
export function reportNow(w: World, f: Fighter, b: Bout): CampReport | null {
  const camp = w.career.fc[f.id]?.camp;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  if (!camp || camp.bout !== b.id || !opp) return null;
  return campReport(w, f, opp, b, reportStage(w, camp, b));
}

/** A line as the camp works from it: your own read where you have one, the scout's otherwise. */
const lineRight = (l: ReportLine) => (l.mine ? true : l.right);
/** How many of the report's lines the camp went into the fight with right. */
export function reportScore(rep: CampReport): { right: number; of: number } {
  return { right: rep.lines.filter(lineRight).length, of: rep.lines.length };
}

/** A camp commits more to a sure line, less to a hunch. */
const WEIGHT: Record<Sure, number> = { sure: 1.2, likely: 1, hunch: 0.6 };

/**
 * The camp's preparation from the report, as the fight reads it (the truth: a right line helps, a
 * wrong one costs) or as the camp believes it (believed: each line counted at the scout's own odds).
 * About -0.15..0.15, twice that on Very hard.
 */
export function reportPrep(w: World, f: Fighter, opp: Fighter, b: Bout, believed = false, stage: 0 | 1 | 2 = 2): number {
  const rep = campReport(w, f, opp, b, stage);
  if (!rep.lines.length) return studyGame(w) ? -0.04 : 0;
  let v = 0;
  for (const l of rep.lines) {
    const p = l.mine ? 1 : l.p;
    v += 0.036 * WEIGHT[l.sure] * (believed ? 2 * p - 1 : lineRight(l) ? 1 : -1);
  }
  return clamp(v * (difficultyOf(w) === "veryhard" ? 2 : 1), -0.32, 0.32);
}

/** The report named the wrong kind of fighter: the partners the camp brought in fight like somebody else. */
export function reportMisread(w: World, f: Fighter, opp: Fighter, b: Bout): boolean {
  const l = campReport(w, f, opp, b, 2).lines.find((x) => x.k === "type");
  return !!l && !lineRight(l);
}

/** The habits the camp believes he has: the report's (true or not) and your own finds. */
export function believedTells(w: World, f: Fighter, opp: Fighter, b: Bout): TellId[] {
  const rep = reportNow(w, f, b);
  if (!rep) return [];
  return [...new Set(rep.habits.map((h) => h.tell))];
}

/**
 * The coach's plan from the report (Easy and Normal): the plan he would build anyway, turned
 * towards the weak spot and the pace the report names. Sure or likely lines only.
 */
export function planFromReport(plan: FightPlan, rep: CampReport, canWrestle: boolean): FightPlan {
  const p = { ...plan };
  const firm = (k: LineKey) => rep.lines.find((l) => l.k === k && l.sure !== "hunch");
  const weak = firm("weak");
  const said = weak?.mine && !weak.mine.agrees ? weak.mine.says : weak?.says;
  if (said === WEAK_NAMES.chin) { p.target = "head"; p.risk = clamp(p.risk + 1, -2, 2); }
  else if (said === WEAK_NAMES.cardio) { p.tempo = clamp(p.tempo + 1, -2, 2); if (p.target === "balanced") p.target = "body"; }
  else if (said === WEAK_NAMES.tdd && canWrestle) p.takedowns = Math.max(p.takedowns, 2);
  else if (said === WEAK_NAMES.legs) { p.target = "legs"; p.kicks = clamp(p.kicks + 1, -2, 2); }
  else if (said === WEAK_NAMES.subDef && canWrestle) p.top = "subs";
  else if (said === WEAK_NAMES.bottom && canWrestle) { p.top = "gnp"; p.takedowns = Math.max(p.takedowns, 2); }
  const fades = firm("fades");
  if (fades && (fades.mine ? fades.mine.says : fades.says) === "Fades") p.tempo = clamp(Math.max(p.tempo, 1), -2, 2);
  return p;
}

/** The report in a line or two of facts, for the inbox. */
function reportFacts(rep: CampReport, opp: Fighter): { k: string; v: string }[] {
  const he = (t: string) => forOpponent(t, opp.sex);
  const facts = rep.lines.map((l) => ({ k: he(LINE_NAMES[l.k]), v: `${he(l.says)} · ${SURE_NAMES[l.sure].toLowerCase()}` }));
  if (rep.habits.length) facts.push({ k: "On tape", v: he(rep.habits.map((h) => `${TELLS[h.tell].text} (${h.mine ? "you saw it" : SURE_NAMES[h.sure].toLowerCase()})`).join("; ")) });
  return facts;
}

/**
 * A camp's week: the scout's fee at the first, and each report as it comes (the first read, the
 * mid-camp update, the final) to the inbox.
 */
export function scoutWeek(w: World, f: Fighter, camp: Camp, b: Bout): void {
  if (w.career.mode !== "fighter") return;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  if (!opp) return;
  const own = scoutOf(w, f).own;
  const short = own?.fee && camp.scoutPaid !== own.id ? cantPay(w, own.fee) : null;
  // No money for the fee: this camp goes without the private scout.
  if (short) camp.noScout = true;
  const s = scoutOf(w, f);
  if (short) {
    notify(w, {
      kind: "camp",
      fighter: f.id,
      ref: b.id,
      from: "The bank",
      subject: `No money for ${staffName(own!)}'s report`,
      body: `${staffName(own!)} asks ${money(own!.fee!)} for a camp. ${short} This one goes on ${s.you ? "your own read of the tape" : "the read of the gym's analyst"}.`,
    });
  }
  if (s.own && camp.scoutPaid !== s.own.id) {
    camp.scoutPaid = s.own.id;
    if (s.own.fee) ledger(w, { amount: -s.own.fee, what: `Scout ${s.name}: the report on ${opp.surname}`, cat: "camp", fighter: f.id });
  }
  const stage = reportStage(w, camp, b);
  if ((camp.told ?? -1) >= stage) return;
  const before = camp.told !== undefined ? campReport(w, f, opp, b, camp.told) : null;
  camp.told = stage;
  const rep = campReport(w, f, opp, b, stage);
  if (s.you && !rep.lines.length && !rep.habits.length) return;
  // What changed since the last report: the lines the scout changed his mind on.
  const turned = before ? rep.lines.filter((l) => before.lines.find((x) => x.k === l.k)?.says !== l.says) : [];
  // The gym's analyst with nothing new to say doesn't write to say so: the report on the Fight page is up to date.
  // A scout you pay writes every time.
  if (stage > 0 && !turned.length && !s.own) return;
  const subject = stage === 0 ? `First read on ${fullName(opp)}` : stage === 1 ? `Mid-camp: the report on ${opp.surname}, updated` : `The final report on ${opp.surname}`;
  const lead = s.you
    ? "What you've taken from the tape so far."
    : stage === 0
      ? `${s.name === "The gym's analyst" ? "The gym's analyst" : s.name} has been through what tape there is${rep.footage < 0.35 ? ", which isn't much: most of it is hunches" : ""}.`
      : turned.length
        ? forOpponent(`Changed: ${turned.map((l) => `${LINE_NAMES[l.k].toLowerCase()}, now ${l.says.toLowerCase()}`).join("; ")}.`, opp.sex)
        : "The read holds.";
  const fee = s.own && stage === 0 && s.own.fee ? ` Fee for this camp: ${money(s.own.fee)}.` : "";
  notify(w, {
    kind: "training",
    fighter: f.id,
    ref: `scout:${b.id}:${stage}`,
    from: s.name,
    subject,
    body: `${lead}${fee} ${stage === 2 ? "The camp goes into fight week with it." : `The camp prepares for what it says: a wrong line sends it the wrong way. Watch ${opp.sex === "F" ? "her" : "his"} fights yourself to check it.`}`,
    facts: reportFacts(rep, opp),
  });
}
