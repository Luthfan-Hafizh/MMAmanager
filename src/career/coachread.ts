// The head coach's read of a fight (roadmap item 43): the key to it, said with how sure he is
// ("I'm sure", "I think", "My gut says", the scout's scale), and it can be wrong. How often
// it's wrong follows his Tactics (a coach at 8 misreads about one fight in four, one at 17
// about one in fifteen) and the scout's report under it (a report that names the wrong weak
// spot misleads him too); his specialty tilts what he sees when he's wrong. On Easy and Normal
// the camp's plan is built on his read. A high-ego coach of your own argues when you plan
// against it; overrule him when he's right and trust drops, when he's wrong and he trusts your
// judgment more and argues less. After the fight the Why card says whether he read it right,
// and the Team page keeps his record.

import { hashString } from "../core/rng";
import { clamp } from "../core/util";
import type { FightPlan } from "../engine/plan";
import { groupScore } from "../model/attributes";
import type { Bout, Camp, Fighter, World } from "../model/types";
import { truthOf } from "./intel";
import { reportNow, type Sure } from "./scout";
import { headCoachOf } from "./staff";
import { trustShift } from "./trust";
import { addWhy } from "./why";

export type ReadKey = "wrestle" | "stand" | "body" | "legs" | "chin" | "subs" | "pace" | "counter";
export const READ_KEYS: ReadKey[] = ["wrestle", "stand", "body", "legs", "chin", "subs", "pace", "counter"];

/** How the coach says how sure he is. */
export const SURE_SAY: Record<Sure, string> = { sure: "I'm sure", likely: "I think", hunch: "My gut says" };

export interface CoachRead {
  key: ReadKey;
  /** Whether it is the real key to the fight. He doesn't know. */
  right: boolean;
  sure: Sure;
  /** In his words, after the "I'm sure:". */
  says: string;
  /** The key in a few words. */
  short: string;
  /** The coach. */
  by: string;
}

const unit = (key: string) => (hashString(key) % 10000) / 10000;

/** How often a coach misreads a fight, by his Tactics (1-20): about 1 in 4 at 8, 1 in 15 at 17. */
export function wrongRate(tactics: number): number {
  return clamp(0.25 * Math.exp(-0.1469 * (tactics - 8)), 0.03, 0.5);
}

/** Right or wrong for one read: the same draw every time for the same fight and coach. */
export function readIsRight(key: string, tactics: number, misled = 0): boolean {
  return unit(key) >= clamp(wrongRate(tactics) + misled, 0.03, 0.6);
}

/** The key to the fight as it really is: keep it standing against a better wrestler, else his weak spot, else the styles. */
export function trueKey(f: Fighter, opp: Fighter): ReadKey {
  const t = truthOf(opp);
  const mine = groupScore(f.attrs, "wrestling");
  const his = groupScore(opp.attrs, "wrestling");
  const canWrestle = f.attrs.takedowns >= 11;
  if (his - mine >= 1.5 && opp.attrs.takedowns > f.attrs.tdd) return "stand";
  if (t.weak === "chin") return "chin";
  if (t.weak === "cardio") return "body";
  if (t.weak === "legs") return "legs";
  if (t.weak === "tdd" || t.weak === "bottom") return canWrestle ? "wrestle" : "pace";
  if (t.weak === "subDef") return f.attrs.subs >= 11 ? "subs" : canWrestle ? "wrestle" : "pace";
  if (t.type === "wrestler" || t.type === "grappler") return "stand";
  if (t.approach === "pressure") return "counter";
  if (mine - his >= 1.5 && canWrestle) return "wrestle";
  return "pace";
}

/** A wrong read: another key, tilted towards what his specialty sees. */
function wrongKey(truth: ReadKey, spec: string | undefined, key: string): ReadKey {
  const tilt = (k: ReadKey): number => {
    if (spec === "Wrestling base") return k === "wrestle" ? 3 : 1;
    if (spec === "Striking base") return k === "stand" || k === "chin" || k === "legs" ? 2 : 1;
    if (spec === "Grappling base") return k === "subs" || k === "wrestle" ? 2 : 1;
    return 1;
  };
  const opts = READ_KEYS.filter((k) => k !== truth);
  const sum = opts.reduce((a, k) => a + tilt(k), 0);
  let x = unit(`${key}:wrong`) * sum;
  for (const k of opts) {
    x -= tilt(k);
    if (x < 0) return k;
  }
  return opts[opts.length - 1];
}

function words(k: ReadKey, sex?: "M" | "F"): { says: string; short: string } {
  const f = sex === "F";
  const he = f ? "she" : "he";
  const him = f ? "her" : "him";
  const his = f ? "her" : "his";
  const He = f ? "She" : "He";
  const His = f ? "Her" : "His";
  switch (k) {
    case "wrestle":
      return { says: `take ${him} down. ${He} can't stop the shot, and ${he}'s lost on ${his} back.`, short: `take ${him} down` };
    case "stand":
      return { says: `keep it standing. Don't go to the mat with ${him}: that's where ${he} wins.`, short: "keep it standing" };
    case "body":
      return { says: `go to the body. Empty ${his} gas tank and the rest goes with it.`, short: "go to the body" };
    case "legs":
      return { says: `chop the legs. Take ${his} base and ${he} can't move or shoot.`, short: "chop the legs" };
    case "chin":
      return { says: `test ${his} chin. Hurt ${him} early and stay on ${him}.`, short: `test ${his} chin` };
    case "subs":
      return { says: `get ${him} down and hunt the neck. ${His} submission defence is the hole.`, short: "hunt the submission" };
    case "pace":
      return { says: `push the pace. Make it a fight ${he} has to keep up with.`, short: "push the pace" };
    case "counter":
      return { says: `let ${him} come. ${He} walks in, and we make ${him} pay for it.`, short: `counter ${him}` };
  }
}

/** The head coach's read of this fight, or null with no opponent. */
export function coachRead(w: World, f: Fighter, b: Bout): CoachRead | null {
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  if (!opp) return null;
  const hc = headCoachOf(w, f);
  const key = `${b.id}:${opp.id}:${hc.own ? hc.own.id : `gym:${f.gym}`}:read`;
  const truth = trueKey(f, opp);
  // The scout's report under it: a weak spot it names wrongly, and not as a hunch, misleads the coach as well.
  const weak = reportNow(w, f, b)?.lines.find((l) => l.k === "weak");
  const misled = weak && !weak.right && weak.sure !== "hunch" ? 0.12 : 0;
  const right = readIsRight(key, hc.tactics, misled);
  const k = right ? truth : wrongKey(truth, hc.own?.spec, key);
  // How sure he sounds is his feel for it, never the truth.
  const conf = clamp(1 - wrongRate(hc.tactics) - misled + (unit(`${key}:sure`) - 0.5) * 0.3, 0, 1);
  const sure: Sure = conf >= 0.86 ? "sure" : conf >= 0.7 ? "likely" : "hunch";
  return { key: k, right, sure, ...words(k, opp.sex), by: hc.name };
}

/** A plan built on the read: the camp's plan turned towards the key he names (to set levels, so building on it twice changes nothing). */
export function planOnRead(plan: FightPlan, k: ReadKey): FightPlan {
  const p = { ...plan };
  if (k === "wrestle") {
    p.takedowns = Math.max(p.takedowns, 3);
    if (p.top === "balanced") p.top = "control";
  } else if (k === "stand") {
    p.takedowns = Math.min(p.takedowns, 1);
    p.defense = "tdd";
  } else if (k === "body") p.target = "body";
  else if (k === "legs") {
    p.target = "legs";
    p.kicks = Math.max(p.kicks, 1);
  } else if (k === "chin") {
    p.target = "head";
    p.risk = Math.max(p.risk, 1);
  } else if (k === "subs") {
    p.takedowns = Math.max(p.takedowns, 2);
    p.top = "subs";
  } else if (k === "pace") p.tempo = Math.max(p.tempo, 1);
  else if (k === "counter") {
    p.counter = Math.max(p.counter, 1);
    p.tempo = Math.min(p.tempo, 0);
  }
  return p;
}

/** Whether a plan goes against the read. */
export function goesAgainst(p: FightPlan, k: ReadKey): boolean {
  if (k === "wrestle") return p.takedowns <= 1;
  if (k === "stand") return p.takedowns >= 3 && p.defense !== "tdd";
  if (k === "body") return p.target === "legs" || p.target === "head";
  if (k === "legs") return p.target === "body" || p.target === "head" || p.kicks <= -1;
  if (k === "chin") return p.target === "body" || p.target === "legs" || p.risk <= -1;
  if (k === "subs") return p.takedowns <= 0 || p.top === "gnp";
  if (k === "pace") return p.tempo <= -1;
  return p.counter <= -1 || p.tempo >= 2;
}

/**
 * A change to the camp's plan that newly goes against his read: a coach of your own with an
 * ego pushes back (twice at most a camp from a high ego, once from most, never from a humble
 * one). The change stands: the words are his. Null when he says nothing.
 */
export function pushBack(w: World, f: Fighter, camp: Camp, before: FightPlan, after: FightPlan): string | null {
  const b = w.bouts[camp.bout];
  const r = b ? coachRead(w, f, b) : null;
  if (!r || !goesAgainst(after, r.key) || goesAgainst(before, r.key)) return null;
  const own = headCoachOf(w, f).own;
  if (!own) return null;
  const limit = own.ego >= 14 ? 2 : own.ego >= 8 ? 1 : 0;
  const n = camp.argued ?? 0;
  if (n >= limit) return null;
  camp.argued = n + 1;
  return n === 0 ? `${r.by} pushes back: "${SURE_SAY[r.sure]}: ${r.says}"` : `${r.by}, one last time: "${r.short.charAt(0).toUpperCase()}${r.short.slice(1)}. It's your call."`;
}

/** After the fight: the read settled, the record kept, trust moved if you overruled him, and its line on the Why card. */
export function settleRead(w: World, f: Fighter, b: Bout, camp: Camp | null): void {
  if (!camp || camp.bout !== b.id) return;
  const fc = w.career.fc[f.id];
  const r = coachRead(w, f, b);
  if (!fc || !r) return;
  const hc = headCoachOf(w, f);
  const rec = hc.own ? (hc.own.reads ??= { right: 0, wrong: 0 }) : fc.gymReads && fc.gymReads.gym === f.gym ? fc.gymReads : (fc.gymReads = { gym: f.gym, right: 0, wrong: 0 });
  if (r.right) rec.right++;
  else rec.wrong++;
  const overruled = goesAgainst(camp.plan, r.key);
  const he = hc.own?.sex === "F" ? "she" : "he";
  if (hc.own && overruled) {
    if (r.right) trustShift(w, hc.own, -8, `Overruled when ${he} had it right`);
    else {
      trustShift(w, hc.own, 5, `You saw what ${he} missed`);
      hc.own.ego = Math.max(1, hc.own.ego - 2);
    }
  }
  const good = r.right !== overruled;
  addWhy(w, b.id, {
    k: "coach",
    tone: good ? "good" : "bad",
    text: `${r.by}'s read, "${r.short}" (${SURE_SAY[r.sure]}): ${r.right ? "right" : "wrong"}${overruled ? (r.right ? ", and the plan went against it" : ", and you were right to plan against it") : ""}.`,
  });
}
