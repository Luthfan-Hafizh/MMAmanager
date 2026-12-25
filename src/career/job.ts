// The player's side of job security (world/jobsecurity.ts): the manager passes on what
// the matchmaker says when the score crosses a level, and a loss on a last chance ends
// in one of four ways, as the score after it says: kept on, a new deal on less money,
// the deal not renewed, or released.

import { money } from "../core/util";
import { PROMOTIONS, the, The } from "../data/promotions";
import type { Bout, Fighter, World } from "../model/types";
import { addNews, fullName, isChampion, rankOf } from "../world/core";
import { levers } from "./difficulty";
import { JOB_NAMES, jobSecurity, type JobLevel, type JobSecurity } from "../world/jobsecurity";
import { notify } from "./inbox";
import { toFreeAgency } from "./offers";

const ORDER: Record<JobLevel, number> = { safe: 0, warned: 1, last: 2 };
/** After a loss on a last chance: kept on at this score or above, offered less money above the next. */
const KEEP_AT = 22;
const PAYCUT_AT = 12;

function lower(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

/** The reasons in a sentence each way: what counts against, and what for. */
export function jobWhy(js: JobSecurity): { against: string; for: string } {
  const neg = js.reasons.filter((r) => r.d < 0).slice(0, 3).map((r) => lower(r.text));
  const pos = js.reasons.filter((r) => r.d > 0).slice(0, 2).map((r) => lower(r.text));
  return { against: neg.join(", ") || "nothing in particular", for: pos.join(", ") || "not much" };
}

/** Score the fighter's place now; the manager speaks up when the level changes. */
export function jobCheck(w: World, f: Fighter, quiet = false): JobSecurity | null {
  const fc = w.career.fc[f.id];
  if (!fc) return null;
  const js = jobSecurity(w, f);
  if (!js || !f.promo) {
    fc.job = undefined;
    return null;
  }
  const was = fc.job?.level ?? "safe";
  if (!quiet && js.level !== was) {
    const p = PROMOTIONS[f.promo];
    const why = jobWhy(js);
    const facts = [{ k: "Job security", v: `${js.score} of 100: ${JOB_NAMES[js.level].toLowerCase()}`, tone: js.level === "safe" ? ("good" as const) : js.level === "warned" ? ("warn" as const) : ("bad" as const) }];
    if (ORDER[js.level] > ORDER[was]) {
      notify(w, {
        kind: "contract",
        fighter: f.id,
        from: "Your manager",
        subject: js.level === "last" ? "One more loss and you're gone" : `${The(p.id)} wants a win`,
        body: `The ${p.short} matchmaker called. ${js.level === "last" ? `Lose the next fight and they let you go.` : "Nobody is talking about a release yet, but the next fight matters: they need a win."} What counts against: ${why.against}. What counts for: ${why.for}.`,
        facts,
      });
    } else {
      notify(w, {
        kind: "contract",
        fighter: f.id,
        from: "Your manager",
        subject: js.level === "safe" ? "Off the bubble" : "Some breathing room",
        body: js.level === "safe" ? `${The(p.id)} has stopped talking about a release: your place is safe again.` : `It isn't last-chance territory any more, but ${the(p.id)} still wants to see wins.`,
        facts,
      });
    }
  }
  fc.job = { level: js.level, score: js.score, day: w.day, test: fc.job?.test };
  return js;
}

/** Monthly: rankings move, prospects arrive and the score with them. */
export function jobMonthly(w: World): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (f && f.status === "active" && !f.booked) jobCheck(w, f);
  }
}

/** Off the roster: the ranking, the deal and the promotion go. */
export function cutPlayer(w: World, f: Fighter, why: string): void {
  const p = f.promo;
  if (!p) return;
  const fc = w.career.fc[f.id];
  toFreeAgency(w, f);
  if (fc) fc.job = undefined;
  addNews(w, { kind: "release", promo: p, fighters: [f.id], text: `${fullName(f)} has been released by ${the(p)} (${why}).` });
  notify(w, { kind: "contract", fighter: f.id, from: PROMOTIONS[p].short, subject: `Released by ${the(p)}`, body: `You're a free agent (${why}). A win or two somewhere else, and the phone rings again.` });
}

/**
 * After a fight at the fighter's own promotion. A loss on a last chance: kept on, less
 * money, not renewed or released, as the score after it says. Otherwise the level is
 * scored again (the manager speaks up if it changed). The line for the result message, or "".
 */
export function jobAfterFight(w: World, f: Fighter, b: Bout, won: boolean, lost: boolean): string {
  const fc = w.career.fc[f.id];
  if (!fc || !f.promo || b.promo !== f.promo) return "";
  // Kept: a release clears it from the fighter, and the text still needs it.
  const promo = f.promo;
  const before = fc.job?.level ?? "safe";
  fc.job = fc.job ? { ...fc.job, test: undefined } : undefined;
  const short = PROMOTIONS[promo].short;
  // Very hard: two losses in a row and the promotion lets a fighter go, a champion or a top-five
  // contender aside (career/difficulty.ts).
  const r = rankOf(w, f);
  if (lost && f.streak <= -2 && levers(w).cutAfterTwo && !isChampion(w, f) && !(r !== null && r > 0 && r <= 5) && PROMOTIONS[promo].tier !== "amateur") {
    cutPlayer(w, f, "two losses in a row");
    return `Two losses in a row: ${the(promo)} lets you go.`;
  }
  if (lost && before === "last") {
    const js = jobSecurity(w, f);
    if (!js) return "";
    if (js.score >= KEEP_AT) {
      jobCheck(w, f, true);
      const top = js.reasons.find((r) => r.d > 0);
      return `${The(promo)} keeps you on, for now${top ? `: ${lower(top.text)} counted for more than the loss` : ""}.`;
    }
    if (!f.contract || f.contract.left <= 0) {
      cutPlayer(w, f, "contract not renewed");
      return `${The(promo)} won't offer a new deal: you're a free agent.`;
    }
    if (js.score >= PAYCUT_AT) {
      fc.job = { level: "last", score: js.score, day: w.day };
      const k = f.contract;
      notify(w, {
        kind: "life",
        fighter: f.id,
        from: short,
        subject: "Stay on less money?",
        body: `${The(promo)} will keep you on one condition: a quarter less a fight, ${money(Math.round((k.show * 0.75) / 100) * 100)} to show and ${money(Math.round((k.win * 0.75) / 100) * 100)} to win, for the rest of the deal. Say no and the deal is over.`,
        needs: true,
        actions: [
          { id: "life:take", label: "Take the cut and stay", primary: true, hint: `A quarter less for ${k.left === 1 ? "the last fight" : `the ${k.left} fights left`} on the deal.` },
          { id: "life:leave", label: "Turn it down and leave", danger: true, hint: "A free agent from today, open to every other promotion." },
        ],
        data: { ev: "paycut" },
      });
      return `${The(promo)} offers to keep you on less money.`;
    }
    cutPlayer(w, f, `${-f.streak} losses in a row`);
    return `${The(promo)} keeps its word: you're released.`;
  }
  const js = jobCheck(w, f, won);
  if (won && js && before !== "safe") {
    if (js.level === "safe") return "The win takes the pressure off: no more talk of a release.";
    return "The win buys time, but the promotion still wants more.";
  }
  return "";
}
