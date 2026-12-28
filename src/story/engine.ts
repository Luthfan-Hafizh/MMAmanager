// The conversations of a career: who comes to you and when, how a talk goes line by line, what it
// leaves behind. The talks themselves are in story/talks, the story lines in story/arcs.
//
// Its dice are its own (a scene's words come from the world's seed and the scene), so nothing here
// moves the world's. A talk never holds the calendar: people wait a while, then they stop waiting.

import type { Fighter, World } from "../model/types";
import { Rng } from "../core/rng";
import { fmtDate } from "../core/time";
import { clamp, tidyText } from "../core/util";
import { touch } from "../world/core";
import { moraleShift } from "../career/trust";
import { homeWeek } from "./standing";
import type { Arc, Ctx, Node, Person, Scene, SceneLine, SceneReply, Talk, Vow, Who } from "./types";
import { arcOf, peekTalks, talksOf } from "./state";
import { keep, peopleOf, personOf } from "./people";
import { ctxOf } from "./ctx";
import { TALKS, ARCS } from "./book";
import { wantsDaily } from "./wants";

export { peopleOf, personOf, wantsWord } from "./people";

/** How long the finished ones stay on the page. */
const PAST = 40;
/** Days before the same person has time for you again. */
export const AGAIN = 5;
/** How many things there's time for when you sit down with somebody. */
const TIME: Record<Who, number> = { coach: 3, partner: 3, family: 3, client: 3, manager: 2, matchmaker: 2, staff: 2, kid: 2, reporter: 1, rival: 1, agent: 1 };

const talkOf = (id: string): Talk | undefined => TALKS.find((t) => t.id === id);
const words = <T>(v: T | ((c: Ctx) => T), c: Ctx): T => (typeof v === "function" ? (v as (c: Ctx) => T)(c) : v);

export function sceneById(w: World, id: string): Scene | undefined {
  const t = peekTalks(w);
  return t?.open.find((s) => s.id === id) ?? t?.past.find((s) => s.id === id);
}

/** The talks waiting or under way, the ones who came to you first. */
export function openScenes(w: World): Scene[] {
  // Nothing waits for somebody who has retired, or who left the books.
  return peekTalks(w)?.open.filter((s) => w.fighters[s.fighter]?.status === "active" && stands(w, s)) ?? [];
}

/**
 * Whether what somebody came about still stands. The fight they'd talk of may have fallen through since
 * the morning: they're not at the door any more, whatever the next morning's round finds (dropStale).
 */
function stands(w: World, s: Scene): boolean {
  if (s.until === undefined || s.done !== undefined) return true;
  const f = w.fighters[s.fighter];
  const talk = talkOf(s.talk);
  const p = f && talk ? personOf(w, f, s.who) : null;
  return !!f && !!talk && !!p && (!!talk.arc || talk.when(ctxOf(w, f, p, s, false)) > 0);
}

/** The fighter a career's talks are about: the player's own (an agency has one for each client). */
export function talkers(w: World): Fighter[] {
  return w.career.fighters.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f && f.status === "active" && !!w.career.fc[f.id]);
}

function newScene(w: World, f: Fighter, p: Person, talk: Talk, theirs: boolean, look = false): Scene {
  const t = talksOf(w);
  const n = (t.seen["#"] ?? 0) + 1;
  if (!look) t.seen["#"] = n;
  return { id: `t${n.toString(36)}`, talk: talk.id, who: p.key, fighter: f.id, day: w.day, node: "start", log: [], replies: [], facts: [], ...(theirs ? { theirs } : {}), ...(talk.arc ? { d: { arc: talk.arc.id, title: ARCS.find((a) => a.id === talk.arc!.id)?.title ?? "" } } : {}) };
}

/** A line as it was written: "> " is the room, "Name\t" someone else, the rest is them. */
function lineOf(text: string): SceneLine {
  if (text.startsWith("> ")) return { by: "scene", text: tidyText(text.slice(2)) };
  const tab = text.indexOf("\t");
  if (tab > 0) return { by: "other", who: text.slice(0, tab), text: tidyText(text.slice(tab + 1)) };
  return { by: "them", text: tidyText(text) };
}

function linesOf(node: Node, c: Ctx): SceneLine[] {
  if (!node.say) return [];
  const said = words(node.say as string | string[] | ((c: Ctx) => string | string[]), c);
  return (Array.isArray(said) ? said : [said]).filter(Boolean).map(lineOf);
}

function repliesOf(node: Node, c: Ctx): SceneReply[] {
  const list = typeof node.replies === "function" ? node.replies(c) : node.replies ?? [];
  return list
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => !r.if || r.if(c))
    .map(({ r, i }) => {
      const hint = r.hint === undefined ? undefined : words(r.hint, c);
      const risk = r.risk ? { p: clamp(words(r.risk.p, c), 0.05, 0.95), good: r.risk.good, bad: r.risk.bad } : undefined;
      return { text: tidyText(words(r.t, c)), tone: r.tone, ...(hint ? { hint } : {}), go: words(r.go, c), i, ...(risk ? { risk } : {}) };
    });
}

/** Kept or broken, they say so when you next sit down: once. */
function vowLines(w: World, c: Ctx): SceneLine[] {
  const v = talksOf(w).vows.find((x) => x.who === c.p.key && x.fighter === c.f.id && x.state !== "open" && !x.d?.told);
  if (!v) return [];
  v.d = { ...v.d, told: 1 };
  const kept = v.state === "kept";
  const text = kept
    ? c.one([`You said you'd ${v.text}, and you did. I noticed.`, `First: you did what you said. ${v.text.charAt(0).toUpperCase()}${v.text.slice(1)}. That counts with me.`, `You kept your word. Good.`])
    : c.one([`Before anything else. You told me you'd ${v.text}. You didn't.`, `You said you'd ${v.text}. I'm still waiting.`, `I don't need a promise from you that you don't mean. You said you'd ${v.text}.`]);
  return [{ by: "them", text: tidyText(text) }];
}

/** Go to a node: its words, what it does, the replies to it. No replies: the scene is over. */
function enter(w: World, f: Fighter, p: Person, s: Scene, talk: Talk, id: string): void {
  const node = talk.nodes[id];
  if (id === "end" || !node) {
    finish(w, s);
    return;
  }
  s.node = id;
  const c = ctxOf(w, f, p, s, true);
  s.log.push(...linesOf(node, c));
  node.do?.(c);
  s.replies = repliesOf(node, c);
  if (!s.replies.length) finish(w, s);
}

function finish(w: World, s: Scene): void {
  const t = talksOf(w);
  s.done = w.day;
  s.replies = [];
  delete s.until;
  t.open = t.open.filter((x) => x.id !== s.id);
  t.past = [s, ...t.past.filter((x) => x.id !== s.id)].slice(0, PAST);
  // The words of an old one go after a while: the last line and what it changed stay.
  for (const x of t.past.slice(12)) if (x.log.length > 2) x.log = x.log.slice(-2);
}

/** Start a talk you asked for. */
export function begin(w: World, f: Fighter, who: string, talkId: string): Scene | null {
  const p = personOf(w, f, who);
  const talk = talkOf(talkId);
  if (!p || !talk) return null;
  const s = newScene(w, f, p, talk, false);
  talksOf(w).open.unshift(s);
  opened(w, f, p, s, talk);
  return s;
}

function opened(w: World, f: Fighter, p: Person, s: Scene, talk: Talk): void {
  const t = talksOf(w);
  const st = keep(w, f, p);
  st.n = st.last === w.day ? (st.n ?? 1) + 1 : 1;
  st.last = w.day;
  t.seen[`${f.id}/${talk.id}`] = w.day;
  delete s.until;
  s.log = [];
  const c = ctxOf(w, f, p, s, true);
  // The fight it's about stays the one it's about, whatever happens to it before the last word.
  if (c.bout) s.d = { ...s.d, bout: c.bout.id };
  const place = talk.place ? words(talk.place, c) : "";
  if (place) s.log.push({ by: "scene", text: tidyText(place) });
  s.log.push(...vowLines(w, c));
  enter(w, f, p, s, talk, "start");
  touch(w);
}

/** Sit down with someone who came to you. */
export function sit(w: World, id: string): Scene | null {
  const s = talksOf(w).open.find((x) => x.id === id);
  const f = s ? w.fighters[s.fighter] : undefined;
  const talk = s ? talkOf(s.talk) : undefined;
  if (!s || !f) return null;
  const p = personOf(w, f, s.who);
  if (!p || !talk) {
    finish(w, s);
    return null;
  }
  if (s.until !== undefined) {
    // What they came about went the same day (the fight fell through): there's nothing to sit down for.
    if (!talk.arc && talk.when(ctxOf(w, f, p, s, false)) <= 0) {
      const t = talksOf(w);
      t.open = t.open.filter((x) => x !== s);
      delete t.seen[`${f.id}/${talk.id}`];
      touch(w);
      return null;
    }
    opened(w, f, p, s, talk);
  }
  return s;
}

/** Answer: your words, what they do, and what's said back. */
export function reply(w: World, id: string, i: number): Scene | null {
  const s = talksOf(w).open.find((x) => x.id === id);
  if (!s || s.done || s.until !== undefined) return null;
  const r = s.replies.find((x) => x.i === i);
  const f = w.fighters[s.fighter];
  const talk = talkOf(s.talk);
  const p = f ? personOf(w, f, s.who) : null;
  if (!r || !f) return null;
  s.log.push({ by: "you", text: r.text });
  if (!talk || !p) {
    finish(w, s);
    touch(w);
    return s;
  }
  const node = talk.nodes[s.node];
  const list = node ? (typeof node.replies === "function" ? node.replies(ctxOf(w, f, p, s, false)) : node.replies ?? []) : [];
  // The text may have changed with an update since this was asked: then only where it led counts.
  const def = list[i] && words(list[i].go, ctxOf(w, f, p, s, false)) === r.go ? list[i] : undefined;
  // One that may not land: the dice are the scene's own, so a reload doesn't throw them again.
  const missed = !!r.risk && !!def?.risk && new Rng(`${w.seed}:${s.id}:${s.node}:${s.log.length}:risk`).next() >= r.risk.p;
  const before = p.mood;
  (missed ? def?.risk?.do : def?.do)?.(ctxOf(w, f, p, s, true));
  enter(w, f, p, s, talk, missed ? def!.risk!.go : r.go);
  const now = personOf(w, f, s.who);
  s.moved = { d: (now?.mood ?? before) - before, n: (s.moved?.n ?? 0) + 1 };
  touch(w);
  return s;
}

/** What somebody makes of it when you say nothing at all. */
const HUSH: Record<Who, string[]> = {
  coach: ["> Coach waits. Then stops waiting.", "When you've got something to say, you know where I am."],
  staff: ["> A nod, slowly, and something gets written down."],
  manager: ["> The pen goes back in the pocket.", "I'll put that down as a maybe."],
  matchmaker: ["I've got nine other calls. Ring me when you've found the words."],
  partner: ["> A bit of tape comes off a wrist, very slowly.", "Right. Well. Good talk."],
  family: ["> The line hums for a while.", "I'm going to go. I've got something on the stove."],
  reporter: ["\"No comment.\" It'll look lovely on the page."],
  rival: ["> Nobody looks away first. Then somebody opens a door, and it's over."],
  kid: ["> A nod, as if you'd said something wise."],
  client: ["OK. You're busy. I get it."],
  agent: ["> The coffee gets finished in silence."],
};

/** Say nothing, and let the silence do it: the talk ends there. */
export function hush(w: World, id: string): Scene | null {
  const s = talksOf(w).open.find((x) => x.id === id);
  if (!s || s.done || s.until !== undefined) return null;
  const f = w.fighters[s.fighter];
  const p = f ? personOf(w, f, s.who) : null;
  s.log.push({ by: "you", text: "(You say nothing.)" });
  if (f && p) {
    const before = p.mood;
    ctxOf(w, f, p, s, true).trust(p.who === "rival" ? 0 : -2, "You said nothing");
    s.log.push(...HUSH[p.who].map(lineOf));
    s.moved = { d: (personOf(w, f, s.who)?.mood ?? before) - before, n: (s.moved?.n ?? 0) + 1 };
  }
  finish(w, s);
  touch(w);
  return s;
}

/** The first thing they'd say, for the list: worked out without anything happening. */
export function teaser(w: World, s: Scene): string {
  const f = w.fighters[s.fighter];
  const talk = talkOf(s.talk);
  const p = f ? personOf(w, f, s.who) : null;
  if (!f || !talk || !p) return "";
  const lines = linesOf(talk.nodes.start, ctxOf(w, f, p, { ...s, log: talk.place ? [{ by: "scene", text: "" }] : [] }, false));
  return lines.find((l) => l.by === "them")?.text ?? lines[0]?.text ?? "";
}

export function aboutOf(w: World, s: Scene): string {
  const f = w.fighters[s.fighter];
  const talk = talkOf(s.talk);
  const p = f ? personOf(w, f, s.who) : null;
  return f && talk && p ? words(talk.about, ctxOf(w, f, p, s, false)) : "";
}

/** The story a scene belongs to, and which chapter of it: "The shop", 2. */
export function chapterOf(s: Scene): { title: string; n: number } | null {
  const a = talkOf(s.talk)?.arc;
  const title = a ? ARCS.find((x) => x.id === a.id)?.title : undefined;
  return a && title ? { title, n: a.step + 1 } : null;
}

/** A story's name. */
export const taleOf = (id: string): string => ARCS.find((x) => x.id === id)?.title ?? "A story";

export interface Topic {
  id: string;
  about: string;
}

/** What there is to talk about with someone now, how much time there is for it, and why not when there's nothing. */
export function topicsFor(w: World, f: Fighter, p: Person): { topics: Topic[]; left: number; of: number; wait?: string } {
  const st = w.career.talks?.people[`${f.id}/${p.key}`];
  const of = TIME[p.who];
  const left = st?.last === w.day ? Math.max(0, of - (st.n ?? 1)) : of;
  if (st?.last !== undefined && st.last !== w.day && w.day - st.last < AGAIN) return { topics: [], left: 0, of, wait: `You spoke on ${fmtDate(st.last, { year: false })}. Give it a few days.` };
  if (!left) return { topics: [], left, of, wait: of > 1 ? "That's enough for one day." : "You've just spoken." };
  const probe = { id: "probe", talk: "", who: p.key, fighter: f.id, day: w.day, node: "start", log: [], replies: [], facts: [] } as Scene;
  const c = ctxOf(w, f, p, probe, false);
  const topics = TALKS.filter((t) => t.who === p.who && !t.theirs && !t.arc && ready(w, f, t) && t.when(c) > 0).map((t) => ({ id: t.id, about: words(t.about, c) }));
  return { topics, left, of, ...(topics.length ? {} : { wait: "Nothing new to say for now." }) };
}

/** Long enough since the last time. */
function ready(w: World, f: Fighter, t: Talk): boolean {
  const last = w.career.talks?.seen[`${f.id}/${t.id}`];
  return last === undefined || (!t.once && w.day - last >= (t.every ?? 120));
}

// ---------- day by day ----------

/** Every morning: who has stopped waiting, what you said you'd do, the next chapter, somebody new. */
export function talksDaily(w: World): void {
  const t = talksOf(w);
  const mine = talkers(w);
  dropStale(w);
  for (const f of mine) vowsDaily(w, f);
  wantsDaily(w, mine);
  if (!mine.length) return;
  // Nobody knocks on a fight night, or the day before it.
  const near = mine.some((f) => f.booked && w.bouts[f.booked] && !w.bouts[f.booked].pending && w.bouts[f.booked].day - w.day <= 1);
  if (near) return;
  for (const f of mine) if (chapterDaily(w, f)) return;
  const rng = new Rng(`${w.seed}:${w.day}:talks`);
  const waiting = t.open.filter((s) => s.until !== undefined).length;
  type Pick = { f: Fighter; p: Person; talk: Talk; v: number };
  const list: Pick[] = [];
  for (const f of mine) {
    for (const p of peopleOf(w, f, true)) {
      if (t.open.some((s) => s.fighter === f.id && s.who === p.key)) continue;
      const probe = { id: `d${w.day}`, talk: "", who: p.key, fighter: f.id, day: w.day, node: "start", log: [], replies: [], facts: [] } as Scene;
      const c = ctxOf(w, f, p, probe, false);
      for (const talk of TALKS) {
        if (!talk.theirs || talk.arc || talk.who !== p.who || !ready(w, f, talk)) continue;
        const v = talk.when(c);
        if (v > 0) list.push({ f, p, talk, v });
      }
    }
  }
  if (!list.length) return;
  // What can't wait (the day after a fight) comes at once; the rest one at a time, every week or two.
  const must = list.filter((x) => x.v >= 100).sort((a, b) => b.v - a.v)[0];
  if (must) {
    bring(w, must.f, must.p, must.talk);
    return;
  }
  if (w.day < t.next || waiting >= 2) return;
  const x = rng.weighted(list, (q) => q.v);
  bring(w, x.f, x.p, x.talk);
  t.next = w.day + rng.int(9, 16);
}

/** Somebody wants a word: what it's about is settled now, the words when you sit down. */
export function bring(w: World, f: Fighter, p: Person, talk: Talk, waits = talk.waits ?? 10): Scene {
  const t = talksOf(w);
  const s = newScene(w, f, p, talk, true);
  talk.cast?.(ctxOf(w, f, p, s, true));
  s.until = w.day + waits;
  t.open.push(s);
  t.seen[`${f.id}/${talk.id}`] = w.day;
  return s;
}

/** Those who waited long enough, and those whose reason has gone. */
function dropStale(w: World): void {
  const t = talksOf(w);
  for (const s of [...t.open]) {
    if (s.until === undefined) continue;
    const f = w.fighters[s.fighter];
    const talk = talkOf(s.talk);
    const p = f?.status === "active" && w.career.fc[f.id] ? personOf(w, f, s.who) : null;
    if (!f || !talk || !p) {
      t.open = t.open.filter((x) => x !== s);
      continue;
    }
    // A chapter waits as long as it takes: the story goes on when you do.
    const c = ctxOf(w, f, p, s, false);
    if (!talk.arc && talk.when(c) <= 0) {
      t.open = t.open.filter((x) => x !== s);
      delete t.seen[`${f.id}/${talk.id}`];
      continue;
    }
    if (w.day <= s.until) continue;
    talk.missed?.(ctxOf(w, f, p, s, true));
    s.sum = "You didn't get round to it.";
    if (talk.arc) {
      const a = arcOf(w, f, talk.arc.id);
      if (a && !a.end) {
        a.end = "gone";
        a.day = w.day;
        a.log.push({ day: w.day, text: "Nobody asked again, and it ended there." });
      }
    }
    finish(w, s);
  }
}

/** Mondays: home rings, or doesn't (story/standing.ts). */
export function homeWeekly(w: World): void {
  if (w.career.mode === "manager" || w.career.coach) return;
  for (const f of talkers(w)) {
    const h = homeWeek(w, f);
    if (h) moraleShift(w, f, h.d, h.why);
  }
}

// ---------- the story lines ----------

/** At most two at once, and a new one no sooner than about two months after the last began. */
const APART = 55;

/** The next chapter of a story under way, or a new story's first. True when one opened. */
function chapterDaily(w: World, f: Fighter): boolean {
  const t = talksOf(w);
  const running = t.arcs.filter((a) => a.fighter === f.id && !a.end);
  for (const a of running) {
    if (w.day < a.next || t.open.some((s) => s.d?.arc === a.id && s.fighter === f.id)) continue;
    const talk = TALKS.find((x) => x.arc?.id === a.id && x.arc.step === a.step);
    if (!talk) {
      a.end = "over";
      a.day = w.day;
      continue;
    }
    const p = personOf(w, f, arcWho(w, f, talk));
    // Whoever it was with has gone, or the moment never came: it ended there.
    if (w.day - a.next > 400) {
      a.end = "over";
      a.day = w.day;
      a.log.push({ day: w.day, text: "And then life went on." });
      continue;
    }
    if (!p || talk.when(ctxOf(w, f, p, newScene(w, f, p, talk, true, true), false)) <= 0) continue;
    bring(w, f, p, talk, talk.waits ?? 21);
    return true;
  }
  if (running.length >= 2 || w.day % 3) return false;
  const last = Math.max(-999, ...t.arcs.filter((a) => a.fighter === f.id).map((a) => a.start));
  if (w.day - last < APART) return false;
  const rng = new Rng(`${w.seed}:${w.day}:${f.id}:arcs`);
  if (!rng.chance(0.12)) return false;
  const mode = w.career.mode;
  const list: { a: Arc; talk: Talk; p: Person; v: number }[] = [];
  for (const a of ARCS) {
    if (a.mode !== mode || arcOf(w, f, a.id)) continue;
    const talk = TALKS.find((x) => x.arc?.id === a.id && x.arc.step === 0);
    if (!talk) continue;
    const p = personOf(w, f, arcWho(w, f, talk));
    if (!p) continue;
    const c = ctxOf(w, f, p, newScene(w, f, p, talk, true, true), false);
    const v = a.start(c) * talk.when(c);
    if (v > 0) list.push({ a, talk, p, v });
  }
  if (!list.length) return false;
  const x = rng.weighted(list, (q) => q.v);
  t.arcs.push({ id: x.a.id, fighter: f.id, step: 0, start: w.day, next: w.day, d: {}, log: [] });
  bring(w, f, x.p, x.talk, x.talk.waits ?? 21);
  return true;
}

/** Who a chapter is with: the person as this career has them; the coach for somebody there isn't (a manager not hired). */
export function arcWho(w: World, f: Fighter, talk: Talk): string {
  const list = peopleOf(w, f, true);
  return (list.find((p) => p.who === talk.who) ?? list.find((p) => p.who === "coach"))?.key ?? talk.who;
}

// ---------- what you said you would do ----------

export function openVows(w: World, f?: Fighter): Vow[] {
  return (peekTalks(w)?.vows ?? []).filter((v) => v.state === "open" && (!f || v.fighter === f.id));
}

/** Whether a promise stands: true kept, false broken, null not yet known. */
function check(w: World, f: Fighter, v: Vow): boolean | null {
  const fc = w.career.fc[f.id];
  const over = w.day >= v.due;
  if (!fc) return over ? true : null;
  if (v.kind === "rest") return fc.plan.intensity > 0 ? false : over ? true : null;
  if (v.kind === "light") return fc.plan.intensity > 1 ? false : over ? true : null;
  if (v.kind === "work") return fc.plan.focus !== v.d?.focus ? false : over ? true : null;
  if (v.kind === "fight") {
    const o = w.career.fightOffers.filter((x) => x.fighter === f.id && x.made > v.day && (!v.d?.promo || x.promo === v.d.promo));
    if (o.some((x) => x.status === "accepted")) return true;
    return o.some((x) => x.status === "declined" || x.status === "expired") ? false : over ? true : null;
  }
  if (v.kind === "diet") {
    const b = w.bouts[String(v.d?.bout ?? "")];
    if (!b || b.status === "cancelled") return true;
    if (!b.weighIn) return over && b.status === "done" ? true : null;
    return !(b.a === f.id ? b.weighIn.missA : b.weighIn.missB);
  }
  if (v.kind === "calm") {
    const said = (w.career.media ?? []).filter((m) => m.fighter === f.id && m.day >= v.day && m.done && !m.skipped);
    if (said.some((m) => m.questions.some((q) => q.picked !== undefined && q.answers[q.picked].tone === "trash"))) return false;
    return over ? true : null;
  }
  if (v.kind === "study") {
    const b = w.bouts[String(v.d?.bout ?? "")];
    if (!b || b.status !== "booked") return true;
    return (fc.camp?.study ?? 0) >= Number(v.d?.to ?? 0.6) ? true : over ? false : null;
  }
  if (v.kind === "home") return (talksOf(w).seen[`${f.id}/ask-home`] ?? -1) >= v.day ? true : over ? false : null;
  return over ? true : null;
}

function vowsDaily(w: World, f: Fighter): void {
  for (const v of openVows(w, f)) {
    // The day after it was said, nothing is broken yet.
    if (w.day - v.day < 2) continue;
    const kept = check(w, f, v);
    if (kept === null) continue;
    v.state = kept ? "kept" : "broken";
    // The rest is over: back to training as hard as before it was promised.
    const fc = w.career.fc[f.id];
    const was = Number(v.d?.was ?? 0);
    const back = kept && fc && (v.kind === "rest" || v.kind === "light") && was > fc.plan.intensity;
    if (back) fc.plan = { ...fc.plan, intensity: was as 1 | 2 };
    const now = back ? ` Training is back to ${was === 2 ? "hard" : "normal"}.` : "";
    const p = personOf(w, f, v.who);
    if (!p) continue;
    const s = { id: `v${v.id}`, talk: "", who: p.key, fighter: f.id, day: w.day, node: "", log: [], replies: [], facts: [] } as Scene;
    const c = ctxOf(w, f, p, s, true);
    c.trust(kept ? 4 : -6, kept ? `You did what you said: ${v.text}` : `You said you'd ${v.text}, and didn't`);
    c.remember(kept ? `You said you'd ${v.text}, and you did.${now}` : `You said you'd ${v.text}. You didn't.`, `vow-${v.kind}`, kept ? 1 : -1);
  }
}
