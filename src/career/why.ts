// "Why did it go that way?" (roadmap item 15): after each of your fights, three to five lines,
// each a cause with its numbers: the plan, the gas tank, the cut, the night, the scout's report,
// the corner's changes, luck and the damage taken. The engine keeps what it already uses (the
// condition at every bell, the night's condition, the knockdown odds, the plan's changes); this
// reads them against each other and keeps the lines that moved the result most.

import { forOpponent, type FightPlan } from "../engine/plan";
import { endKind, type FightOutcome } from "../engine/sim";
import type { Bout, Camp, Fighter, RoundStat, World } from "../model/types";
import { WEAK_NAMES } from "./intel";
import { SURE_NAMES, type CampReport } from "./scout";
import { plural, withA, noticeText } from "../core/util";

export type WhyKind = "plan" | "gas" | "cut" | "night" | "scout" | "corner" | "luck" | "damage" | "striking" | "grappling" | "kd" | "judges" | "coach" | "end" | "brawl";

/** One cause, as kept with the career (career.whys, the last 20 fights). */
export interface WhyLine {
  k: WhyKind;
  text: string;
  /** For you, or against you. */
  tone: "good" | "bad";
}

/** A line with the reader's weight: how much it moved the result. */
interface Cand extends WhyLine {
  w: number;
}

/** Besides the fight: your side, the opponent's sex for the words, the camp's plan, the scout's last report, the fatigue going in. */
export interface WhyContext {
  me: 0 | 1;
  oppSex?: "M" | "F";
  plan?: FightPlan;
  report?: CampReport;
  fatigueIn?: number;
  /** The length of a round; five minutes unless told. */
  roundSec?: number;
}

type Outcome = Pick<FightOutcome, "winner" | "method" | "detail" | "round" | "rounds" | "rcards" | "sides"> & { time?: number };

const KEEP = 20;

const pct = (x: number) => `${Math.max(1, Math.round(x * 100))}%`;
const acc = (l: number, a: number) => `${a ? Math.round((l / a) * 100) : 0}%`;
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

function pron(sex?: "M" | "F") {
  const f = sex === "F";
  return { he: f ? "she" : "he", He: f ? "She" : "He", him: f ? "her" : "him", his: f ? "her" : "his", His: f ? "Her" : "His" };
}

const total = (rs: RoundStat[], k: keyof RoundStat) => rs.reduce((a, r) => a + (typeof r[k] === "number" ? (r[k] as number) : 0), 0);

/** The condition at the last bell that was recorded (a round ended by a finish has none). */
function lastAt(rs: RoundStat[], k: "st" | "lg" | "bd" | "hd"): number | undefined {
  for (let i = rs.length - 1; i >= 0; i--) {
    const v = rs[i][k];
    if (typeof v === "number") return Math.round(v);
  }
  return undefined;
}

/** The first round whose bell found this number under the line. */
function firstUnder(rs: RoundStat[], k: "st" | "lg" | "bd", line: number): number | undefined {
  for (let i = 0; i < rs.length; i++) {
    const v = rs[i][k];
    if (typeof v === "number" && v < line) return i + 1;
  }
  return undefined;
}

/** Who took round r on the judges' cards (1 this side, -1 the other, 0 even or not scored); a finish in it is a win. */
function roundFor(o: Outcome, r: number, side: 0 | 1): number {
  const card = o.rcards?.[r - 1];
  if (card?.length) {
    let a = 0;
    for (const c of card) {
      const [x, y] = c.split("-").map(Number);
      if (x > y) a++;
      else if (y > x) a--;
    }
    const s = Math.sign(a);
    return side === 0 ? s : -s;
  }
  if (o.round === r && o.winner) return (o.winner === "a") === (side === 0) ? 1 : -1;
  return 0;
}

/** A change of plan in words; null for the ones not worth a line (pace, a step back from the plan). */
function changeWords(what: string): string | null {
  switch (what) {
    case "td+":
      return "more takedowns";
    case "tdd":
      return "keeping it standing";
    case "legs":
      return "the legs";
    case "body":
      return "the body";
    case "head":
      return "the head";
    case "opening":
      return "hunting the openings";
    case "inside":
      return "fighting inside";
    case "outside":
      return "fighting at range";
    default:
      return null;
  }
}

/** The lines that moved this fight most, for side `me`: three to five, strongest first. */
export function readWhy(o: Outcome, x: WhyContext): WhyLine[] {
  const me = x.me;
  const them = (1 - me) as 0 | 1;
  const R = o.rounds ?? [];
  const n = R.length;
  if (!n || !o.sides) return [];
  const won = o.winner === (me === 0 ? "a" : "b");
  const lost = !!o.winner && !won;
  const mine = R.map((r) => r[me]);
  const theirs = R.map((r) => r[them]);
  const S = o.sides;
  const P = pron(x.oppSex);
  const out: Cand[] = [];
  const finish = o.method === "KO" || o.method === "TKO";

  // An ending nobody punched for: the injury, the doctor, the corner. It explains the result before anything else does.
  const end = endKind(o.method, o.detail);
  if (end === "injury") {
    const part = o.detail.split(" ")[0].toLowerCase();
    out.push({ k: "end", tone: won ? "good" : "bad", w: 9, text: `The fight ended on an injury: ${won ? P.his : "your"} ${part} went in round ${o.round}. Bad luck more than anything the plan did.` });
  } else if (end === "doctor") out.push({ k: "end", tone: won ? "good" : "bad", w: 9, text: won ? `The cut ended it: the doctor wouldn't let ${P.him} out for round ${o.round + 1}.` : `The cut ended it: the doctor wouldn't let you out for round ${o.round + 1}.` });
  else if (end === "corner") out.push({ k: "end", tone: won ? "good" : "bad", w: 9, text: won ? `${P.His} corner had seen enough after round ${o.round}.` : `Your corner had seen enough after round ${o.round}, with ${lastAt(mine, "hd") ?? "little"} left in the head.` });

  // The plan: what its main weapon did on the night.
  const p = x.plan;
  let planCovers: "legs" | "body" | null = null;
  // The plan's main weapon: heavy takedowns first, then a body or leg target, then any takedowns, then the striking.
  const wrestles = !!p && (p.takedowns >= 3 || (p.takedowns >= 2 && p.target !== "body" && p.target !== "legs"));
  if (p) {
    if (wrestles) {
      const tdL = total(mine, "tdL");
      const tdA = total(mine, "tdA");
      const ctrl = total(mine, "ctrl");
      if (tdA >= 3 && tdL / tdA < 0.35) out.push({ k: "plan", tone: "bad", w: 0.8 + 0.3 * (tdA - tdL), text: `${P.He} stuffed ${tdA - tdL} of the ${plural(tdA, "takedown")} the plan called for${ctrl >= 60 ? `, though you still had ${clock(ctrl)} of control` : ""}.` });
      else if (tdA && !tdL && ctrl >= 60) out.push({ k: "plan", tone: ctrl >= 150 ? "good" : "bad", w: 0.7 + ctrl / 150, text: `${tdA === 1 ? "The one takedown you tried didn't land" : `None of the ${tdA} takedowns you tried landed`}, and you had ${clock(ctrl)} of control all the same.` });
      else if (tdA) out.push({ k: "plan", tone: tdL >= 2 || ctrl >= 150 ? "good" : "bad", w: 0.7 + 0.4 * tdL + ctrl / 150, text: `The takedowns you planned: ${tdL} of ${tdA}, and ${clock(ctrl)} of control.` });
      else out.push({ k: "plan", tone: "bad", w: 0.9, text: "The plan called for takedowns, and none were tried." });
    } else if (p.target === "body") {
      planCovers = "body";
      const bodyL = total(mine, "body");
      const fade = firstUnder(theirs, "st", 45);
      out.push({ k: "plan", tone: bodyL >= 12 || fade ? "good" : "bad", w: 0.6 + bodyL / 12 + (fade ? 1 : 0), text: bodyL ? `The body work you planned landed ${plural(bodyL, "time")}.${fade ? ` ${P.His} gas tank went in round ${fade}.` : ""}` : "The body work you planned never landed." });
    } else if (p.target === "legs") {
      planCovers = "legs";
      const legL = total(mine, "leg");
      const lg = lastAt(theirs, "lg");
      const hurt = lg !== undefined && lg < 65;
      out.push({ k: "plan", tone: legL >= 10 || hurt ? "good" : "bad", w: 0.6 + legL / 10 + (hurt ? 1 : 0), text: legL ? `The leg kicks you planned landed ${legL}${hurt ? `; ${P.his} legs were at ${lg} by the end` : ""}.` : "The leg kicks you planned never landed." });
    } else {
      const a = total(mine, "sigL");
      const b = total(theirs, "sigL");
      out.push({ k: "plan", tone: a >= b ? "good" : "bad", w: 0.5 + Math.abs(a - b) / 15, text: a >= b ? `The plan won the striking: ${a} significant strikes landed to ${P.his} ${b}.` : `${P.He} won the striking the plan was built on: ${b} significant strikes to your ${a}.` });
    }
  }

  // The gas tank: whose went first, and how far apart they were at the last bell.
  if (n >= 2) {
    const myEnd = lastAt(mine, "st");
    const hisEnd = lastAt(theirs, "st");
    const myFade = firstUnder(mine, "st", 40);
    const hisFade = firstUnder(theirs, "st", 40);
    if (myEnd !== undefined && hisEnd !== undefined) {
      if (myFade && (!hisFade || myFade < hisFade) && hisEnd - myEnd >= 12)
        out.push({ k: "gas", tone: "bad", w: 1 + (hisEnd - myEnd) / 12, text: `Your gas tank went first, in round ${myFade}: ${myEnd} left at the last bell, ${P.his} ${hisEnd}.${x.fatigueIn !== undefined && x.fatigueIn >= 50 ? ` You came in at fatigue ${Math.round(x.fatigueIn)}; under 45 is fresh.` : ""}` });
      else if (hisFade && (!myFade || hisFade < myFade) && myEnd - hisEnd >= 12)
        out.push({ k: "gas", tone: "good", w: 1 + (myEnd - hisEnd) / 12, text: `${P.His} gas tank went first, in round ${hisFade}: ${hisEnd} left at the last bell, yours ${myEnd}.` });
    }
  }

  // The cut: what it took on the night, as the engine takes it (cardio, the chin).
  const cm = S[me].cond.cut;
  const ch = S[them].cond.cut;
  if (cm >= 0.3) out.push({ k: "cut", tone: "bad", w: cm * 4, text: `A hard cut: about ${pct(0.25 * cm)} off your cardio and ${withA(pct(0.18 * cm))} weaker chin on the night.` });
  else if (ch >= 0.35) out.push({ k: "cut", tone: "good", w: ch * 3, text: `${P.His} cut was hard: about ${pct(0.25 * ch)} off ${P.his} cardio and ${withA(pct(0.18 * ch))} weaker chin.` });

  // The night: rust, an injury carried in, a short camp.
  const c = S[me].cond;
  const co = S[them].cond;
  if (c.injury >= 0.2) out.push({ k: "night", tone: "bad", w: c.injury * 3, text: `Fighting hurt: the ${c.injuryArea ?? "injury"} took about ${pct(0.22 * c.injury)} off what it does, and ${pct(0.05 * c.injury)} off everything else.` });
  else if (c.rust >= 0.3) out.push({ k: "night", tone: "bad", w: c.rust * 2.5, text: `Ring rust: about ${pct(0.11 * c.rust)} off everything in round 1, less after.` });
  else if (c.shortNotice) out.push({ k: "night", tone: "bad", w: 0.9, text: `${c.notice !== undefined ? c.notice === 1 ? "A day's notice" : noticeText(c.notice) : "Short notice"}: the gas tank was never built for this one.` });
  else if (co.injury >= 0.25) out.push({ k: "night", tone: "good", w: co.injury * 2.5, text: `${P.He} came in hurt: the ${co.injuryArea ?? "injury"} took about ${pct(0.22 * co.injury)} off what it does.` });
  else if (co.rust >= 0.4) out.push({ k: "night", tone: "good", w: co.rust * 2, text: `${P.His} ring rust showed: about ${pct(0.11 * co.rust)} off everything in round 1.` });

  // The scout's report: the line the fight could check, said how sure, right or wrong.
  const rep = x.report;
  if (rep?.lines.length) {
    const sureW = (s: string) => (s === "sure" ? 1.2 : s === "likely" ? 1 : 0.7);
    const fade = rep.lines.find((l) => l.k === "fades");
    const weak = rep.lines.find((l) => l.k === "weak");
    const cands: Cand[] = [];
    if (fade && n >= 2) {
      // The pace, a minute: a round cut short and the time spent held down don't count as slowing.
      const early = o.method !== "DEC" && o.method !== "DRAW";
      const free = (i: number) => ((early && i === n - 1 && o.time ? o.time : x.roundSec ?? 300) - (mine[i].ctrl ?? 0)) / 60;
      const pace = (i: number) => (theirs[i].sigA ?? 0) / Math.max(0.5, free(i));
      const kept = pace(n - 1) >= 0.8 * pace(0);
      const saidFades = fade.says === "Fades";
      // Only when the night showed it: enough time and enough thrown in both, and the numbers on the same side as the verdict.
      if (free(0) >= 1.5 && free(n - 1) >= 1.5 && pace(0) >= 4 && (saidFades !== kept) === fade.right) {
        const rate = (i: number) => String(Math.round(pace(i)));
        cands.push({ k: "scout", tone: fade.right ? "good" : "bad", w: sureW(fade.sure) + (fade.right ? 0 : 0.4), text: `The scout said ${P.he} ${saidFades ? "fades" : `keeps ${P.his} pace`} (${SURE_NAMES[fade.sure]}): ${fade.right ? "right" : "wrong"}. ${P.He} threw ${rate(n - 1)} strikes a minute in round\u00a0${n}, ${rate(0)} in round\u00a01.` });
      }
    }
    const none = weak?.says === WEAK_NAMES.none;
    // "No clear weakness" and there was none: true, and no reason for anything.
    if (weak && none && !weak.right) cands.push({ k: "scout", tone: "bad", w: 0.8 * sureW(weak.sure) + 0.4, text: `The scout found no clear weakness (${SURE_NAMES[weak.sure]}), and there was one.` });
    if (weak && !none) cands.push({ k: "scout", tone: weak.right ? "good" : "bad", w: 0.8 * sureW(weak.sure) + (weak.right ? 0 : 0.4), text: `The scout's weak spot, ${forOpponent(weak.says.charAt(0).toLowerCase() + weak.says.slice(1), x.oppSex)} (${SURE_NAMES[weak.sure]}): ${weak.right ? "right" : "wrong"}.` });
    cands.sort((a, b) => b.w - a.w);
    if (cands[0]) out.push(cands[0]);
  }

  // The corner: a change of plan that took the next round (yours), or that took it from you (his).
  const corner = (side: 0 | 1): Cand | null => {
    for (const chg of S[side].chg ?? []) {
      if (chg.r < 2 || chg.r > n) continue;
      const what = chg.what.map(changeWords).find((t) => t);
      if (!what || roundFor(o, chg.r, side) <= 0) continue;
      const when = chg.mid ? `in round ${chg.r} won it` : `after round ${chg.r - 1} won round ${chg.r}`;
      return side === me
        ? { k: "corner", tone: "good", w: 1.1, text: `The switch to ${what} ${when}.` }
        : { k: "corner", tone: "bad", w: 0.9, text: `${P.His} corner's switch to ${what} ${chg.mid ? `in round ${chg.r} won ${P.him} that round` : `after round ${chg.r - 1} won ${P.him} round ${chg.r}`}.` };
    }
    return null;
  };
  const cm1 = corner(me) ?? corner(them);
  if (cm1) out.push(cm1);

  // Drawn into a brawl: a hard shot and little discipline pulled one of them off the plan.
  const brawls = S[me].lures ?? 0;
  const brawlsHis = S[them].lures ?? 0;
  if (brawls >= 2 && !won) out.push({ k: "brawl", tone: "bad", w: 0.6 + 0.35 * brawls, text: `A hard shot drew you into a brawl ${times(brawls)}, off the plan and open to more: discipline keeps a fighter out of that.` });
  else if (brawlsHis >= 2 && won) out.push({ k: "brawl", tone: "good", w: 0.5 + 0.35 * brawlsHis, text: `You drew ${P.him} into a brawl ${times(brawlsHis)}: ${P.he} left ${P.his} plan, and the openings came.` });

  // Luck: a knockdown the night's odds didn't expect (the sum of every landed head shot's chance).
  const kdMine = total(mine, "kd");
  const kdHis = total(theirs, "kd");
  const oddsOf = (lam: number) => 1 - Math.exp(-lam);
  const pm = oddsOf(S[me].kdExp ?? 0);
  const ph = oddsOf(S[them].kdExp ?? 0);
  const luckyMe = kdMine >= 1 && pm > 0 && pm < 0.2;
  const luckyHim = !luckyMe && kdHis >= 1 && ph > 0 && ph < 0.2;
  if (luckyMe) out.push({ k: "luck", tone: "good", w: 1.3 + (won && finish ? 0.7 : 0), text: `A knockdown the odds put at about 1 in ${Math.round(1 / pm)}.` });
  else if (luckyHim) out.push({ k: "luck", tone: "bad", w: 1.3 + (lost && finish ? 0.7 : 0), text: `${P.His} knockdown came against the odds: about 1 in ${Math.round(1 / ph)}.` });

  // The knockdowns the odds did expect: where they came.
  const kdRounds = (rs: RoundStat[]) => rs.map((r, i) => (r.kd ? i + 1 : 0)).filter((r) => r);
  const inRounds = (rs: number[]) => (rs.length === 1 ? `in round ${rs[0]}` : `in rounds ${rs.slice(0, -1).join(", ")} and ${rs[rs.length - 1]}`);
  if (kdMine && !luckyMe) out.push({ k: "kd", tone: "good", w: 0.9 + 0.5 * kdMine, text: `You put ${P.him} down ${times(kdMine)}, ${inRounds(kdRounds(mine))}.` });
  else if (kdHis && !luckyHim) out.push({ k: "kd", tone: "bad", w: 0.9 + 0.5 * kdHis, text: `${P.He} put you down ${times(kdHis)}, ${inRounds(kdRounds(theirs))}.` });

  // The striking and the mat, as the stat sheet has them (unless the plan's line already told it).
  const coverStrike = !!p && !wrestles && p.target !== "body" && p.target !== "legs";
  const coverMat = wrestles;
  if (!coverStrike) {
    const a = total(mine, "sigL");
    const aA = total(mine, "sigA");
    const b = total(theirs, "sigL");
    const bA = total(theirs, "sigA");
    if (a + b >= 10) out.push({ k: "striking", tone: a >= b ? "good" : "bad", w: 0.4 + Math.abs(a - b) / 15, text: `Significant strikes: you landed ${a} of ${aA} (${acc(a, aA)}), ${P.he} landed ${b} of ${bA} (${acc(b, bA)}).` });
  }
  if (!coverMat) {
    const tdHis = total(theirs, "tdL");
    const ctrlHis = total(theirs, "ctrl");
    const tdMine = total(mine, "tdL");
    const ctrlMine = total(mine, "ctrl");
    // Control with no takedown behind it came against the fence and in the clinch.
    if (ctrlHis >= 90 || tdHis >= 2) out.push({ k: "grappling", tone: "bad", w: 0.6 + tdHis * 0.35 + ctrlHis / 150, text: tdHis ? `${P.He} took you down ${tdHis} of ${total(theirs, "tdA")} times and held you for ${clock(ctrlHis)}.` : `${P.He} held you for ${clock(ctrlHis)} against the fence and in the clinch.` });
    else if (ctrlMine >= 90 || tdMine >= 2) out.push({ k: "grappling", tone: "good", w: 0.6 + tdMine * 0.35 + ctrlMine / 150, text: tdMine ? `You took ${P.him} down ${tdMine} of ${total(mine, "tdA")} times and held ${P.him} for ${clock(ctrlMine)}.` : `You held ${P.him} for ${clock(ctrlMine)} against the fence and in the clinch.` });
  }

  // The judges: rounds they split on, in a fight that went to them.
  if ((o.method === "DEC" || o.method === "DRAW") && o.rcards?.length) {
    const split = o.rcards
      .map((card, i) => ({ r: i + 1, s: new Set(card.map((c) => Math.sign(Number(c.split("-")[0]) - Number(c.split("-")[1])))).size }))
      .filter((x) => x.s > 1)
      .map((x) => x.r);
    if (split.length) out.push({ k: "judges", tone: won ? "good" : "bad", w: 0.7 + 0.25 * split.length, text: `The judges split on ${split.length === 1 ? `round ${split[0]}` : `rounds ${split.slice(0, -1).join(", ")} and ${split[split.length - 1]}`}, and ${won ? "it went your way" : lost ? `it went ${P.his} way` : "it ended level"}.` });
  }

  // The damage taken: legs or body worn down (the plan's own weapon is told there instead).
  const myLg = lastAt(mine, "lg");
  const legsIn = total(theirs, "leg");
  const myBd = lastAt(mine, "bd");
  const bodyIn = total(theirs, "body");
  if (myLg !== undefined && myLg < 55 && legsIn >= 8) out.push({ k: "damage", tone: "bad", w: 0.6 + (60 - myLg) / 15, text: `${P.His} leg kicks took your legs down to ${myLg} (${legsIn} landed).` });
  else if (myBd !== undefined && myBd < 55 && bodyIn >= 10) out.push({ k: "damage", tone: "bad", w: 0.6 + (60 - myBd) / 15, text: `${P.His} body work took your body down to ${myBd} (${bodyIn} landed).` });
  else {
    const hisLg = lastAt(theirs, "lg");
    const hisBd = lastAt(theirs, "bd");
    if (planCovers !== "legs" && hisLg !== undefined && hisLg < 55 && total(mine, "leg") >= 8) out.push({ k: "damage", tone: "good", w: 0.5 + (60 - hisLg) / 15, text: `Your leg kicks took ${P.his} legs down to ${hisLg}.` });
    else if (planCovers !== "body" && hisBd !== undefined && hisBd < 55 && total(mine, "body") >= 10) out.push({ k: "damage", tone: "good", w: 0.5 + (60 - hisBd) / 15, text: `Your body work took ${P.his} body down to ${hisBd}.` });
  }

  // One line per kind, the strongest five, the plan's line kept when there is one.
  out.sort((a, b) => b.w - a.w);
  const seen = new Set<WhyKind>();
  const keep: Cand[] = [];
  for (const l of out) {
    if (seen.has(l.k)) continue;
    seen.add(l.k);
    keep.push(l);
  }
  const top = keep.slice(0, 5);
  const plan = keep.find((l) => l.k === "plan");
  if (plan && !top.includes(plan)) top[top.length - 1] = plan;
  return top.map(({ k, text, tone }) => ({ k, text, tone }));
}

/** The reader for one of your fights, from the world: your side, the camp's plan, the scout's last report. */
export function whyFor(w: World, b: Bout, o: FightOutcome, f: Fighter, camp: Camp | null, rep: CampReport | null): WhyLine[] {
  const me = b.a === f.id ? 0 : 1;
  const opp = w.fighters[me === 0 ? b.b : b.a];
  const log = camp?.log;
  return readWhy(o, { me, oppSex: opp?.sex, plan: camp?.plan, report: rep ?? undefined, fatigueIn: log?.length ? log[log.length - 1].f : undefined, roundSec: b.roundSec });
}

/** Kept with the career for your last 20 fights. */
export function keepWhy(w: World, boutId: string, lines: WhyLine[]): void {
  if (!lines.length) return;
  const all = (w.career.whys ??= {});
  all[boutId] = lines;
  const keys = Object.keys(all);
  if (keys.length > KEEP) for (const k of keys.slice(0, keys.length - KEEP)) delete all[k];
}

/** A coach's read, settled after the fight (career/coachread.ts adds it to the lines): five at most, the weakest giving way. */
export function addWhy(w: World, boutId: string, line: WhyLine): void {
  const all = (w.career.whys ??= {});
  const list = (all[boutId] ?? []).filter((l) => l.k !== line.k);
  all[boutId] = [...list.slice(0, 4), line];
}
