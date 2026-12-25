// Manager mode: the agency. Sign fighters as clients, take a cut of their
// purses (10-20% is the norm in MMA) and 20% of their sponsorship, and build a
// reputation that lands better deals and better clients.

import { Rng } from "../core/rng";
import { lowerStart, aAn, clamp, countWord, money } from "../core/util";
import { ageAt } from "../core/time";
import { PROMOTIONS, TIER_RANK, the } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Agency, Fighter, StaffRole, World } from "../model/types";
import { addControlled } from "../world/create";
import { fullName, isChampion, rankOf, touch } from "../world/core";
import { withdraw } from "../world/matchmaking";
import { poacher, rivalFor } from "../world/agencies";
import { dropQuestions, notify } from "./inbox";
import { lc } from "./injury";
import { makePromise, PROMISE, type PromiseKind } from "./promises";
import { clientPull } from "../story/standing";

/** The specialists: what each does, and a month's pay per level (up to three). */
export const ROLES: Record<StaffRole, { name: string; does: string; cost: number }> = {
  scout: { name: "Scout", does: "Reads prospects at events: truer outlooks on Scouting, and the amateurs' potential.", cost: 2800 },
  liaison: { name: "Matchmaking liaison", does: "Has the matchmakers' ear: better odds on every pitch, and hears what promotions need before it's public.", cost: 3500 },
  lawyer: { name: "Contract lawyer", get does() { return `Writes better deals: promotions go a little further, and at level two ${the("pfl")}'s right to match stays out.`; }, cost: 4000 },
};

/** An agent's month, and how many desks there are. Each one makes room for two more clients. */
export const AGENT_COST = 3200;
export const AGENTS_MAX = 6;

/** A month of the specialists' pay. */
export function rolesCost(a: Agency | undefined): number {
  if (!a?.roles) return 0;
  let s = 0;
  for (const [r, lvl] of Object.entries(a.roles) as [StaffRole, number][]) s += (ROLES[r]?.cost ?? 0) * (lvl ?? 0);
  return s;
}

export function hireRole(w: World, role: StaffRole): string {
  const a = w.career.agency;
  if (!a) return "";
  const lvl = a.roles?.[role] ?? 0;
  if (lvl >= 3) return `The ${ROLES[role].name.toLowerCase()} is as good as they come.`;
  a.roles = { ...(a.roles ?? {}), [role]: lvl + 1 };
  touch(w);
  return lvl ? `A better ${ROLES[role].name.toLowerCase()}: level ${lvl + 1}, $${(ROLES[role].cost * (lvl + 1)).toLocaleString("en-US")} a month.` : `Hired a ${ROLES[role].name.toLowerCase()}: $${ROLES[role].cost.toLocaleString("en-US")} a month.`;
}

export function fireRole(w: World, role: StaffRole): string {
  const a = w.career.agency;
  if (!a?.roles?.[role]) return "";
  const lvl = a.roles[role]! - 1;
  a.roles = { ...a.roles, [role]: lvl };
  touch(w);
  return lvl ? `The ${ROLES[role].name.toLowerCase()} is down to level ${lvl}.` : `Let the ${ROLES[role].name.toLowerCase()} go.`;
}

/** How true the outlook on Scouting is: a scout reads prospects better. */
export function scoutAccuracy(w: World): number {
  return 0.6 + 0.12 * (w.career.agency?.roles?.scout ?? 0);
}

export const MAX_CLIENTS_BASE = 4;

export function clientCapacity(w: World): number {
  const a = w.career.agency;
  if (!a) return 1;
  return MAX_CLIENTS_BASE + a.staff * 2 + Math.floor(a.rep / 25);
}

/** How likely a fighter is to sign with the agency, 0-1, with the reasons for and against. */
export function pitchChance(w: World, f: Fighter, cut: number, promise?: PromiseKind): { p: number; why: string[]; tones: ("good" | "bad")[] } {
  const a = w.career.agency!;
  const why: string[] = [];
  const tones: ("good" | "bad")[] = [];
  const add = (text: string, tone: "good" | "bad") => {
    why.push(text);
    tones.push(tone);
  };
  const tier = f.promo ? TIER_RANK[PROMOTIONS[f.promo].tier] : 1;
  const star = clamp((ovrOf(f.attrs) - 55) / 30 + tier * 0.08 + f.pop / 150, 0, 1.4);
  let p = 0.55 + (a.rep - 30) / 100 - star * 0.45 - (cut - 15) * 0.035;
  if (a.rep >= 50) add("The agency's name opens doors", "good");
  else add("A young agency without much of a name", "bad");
  if (star > 0.8) add("A big name expects a big agency", "bad");
  if (cut < 15) add(`A low cut (${cut}%) is attractive`, "good");
  if (cut > 18) add(`${cut}% is a lot`, "bad");
  const clients = w.career.fighters.map((id) => w.fighters[id]).filter(Boolean);
  const champs = clients.filter((c) => isChampion(w, c)).length;
  if (champs) {
    p += 0.08 * champs;
    add(`${champs > 1 ? `${countWord(champs)} champions` : "A champion"} in the stable`, "good");
  }
  const sameDiv = clients.filter((c) => c.div === f.div && c.promo === f.promo).length;
  if (sameDiv) {
    p -= 0.1 * sameDiv;
    add("You already manage someone in the same division", "bad");
  }
  if (f.pers.loyalty > 14) {
    p -= 0.1;
    add("Loyal to the current team", "bad");
  }
  if (f.pers.greed > 14 && cut > 12) {
    p -= 0.08;
    add(`Wants more of the purse than ${aAn(cut)} ${cut}% cut leaves`, "bad");
  }
  // Another agency: the one that manages them, or one calling too.
  const rival = rivalFor(w, f);
  if (rival?.managing) {
    p -= 0.12 + rival.a.rep / 600;
    add(`Managed by ${rival.a.name}: they'd have to leave them`, "bad");
  } else if (rival) {
    p -= 0.06 + rival.a.rep / 1000;
    add(`${rival.a.name} is calling too`, "bad");
  }
  if (promise) {
    p += PROMISE[promise].lift;
    add(`The promise: ${lowerStart(PROMISE[promise].label)}`, "good");
  }
  return { p: clamp(p, 0.02, 0.95), why, tones };
}

/** The papers on the table. `lift`: what a meeting before it has moved (career/signing.ts). */
export function pitch(w: World, rng: Rng, f: Fighter, cut: number, promise?: PromiseKind, lift = 0): string {
  const c = w.career;
  if (c.fighters.length >= clientCapacity(w)) return "The agency is full. Hire staff to take on more clients.";
  if (c.pitches.some((x) => x.fighter === f.id && w.day - x.day < 60)) return `${fullName(f)} said no recently. Try again later.`;
  const ok = rng.chance(clamp(pitchChance(w, f, cut, promise).p + lift, 0.02, 0.95));
  c.pitches.push({ fighter: f.id, day: w.day, ok });
  if (c.pitches.length > 200) c.pitches.shift();
  if (!ok) {
    // A prospect with two agencies calling goes with the other one.
    const rival = rivalFor(w, f);
    if (rival && !rival.managing && rng.chance(0.5)) {
      f.agent = rival.a.id;
      return `${fullName(f)} signs with ${rival.a.name} instead.`;
    }
    return `${fullName(f)} has decided to stay with the current team.`;
  }
  f.agent = undefined;
  addControlled(w, f);
  c.fc[f.id].share = cut;
  notify(w, { kind: "client", fighter: f.id, from: fullName(f), subject: `${fullName(f)} signs with the agency`, body: `${fullName(f)} joins ${c.agency?.name} at ${cut}% of purses.` });
  const promised = promise ? ` ${makePromise(w, f, promise)}` : "";
  touch(w);
  return `${fullName(f)} signs with the agency.${promised}`;
}

export function dropClient(w: World, f: Fighter): void {
  const c = w.career;
  c.fighters = c.fighters.filter((id) => id !== f.id);
  delete c.fc[f.id];
  f.ctrl = false;
  c.fightOffers.filter((o) => o.fighter === f.id && o.status === "open").forEach((o) => (o.status = "withdrawn"));
  c.contractOffers.filter((o) => o.fighter === f.id && o.status === "open").forEach((o) => (o.status = "withdrawn"));
  dropQuestions(w, f.id, "No longer your client");
  // Fighting through an injury was your call: whoever looks after them now takes them off the card.
  const b = f.booked ? w.bouts[f.booked] : undefined;
  if (b?.status === "booked" && !b.pending && f.injury && f.injury.until > b.day) withdraw(w, new Rng(`${w.seed}:${w.day}:${f.id}:out`), b, f.id, lc(f.injury.name));
  if (c.agency) c.agency.rep = clamp(c.agency.rep - 1, 0, 100);
  touch(w);
}

export function hireStaff(w: World): string {
  const a = w.career.agency;
  if (!a) return "";
  if (a.staff >= AGENTS_MAX) return "Every desk is taken.";
  a.staff++;
  touch(w);
  return `${a.staff === 1 ? "A first agent" : `Agent number ${a.staff}`} at the desk: room for two more clients, ${money(AGENT_COST)} a month.`;
}

/** Why an agent can't be let go, or null: not while the clients need the desk. */
export function cantLetAgentGo(w: World): string | null {
  const a = w.career.agency;
  if (!a || a.staff <= 0) return "There's nobody to let go.";
  const over = w.career.fighters.length - (clientCapacity(w) - 2);
  return over > 0 ? `${countWord(over)} ${over === 1 ? "client" : "clients"} too many for a smaller office.` : null;
}

export function letAgentGo(w: World): string {
  const a = w.career.agency;
  const no = cantLetAgentGo(w);
  if (!a || no) return no ?? "";
  a.staff--;
  touch(w);
  return `A desk is cleared. ${a.staff ? `${countWord(a.staff)} ${a.staff === 1 ? "agent" : "agents"} left` : "You run the office alone now"}, and ${money(AGENT_COST)} a month saved.`;
}

/** Monthly: reputation follows the stable's results; unhappy clients leave. */
export function monthlyAgency(w: World, rng: Rng): void {
  const a = w.career.agency;
  if (!a) return;
  let score = 0;
  for (const id of [...w.career.fighters]) {
    const f = w.fighters[id];
    if (!f) continue;
    if (f.status !== "active") {
      w.career.fighters = w.career.fighters.filter((x) => x !== id);
      continue;
    }
    const tier = f.promo ? TIER_RANK[PROMOTIONS[f.promo].tier] : 0;
    score += tier * 4 + (rankOf(w, f) !== null ? 6 : 0) + (isChampion(w, f) ? 12 : 0) + Math.max(-2, Math.min(4, f.streak));
    const fc = w.career.fc[id];
    const unhappy = (fc?.morale ?? 60) < 25 || (f.streak <= -3 && rng.chance(0.3));
    // How they stand with the office tips it: trust waits a bad year out (story/standing.ts).
    if (unhappy && rng.chance(0.25 * clientPull(w, f)) && ageAt(f.birth, w.day) < 38) {
      dropClient(w, f);
      // Another agency was listening.
      const to = poacher(w, rng, f);
      if (to && !f.real) f.agent = to.id;
      notify(w, { kind: "client", fighter: f.id, from: fullName(f), subject: `${fullName(f)} leaves the agency`, body: `${fullName(f)} wants a fresh start with new management${to && !f.real ? `, and signs with ${to.name}` : ""}.` });
    }
  }
  const target = clamp(15 + score * 1.2, 0, 100);
  a.rep = clamp(a.rep + (target - a.rep) * 0.08, 0, 100);
}
