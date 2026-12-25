// The camp as a timeline (roadmap item 12, team-and-camp.md stage 4): one cell a week from the
// signing to the fight, each with its phase, the sparring, what arrives that week and, for weeks done,
// how it went; under it, readiness broken into the parts the fight reads (career/camp.ts prepParts),
// each today and as it would stand on the night; and the team's warnings, each from the person whose
// job it is, with the fix.
//
// The projection plays the coming weeks forward without keeping anything: the weeks the coach will
// build (or the ones written by hand), the same training sums, so what the screen says is what the
// fight will read.

import type { Bout, Camp, Fighter, World } from "../model/types";
import { Rng } from "../core/rng";
import { durationText, nextDow } from "../core/time";
import { aAn, clamp, lowerStart, money, plural } from "../core/util";
import { currentWeek } from "./coachweek";
import { trainingWeek } from "./training";
import { CUT_NAMES, cutRead, prepParts, prepSum, type PrepParts } from "./camp";
import { reportNow, reportStage, scoutOf } from "./scout";
import { boutLimit } from "./shortnotice";
import { staffName } from "./people";
import { cap } from "./trust";
import { headCoachOf } from "./staff";
import { grindFatigue, lostSlots } from "./grind";
import { mixOf, weeksToCome } from "./campmix";
import { bestFly, FLY_DAYS, FLY_NAMES, flightDay, flyCost, nightText, tripOf, tripText } from "./trip";
import { cantPay } from "./bank";
import { wordsFor } from "./clientwords";
import { AREA_TEXT, aHurt, hurtOnNight } from "./injury";

/** The coach's phases (career/coachweek.ts): the base, six weeks of fight-specific work, the last hard week, the taper. */
export type Phase = "base" | "specific" | "sharpen" | "fight";
export const PHASE_NAMES: Record<Phase, string> = { base: "Base", specific: "Fight-specific", sharpen: "Last hard week", fight: "Fight week" };
export const PHASE_HELP: Record<Phase, string> = {
  base: "Volume and conditioning: the usual work goes on",
  specific: "Hard sparring at its peak, the game plan drilled",
  sharpen: "One hard week more before the taper",
  fight: "The taper, media day, the weigh-in, the night",
};

/** The phase of the week that starts on a day: the coach's own thresholds. */
export function phaseAt(b: Bout, day: number): Phase {
  const d = b.day - day;
  return d <= 8 ? "fight" : d <= 15 ? "sharpen" : d <= 42 ? "specific" : "base";
}

export interface WeekCell {
  /** The camp's week, from 1. */
  n: number;
  day: number;
  phase: Phase;
  state: "done" | "now" | "next";
  /** Sparring sessions planned (or done), and the intensity; null where the week wasn't logged. */
  spar: number | null;
  intensity: 0 | 1 | 2 | null;
  /** After the week: as it went, or as the coming weeks would leave it. */
  fatigue: number | null;
  sharp: number | null;
  arrives: string[];
}

export interface CampLine {
  weeks: WeekCell[];
  /** Where fatigue, sharpness and the film study land on the night if nothing changes. */
  night: { fatigue: number; sharp: number; study: number };
}

/** The timeline and the projection to the night. */
export function campLine(w: World, f: Fighter, b: Bout): CampLine | null {
  const fc = w.career.fc[f.id];
  const camp = fc?.camp;
  if (!fc || !camp || camp.bout !== b.id) return null;
  const log = camp.log ?? [];
  // A week is trained on each Monday (sim/advance.ts weekly), the first after the signing: today's, if it's Monday, is done.
  const ticks: number[] = [];
  for (let d = nextDow(camp.start + 1, 0); d < b.day; d += 7) ticks.push(d);
  const done = ticks.filter((d) => d <= w.day).length;
  // The week under way: trained on its Monday, so it shows as it went; before the first Monday, the coming one.
  const cur = ticks.findIndex((d) => d <= w.day && w.day < d + 7);
  const len = b.day - camp.start;
  const midDay = len >= 21 ? b.day - Math.floor(len / 2) : null;
  const scout = scoutOf(w, f);
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  // A fight abroad: the week the team flies.
  const trip = tripOf(w, f, b);
  const plane = trip ? flightDay(b, camp) : null;
  // The first week that isn't the base: the partners arrive.
  let partnersIn = false;
  const arrivals = (day: number, n: number, phase: Phase): string[] => {
    const a: string[] = [];
    const end = day + 7;
    if (n === 1) a.push(scout.you ? "Watch the tape" : "Scout's first read");
    if (n === 1 && phase === "base" && (camp.sparring > 0 || camp.drill)) a.push("Partners booked");
    if (!partnersIn && phase !== "base") {
      partnersIn = true;
      if (camp.drill) a.push(`Partners copying ${opp?.sex === "F" ? "her" : "him"} arrive`);
      else if (camp.sparring > 0) a.push("Partners arrive");
    }
    if (!scout.you && midDay !== null && midDay >= day && midDay < end && phase !== "fight") a.push("Report update");
    if (trip && plane !== null && plane >= day && plane < end) a.push(`Fly to ${trip.to.city}`);
    if (phase === "fight") a.push(...(scout.you ? [] : ["Final report"]), "Media day", "Weigh-in", "Fight night");
    if (f.injury?.start !== undefined && f.injury.start >= day && f.injury.start < end && f.injury.start <= w.day) a.push(`Hurt: ${lowerStart(f.injury.name)}`);
    return a;
  };
  const weeks: WeekCell[] = [];
  for (let n = 1; n <= done; n++) {
    const day = ticks[n - 1];
    const phase = phaseAt(b, day);
    const at = log.length - (done - n) - 1;
    const l = at >= 0 ? log[at] : undefined;
    weeks.push({ n, day, phase, state: n - 1 === cur ? "now" : "done", spar: l?.sp ?? null, intensity: l?.i ?? null, fatigue: l?.f ?? null, sharp: l?.s ?? null, arrives: arrivals(day, n, phase) });
  }
  // The coming weeks played forward, nothing kept: each Monday's week as the coach (or the hand-written week) would run it.
  const keep = { day: w.day, fatigue: f.fatigue, sharp: f.sharp };
  let fat = f.fatigue;
  let sharp = f.sharp;
  let study = camp.study;
  try {
    for (let k = 0; done + k < ticks.length; k++) {
      const day = ticks[done + k];
      w.day = day;
      f.fatigue = fat;
      f.sharp = sharp;
      // As the Monday runs it (sim/advance.ts weekly): the job's sessions lost, then the job's and the life's tiredness.
      const plan = currentWeek(w, f, fc.plan);
      const week = { ...plan, week: [...plan.week] };
      for (const s of lostSlots(w, f)) week.week[s] = "rest";
      const r = trainingWeek(w, f, week, new Rng(`camp-line:${b.id}:${k}`), false);
      const spar = week.week.filter((s) => s === "sparring").length;
      const film = week.week.filter((s) => s === "film").length;
      fat = clamp(Math.round(r.fatigue) + grindFatigue(w, f), 0, 100);
      sharp = r.sharp;
      // The film study the week adds (career/camp.ts campWeek).
      study = clamp(study + film * 0.09 + spar * (0.03 * camp.sparring + (camp.drill ? 0.03 : 0)), 0, 1);
      const phase = phaseAt(b, day);
      weeks.push({ n: done + k + 1, day, phase, state: cur < 0 && k === 0 ? "now" : "next", spar, intensity: week.intensity, fatigue: Math.round(fat), sharp: Math.round(sharp), arrives: arrivals(day, done + k + 1, phase) });
    }
  } finally {
    w.day = keep.day;
    f.fatigue = keep.fatigue;
    f.sharp = keep.sharp;
  }
  return { weeks, night: { fatigue: Math.round(fat), sharp: Math.round(sharp), study } };
}

export interface ReadinessPart {
  k: string;
  name: string;
  now: number;
  night: number;
  note: string;
}

/**
 * Readiness, part by part: today and on the night. The report counts as the camp believes it (the
 * scout's own odds), as everything else on the camp's screens does: the fight reads the truth.
 */
export function readiness(w: World, f: Fighter, b: Bout, line: CampLine): { parts: ReadinessPart[]; now: number; night: number } {
  const camp = w.career.fc[f.id]!.camp!;
  const his = w.fighters[b.a === f.id ? b.b : b.a]?.sex === "F" ? "her" : "his";
  const stage = reportStage(w, camp, b);
  const now = prepParts(w, f, b, undefined, { stage });
  const night = prepParts(w, f, b, line.night, { stage: 2 });
  const rep = reportNow(w, f, b);
  const count = (s: string) => rep?.lines.filter((l) => l.sure === s).length ?? 0;
  const read =
    !rep || (!rep.lines.length && !rep.habits.length)
      ? "no report yet"
      : `the report ${count("sure")} sure, ${count("likely")} likely, ${count("hunch")} ${count("hunch") === 1 ? "hunch" : "hunches"}`;
  const row = (k: string, name: string, of: (p: PrepParts) => number, note: string): ReadinessPart => ({ k, name, now: of(now), night: of(night), note });
  const parts = [
    row("length", "Camp length", (p) => p.length, `${plural(b.day - camp.start, "day")} from signing to the night: eight weeks is a full camp`),
    row("sharp", "Sharpness", (p) => p.sharp, `${Math.round(f.sharp)} now, about ${line.night.sharp} on the night: sparring builds it`),
    row("fresh", "Freshness", (p) => p.fresh, `Fatigue ${Math.round(f.fatigue)} now, about ${line.night.fatigue} on the night: arrive under 45`),
    row("partners", "Partners", (p) => p.partners, camp.sparring ? `${["", "Brought-in", "Elite"][camp.sparring]} partners${camp.drill ? `, copying ${his} game` : ""}` : "Gym partners only"),
    row("read", "Opponent read", (p) => p.film + p.read, `${Math.round(camp.study * 100)}% of the tape studied (about ${Math.round(line.night.study * 100)}% by the night); ${read}`),
  ];
  if ((camp.site && camp.site !== "home") || mixOf(camp).site > 0)
    parts.push(row("site", "Where", (p) => p.site, camp.site === "altitude" ? "Altitude: the gas tank" : camp.site === "topgym" ? "A top gym's room and coaches" : "Back home, after the weeks away"));
  const trip = tripOf(w, f, b);
  if (trip) {
    const days = b.day - flightDay(b, camp);
    const told = nightText(trip, days);
    parts.push(row("trip", "The trip", (p) => p.trip, `${trip.to.city}, ${camp.flew !== undefined && camp.fly && camp.fly !== "week" ? "there early" : FLY_NAMES[camp.fly ?? "week"].toLowerCase()}: ${told}`));
  }
  return { parts, now: prepSum(now), night: prepSum(night) };
}

/**
 * Readiness on the night with the camp set another way (other partners, another place, an earlier
 * flight): the same weeks played forward with the change in them, and nothing kept.
 */
export function nightWith(w: World, f: Fighter, b: Bout, change: Partial<Camp>): number {
  const fc = w.career.fc[f.id];
  const camp = fc?.camp;
  if (!fc || !camp) return 0;
  fc.camp = { ...camp, ...change };
  try {
    const line = campLine(w, f, b);
    return line ? prepSum(prepParts(w, f, b, line.night, { stage: 2 })) : 0;
  } finally {
    fc.camp = camp;
  }
}

export type FixAct = "early" | "train" | "team" | "tape" | "coach" | "campweek" | "fly" | "hurt";

export interface CampWarning {
  from: string;
  text: string;
  tone: "warn" | "bad";
  /** A fix the camp page makes in one click. */
  fix?: { label: string; act: FixAct };
}

/** Warnings from the team, each from the person whose job it is. */
export function campWarnings(w: World, f: Fighter, b: Bout, line: CampLine): CampWarning[] {
  const fc = w.career.fc[f.id]!;
  const camp = fc.camp!;
  const out: CampWarning[] = [];
  const custom = !!fc.plan.custom;
  const she = w.fighters[b.a === f.id ? b.b : b.a]?.sex === "F";
  const him = she ? "her" : "him";
  const his = she ? "her" : "his";
  const own = (r: "sc" | "nutrition") => (fc.team?.[r] && fc.staff?.[r] ? staffName(fc.staff[r]!) : null);
  const weeksLeft = Math.floor((b.day - w.day) / 7);
  // An injury the night won't wait for: what it takes away in there, by the same sum the fight uses.
  const hurt = f.injury && f.injury.until > b.day ? f.injury : null;
  if (hurt)
    out.push({
      from: "Team doctor",
      tone: "bad",
      text: `${cap(aHurt(hurt.name))} doesn't heal in time: you'd be ${durationText(hurt.until - b.day)} from fit on the night, and about ${Math.round(hurtOnNight(hurt, b.day) * 22)}% down in ${AREA_TEXT[hurt.area] ?? "the injured area"}. It can get worse in there, too.`,
      fix: { label: w.inbox.some((m) => m.kind === "injury" && m.ref === b.id && m.needs && !m.done) ? "Decide" : "Think again", act: "hurt" },
    });
  if (line.night.fatigue > 45)
    out.push({
      from: own("sc") ?? "S&C coach",
      tone: line.night.fatigue > 60 ? "bad" : "warn",
      text: custom
        ? `Fatigue reaches about ${line.night.fatigue} on fight night with the weeks you've written. Lighten them, or hand them back to the coach: arrive under 45.`
        : `Fatigue reaches about ${line.night.fatigue} on fight night at this pace. Ease the weeks: arrive under 45.`,
      fix: custom ? { label: "Hand the weeks to the coach", act: "coach" } : { label: "Training", act: "train" },
    });
  if (custom && line.night.sharp < 50 && weeksLeft >= 1)
    out.push({ from: headCoachOf(w, f).name, tone: "warn", text: `Sharpness is behind: about ${line.night.sharp} on the night. More sparring, while there are weeks for it.`, fix: { label: "Use the camp week", act: "campweek" } });
  // Dieting down early, when it would spare the scale more than a chance in a hundred: its own sums say so (career/camp.ts).
  const cut = ((f.walk - boutLimit(b)) / f.walk) * 100;
  const weeksOf = weeksToCome(w.day, b.day);
  const now = cutRead(w, f, b, weeksOf);
  const early = cutRead(w, f, b, weeksOf, { cut: "early" });
  if (weeksLeft >= 3 && camp.cut !== "early" && now.miss >= 0.03 && now.miss - early.miss >= 0.01)
    out.push({ from: own("nutrition") ?? "The cut", tone: now.miss >= 0.1 ? "bad" : "warn", text: `${cap(aAn(cut.toFixed(1)))} ${cut.toFixed(1)}% cut, and as it stands about ${Math.round(now.miss * 100)} in 100 of these miss the scale. Diet down early, with ${plural(weeksLeft, "week")} left, and it's ${Math.max(1, Math.round(early.miss * 100))}.`, fix: { label: CUT_NAMES.early, act: "early" } });
  const rep = reportNow(w, f, b);
  const s = scoutOf(w, f);
  if (rep && s.you && !rep.lines.length)
    out.push({ from: "Film room", tone: "warn", text: `Nobody reads ${him} for you on this difficulty: the tape you watch is the report. Watch ${his} fights, or hire a scout.`, fix: { label: "Watch the tape", act: "tape" } });
  else if (rep && !s.you && rep.footage < 0.35)
    out.push({ from: s.own ? staffName(s.own) : s.name, tone: "warn", text: `Little tape on ${him}: the report is mostly hunches. Watch ${his} fights yourself, or pay for a scout with a network.`, fix: { label: "Watch the tape", act: "tape" } });
  // A fight abroad that fight week alone won't settle, until somebody has chosen when to fly.
  const trip = tripOf(w, f, b);
  const left = b.day - w.day;
  const fly = trip && camp.flew === undefined && camp.fly === undefined ? bestFly(trip, left) : "week";
  if (trip && fly !== "week")
    out.push({
      from: headCoachOf(w, f).name,
      tone: "warn",
      text: `${tripText(trip)}. Flying in for fight week leaves ${nightText(trip, FLY_DAYS.week)} on the night.`,
      fix: { label: `${left <= FLY_DAYS[fly] ? "Fly now" : `Fly ${FLY_NAMES[fly].toLowerCase()}`} (${money(flyCost(w, b, fly))})`, act: "fly" },
    });
  // The bill comes when the camp begins: what the bank won't pay for is dropped then (career/camp.ts).
  const bill = camp.paid ? 0 : Math.round(camp.cost * (w.career.mode === "fighter" ? 1 : 0.35));
  const no = cantPay(w, bill);
  if (no) out.push({ from: "The bank", tone: "bad", text: `${no} The camp will go ahead without what it can't pay for.` });
  else if (bill > Math.max(0, w.career.money)) out.push({ from: "The bank", tone: "warn", text: `The camp costs ${money(bill)}, and takes the account to ${money(w.career.money - bill)}.` });
  // Told to whoever reads it: the fighter, or the agency about its client.
  const say = wordsFor(w, f);
  return out.map((x) => ({ ...x, from: say(x.from), text: say(x.text) }));
}
