// A client's career ends too. An agency's fighters age like everybody else's, and from their
// thirties one may come to the office and say it's enough: the same odds a month as every other
// fighter in the world (world/market.ts). The agency can back the decision, ask for one last fight
// (billed as a farewell where the promotion bills them, career/farewell.ts), or ask for another
// year, which a contented client may give, once. It can also raise the subject first, on the
// client's page under "The end"; a client with years left isn't ready to hear it.

import type { Rng } from "../core/rng";
import { ageAt, fmtDate } from "../core/time";
import { clamp, countWord, plural, chanceOf } from "../core/util";
import { PROMOTIONS, the, The } from "../data/promotions";
import type { Fact, Fighter, Message, World } from "../model/types";
import { firstName, fullName, isChampion, offeredFight, recordText, touch, withRng } from "../world/core";
import { firstMonth, retireOdds } from "../world/market";
import { askFarewell, farewellCase, farewellOf } from "./farewell";
import { notify } from "./inbox";
import { lateKnockouts, retirePlayer } from "./retire";

/** Another year means this many days before the client raises it again. */
const YEAR = 330;
/** A last fight that never comes: the client stops waiting after a year. */
const WAIT = 365;
/** The agency can raise it again after three months. */
const AGAIN = 90;
/** Past this age there is no other year to ask for. */
const TOO_LATE = 42;

/** Would the client listen? Past the best years, or hurt too often: not a young one, nor one at the top. */
export function wouldListen(w: World, f: Fighter): boolean {
  const age = ageAt(f.birth, w.day);
  if (age < 30 && f.dmg < 170) return false;
  return age >= 38 || lateKnockouts(w, f) >= 2 || retireOdds(w, f) * 12 >= 0.08;
}

/** Where the client stands on it, for the page. */
export function endWords(w: World, f: Fighter): string {
  const name = firstName(f);
  const e = w.career.fc[f.id]?.ending;
  if (e?.last !== undefined) return `The next fight is the last one: ${name} retires after it, win or lose.`;
  if (e?.year !== undefined && w.day - e.year < YEAR) return `${name} agreed on ${fmtDate(e.year)} to give it another year.`;
  return wouldListen(w, f)
    ? `${name} would listen if the agency brought it up.`
    : `${name} isn't thinking about the end. When that day comes, ${name} brings it to the office.`;
}

const open = (w: World, f: Fighter) => w.inbox.find((m) => m.fighter === f.id && m.needs && !m.done && m.actions?.some((a) => a.id.startsWith("end:")));

/** Why the talk can't be had now, or null. */
export function cantRaise(w: World, f: Fighter): string | null {
  const e = w.career.fc[f.id]?.ending;
  const name = firstName(f);
  if (open(w, f)) return null;
  if (e?.last !== undefined) return "The next fight is the last one already.";
  if (farewellOf(w, f)?.ok) return "The farewell is agreed.";
  if (offeredFight(w, f)) return "Answer the fight offer on the table first.";
  if (e?.year !== undefined && w.day - e.year < YEAR) return `${name} agreed to another year: not before ${fmtDate(e.year + YEAR)}.`;
  if (e?.raised !== undefined && w.day - e.raised < AGAIN) return `Raised on ${fmtDate(e.raised)}: again from ${fmtDate(e.raised + AGAIN)}.`;
  return wouldListen(w, f) ? null : `${name} isn't ready to hear it.`;
}

/** What brought it on, in a sentence. */
function reason(w: World, f: Fighter): string {
  const age = Math.floor(ageAt(f.birth, w.day));
  const fights = plural(f.rec.w + f.rec.l + f.rec.d, "fight");
  if (lateKnockouts(w, f) >= 2) return "Two knockout losses in the last three fights, and the talks with the doctor get longer each time.";
  if (f.streak <= -2) return `${countWord(-f.streak)} losses in a row at ${age}, and the road back looks longer than it used to.`;
  if (f.dmg >= 170) return `Years of hard fights show: at ${age} the mornings after training are harder than the training.`;
  if (age >= 38) return `At ${age}, after ${fights}, the body needs two days for what used to take a night.`;
  return `At ${age}, after ${fights}, one fight too early is better than one too late.`;
}

/** The chance a client asked for another year gives it. */
export function anotherYear(w: World, f: Fighter): number {
  const morale = w.career.fc[f.id]?.morale ?? 60;
  return clamp(0.35 + (morale - 60) / 100 - Math.max(0, ageAt(f.birth, w.day) - 35) * 0.05 + (f.streak > 0 ? 0.1 : 0) - (lateKnockouts(w, f) >= 2 ? 0.2 : 0), 0.05, 0.75);
}

function ask(w: World, f: Fighter, raised: boolean): Message {
  const fc = w.career.fc[f.id];
  const name = firstName(f);
  const p = f.promo ? PROMOTIONS[f.promo] : null;
  const billed = !!farewellCase(w, f)?.ok;
  const age = ageAt(f.birth, w.day);
  const facts: Fact[] = [
    { k: "Age", v: `${Math.floor(age)}` },
    { k: "Record", v: `${recordText(f)}${f.streak >= 2 ? `, ${f.streak} wins in a row` : f.streak <= -2 ? `, ${-f.streak} losses in a row` : ""}` },
  ];
  if (p) facts.push({ k: "A farewell", v: billed ? `${The(p.id)} would bill one: high on a big card, and half as much again` : `${The(p.id)} keeps those for its legends`, tone: billed ? "good" : undefined });
  if (raised) fc.ending = { ...fc.ending, raised: w.day };
  return notify(w, {
    kind: "client",
    fighter: f.id,
    from: fullName(f),
    subject: raised ? `${fullName(f)} thinks it over` : `${fullName(f)} has had enough`,
    body: `${reason(w, f)} ${raised ? `${name} has thought about stopping too, and asks what the agency would do.` : `${name} comes to the office to say it in person: it's time to stop.`}`,
    needs: true,
    facts,
    actions: [
      { id: "end:back", label: raised ? "It's time to stop" : "Back the decision", primary: true, hint: `The career ends today, and the agency is known for looking after its fighters. Its cut of ${name}'s purses ends too.` },
      ...(p ? [{ id: "end:last", label: "One last fight first", hint: billed ? `${The(p.id)} bills it: the opponent comes next, and ${name} retires after the fight, win or lose.` : `A normal fight at the usual purse; ${name} retires after it, win or lose.` }] : []),
      ...(raised
        ? [{ id: "end:leave", label: "Leave it for now", hint: "Nothing changes." }]
        : fc.ending?.year === undefined && age < TOO_LATE
          ? [{ id: "end:stay", label: "Ask for another year", hint: `${chanceOf(anotherYear(w, f))} ${name} agrees; otherwise the career ends today.` }]
          : []),
    ],
  });
}

/** The agency brings it up itself: the client's answer comes as a message. */
export function raiseEnd(w: World, f: Fighter): { text: string; msg?: string } {
  const was = open(w, f);
  if (was) return { text: "The talk is waiting in Messages.", msg: was.id };
  const no = cantRaise(w, f);
  if (no) return { text: no };
  const m = ask(w, f, true);
  touch(w);
  return { text: `${firstName(f)} listens.`, msg: m.id };
}

export function answerEnd(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const fc = f ? w.career.fc[f.id] : undefined;
  if (!f || !fc || !f.ctrl || f.status !== "active") return "";
  const name = firstName(f);
  const last = (): string => {
    fc.ending = { ...fc.ending, last: w.day };
    touch(w);
    return `The next fight is the last one: ${name} retires after it, win or lose.`;
  };
  // A fight signed (or offered) since the message came: that one is the last.
  const fight = f.booked && w.bouts[f.booked]?.status === "booked";
  if (action === "end:leave") return `Nothing changes. ${name} trains on, and knows the agency will say it when it's time.`;
  if (action === "end:last") {
    const said = last();
    return farewellCase(w, f)?.ok ? askFarewell(w, f).text : said;
  }
  if (action === "end:stay") {
    if (withRng(w, (rng) => rng.chance(anotherYear(w, f)))) {
      fc.ending = { ...fc.ending, year: w.day };
      touch(w);
      return `${name} thinks about it for a week and agrees: another year, and then the talk again.`;
    }
    if (fight) return `${name} hears it out, and the answer is no. ${last()}`;
    retirePlayer(w, f);
    return `${name} hears it out, and the answer is still no. ${fullName(f)} has retired.`;
  }
  if (fight) return last();
  if (w.career.agency) w.career.agency.rep = clamp(w.career.agency.rep + 1, 0, 100);
  return retirePlayer(w, f);
}

/** Monthly: who has had enough. */
export function clientEndMonthly(w: World, rng: Rng): void {
  if (w.career.mode !== "manager") return;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc || f.status !== "active" || f.booked || f.amateur || (firstMonth(w) && f.real)) continue;
    if (fc.ending?.last !== undefined || farewellOf(w, f)?.ok || open(w, f)) continue;
    const age = ageAt(f.birth, w.day);
    if (age < 30 && f.dmg < 170) continue;
    const year = fc.ending?.year;
    // The year they agreed to, kept to the day; after it, only a champion's belt changes their mind.
    if (year !== undefined && w.day - year < YEAR) continue;
    if (age > 44 || (year !== undefined && !isChampion(w, f)) || rng.chance(retireOdds(w, f))) ask(w, f, false);
  }
}

/** Daily: the last fight fought, or a year gone by without one: the client retires. */
export function clientEndDaily(w: World): void {
  if (w.career.mode !== "manager") return;
  for (const id of [...w.career.fighters]) {
    const f = w.fighters[id];
    const last = w.career.fc[id]?.ending?.last;
    if (!f || last === undefined || f.status !== "active" || f.booked) continue;
    if ((f.lastFight ?? -Infinity) > last || w.day - last > WAIT) retirePlayer(w, f);
  }
}

/** The team's own words about it, for an agency: whose decision it is, and where the talk starts. */
export function agencyTalk(w: World, f: Fighter, why: string): string {
  const name = firstName(f);
  const c = farewellCase(w, f);
  return `${name}: ${why}. Nobody is going to make ${name} stop, but the team wants the agency to think about how this ends. The talk starts on ${name}'s page, in the Story tab, under "The end"${c?.ok ? `, and ${the(c.promo)} would give one last night as a farewell fight` : ""}.`;
}
