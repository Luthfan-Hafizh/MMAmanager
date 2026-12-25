// Storylines between the fighters the world runs, not only around the player: a
// rematch after a split decision, a draw, a no contest or a disqualification; a
// trilogy when a series stands at one each; a grudge when two contenders near each
// other trade words. The matchmaker leans toward booking them, the bout is billed
// as the rematch or the trilogy, and the news follows.

import type { Rng } from "../core/rng";
import { PROMOTIONS, PROMO_IDS } from "../data/promotions";
import { DIVISIONS } from "../data/divisions";
import type { Bout, Fighter, MMAEvent, Story, World } from "../model/types";
import { addNews, fullName, rankOf } from "./core";
import { ymd } from "../core/time";

const KEEP = 540;

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** An open storyline between two fighters. */
export function storyOf(w: World, a: string, b: string): Story | null {
  const k = pairKey(a, b);
  return (w.stories ?? []).find((s) => !s.done && pairKey(s.a, s.b) === k) ?? null;
}

/** How many times they've met, and how the series stands. */
function series(w: World, a: Fighter, b: Fighter): { n: number; aw: number; bw: number } {
  let n = 0;
  let aw = 0;
  let bw = 0;
  for (const id of a.bouts) {
    const x = w.bouts[id];
    if (!x || x.status !== "done" || !x.res || (x.a !== b.id && x.b !== b.id)) continue;
    n++;
    const win = x.res.winner === "a" ? x.a : x.res.winner === "b" ? x.b : null;
    if (win === a.id) aw++;
    else if (win === b.id) bw++;
  }
  return { n, aw, bw };
}

const big = (w: World, b: Bout) => b.promo === "ufc" || b.promo === "pfl" || b.promo === "one";

function open(w: World, s: Omit<Story, "since">, text: string, news: boolean): void {
  w.stories ??= [];
  if (storyOf(w, s.a, s.b)) return;
  w.stories.push({ ...s, since: w.day });
  if (news) addNews(w, { kind: "other", promo: s.promo, fighters: [s.a, s.b], text });
}

/** After a fight between two of the world's fighters: does it start a storyline, or finish one? */
export function storyAfterBout(w: World, rng: Rng, b: Bout): void {
  const A = w.fighters[b.a];
  const B = w.fighters[b.b];
  if (!A || !B || A.ctrl || B.ctrl || !b.res) return;
  // Storylines live where there are rankings: the UFC, the PFL and the regional promotions.
  if (!PROMOTIONS[b.promo].rankSize) return;
  const st = storyOf(w, A.id, B.id);
  if (st) st.done = true;
  if (A.promo !== b.promo || B.promo !== b.promo || A.status !== "active" || B.status !== "active") return;
  const s = series(w, A, B);
  const r = b.res;
  const ranked = rankOf(w, A) !== null || rankOf(w, B) !== null;
  const where = w.events[b.ev]?.name ?? "the last card";
  // One each: the decider.
  if (s.n >= 2 && s.aw === 1 && s.bw === 1 && rng.chance(0.8)) {
    open(w, { a: A.id, b: B.id, kind: "trilogy", promo: b.promo, why: `one win each, the second at ${where}` }, `One each: ${fullName(A)} and ${fullName(B)} are headed for a trilogy.`, big(w, b));
    return;
  }
  if (s.n >= 2) return;
  // A close or unfinished first fight: run it back.
  const close = r.method === "DRAW" ? 0.7 : r.method === "DEC" && r.verdict === "split" ? 0.35 : r.method === "NC" ? 0.85 : r.method === "DQ" ? 0.6 : 0;
  // Only when it matters: a ranked fighter, or a belt.
  const p = ranked || b.kind !== "regular" ? close : 0;
  if (p > 0 && rng.chance(p)) {
    const how = r.method === "NC" ? "a no contest" : r.method === "DQ" ? "a disqualification" : r.method === "DRAW" ? "a draw" : "a split decision";
    open(w, { a: A.id, b: B.id, kind: "rematch", promo: b.promo, why: `${how} at ${where}` }, `After ${how} at ${where}, a rematch between ${fullName(A)} and ${fullName(B)} is wanted.`, big(w, b));
  }
}

/** A storyline pair booked: billed as the rematch, the trilogy or the grudge match. */
export function storyBooked(w: World, ev: MMAEvent, bout: Bout): void {
  const st = storyOf(w, bout.a, bout.b);
  if (!st || st.booked === bout.id) return;
  st.booked = bout.id;
  bout.story = st.kind;
  const A = w.fighters[bout.a];
  const B = w.fighters[bout.b];
  const n = series(w, A, B).n + 1;
  const what = st.kind === "trilogy" ? "The trilogy" : st.kind === "grudge" ? "The grudge match" : "The rematch";
  if (bout.promo === "ufc" || bout.promo === "pfl" || bout.promo === "one" || bout.kind !== "regular") addNews(w, { kind: "booking", promo: bout.promo, ev: ev.id, fighters: [A.id, B.id], text: `${what} is set: ${fullName(A)} vs ${fullName(B)}${n > 1 ? ` ${n}` : ""} at ${ev.name}.` });
}

/** How much a matchmaker wants this pair: a negative cost for an open storyline. */
export function storyPull(w: World, a: string, b: string): number {
  const st = storyOf(w, a, b);
  return st ? (st.kind === "trilogy" ? -10 : -8) : 0;
}

/** Monthly: storylines that went nowhere fade; now and then two contenders near each other start a grudge. */
export function storiesMonthly(w: World, rng: Rng): void {
  w.stories ??= [];
  for (const s of w.stories) {
    if (s.done) continue;
    const A = w.fighters[s.a];
    const B = w.fighters[s.b];
    const gone = !A || !B || A.status !== "active" || B.status !== "active" || A.promo !== s.promo || B.promo !== s.promo || A.div !== B.div;
    const booked = s.booked && w.bouts[s.booked]?.status === "booked";
    if (!booked && (gone || w.day - s.since > KEEP)) s.done = true;
  }
  // Keep the list short: the closed ones go after a while.
  w.stories = w.stories.filter((s) => !s.done || w.day - s.since < 900);
  for (const promo of PROMO_IDS) {
    const p = PROMOTIONS[promo];
    if (promo !== "ufc" && promo !== "pfl" && promo !== "one") continue;
    if (!rng.chance(0.35)) continue;
    const d = rng.pick(p.divisions);
    const ranks = (w.promos[promo].ranks[d] ?? []).map((id) => w.fighters[id]).filter((f) => f && !f.ctrl && f.status === "active" && f.div === d);
    const loud = ranks.filter((f) => f.pers.controversy >= 13);
    if (!loud.length) continue;
    const x = rng.pick(loud);
    const i = ranks.indexOf(x);
    const near = ranks.filter((f, k) => f !== x && Math.abs(k - i) <= 4 && f.gym !== x.gym && !storyOf(w, x.id, f.id));
    if (!near.length) continue;
    const y = rng.pick(near);
    open(w, { a: x.id, b: y.id, kind: "grudge", promo, why: `words traded at ${DIVISIONS[d].name.toLowerCase()}` }, `${fullName(x)} and ${fullName(y)} trade insults online, and the ${p.short} ${DIVISIONS[d].name.toLowerCase()} division has a grudge match in the making.`, true);
  }
}

// ---------------------------------------------------------------- the series between two fighters

/** Their finished fights before this one, oldest first. */
export function meetingsBefore(w: World, b: Bout): Bout[] {
  const A = w.fighters[b.a];
  if (!A) return [];
  return A.bouts
    .map((id) => w.bouts[id])
    .filter((x) => x && x.id !== b.id && x.status === "done" && x.res && x.day <= b.day && ((x.a === b.a && x.b === b.b) || (x.a === b.b && x.b === b.a)))
    .sort((x, y) => x.day - y.day);
}

const winnerOf = (x: Bout) => (x.res?.winner === "a" ? x.a : x.res?.winner === "b" ? x.b : null);

/** Wins each, from b's corners, over the fights before it. */
function scoreOf(past: Bout[], a: string, b: string): { a: number; b: number; d: number } {
  let wa = 0, wb = 0, d = 0;
  for (const x of past) {
    const win = winnerOf(x);
    if (win === a) wa++;
    else if (win === b) wb++;
    else d++;
  }
  return { a: wa, b: wb, d };
}

/** Which meeting this is: 1 for the first, 2 for the rematch. */
export function meetingNo(w: World, b: Bout): number {
  return meetingsBefore(w, b).length + 1;
}

/** The fight as the poster bills it: "Holloway vs. Poirier 2", with the number from the second meeting on. */
export function billing(w: World, b: Bout, vs = "vs."): string {
  const A = w.fighters[b.a];
  const B = w.fighters[b.b];
  const n = meetingNo(w, b);
  return `${A?.surname ?? "?"} ${vs} ${B?.surname ?? "?"}${n > 1 ? ` ${n}` : ""}`;
}

/** The number on the poster for a fight one of the fighters is in ("" for a first meeting). */
export const billNo = (w: World, b: Bout | null | undefined) => {
  if (!b) return "";
  const n = meetingNo(w, b);
  return n > 1 ? ` ${n}` : "";
};

/** For the event page: what the bout is billed as, the series it's part of first. */
export function storyLabel(b: Bout, w?: World): string | null {
  const past = w ? meetingsBefore(w, b) : [];
  if (past.length) {
    const s = scoreOf(past, b.a, b.b);
    const last = past[past.length - 1];
    const level = s.a === s.b;
    const quick = b.day - last.day <= 240;
    const kind = past.length === 1 ? (quick ? "Immediate rematch" : "Rematch") : past.length === 2 ? (level ? "Trilogy: the decider" : "Trilogy") : `Fight ${past.length + 1}${level ? ": the decider" : ""}`;
    return b.farewell ? `Farewell · ${kind.toLowerCase()}` : kind;
  }
  if (b.farewell) return b.story === "trilogy" ? "Farewell trilogy" : "Farewell fight";
  return b.story === "trilogy" ? "Trilogy" : b.story === "rematch" ? "Rematch" : b.story === "grudge" ? "Grudge match" : null;
}

const methodShort = (x: Bout) => {
  const m = x.res?.method;
  if (!m) return "";
  if (m === "DEC") return `${x.res!.verdict === "split" ? "split" : x.res!.verdict === "majority" ? "majority" : "unanimous"} decision`;
  return m === "KO" || m === "TKO" ? "knockout" : m === "SUB" ? "submission" : m === "DQ" ? "disqualification" : m === "DRAW" ? "draw" : "no contest";
};

/** How the series stands before this fight, and how the last one went, for the preview and the fight page. */
export function seriesLine(w: World, b: Bout): string | null {
  const past = meetingsBefore(w, b);
  if (!past.length) return null;
  const A = w.fighters[b.a];
  const B = w.fighters[b.b];
  if (!A || !B) return null;
  const s = scoreOf(past, A.id, B.id);
  const last = past[past.length - 1];
  const lw = winnerOf(last);
  const ev = w.events[last.ev];
  const lastText = lw
    ? `${w.fighters[lw]?.surname} by ${methodShort(last)}${last.res!.method === "DEC" ? "" : ` in round ${last.res!.round}`}`
    : `a ${methodShort(last)}`;
  const when = `${ev ? `${ev.name}, ` : ""}${ymd(last.day).y}`;
  const score = s.a === s.b ? `The series is level at ${s.a}–${s.b}${s.d ? `–${s.d}` : ""}` : `${s.a > s.b ? A.surname : B.surname} leads the series ${Math.max(s.a, s.b)}–${Math.min(s.a, s.b)}${s.d ? `–${s.d}` : ""}`;
  return past.length === 1 ? `They met before: ${lastText} (${when}).` : `${score}. Last time: ${lastText} (${when}).`;
}

/** For a booking: ", a rematch of Poirier's 2019 decision win" ("your" for `me`), or nothing for a first meeting. */
export function rematchOf(w: World, b: Bout, me?: Fighter): string {
  const past = meetingsBefore(w, b);
  if (!past.length) return "";
  const last = past[past.length - 1];
  const lw = winnerOf(last);
  if (past.length === 1) return lw ? `, a rematch of ${lw === me?.id ? "your" : `${w.fighters[lw]?.surname}'s`} ${ymd(last.day).y} ${methodShort(last)} win` : `, a rematch after the ${methodShort(last)} in ${ymd(last.day).y}`;
  const s = scoreOf(past, b.a, b.b);
  return s.a === s.b ? `, the decider with the series at ${s.a}–${s.b}` : `, their ${past.length === 2 ? "trilogy" : `fight number ${past.length + 1}`}`;
}

/** After a fight between two who'd met before: how the series stands now, for the news. */
export function seriesAfter(w: World, b: Bout): string | null {
  const past = meetingsBefore(w, b);
  if (!past.length || !b.res) return null;
  const win = winnerOf(b);
  if (!win) return null;
  const lose = win === b.a ? b.b : b.a;
  const W = w.fighters[win];
  const L = w.fighters[lose];
  if (!W || !L) return null;
  const before = scoreOf(past, win, lose);
  const after = { w: before.a + 1, l: before.b };
  const sc = `${after.w}–${after.l}`;
  const lastLoss = [...past].reverse().find((x) => winnerOf(x) === lose);
  if (after.w === after.l) return `${fullName(W)} evens the series with ${L.surname} at ${sc}: a trilogy is the obvious next fight.`;
  if (past.length === 1 && lastLoss) return `${fullName(W)} avenges the ${ymd(lastLoss.day).y} loss to ${L.surname}: the series is ${sc}.`;
  if (past.length >= 2 && before.a === before.b) return `${fullName(W)} wins the ${past.length === 2 ? "trilogy" : "decider"} with ${L.surname}, ${sc}, and settles it.`;
  if (after.l === 0) return `${fullName(W)} beats ${L.surname} again: ${sc}, and no doubt left.`;
  return `${fullName(W)} goes ${sc} up in the series with ${L.surname}.`;
}
