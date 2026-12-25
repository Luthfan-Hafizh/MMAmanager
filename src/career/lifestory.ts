// A life story: the career told from the start, year by year. Born, the amateur years and the
// medals, the debut (or, for a fighter with a record before the world began, where this story
// picks it up), each move to another promotion, the belts won and lost, the big nights and the
// hard ones, the choices made when life got in the way (career/eventstory.ts keeps them), the
// things said to the press, and the end. Everything comes from what the world already keeps.

import { ageAt, dayOf, ymd } from "../core/time";
import { countryOf } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, the, brandOn } from "../data/promotions";
import { methodText } from "../engine/sim";
import type { Bout, Fighter, World } from "../model/types";
import { fullName } from "../world/core";

export type StoryKind = "story" | "born" | "amateur" | "medal" | "debut" | "promo" | "title" | "lost-title" | "win" | "loss" | "draw" | "life" | "press" | "retire";

export interface StoryEntry {
  day: number;
  kind: StoryKind;
  title: string;
  text?: string;
  /** A fighter page to link to. */
  who?: string;
  /** The event, for its page. */
  ev?: string;
}

export interface StoryYear {
  year: number;
  age: number;
  entries: StoryEntry[];
}

const belt = (b: Bout) => b.kind === "title" || b.kind === "vacant" || b.kind === "interim";
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** "KO (punches)", "submission (rear-naked choke)", "unanimous decision": the words after "by". */
function howOf(b: Bout): string {
  const t = methodText(b.res!.method, b.res!.detail ?? "");
  return /^(KO|TKO)\b/.test(t) ? t : t[0].toLowerCase() + t.slice(1);
}

/** Wins, losses and draws in a list of finished fights. */
function tally(f: Fighter, bs: Bout[]): { w: number; l: number; d: number } {
  const t = { w: 0, l: 0, d: 0 };
  for (const b of bs) {
    const r = b.res!;
    if (r.method === "NC") continue;
    if (!r.winner) t.d++;
    else if (r.winner === (b.a === f.id ? "a" : "b")) t.w++;
    else t.l++;
  }
  return t;
}

/** Whether there's enough of a story to tell: a few fights, or the player's own. */
export function hasStory(w: World, f: Fighter): boolean {
  return f.ctrl || f.id === w.career.retiredFighter || f.bouts.filter((id) => w.bouts[id]?.status === "done").length >= 3;
}

/** The whole story, oldest first, grouped by year. `extra`: what the page knows besides (the real fights before this world, the stories told in talks). */
export function lifeStory(w: World, f: Fighter, extra: StoryEntry[] = []): StoryYear[] {
  const out: StoryEntry[] = [...extra];
  const fc = w.career.fc[f.id];
  const home = countryOf(f.country).name;
  const from = f.hometown ? (f.hometown.includes(home) ? f.hometown : `${f.hometown}, ${home}`) : home;
  out.push({ day: f.birth, kind: "born", title: "Born", text: `From ${from}.` });
  const done = f.bouts.map((id) => w.bouts[id]).filter((b): b is Bout => !!b && b.status === "done" && !!b.res);
  const isAm = (b: Bout) => PROMOTIONS[b.promo].tier === "amateur";
  // What the record held before the world began: the record, less the fights fought in it.
  const t = tally(f, done.filter((b) => !isAm(b)));
  const pre = { w: Math.max(0, f.rec.w - t.w), l: Math.max(0, f.rec.l - t.l), d: Math.max(0, f.rec.d - t.d) };
  const prePro = pre.w + pre.l + pre.d > 0;
  const ta = tally(f, done.filter(isAm));
  const preAm = f.am.w - ta.w + (f.am.l - ta.l) + (f.am.d - ta.d) > 0;
  let firstAm = !preAm;
  let started = false;
  let picks: StoryEntry | null = null;
  const pickUp = (day: number): StoryEntry => ({ day, kind: "promo", title: "Where this story picks up", text: `${pre.w}-${pre.l}${pre.d ? `-${pre.d}` : ""} as a professional${f.prior ? `, ${f.prior.n} of those fights in ${the(f.prior.promo, w.start)}` : ""}.` });
  // The promotions fought for: a move to one already known is a return.
  const been = new Set<string>(f.prior ? [f.prior.promo] : []);
  let last: string | null = prePro ? (f.prior?.promo ?? null) : null;
  for (const b of done) {
    const side = b.a === f.id ? "a" : "b";
    const opp = w.fighters[side === "a" ? b.b : b.a];
    const ev = w.events[b.ev];
    const p = PROMOTIONS[b.promo];
    const r = b.res!;
    const won = r.winner === side;
    const lost = !!r.winner && !won;
    const vs = opp ? fullName(opp) : "an opponent";
    const where = ev ? ` at ${ev.name}${ev.city ? `, ${ev.city}` : ""}` : "";
    const how = howOf(b);
    const told = r.method === "NC" ? `A no contest with ${vs}${where}.` : !r.winner ? `A draw with ${vs}${where}.` : `${won ? "Beat" : "Lost to"} ${vs} by ${how}${where}.`;
    const at = { who: opp?.id, ev: b.ev };
    if (isAm(b)) {
      if (firstAm) out.push({ day: b.day, kind: "amateur", title: "The first amateur fight", text: told, ...at });
      firstAm = false;
      continue;
    }
    if (!started) {
      started = true;
      if (!prePro) {
        out.push({ day: b.day, kind: "debut", title: `Pro debut, ${brandOn(b.promo, b.day).short}`, text: told, ...at });
        been.add(b.promo);
        last = b.promo;
        continue;
      }
      picks = pickUp(b.day);
      out.push(picks);
    }
    const moved = last !== null && last !== b.promo;
    const back = been.has(b.promo);
    been.add(b.promo);
    last = b.promo;
    if (belt(b)) {
      const name = `${brandOn(b.promo, b.day).short} ${DIVISIONS[b.div].name.toLowerCase()}${b.kind === "interim" ? " interim" : ""} title`;
      if (won) out.push({ day: b.day, kind: "title", title: `Champion: the ${name}`, text: `Beat ${vs} by ${how}${where}.`, ...at });
      else if (lost) out.push({ day: b.day, kind: "lost-title", title: `The ${name} fight, lost`, text: `${vs} won by ${how}${where}.`, ...at });
      else out.push({ day: b.day, kind: "draw", title: `The ${name} fight, ${r.method === "NC" ? "a no contest" : "a draw"}`, text: `With ${vs}${where}.`, ...at });
      continue;
    }
    if (moved) {
      out.push({ day: b.day, kind: "promo", title: back ? `Back in ${the(b.promo, b.day)}` : `On to ${the(b.promo, b.day)}`, text: told, ...at });
      continue;
    }
    // Every fight is in the record; the story keeps the ones that changed something.
    const finish = r.method === "KO" || r.method === "TKO" || r.method === "SUB";
    const main = b.order === 0;
    const upset = won && b.odds !== undefined && (side === "a" ? b.odds < 0.35 : b.odds > 0.65);
    if (upset) out.push({ day: b.day, kind: "win", title: `The upset: ${vs}`, text: `Few gave ${f.sex === "F" ? "her" : "him"} much of a chance. Won by ${how}${where}.`, ...at });
    else if (main && won) out.push({ day: b.day, kind: "win", title: `Main event win over ${vs}`, text: `By ${how}${where}.`, ...at });
    else if (main && lost) out.push({ day: b.day, kind: "loss", title: `Main event loss to ${vs}`, text: `By ${how}${where}.`, ...at });
    else if (lost && finish) out.push({ day: b.day, kind: "loss", title: `Stopped by ${vs}`, text: `${cap(how)}${where}.`, ...at });
    else if (won && finish && (p.tier === "major" || p.tier === "league")) out.push({ day: b.day, kind: "win", title: `Finished ${vs}`, text: `${cap(how)}${where}.`, ...at });
  }
  for (const m of f.medals ?? []) {
    out.push({ day: Math.max(f.birth, dayOf(m.year, 6, 1)), kind: "medal", title: `${cap(m.color)} at the ${m.comp}`, text: m.div ? `${DIVISIONS[m.div].name}.` : undefined });
  }
  // Belts given rather than won in the cage: an interim promoted, a vacant one awarded.
  for (const p of Object.values(w.promos)) {
    for (const rg of p.reigns) {
      if (rg.fighter !== f.id || rg.how === "won") continue;
      out.push({ day: rg.won, kind: "title", title: `Champion: the ${brandOn(rg.promo, rg.won).short} ${DIVISIONS[rg.div].name.toLowerCase()} title`, text: rg.how === "promoted" ? "Promoted from interim to undisputed." : "Awarded the belt." });
    }
  }
  for (const s of fc?.story ?? []) out.push({ day: s.day, kind: "life", title: s.title, text: [s.pick && `Chose: ${s.pick}.`, s.text].filter(Boolean).join(" ") });
  for (const m of fc?.moments ?? []) {
    if (m.kind !== "press" && m.kind !== "callout" && m.kind !== "faceoff") continue;
    out.push({ day: m.day, kind: "press", title: m.kind === "callout" ? "A call-out" : m.kind === "faceoff" ? "The face-off" : "In front of the press", text: m.text, who: m.with });
  }
  // A record from before the world, and no fight in it yet: the story still picks up where it began.
  if (prePro && !picks) {
    picks = pickUp(Math.max(w.start, f.birth));
    out.push(picks);
  }
  // Where the story picks up opens the part of it this world has seen: before its first event, not
  // at the first fight.
  if (picks) {
    const p0 = picks;
    const first = Math.min(p0.day, ...out.filter((e) => e !== p0 && e.kind !== "born" && e.kind !== "medal" && !extra.includes(e)).map((e) => e.day));
    p0.day = Math.max(w.start, Math.min(p0.day, first - 1));
  }
  if (f.status === "retired" && f.retired) out.push({ day: f.retired, kind: "retire", title: `Retired at ${Math.floor(ageAt(f.birth, f.retired))}`, text: `${f.rec.w}-${f.rec.l}${f.rec.d ? `-${f.rec.d}` : ""} as a professional.` });
  // On the same day, where the story picks up comes first.
  out.sort((a, b) => a.day - b.day || (a === picks ? -1 : b === picks ? 1 : 0));
  const years = new Map<number, StoryYear>();
  for (const e of out) {
    const y = ymd(e.day).y;
    let g = years.get(y);
    if (!g) years.set(y, (g = { year: y, age: Math.max(0, Math.floor(ageAt(f.birth, e.day))), entries: [] }));
    g.entries.push(e);
  }
  return [...years.values()];
}
