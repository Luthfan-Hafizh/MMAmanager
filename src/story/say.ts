// Words the talks share: a reply in one line, he and she, and the last fight read from its numbers,
// so a coach talks about what happened and not about fights in general.

import type { RoundStat, TrainingFocus, World } from "../model/types";
import { lowerStart, plural } from "../core/util";
import { ymd } from "../core/time";
import { ATTR_GROUPS, ATTR_INFO, type AttrKey } from "../model/attributes";
import { roundsOf, totals } from "../world/report";
import { hitsTheChin } from "../engine/sim";
import type { Ctx, Reply, Tone } from "./types";

/** A reply: how it sounds, the words, where it goes, what it does. */
export function r(tone: Tone, t: Reply["t"], go: Reply["go"], act?: Reply["do"], more: Partial<Reply> = {}): Reply {
  return { tone, t, go, ...(act ? { do: act } : {}), ...more };
}

export interface Pron {
  he: string;
  him: string;
  his: string;
  He: string;
  is: string;
  has: string;
  /** "he says", "they say". */
  s: string;
}

export function pron(sex: "M" | "F" | null | undefined): Pron {
  if (sex === "F") return { he: "she", him: "her", his: "her", He: "She", is: "is", has: "has", s: "s" };
  if (sex === "M") return { he: "he", him: "him", his: "his", He: "He", is: "is", has: "has", s: "s" };
  return { he: "they", him: "them", his: "their", He: "They", is: "are", has: "have", s: "" };
}

/** Someone the game made, who can have a past of their own; a real gym's head coach has none here. */
export function made(c: Ctx): boolean {
  if (c.p.who === "coach") return !!(c.fc.team?.head && c.fc.staff?.head) || !c.w.gyms[c.f.gym]?.real;
  return c.p.who !== "partner" || !!c.p.fighter;
}

/** 0 Monday .. 6 Sunday. */
export const weekday = (w: World): number => ymd(w.day).dow;

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** The day of the week of the last fight, and of the next one. */
export const fightDay = (c: Ctx): string => (c.last ? DAYS[ymd(c.last.b.day).dow] : "Saturday");
export const nextDay = (c: Ctx): string => (c.bout ? DAYS[ymd(c.bout.day).dow] : "Saturday");

export const cap = (s: string): string => s.replace(/^./, (x) => x.toUpperCase());

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const num = (n: number): string => WORDS[n] ?? String(n);
export const times = (n: number): string => (n === 1 ? "once" : n === 2 ? "twice" : `${num(n)} times`);

/** The last fight in numbers: mine and theirs. */
export interface FightRead {
  me: RoundStat;
  them: RoundStat;
  /** The gas tank at the end of the last full round, 0-100. */
  tank: number;
  rounds: number;
}

export function fightRead(c: Ctx): FightRead | null {
  const b = c.last?.b;
  if (!b?.res) return null;
  const rounds = roundsOf(b.res);
  if (!rounds?.length) return null;
  const t = b.res.stats ?? totals(rounds);
  const i = b.a === c.f.id ? 0 : 1;
  return { me: t[i], them: t[1 - i], tank: rounds[rounds.length - 1][i].st ?? 60, rounds: rounds.length };
}

/** Whether the last fight ended with a shot to the head. */
export const koed = (c: Ctx): boolean => !!c.last?.lost && c.last.how === "KO" && hitsTheChin(c.last.b.res!.method, c.last.b.res!.detail);

export interface Leak {
  focus: TrainingFocus;
  /** As the coach says it. */
  line: string;
  /** As you'd say it yourself. */
  own: string;
  /** What to work on, in a word or two. */
  work: string;
}

/** What cost the last fight, from its numbers. */
export function leak(c: Ctx): Leak {
  const x = fightRead(c);
  const p = pron(c.last?.opp.sex);
  const list: (Leak & { v: number })[] = [];
  const res = c.last?.b.res;
  if (c.last?.how === "SUB" && c.last.lost)
    list.push({ v: 9, focus: "grappling", work: "the ground", line: `The ${lower(res!.detail)}. You gave ${p.him} the position before you gave ${p.him} the finish. That's where we start.`, own: `I gave up the position. The ${lower(res!.detail)} came from that.` });
  if (x) {
    if (x.them.tdL >= 2) list.push({ v: 3 + x.them.tdL, focus: "wrestling", work: "takedown defence", line: `${p.He} took you down ${times(x.them.tdL)}. ${x.them.ctrl >= 150 ? `${cap(num(Math.round(x.them.ctrl / 60)))} minutes under ${p.him}. ` : ""}Nobody wins rounds from there.`, own: `I couldn't keep it standing. ${cap(times(x.them.tdL))}, I counted.` });
    if (x.them.kd >= 1) list.push({ v: 5 + x.them.kd * 2, focus: "striking", work: "keeping your head off the line", line: `You were on the floor ${times(x.them.kd)}, and every time your head was where it had been a second before.`, own: "I stood still in front of a puncher." });
    const gap = x.them.sigL - x.me.sigL;
    if (gap >= 12) list.push({ v: 2 + gap / 12, focus: "striking", work: "your hands and feet", line: `${p.He} landed ${x.them.sigL}. You landed ${x.me.sigL}. You were a step behind on the feet all night.`, own: `${p.He} beat me to it on the feet. All night.` });
    if (x.tank < 32 && x.rounds >= 2) list.push({ v: 5 + (32 - x.tank) / 8, focus: "conditioning", work: "your tank", line: "You were breathing through your mouth after the second. From there it's survival, whatever the plan says.", own: "I had nothing left at the end." });
    if (x.me.tdA >= 5 && x.me.tdL <= x.me.tdA * 0.25) list.push({ v: 4, focus: "wrestling", work: "your entries", line: `${cap(num(x.me.tdA))} shots, ${num(x.me.tdL)} takedown${x.me.tdL === 1 ? "" : "s"}. You were shooting from too far out and it cost you your legs.`, own: "I kept shooting from too far out." });
  }
  list.push({ v: 1, focus: "balanced", work: "the small things", line: "There isn't one big thing. It's six small ones, and I've written them down.", own: "It slipped away a little at a time." });
  return list.sort((a, b) => b.v - a.v)[0];
}

/** What went right in the last fight, from its numbers. */
export function shine(c: Ctx): string {
  const x = fightRead(c);
  const p = pron(c.last?.opp.sex);
  if (c.last?.how === "SUB") return `The ${lower(c.last.b.res!.detail)}. You didn't rush it. You waited for ${p.him} to move, and then it was over.`;
  if (c.last?.how === "KO") return c.last.round === 1 ? "You saw it early and you didn't admire it. That's a professional." : `You'd been setting that up since the first round. I don't think anybody noticed but us.`;
  if (x && x.me.tdL >= 3) return `${cap(num(x.me.tdL))} takedowns, and ${p.he} knew every one of them was coming.`;
  if (x && x.me.sigL - x.them.sigL >= 15) return `You landed ${x.me.sigL} to ${p.his} ${x.them.sigL}, and you were never where ${p.he} was aiming.`;
  if (x && x.them.tdA >= 5 && x.them.tdL <= 1) return `${cap(num(x.them.tdA))} times ${p.he} tried to take you down. That was six months of boring Tuesdays.`;
  return "You did the dull things right for the whole fight. Those are the ones that win.";
}

const lower = (s: string) => (/^(Ezekiel|Von Flue|Peruvian)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

export const FOCUS_SAY: Record<TrainingFocus, string> = { balanced: "a bit of everything", striking: "the striking", wrestling: "the wrestling", grappling: "the ground", conditioning: "the conditioning" };

/** The weakest and the strongest of the fighting skills, by name. */
export function edges(c: Ctx): { best: AttrKey; worst: AttrKey; up?: { k: AttrKey; d: number } } {
  const keys = [...ATTR_GROUPS.striking, ...ATTR_GROUPS.wrestling, ...ATTR_GROUPS.grappling, "cardio" as AttrKey];
  const by = [...keys].sort((a, b) => c.f.attrs[b] - c.f.attrs[a]);
  const was = c.fc.since?.attrs;
  const up = was ? [...keys].map((k) => ({ k, d: c.f.attrs[k] - (was[k] ?? c.f.attrs[k]) })).sort((a, b) => b.d - a.d)[0] : undefined;
  return { best: by[0], worst: by[by.length - 1], ...(up && up.d >= 0.15 ? { up } : {}) };
}

export const attrName = (k: AttrKey): string => lowerStart(ATTR_INFO[k].name);

/** The training focus that works on an attribute. */
export function focusFor(k: AttrKey): Exclude<TrainingFocus, "balanced"> | null {
  if (k === "groundStrikes" || (ATTR_GROUPS.wrestling as readonly string[]).includes(k)) return "wrestling";
  if ((ATTR_GROUPS.striking as readonly string[]).includes(k)) return "striking";
  if ((ATTR_GROUPS.grappling as readonly string[]).includes(k)) return "grappling";
  return k === "cardio" ? "conditioning" : null;
}

/** Train to this from now on, as the talk agreed. */
export function setFocus(c: Ctx, focus: TrainingFocus): void {
  c.fc.plan = { ...c.fc.plan, focus, custom: false };
  c.fact("Training", `Focus: ${FOCUS_SAY[focus]}`);
}

/** Ease off, and remember how hard it was before. */
export function easeOff(c: Ctx, to: 0 | 1): number {
  const was = c.fc.plan.intensity;
  if (was > to) {
    c.fc.plan = { ...c.fc.plan, intensity: to };
    c.fact("Training", to === 0 ? "Intensity: light" : "Intensity: normal");
  }
  return was;
}

export const weeksOut = (c: Ctx): string => plural(Math.max(1, Math.round(c.days / 7)), "week");
