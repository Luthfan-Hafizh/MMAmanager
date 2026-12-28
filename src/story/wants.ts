// What people want of you. Now and then somebody would like something: an easy week, a yes to the next
// fight, a call on a Sunday. It's said once and stands on their card and beside every talk with them,
// with what does it and until when. Nobody asks again and nothing waits on it; but it's seen when you
// do it, and when you don't. Everything here is settled by things the game keeps already (the plan, the
// tape, the offers), so doing it is never a button.

import type { Fighter, World } from "../model/types";
import { fmtDate } from "../core/time";
import { plural } from "../core/util";
import { Rng } from "../core/rng";

import type { Ctx, Person, Scene, Want, Who } from "./types";
import { peekTalks, talksOf } from "./state";
import { peopleOf, personOf } from "./people";
import { ctxOf } from "./ctx";
import { FOCUS_SAY, focusFor, edges } from "./say";

interface WantDef {
  id: string;
  who: Who;
  days: number;
  /** 0 not now; more, likelier. */
  when: (c: Ctx) => number;
  text: (c: Ctx) => string;
  how: (c: Ctx) => string;
  to?: (c: Ctx) => string | undefined;
  /** What it keeps in mind. */
  d?: (c: Ctx) => Record<string, string | number>;
  /** Done? Null while it isn't known. False: it can't be any more. */
  met: (c: Ctx, x: Want) => boolean | null;
  /** What they remember of it, done and not. */
  yes: string;
  no: string;
}

const page = (c: Ctx, p: string) => (c.w.career.fighters.length > 1 ? `/${p.split("?")[0]}/${c.f.id}${p.includes("?") ? `?${p.split("?")[1]}` : ""}` : `/${p}`);
const spokeSince = (c: Ctx, x: Want) => (c.st.last ?? -1) > x.day;
/** Anything said in public since: a session finished, a call-out, a line on a phone. */
const heardSince = (c: Ctx, x: Want) => (c.w.career.media ?? []).some((m) => m.fighter === c.f.id && m.done && !m.skipped && m.day > x.day) || (c.fc.moments ?? []).some((m) => m.day > x.day);
const mateFight = (c: Ctx) => {
  const b = c.p.fighter?.booked ? c.w.bouts[c.p.fighter.booked] : undefined;
  return b && b.status === "booked" && !b.pending ? b : undefined;
};
const spars = (c: Ctx) => (c.fc.week?.ran ?? c.fc.plan.week).filter((x) => x === "sparring").length;

const WANTS: WantDef[] = [
  // ---------- the coach ----------
  {
    id: "easy", who: "coach", days: 21,
    when: (c) => (c.f.fatigue >= 60 && c.fc.plan.intensity > 0 && c.days > 14 ? 60 + c.f.fatigue - 60 : 0),
    text: () => "An easy week, before something gives.",
    how: () => "Fatigue under 50",
    to: (c) => page(c, "training"),
    met: (c) => (c.f.fatigue < 50 ? true : null),
    yes: "You took the easy week when I asked.", no: "I asked for one easy week. You trained through it.",
  },
  {
    id: "tape", who: "coach", days: 60,
    when: (c) => (c.bout && c.fc.camp && c.days > 12 && c.days < 60 && (c.fc.camp.study ?? 0) < 0.45 ? 55 : 0),
    text: (c) => `You, and the tape of ${c.opp?.surname ?? "the other one"}, before fight week gets busy.`,
    how: () => "Study of the tape at 60%: the film room, or film sessions in the week",
    to: (c) => page(c, "fight?tab=opponent"),
    d: (c) => ({ bout: c.bout!.id }),
    met: (c, x) => {
      const b = c.w.bouts[String(x.d?.bout)];
      if (!b || b.status === "cancelled") return true;
      if ((c.fc.camp?.study ?? 0) >= 0.6) return true;
      return b.status === "done" ? false : null;
    },
    yes: "You did the homework before the last camp.", no: "You walked in there without having watched the tape.",
  },
  {
    id: "hole", who: "coach", days: 40,
    when: (c) => {
      const k = focusFor(edges(c).worst);
      return !c.bout && !c.injured && !c.fc.plan.custom && k && c.fc.plan.focus !== k ? 40 : 0;
    },
    text: (c) => `Two weeks with ${FOCUS_SAY[focusFor(edges(c).worst)!]} first. It's the door they'll come through.`,
    how: () => "That focus in Training, for two weeks",
    to: (c) => page(c, "training"),
    d: (c) => ({ focus: focusFor(edges(c).worst)!, on: 0 }),
    met: (c, x) => {
      if (c.fc.plan.focus !== x.d?.focus) {
        x.d = { ...x.d, on: 0 };
        return null;
      }
      if (!x.d?.on) x.d = { ...x.d, on: c.w.day };
      return c.w.day - Number(x.d?.on) >= 14 ? true : null;
    },
    yes: "You put the work where I asked, and left it there.", no: "I told you where the hole was. You trained something else.",
  },
  // ---------- the manager ----------
  {
    id: "yes", who: "manager", days: 75,
    when: (c) => (!c.bout && !c.injured && c.f.susp <= c.w.day && c.f.promo && c.last && c.last.ago > 35 ? 60 : 0),
    text: () => "A yes to the next one they offer, so I can look them in the eye.",
    how: () => "Take a fight",
    to: () => "/inbox",
    met: (c, x) => {
      const o = c.w.career.fightOffers.filter((y) => y.fighter === c.f.id && y.made > x.day);
      return o.some((y) => y.status === "accepted") ? true : o.some((y) => y.status === "declined") ? false : null;
    },
    yes: "You said yes when I needed one.", no: "I'd told them you'd take it. You didn't.",
  },
  {
    id: "seen", who: "manager", days: 45,
    when: (c) => (c.level >= 1 && !(c.fc.moments ?? []).some((m) => c.w.day - m.day < 60) ? 30 : 0),
    text: () => "Your name somewhere this month. Any microphone will do.",
    how: () => "An interview, a call-out or a word on a fight",
    to: (c) => page(c, "media"),
    met: (c, x) => (heardSince(c, x) ? true : null),
    yes: "You put your name about when I asked.", no: "I asked for one interview. I'd have settled for a photograph.",
  },
  // ---------- the matchmaker ----------
  {
    id: "scale", who: "matchmaker", days: 90,
    when: (c) => (c.bout && c.days > 6 && c.f.promo === c.bout.promo ? 45 : 0),
    text: (c) => `A clean scale on ${fmtDate(c.bout!.day - 1, { year: false })}. The last two cards had somebody miss.`,
    how: () => "Make the weight",
    to: (c) => page(c, "fight?tab=week"),
    d: (c) => ({ bout: c.bout!.id }),
    met: (c, x) => {
      const b = c.w.bouts[String(x.d?.bout)];
      if (!b || b.status === "cancelled") return true;
      return b.weighIn ? !(b.a === c.f.id ? b.weighIn.missA : b.weighIn.missB) : null;
    },
    yes: "On weight, on time, when it was asked for.", no: "Asked for a clean scale. Didn't get one.",
  },
  {
    id: "ready", who: "matchmaker", days: 60,
    when: (c) => (!c.bout && !c.injured && !c.fc.shortNotice && c.level >= 1 ? 40 : 0),
    text: () => "Somebody who can be ready in three weeks. I don't know whose card yet.",
    how: () => "Short-notice calls switched on, in Contracts",
    to: () => "/contracts",
    met: (c) => (c.fc.shortNotice ? true : null),
    yes: "Said they could ring on short notice.", no: "Looked for somebody on short notice, and looked elsewhere.",
  },
  // ---------- the partner ----------
  {
    id: "rounds", who: "partner", days: 45,
    when: (c) => {
      const b = mateFight(c);
      return b && b.day - c.w.day > 12 && b.day - c.w.day < 50 && spars(c) < 2 ? 65 : 0;
    },
    text: (c) => `Real rounds before ${fmtDate(mateFight(c)!.day, { year: false })}. Everybody else here is being polite.`,
    how: () => "Two sparring sessions a week, for two weeks",
    to: (c) => page(c, "training"),
    d: (c) => ({ n: 0, wk: 0, by: mateFight(c)!.day }),
    met: (c, x) => {
      const wk = c.fc.week;
      if (wk?.day !== undefined && wk.day > Math.max(x.day, Number(x.d?.wk ?? 0)) && wk.ran) x.d = { ...x.d, wk: wk.day, n: Number(x.d?.n ?? 0) + (wk.ran.filter((s) => s === "sparring").length >= 2 ? 1 : 0) };
      return Number(x.d?.n ?? 0) >= 2 ? true : c.w.day >= Number(x.d?.by ?? x.due) ? false : null;
    },
    yes: "You gave me rounds when I needed them.", no: "I asked you for rounds before my fight. You were busy.",
  },
  {
    id: "again", who: "partner", days: 40,
    when: (c) => (!mateFight(c) && spars(c) === 0 && !c.injured ? 35 : 0),
    text: () => "One round a week. I'm getting used to people who stop when I hit them.",
    how: () => "A sparring session in the week",
    to: (c) => page(c, "training"),
    met: (c, x) => (c.fc.week?.day !== undefined && c.fc.week.day > x.day && spars(c) >= 1 ? true : null),
    yes: "You came back to the hard rounds.", no: "I asked for one round a week.",
  },
  // ---------- home ----------
  {
    id: "ring", who: "family", days: 24,
    when: (c) => (c.st.last !== undefined && c.w.day - c.st.last > 40 ? 45 + (c.w.day - c.st.last) / 4 : c.st.last === undefined && c.w.day - c.w.start > 45 ? 50 : 0),
    text: (c) => (c.st.last === undefined ? "To hear your voice, and not on a clip." : `To hear your voice. It's been ${plural(Math.round((c.w.day - c.st.last) / 7), "week")}.`),
    how: () => "Ring home",
    to: () => "/talk/family",
    met: (c, x) => (spokeSince(c, x) ? true : null),
    yes: "You rang when you said nothing was wrong.", no: "We waited for the phone a while.",
  },
  // ---------- the press ----------
  {
    id: "words", who: "reporter", days: 30,
    when: (c) => (c.bout && c.days > 8 ? 34 : c.last?.won && c.last.ago < 20 ? 26 : 0),
    text: (c) => (c.bout ? `Two minutes about ${c.opp?.surname ?? "the fight"}, on the record.` : "Two minutes on what that win was."),
    how: () => "An interview, a press conference or a talk with them",
    to: (c) => page(c, "media"),
    met: (c, x) => (heardSince(c, x) || spokeSince(c, x) ? true : null),
    yes: "You made time for the paper.", no: "Asked twice. Wrote it without you.",
  },
  // ---------- an agency's client ----------
  {
    id: "fight", who: "client", days: 80,
    when: (c) => (!c.bout && !c.injured && c.last && c.last.ago > 70 ? 60 : 0),
    text: () => "A date. Any date. I'm training for a calendar with nothing on it.",
    how: () => "A fight signed",
    to: () => "/fight",
    met: (c) => (c.bout ? true : null),
    yes: "You found me a fight when I'd stopped asking.", no: "I asked you for a date. I'm still asking.",
  },
  {
    id: "call", who: "client", days: 30,
    when: (c) => (c.st.last !== undefined && c.w.day - c.st.last > 55 ? 40 : 0),
    text: (c) => `A call that isn't about money. The last one was ${plural(Math.round((c.w.day - (c.st.last ?? c.w.day)) / 7), "week")} ago.`,
    how: () => "Ring them",
    to: (c) => `/talk/${encodeURIComponent(c.p.key)}?f=${c.f.id}`,
    met: (c, x) => (spokeSince(c, x) ? true : null),
    yes: "You rang to ask how I was. Just that.", no: "I waited for you to ring.",
  },
];

/** What a wish is worth, done; and let go. */
const DONE = 4;
const GONE = -2;

const probe = (w: World, f: Fighter, p: Person): Scene => ({ id: `w${w.day}`, talk: "", who: p.key, fighter: f.id, day: w.day, node: "", log: [], replies: [], facts: [] });

/** What somebody wants of you now, if anything. */
export const wantOf = (w: World, f: Fighter, key: string): Want | undefined => peekTalks(w)?.wants?.find((x) => x.state === "open" && x.fighter === f.id && x.who === key);
export const openWants = (w: World): Want[] => (peekTalks(w)?.wants ?? []).filter((x) => x.state === "open" && w.fighters[x.fighter]?.status === "active");

/** Every morning: what's been done, what has run out, and now and then something new. */
export function wantsDaily(w: World, mine: Fighter[]): void {
  const t = talksOf(w);
  for (const x of t.wants ?? []) {
    if (x.state !== "open") continue;
    const def = WANTS.find((d) => d.id === x.id);
    const f = w.fighters[x.fighter];
    const p = f && w.career.fc[f.id] ? personOf(w, f, x.who) : null;
    if (!def || !f || !p || f.status !== "active") {
      x.state = "gone";
      x.end = w.day;
      continue;
    }
    const c = ctxOf(w, f, p, probe(w, f, p), true);
    const met = def.met(c, x);
    if (met === null && w.day < x.due) continue;
    x.state = met ? "done" : "gone";
    x.end = w.day;
    c.trust(met ? DONE : GONE, met ? def.yes : def.no);
    c.remember(met ? def.yes : def.no, `want-${def.id}`, met ? 1 : -1);
  }
  if ((t.wants?.length ?? 0) > 24) t.wants = t.wants!.filter((x) => x.state === "open" || w.day - (x.end ?? 0) < 200).slice(-24);
  if (w.day < (t.wantAt ??= w.day + 12)) return;
  const rng = new Rng(`${w.seed}:${w.day}:wants`);
  t.wantAt = w.day + rng.int(9, 17);
  if (openWants(w).length >= Math.min(3, 1 + mine.length)) return;
  const list: { f: Fighter; p: Person; def: WantDef; c: Ctx; v: number }[] = [];
  for (const f of mine) {
    for (const p of peopleOf(w, f, true)) {
      if (wantOf(w, f, p.key)) continue;
      const c = ctxOf(w, f, p, probe(w, f, p), false);
      for (const def of WANTS) {
        if (def.who !== p.who || (t.wants ?? []).some((x) => x.id === def.id && x.fighter === f.id && x.who === p.key && w.day - (x.end ?? w.day) < 90)) continue;
        const v = def.when(c);
        if (v > 0) list.push({ f, p, def, c, v });
      }
    }
  }
  if (!list.length) return;
  const { f, p, def, c } = rng.weighted(list, (x) => x.v);
  t.wants = [...(t.wants ?? []), { id: def.id, who: p.key, fighter: f.id, day: w.day, due: w.day + def.days, text: def.text(c), how: def.how(c), ...(def.to?.(c) ? { to: def.to(c) } : {}), state: "open" as const, ...(def.d ? { d: def.d(c) } : {}) }];
}

/** "Your coach wants an easy week": for a list that names who. */
export const whoWants = (w: World, x: Want): Person | null => (w.fighters[x.fighter] ? personOf(w, w.fighters[x.fighter], x.who) : null);

