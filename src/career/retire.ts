// Retirement on the fighter's own terms, and what comes after: the team raises
// it when the years or the knockouts say so; nobody forces it. A retired
// fighter can open a management company in the same world.

import type { Rng } from "../core/rng";
import { ageAt, fmtDate } from "../core/time";
import { clamp, money, plural, withA } from "../core/util";
import { PROMOTIONS, the, reignShort } from "../data/promotions";
import type { Bout, Fighter, World } from "../model/types";
import { addNews, coachOf, firstName, fullName, offeredFight, touch } from "../world/core";
import { leavePromotion, slimRetired } from "../world/market";
import { endKind, hitsTheChin } from "../engine/sim";
import { goatRank, legacyText } from "../world/legacy";
import { dropQuestions, fileAway, notify } from "./inbox";
import { gymToAgency } from "./business";
import { farewellCase, farewellOf } from "./farewell";
import { agencyTalk } from "./clientend";

/** Knockout losses in the last three fights, a corner's towel included. */
export function lateKnockouts(w: World, f: Fighter): number {
  const last3 = f.bouts.slice(-3).map((b) => w.bouts[b]).filter((b) => b?.res);
  return last3.filter((b) => b.res!.winner && b.res!.winner !== (b.a === f.id ? "a" : "b") && (hitsTheChin(b.res!.method, b.res!.detail) || endKind(b.res!.method, b.res!.detail) === "corner")).length;
}

export function retirementTalk(w: World, rng: Rng): void {
  void rng;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc || f.status !== "active") continue;
    const age = ageAt(f.birth, w.day);
    const koLosses = lateKnockouts(w, f);
    const talked = fc.goals.find((g) => g.startsWith("talk:"));
    if (talked && w.day - Number(talked.split(":")[1]) < 180) continue;
    // The ending is already settled: a farewell asked for or booked.
    if (farewellOf(w, f) || fc.ending?.last !== undefined || (f.booked && w.bouts[f.booked]?.farewell === f.id)) continue;
    // Two knockouts in three fights end the talk about the future only for a fighter past 30, or
    // one with years of wear already (the second brain scan's mark, career/arc.ts). A young fighter
    // hears about the chin instead: time off, neck work, defence in camp.
    const worn = f.dmg >= 170;
    if (koLosses >= 2 && age < 30 && !worn) {
      const chin = fc.goals.find((g) => g.startsWith("chin:"));
      if (!chin || w.day - Number(chin.split(":")[1]) >= 180) {
        fc.goals = [...fc.goals.filter((g) => !g.startsWith("chin:")), `chin:${w.day}`];
        notify(w, {
          kind: "info",
          fighter: f.id,
          from: coachOf(w.gyms[f.gym]),
          subject: "Two knockouts: look after the chin",
          body: `${firstName(f)}${w.career.mode === "manager" ? ":" : ","} two knockout losses in your last three fights. At ${Math.floor(age)} nobody is talking about the end, but a chin that gets cracked early stays cracked. Take real time off before the next one, keep the neck work in every strength session, and let the camp drill the defence before the offence. Pick the next opponent for the fight you want, not the money.`,
        });
      }
      continue;
    }
    if ((age >= 36 && f.streak <= -2) || (koLosses >= 2 && (age >= 30 || worn)) || (age >= 39 && f.streak <= 0)) {
      fc.goals = [...fc.goals.filter((g) => !g.startsWith("talk:")), `talk:${w.day}`];
      notify(w, {
        kind: "info",
        fighter: f.id,
        from: coachOf(w.gyms[f.gym]),
        subject: "Time to talk about the future",
        body: talkBody(w, f, age, koLosses),
      });
    }
  }
}

/** The talk, in the coach's words: why now, that it's the fighter's call, and how to end it well. */
function talkBody(w: World, f: Fighter, age: number, koLosses: number): string {
  const why = koLosses >= 2
    ? age < 30
      ? `${Math.floor(age)} years old, but two knockout losses in your last three fights on top of years of wear`
      : "two knockout losses in your last three fights"
    : f.streak <= -2
      ? `${Math.floor(age)} years old and ${-f.streak} losses in a row`
      : `${Math.floor(age)} years old, and the last fights have been harder than they should be`;
  if (w.career.mode === "manager") return agencyTalk(w, f, why.replace("your last", "the last"));
  const fc = farewellCase(w, f);
  const how = fc?.ok
    ? `If you want one last night, ${the(fc.promo)} would give you a farewell fight: ask for it on your profile, in the Story tab, under "The end".`
    : `When you're ready, you can retire on your profile, in the Story tab, under "The end"${fc ? `, which also shows whether ${the(fc.promo)} would bill a farewell fight first` : ""}.`;
  return `${firstName(f)}, ${why}. Nobody is going to make you stop, and it's your call, but the team wants you to think about how this ends. ${how}`;
}

export interface Recap {
  lines: string[];
  legacy: number;
  goat: number | null;
}

/** A real fighter's belts before the world began: the known reigns, or those the farewell's record showed. */
function beforeWorld(w: World, f: Fighter): string | null {
  if (f.reigns > 0) return `A former champion before this world: ${f.reigns} title reign${f.reigns === 1 ? "" : "s"}.`;
  const fw = w.career.fc[f.id]?.farewell;
  const p = fw?.past;
  if (!fw || !p?.reigns) return null;
  return `A former ${p.interim >= p.reigns ? "interim " : ""}${PROMOTIONS[fw.promo].short} champion before this world.`;
}

export function careerRecap(w: World, f: Fighter): Recap {
  const reigns = Object.values(w.promos).flatMap((p) => p.reigns.filter((r) => r.fighter === f.id && !r.interim));
  const big = reigns.filter((r) => r.promo === "ufc" || r.promo === "pfl" || r.promo === "one");
  const earned = w.career.ledger.filter((e) => e.fighter === f.id && (e.cat === "purse" || e.cat === "bonus") && e.amount > 0).reduce((a, e) => a + e.amount, 0);
  const lines = [
    `Professional record ${f.rec.w}-${f.rec.l}${f.rec.d ? `-${f.rec.d}` : ""}: ${plural(f.rec.koW, "knockout")}, ${plural(f.rec.subW, "submission")}.`,
    big.length ? `World champion: ${big.map((r) => `${reignShort(r)} ${r.div} (${r.defenses} defence${r.defenses === 1 ? "" : "s"})`).join(", ")}.` : reigns.length ? `Titles at ${[...new Set(reigns.map((r) => reignShort(r)))].join(", ")}.` : beforeWorld(w, f) ?? "No title, but a career fought on its own terms.",
    earned ? `Purses and bonuses earned in this career: ${money(earned)}.` : "",
    `Legacy: ${plural(Math.round(f.legacy ?? 0), "point")}, ${legacyText(f.legacy ?? 0).toLowerCase()}.`,
  ].filter(Boolean);
  return { lines, legacy: f.legacy ?? 0, goat: goatRank(w, f) };
}

/** How a farewell fight ended, for the fighter retiring after it. */
function farewellResult(w: World, f: Fighter, b: Bout): string {
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const side = b.a === f.id ? "a" : "b";
  const r = b.res;
  const them = opp ? fullName(opp) : "the opponent";
  if (!r) return `the fight with ${them}`;
  if (r.method === "NC") return `a no contest with ${them}`;
  if (!r.winner) return `a draw with ${them}`;
  return r.winner === side ? `a win over ${them}` : `a loss to ${them}`;
}

export function retirePlayer(w: World, f: Fighter, opts: { farewell?: Bout } = {}): string {
  if (offeredFight(w, f)) return "Answer the fight offer on the table first.";
  if (f.booked && w.bouts[f.booked]?.status === "booked") return "Fight the booked fight or pull out of it first.";
  f.status = "retired";
  f.retired = w.day;
  leavePromotion(w, f, "retired");
  w.career.fighters = w.career.fighters.filter((x) => x !== f.id);
  // A client's career ends, and the agency goes on: its owner is still its owner.
  const client = w.career.mode === "manager";
  if (!client) {
    w.career.retiredAt = w.day;
    w.career.retiredFighter = f.id;
  }
  for (const o of w.career.fightOffers) if (o.fighter === f.id && o.status === "open") o.status = "withdrawn";
  for (const o of w.career.contractOffers) if (o.fighter === f.id && o.status === "open") o.status = "withdrawn";
  dropQuestions(w, f.id, "Retired");
  const rc = careerRecap(w, f);
  const age = Math.floor(ageAt(f.birth, w.day));
  const rec = `${f.rec.w}-${f.rec.l}${f.rec.d ? `-${f.rec.d}` : ""}`;
  const fw = opts.farewell;
  const shared = client ? w.career.ledger.filter((e) => e.fighter === f.id && e.cat === "commission" && e.amount > 0).reduce((a, e) => a + e.amount, 0) : 0;
  const next = client
    ? shared ? `The agency's share along the way: ${money(shared)}.` : ""
    : "What's next is up to you: open a management company, or step away and watch the sport go on.";
  if (fw) {
    // The farewell: the gloves left in the middle of the cage.
    const ev = w.events[fw.ev];
    const how = farewellResult(w, f, fw);
    addNews(w, { kind: "retire", promo: fw.promo, ev: fw.ev, fighters: [f.id], big: true, text: `${fullName(f)} leaves the gloves in the cage: the farewell at ${ev?.name ?? "the last card"} ends in ${how}, and ${withA(`${rec} career`)} is over at ${age}.` });
    notify(w, { kind: client ? "client" : "result", fighter: f.id, ref: fw.id, from: "The team", subject: "The gloves stay in the cage", body: `The farewell at ${ev?.name ?? "the last card"} ends in ${how}, and ${client ? `${fullName(f)} leaves` : "you leave"} the gloves in the middle of the cage. Retired on ${fmtDate(w.day)}. ${rc.lines.join(" ")} ${next}` });
  } else {
    addNews(w, { kind: "retire", fighters: [f.id], big: f.reigns > 0 || f.pop > 40, text: `${fullName(f)} retires from MMA at ${age}, ${rec}.` });
    notify(w, { kind: client ? "client" : "info", fighter: f.id, from: "The team", subject: "The gloves come off", body: `${client ? `${fullName(f)} retires` : "You retire"} on ${fmtDate(w.day)}. ${rc.lines.join(" ")} ${next}` });
  }
  if (client) {
    // From here on a retired fighter like any other (one may even come back).
    f.ctrl = false;
    slimRetired(f);
  }
  touch(w);
  return `${fullName(f)} has retired.`;
}

export function becomeManager(w: World, agencyName: string): string {
  const c = w.career;
  const f = c.retiredFighter ? w.fighters[c.retiredFighter] : undefined;
  // The fighting career's messages are filed away: the agency's inbox starts clean.
  if (f) fileAway(w, `${fullName(f)}'s career`);
  c.mode = "manager";
  c.name = f ? fullName(f) : c.name;
  c.agency = { name: agencyName || "Management", rep: Math.round(clamp(18 + (f?.legacy ?? 0) / 4 + (f?.pop ?? 0) / 6, 15, 70)), cut: 15, staff: 1, scouting: [] };
  c.living = 4500;
  gymToAgency(w);
  notify(w, { kind: "info", from: "Agency office", subject: `${c.agency.name} opens its doors`, body: `${c.name} starts a management company with a reputation of ${c.agency.rep}${f ? ", built on a fighting career" : ""}. Sign clients from Scouting; you take your cut of their purses and 20% of their sponsorship.` });
  touch(w);
  return "The agency is open.";
}
