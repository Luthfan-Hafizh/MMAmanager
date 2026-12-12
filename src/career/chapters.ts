// Career chapters: a goal for the next stretch of the career, picked from three that fit
// where the fighter is (a regional prospect wants the big show, a contender the top five, a
// champion defences and a second belt). Meeting it in time pays: a sponsor's bonus, the
// fans, legacy, morale. Missing it stings. Every January, the year in review: the fights,
// the money, the best win, the rankings and what the year did to the division.

import { money, plural } from "../core/util";
import { dayOf, ymd } from "../core/time";
import { countryOf } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, TIER_RANK } from "../data/promotions";
import { isFinish } from "../engine/sim";
import type { Bout, Fact, Fighter, Message, World } from "../model/types";
import { addLegacy, fullName, isChampion, rankOf, recordText, touch } from "../world/core";
import { closeMessages, notify } from "./inbox";
import { ledger } from "./money";
import { moraleShift } from "./trust";

export type GoalId = "signbig" | "belt" | "streak" | "finishes" | "rank15" | "rank5" | "bonuses" | "home" | "unbeaten" | "defend" | "twodiv" | "star";

export interface Chapter {
  id: GoalId;
  /** The day it was set, and the day it must be met by. */
  set: number;
  until: number;
  /** How many: wins in a row, finishes, defences, bonuses, fights unbeaten. */
  n: number;
  /** Where the fighter stood when it was set (the division, the defences so far). */
  div: string;
  defences: number;
  /** The reward, set with the goal. */
  pay: number;
  /** The promotion it was set at: a place in the rankings counts there only. */
  promo?: string;
}

export interface ChapterDone {
  id: GoalId;
  label: string;
  ok: boolean;
  day: number;
}

const MONTH = 30.4;

const LABEL: Record<GoalId, (n: number) => string> = {
  signbig: () => "Sign with the UFC or the PFL",
  belt: () => "Win a title",
  streak: (n) => `Win ${n} in a row`,
  finishes: (n) => `Finish ${n} opponents`,
  rank15: () => "Break into the top fifteen",
  rank5: () => "Break into the top five",
  bonuses: (n) => `Earn ${plural(n, "fight-night bonus", "fight-night bonuses")}`,
  home: () => "Fight on a big card at home",
  unbeaten: (n) => `Go ${n} fights unbeaten`,
  defend: (n) => `Defend the belt ${n === 1 ? "once" : n === 2 ? "twice" : `${n} times`}`,
  twodiv: () => "Win a belt at a second weight",
  star: () => "Become a star (popularity 80)",
};

export function chapterLabel(c: { id: GoalId; n: number }): string {
  return LABEL[c.id](c.n);
}

/** How long each goal gets, in months. */
const MONTHS: Record<GoalId, number> = { signbig: 24, belt: 24, streak: 18, finishes: 18, rank15: 18, rank5: 24, bonuses: 18, home: 24, unbeaten: 18, defend: 24, twodiv: 30, star: 30 };

function tierOf(f: Fighter): number {
  return f.promo ? TIER_RANK[PROMOTIONS[f.promo].tier] : 0;
}

function defencesOf(w: World, f: Fighter): number {
  let n = 0;
  for (const p of Object.values(w.promos)) for (const r of p.reigns) if (r.fighter === f.id) n += r.defenses;
  return n;
}

/** The goals that fit where the fighter is now, best first. */
export function goalChoices(w: World, f: Fighter): { id: GoalId; n: number }[] {
  const p = f.promo ? PROMOTIONS[f.promo] : null;
  const big = !!p && (p.tier === "major" || p.tier === "league");
  const rank = rankOf(w, f);
  const champ = isChampion(w, f);
  const out: { id: GoalId; n: number }[] = [];
  if (champ) {
    out.push({ id: "defend", n: 2 });
    if (big) out.push({ id: "twodiv", n: 1 });
    if (f.pop < 80) out.push({ id: "star", n: 1 });
    out.push({ id: "unbeaten", n: 3 });
  } else if (!big) {
    out.push({ id: "signbig", n: 1 }, { id: "belt", n: 1 }, { id: "streak", n: 4 }, { id: "finishes", n: 3 });
  } else if (rank === null || rank > 15) {
    out.push({ id: "rank15", n: 1 }, { id: "streak", n: 3 }, { id: "finishes", n: 3 });
    if (f.promo === "ufc") out.push({ id: "bonuses", n: 2 });
  } else if (rank > 5) {
    out.push({ id: "rank5", n: 1 }, { id: "streak", n: 3 }, { id: "home", n: 1 });
    if (f.promo === "ufc") out.push({ id: "bonuses", n: 2 });
  } else {
    out.push({ id: "belt", n: 1 }, { id: "unbeaten", n: 3 }, { id: "home", n: 1 });
    if (f.pop < 80) out.push({ id: "star", n: 1 });
  }
  return out.slice(0, 3);
}

/** What meeting a goal pays: more the higher the stage. */
function payFor(f: Fighter, id: GoalId): number {
  const base = [2000, 4000, 8000, 15000, 30000, 60000][Math.min(5, tierOf(f))] ?? 5000;
  const hard = id === "twodiv" || id === "belt" || id === "rank5" || id === "star" ? 2 : id === "defend" || id === "signbig" ? 1.5 : 1;
  return Math.round((base * hard) / 500) * 500;
}

function boutsSince(w: World, f: Fighter, day: number): Bout[] {
  return f.bouts.map((id) => w.bouts[id]).filter((b): b is Bout => !!b && b.status === "done" && !!b.res && b.day >= day);
}

const won = (b: Bout, f: Fighter) => (b.res!.winner === "a" ? b.a : b.res!.winner === "b" ? b.b : null) === f.id;
const lost = (b: Bout, f: Fighter) => b.res!.winner !== null && !won(b, f) && b.res!.method !== "NC";

/** Where a goal stands: a line of progress, and whether it is met or out of reach. */
export function chapterProgress(w: World, f: Fighter, c: Chapter): { text: string; ok: boolean; failed: boolean } {
  const bs = boutsSince(w, f, c.set);
  const late = w.day > c.until;
  let ok = false;
  let text = "";
  switch (c.id) {
    case "signbig": {
      ok = !!f.promo && (PROMOTIONS[f.promo].tier === "major" || PROMOTIONS[f.promo].tier === "league");
      text = ok ? "Signed" : `At ${f.promo ? PROMOTIONS[f.promo].short : "no promotion"}`;
      break;
    }
    case "belt":
    case "twodiv": {
      const reign = Object.values(w.promos).flatMap((p) => p.reigns).find((r) => r.fighter === f.id && r.won >= c.set && (c.id === "belt" || r.div !== c.div));
      ok = !!reign;
      text = ok ? "Belt won" : c.id === "twodiv" ? `Still only the ${DIVISIONS[c.div as keyof typeof DIVISIONS]?.name.toLowerCase() ?? ""} belt` : "No belt yet";
      break;
    }
    case "streak": {
      let run = 0;
      let best = 0;
      for (const b of bs.slice().sort((x, y) => x.day - y.day)) {
        if (b.res!.method === "NC") continue;
        run = won(b, f) ? run + 1 : 0;
        best = Math.max(best, run);
      }
      ok = best >= c.n;
      text = `${run} in a row now${best > run ? ` (best ${best})` : ""}, ${c.n} needed`;
      break;
    }
    case "finishes": {
      const n = bs.filter((b) => won(b, f) && isFinish(b.res!.method)).length;
      ok = n >= c.n;
      text = `${n} of ${c.n} finishes`;
      break;
    }
    case "rank15":
    case "rank5": {
      const r = !c.promo || f.promo === c.promo ? rankOf(w, f) : null;
      const need = c.id === "rank15" ? 15 : 5;
      ok = r !== null && r <= need;
      text = r === null ? "Unranked" : r === 0 ? "Champion" : `#${r} now, top ${need} needed`;
      break;
    }
    case "bonuses": {
      let n = 0;
      for (const b of bs) for (const x of b.res!.bonus ?? []) if (x === "fotn" || x === `potn-${b.a === f.id ? "a" : "b"}`) n++;
      ok = n >= c.n;
      text = `${n} of ${c.n} bonuses`;
      break;
    }
    case "home": {
      const at = bs.find((b) => {
        const ev = w.events[b.ev];
        const t = PROMOTIONS[b.promo].tier;
        return ev && ev.country === f.country && (t === "major" || t === "league");
      });
      ok = !!at;
      text = ok ? `Fought at home: ${w.events[at!.ev]?.name ?? ""}` : `No big card in ${countryOf(f.country).name} yet`;
      break;
    }
    case "unbeaten": {
      const list = bs.filter((b) => b.res!.method !== "NC");
      const loss = list.some((b) => lost(b, f));
      ok = !loss && list.length >= c.n;
      text = loss ? "A loss ended it" : `${list.length} of ${c.n} fights unbeaten`;
      if (loss) return { text, ok: false, failed: true };
      break;
    }
    case "defend": {
      const n = defencesOf(w, f) - c.defences;
      ok = n >= c.n;
      text = `${n} of ${c.n} defences`;
      if (!ok && !isChampion(w, f) && bs.length) return { text: "The belt is gone", ok: false, failed: true };
      break;
    }
    case "star": {
      ok = f.pop >= 80;
      text = `Popularity ${Math.round(f.pop)} of 80`;
      break;
    }
  }
  return { text, ok, failed: !ok && late };
}

function manager(w: World): string {
  return w.career.mode === "manager" ? (w.career.agency?.name ?? "The agency") : "Your team";
}

/** How the fighter's fights have gone: wins, losses, and the share won (null before the first). */
function recordOf(f: Fighter): { w: number; l: number; rate: number | null } {
  const n = f.rec.w + f.rec.l;
  return { w: f.rec.w, l: f.rec.l, rate: n ? f.rec.w / n : null };
}

/**
 * How realistic a goal looks from here, in the team's words: read from the stage, the ranking,
 * the record and the popularity. An honest guess, not a promise.
 */
function goalOdds(w: World, f: Fighter, id: GoalId, n: number): { word: string; why: string } {
  const rank = rankOf(w, f);
  const r = recordOf(f);
  const tier = tierOf(f);
  const good = r.rate === null ? 0.6 : r.rate;
  const say = (k: number, why: string) => ({ word: ["A long shot", "A stretch", "Realistic", "Very likely"][Math.max(0, Math.min(3, k))], why });
  switch (id) {
    case "signbig":
      return say(tier >= 2 && good >= 0.7 ? 2 : tier >= 1 && good >= 0.6 ? 1 : 0, tier >= 2 ? "Regional winners get the call" : "A few wins in a row on a regional card come first");
    case "belt":
      if (tier >= 4) return say(rank !== null && rank <= 3 ? 2 : rank !== null && rank <= 8 ? 1 : 0, rank === null ? "Unranked: a long way to a title shot" : `#${rank} now`);
      return say(good >= 0.75 && tier >= 1 ? 2 : good >= 0.6 ? 1 : 0, "Titles come to the winners of the promotion you're in");
    case "streak":
    case "unbeaten":
      return say(good >= 0.8 ? 2 : good >= 0.6 ? 1 : 0, r.rate === null ? "No fights yet to judge by" : `You win ${Math.round(good * 100)}% of your fights`);
    case "finishes": {
      const fin = f.rec.koW + f.rec.subW;
      const fr = f.rec.w ? fin / f.rec.w : 0.5;
      return say(fr >= 0.6 ? 2 : fr >= 0.35 ? 1 : 0, f.rec.w ? `${Math.round(fr * 100)}% of your wins are finishes` : "No wins yet to judge by");
    }
    case "rank15":
      return say(good >= 0.7 ? 2 : 1, "Two or three good wins usually do it");
    case "rank5":
      return say(rank !== null && rank <= 9 ? 2 : 1, rank === null ? "Unranked now" : `#${rank} now`);
    case "bonuses":
      return say(f.rec.w && (f.rec.koW + f.rec.subW) / f.rec.w >= 0.6 ? 1 : 0, "Bonuses go to finishes and wars");
    case "home":
      return say(f.pop >= 55 ? 2 : 1, f.pop >= 55 ? "A draw at home: promoters notice" : "The promotion has to bring a card to your country");
    case "defend":
      return say(good >= 0.8 ? 2 : 1, "Two defences means two of the division's best");
    case "twodiv":
      return say(0, "A new division, a new ladder");
    case "star":
      return say(f.pop >= 65 ? 2 : f.pop >= 50 ? 1 : 0, `Popularity ${Math.round(f.pop)} now`);
  }
}

/**
 * Why the question comes now, and who asks it: a reporter from home at the start of a career,
 * the sponsor after a goal met, the team after one missed, a podcast after a pass, the media
 * day for a champion. The same question, in the place it would really come up.
 */
function askedBy(w: World, f: Fighter): { from: string; subject: string; why: string } {
  const fc = w.career.fc[f.id];
  const last = fc.chapters?.[0];
  const me = w.career.mode === "manager";
  const you = me ? f.surname : "you";
  const town = f.hometown || countryOf(f.country).name;
  const k = (w.day + f.id.length) % 4;
  if (fc.chapterAsk === undefined) {
    const paper = `${town} ${["Herald", "Sports Radio", "Evening News", "Gazette"][k]}`;
    return {
      from: paper,
      subject: `${paper} asks: what's the goal?`,
      why: `The ${paper} is doing a piece on ${town}'s new fighter, and asks the question every new fighter gets: what's the goal? Whatever ${me ? f.surname : "you"} say${me ? "s" : ""} goes in print, and the team will build the next stretch around it. A local sponsor has already offered a bonus if it happens.`,
    };
  }
  if (isChampion(w, f)) {
    return {
      from: `${f.promo ? PROMOTIONS[f.promo].short : "The promotion"} media day`,
      subject: `Media day: what's next for the champion?`,
      why: `Every microphone at media day points at the belt, and every reporter asks the same thing: what's next for ${you}? The answer sets the next chapter, and the sponsors are listening.`,
    };
  }
  if (last && !last.ok) {
    return {
      from: manager(w),
      subject: `After ${last.label.toLowerCase()}: a new target`,
      why: `${last.label} didn't happen in time. The team sits down to reset: a goal that fits where ${you} ${me ? "is" : "are"} now, and a sponsor willing to back it.`,
    };
  }
  if (last && last.ok) {
    return {
      from: "Your sponsor",
      subject: `${last.label} done. What's next?`,
      why: `The sponsor that paid the bonus for "${last.label.toLowerCase()}" wants to back the next one. They want to know what ${you} ${me ? "is" : "are"} chasing now.`,
    };
  }
  const show = ["The Ground Game", "Corner Talk Live", "Off the Cage", "The Long Round"][k];
  return {
    from: show,
    subject: `${show} asks what ${you} ${me ? "is" : "are"} chasing`,
    why: `It's been a while without a goal on the board, and ${show}'s host asks it on air: what is ${you} chasing? Say it, and the team builds around it.`,
  };
}

/** Offer the next chapter's goals. */
function offerGoals(w: World, f: Fighter): Message | null {
  const fc = w.career.fc[f.id];
  const ch = goalChoices(w, f);
  if (!fc || !ch.length) return null;
  const ask = askedBy(w, f);
  fc.chapterAsk = w.day;
  const rank = rankOf(w, f);
  const now: Fact[] = [
    { k: "Where you are", v: `${f.promo ? PROMOTIONS[f.promo].short : "No promotion"} · ${recordText(f)}${rank === null ? "" : rank === 0 ? " · champion" : ` · #${rank}`}` },
    { k: "If it's met", v: "The bonus, popularity +3, legacy +2, morale up", tone: "good" },
    { k: "If it's missed", v: "Morale down for a while", tone: "warn" },
  ];
  return notify(w, {
    kind: "info",
    fighter: f.id,
    from: ask.from,
    subject: ask.subject,
    body: `${ask.why} Meet the goal in time and the sponsor pays, the fans notice and it counts toward the legacy; miss it and it stings for a while.`,
    ref: `chapter:${f.id}:${w.day}`,
    needs: true,
    facts: now,
    actions: [
      ...ch.map((c, i) => {
        const odds = goalOdds(w, f, c.id, c.n);
        const by = dayText(w.day + Math.round(MONTHS[c.id] * MONTH));
        return { id: `chapter:${c.id}:${c.n}`, label: chapterLabel(c), primary: i === 0, hint: `By ${by}, ${money(payFor(f, c.id))} bonus. ${odds.word}: ${odds.why.charAt(0).toLowerCase()}${odds.why.slice(1)}.` };
      }),
      { id: "chapter:none", label: "No goal for now", hint: "Nothing to win or lose. Asked again in about three months." },
    ],
  });
}

/** The player's choice. */
export function answerChapter(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const fc = f ? w.career.fc[f.id] : undefined;
  if (!f || !fc) return "";
  if (m.ref) closeMessages(w, m.ref, "Answered");
  if (action === "chapter:none") {
    fc.chapterAsk = w.day;
    return "No goal for now. Ask again in a few months.";
  }
  const [, id, n] = action.split(":");
  const gid = id as GoalId;
  fc.chapter = { id: gid, n: Number(n) || 1, set: w.day, until: w.day + Math.round(MONTHS[gid] * MONTH), div: f.div, defences: defencesOf(w, f), pay: payFor(f, gid), promo: f.promo ?? undefined };
  touch(w);
  return `The goal: ${chapterLabel(fc.chapter)}, by ${dayText(fc.chapter.until)}.`;
}

function dayText(day: number): string {
  const t = ymd(day);
  return `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][t.m]} ${t.y}`;
}

/** Weekly: goals met or missed, and the next one offered. */
export function chaptersWeekly(w: World): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc || f.status !== "active") continue;
    const c = fc.chapter;
    if (c) {
      const p = chapterProgress(w, f, c);
      if (!p.ok && !p.failed) continue;
      closeChapter(w, f, c, p.ok, p.text);
      continue;
    }
    // Two weeks into a career, then a month after the last chapter closed (or was declined, three months).
    const since = fc.chapterAsk ?? (w.career.retiredAt ?? w.start);
    const wait = fc.chapterAsk === undefined ? 14 : fc.chapters?.length && fc.chapters[0].day === fc.chapterAsk ? 30 : 90;
    if (w.day - since < wait) continue;
    if (w.inbox.some((m) => m.fighter === f.id && m.ref?.startsWith("chapter:") && !m.done)) continue;
    offerGoals(w, f);
  }
}

function closeChapter(w: World, f: Fighter, c: Chapter, ok: boolean, how: string): void {
  const fc = w.career.fc[f.id];
  const label = chapterLabel(c);
  fc.chapter = undefined;
  fc.chapterAsk = w.day;
  (fc.chapters ??= []).unshift({ id: c.id, label, ok, day: w.day });
  if (fc.chapters.length > 30) fc.chapters.length = 30;
  const name = w.career.mode === "manager" ? fullName(f) : "You";
  if (ok) {
    if (w.career.mode === "fighter") ledger(w, { amount: c.pay, what: `Chapter bonus: ${label}`, cat: "sponsor", fighter: f.id });
    f.pop = Math.min(100, f.pop + 3);
    addLegacy(f, { goals: 2 });
    moraleShift(w, f, 10, `Goal met: ${label}`);
  } else {
    moraleShift(w, f, -8, `Goal missed: ${label}`);
  }
  notify(w, {
    kind: "info",
    fighter: f.id,
    from: manager(w),
    subject: ok ? `Chapter done: ${label}` : `Chapter missed: ${label}`,
    body: ok
      ? `${name} did it: ${label.toLowerCase()}. ${w.career.mode === "fighter" ? `The sponsor pays the ${money(c.pay)} bonus, ` : ""}the fans noticed, and it goes in the story of the career (legacy +2, morale up). Time for the next goal.`
      : `${how}. ${label} didn't happen in time, and it stings (morale down). A new goal next month: there's always the next chapter.`,
    facts: [{ k: "Goal", v: label, tone: ok ? "good" : "bad" }, { k: "Where it ended", v: how }],
  });
  touch(w);
}

// ---------- the year in review ----------

/** January 1st: the year gone, for each of the player's fighters. */
export function yearInReview(w: World): void {
  const t = ymd(w.day);
  if (t.m !== 0 || t.d !== 1) return;
  const from = dayOf(t.y - 1, 0, 1);
  const to = w.day;
  const year = t.y - 1;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (!f || f.status !== "active") continue;
    const bs = f.bouts.map((b) => w.bouts[b]).filter((b): b is Bout => !!b && b.status === "done" && !!b.res && b.day >= from && b.day < to);
    // A career only weeks old has no year to review.
    const began = Math.max(w.start, w.career.retiredAt ?? 0);
    if (!bs.length && began > from + 120) continue;
    const wins = bs.filter((b) => won(b, f));
    const losses = bs.filter((b) => lost(b, f));
    const fin = wins.filter((b) => isFinish(b.res!.method)).length;
    // The best win: the highest-ranked opponent beaten, else the best rated.
    const opp = (b: Bout) => w.fighters[b.a === f.id ? b.b : b.a];
    const oppRank = (b: Bout) => (b.a === f.id ? b.rankB : b.rankA);
    const best = wins.slice().sort((x, y) => (oppRank(x) ?? 99) - (oppRank(y) ?? 99) || (opp(y)?.elo ?? 0) - (opp(x)?.elo ?? 0))[0];
    const earned = w.career.ledger.filter((e) => e.fighter === f.id && e.day >= from && e.day < to && e.amount > 0 && (e.cat === "purse" || e.cat === "bonus" || e.cat === "sponsor")).reduce((a, e) => a + e.amount, 0);
    const awards = w.awards.filter((a) => a.year === year && a.fighters.includes(f.id));
    // The rankings, then and now, from the career's arc (world/arc.ts: day, overall, place in threes).
    const hx = f.hx ?? [];
    let placeThen: number | null = null;
    for (let k = 0; k + 2 < hx.length; k += 3) if (hx[k] <= from) placeThen = hx[k + 2];
    const r = rankOf(w, f);
    const placeNow = r === null ? 99 : r;
    const placeTxt = (p: number | null) => (p === null || p === 99 ? "unranked" : p === 0 ? "champion" : `#${p}`);
    // The division: a new champion, or the same one.
    const ps = f.promo ? w.promos[f.promo] : null;
    const newChamp = ps?.reigns.filter((rg) => rg.div === f.div && rg.won >= from && rg.won < to && !rg.interim).pop();
    const champName = newChamp ? w.fighters[newChamp.fighter] : null;
    const facts: Fact[] = [
      { k: "Fights", v: bs.length ? `${wins.length}-${losses.length}${bs.length - wins.length - losses.length ? `-${bs.length - wins.length - losses.length}` : ""}${fin ? `, ${plural(fin, "finish", "finishes")}` : ""}` : "None", tone: wins.length > losses.length ? "good" : losses.length > wins.length ? "bad" : undefined },
      ...(best ? [{ k: "Best win", v: `${fullName(opp(best))}${oppRank(best) !== null && oppRank(best) !== undefined ? ` (${oppRank(best) === 0 ? "the champion" : `#${oppRank(best)}`})` : ""}` }] : []),
      { k: "Rankings", v: `${placeTxt(placeThen)} → ${placeTxt(placeNow)}`, tone: placeThen !== null && placeNow < placeThen ? "good" : placeThen !== null && placeNow > placeThen ? "bad" : undefined },
      { k: "Earned", v: money(earned) },
      { k: "Record now", v: recordText(f) },
      ...(awards.length ? [{ k: "Awards", v: awards.map((a) => a.kind).join(", "), tone: "good" as const }] : []),
      ...(champName ? [{ k: "The division", v: `${fullName(champName)} took the ${DIVISIONS[f.div].name.toLowerCase()} belt` }] : []),
    ];
    const ch = w.career.fc[f.id]?.chapter;
    if (ch) facts.push({ k: "This chapter", v: `${chapterLabel(ch)}: ${chapterProgress(w, f, ch).text}, by ${dayText(ch.until)}` });
    const lines: string[] = [];
    if (!bs.length) lines.push("No fights this year.");
    else if (wins.length && !losses.length) lines.push(`An unbeaten year${fin ? `, ${fin} of them inside the distance` : ""}.`);
    else if (losses.length > wins.length) lines.push("A hard year. The next one is a fresh page.");
    else lines.push("Wins and lessons.");
    if (best) lines.push(`The win people will remember: ${fullName(opp(best))}.`);
    notify(w, {
      kind: "info",
      fighter: f.id,
      from: manager(w),
      subject: `${year} in review: ${w.career.mode === "manager" ? fullName(f) : "your year"}`,
      body: `${lines.join(" ")} Here's ${year} in numbers, and where ${w.career.mode === "manager" ? f.first : "you"} stand going into ${t.y}.`,
      facts,
    });
  }
}
