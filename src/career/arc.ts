// A fighter's own story over the years: the finish the fans name after them, the late-career
// reinvention when the old game stops working, what the hits leave behind in the brain, and
// the training trips abroad (Thailand for the striking, Dagestan for the wrestling, Brazil for
// the jiu-jitsu).

import { Rng } from "../core/rng";
import { ageAt, fmtDate } from "../core/time";
import { lowerStart, clamp, money, plural } from "../core/util";
import type { Pillar } from "../model/attributes";
import { ATTR_GROUPS, type AttrKey } from "../model/attributes";
import type { Bout, Fact, Fighter, Injury, Message, World } from "../model/types";
import { TECHNIQUES, type TechId } from "../data/techniques";
import { addNews, fullName, touch } from "../world/core";
import { withdraw } from "../world/matchmaking";
import { notify } from "./inbox";
import { ledger } from "./money";
import { hashString } from "../core/rng";
import { FIGHT_STYLES, setSlot, slotOf, type StyleKind } from "../data/fightstyles";
import { fightStyle } from "../world/fightstyle";
import { moraleShift } from "./trust";
import { endKind } from "../engine/sim";
import { aHurt } from "./injury";

const you = (w: World, f: Fighter) => (w.career.mode === "manager" ? fullName(f) : "you");

// ---------- the signature finish ----------

/** "Rear-naked choke" → "choke", "Head kick" → "kick", "Punches" → "hands". */
function noun(detail: string): string {
  const d = detail.toLowerCase();
  if (/injury|stoppage/.test(d)) return "";
  if (/neck crank/.test(d)) return "neck crank";
  if (/twister|necktie|slicer|slam/.test(d)) return d.split(" ").slice(-1)[0];
  if (/choke|guillotine|triangle|d'arce|anaconda|arm-triangle/.test(d)) return d.includes("guillotine") ? "guillotine" : d.includes("triangle") ? "triangle" : "choke";
  if (/armbar|kimura|americana|heel hook|kneebar|lock/.test(d)) return d.split(" ").slice(-1)[0];
  if (/kick/.test(d)) return "kick";
  if (/knee/.test(d)) return "knee";
  if (/elbow/.test(d)) return "elbow";
  if (/to the body/.test(d)) return "body shot";
  if (/hook|cross|right|left|uppercut|punch/.test(d)) return d.includes("uppercut") ? "uppercut" : d.includes("hook") ? "hook" : "right hand";
  return "";
}

export function signatureAfterFight(w: World, f: Fighter, b: Bout): void {
  const fc = w.career.fc[f.id];
  const r = b.res;
  if (!fc || !r || !r.winner || (r.method !== "KO" && r.method !== "TKO" && r.method !== "SUB")) return;
  if ((r.winner === "a" ? b.a : b.b) !== f.id) return;
  const n = noun(r.detail);
  if (!n) return;
  if (fc.signature) {
    if (noun(fc.signature.detail) !== n) return;
    fc.signature.n++;
    f.pop = clamp(f.pop + 1, 0, 100);
    addNews(w, { kind: "result", fighters: [f.id], text: `The ${fc.signature.name} again: ${fullName(f)} finishes ${w.fighters[r.winner === "a" ? b.b : b.a]?.surname ?? "another one"} with it, number ${fc.signature.n}.` });
    return;
  }
  // Three finishes the same way: the fans give it a name.
  const same = f.bouts
    .map((id) => w.bouts[id])
    .filter((x) => x?.status === "done" && x.res && x.res.winner && (x.res.winner === "a" ? x.a : x.b) === f.id && (x.res.method === "KO" || x.res.method === "TKO" || x.res.method === "SUB") && noun(x.res.detail) === n).length;
  if (same < 3) return;
  const name = `${f.surname} ${n}`;
  fc.signature = { name, method: r.method === "SUB" ? "SUB" : "KO", detail: r.detail, day: w.day, n: same };
  f.pop = clamp(f.pop + 3, 0, 100);
  addNews(w, { kind: "other", fighters: [f.id], big: f.pop >= 40, text: `Three finishes with the same ${n}: the fans are calling it the "${name}". Every opponent now knows it's coming, and it keeps landing.` });
  notify(w, { kind: "media", fighter: f.id, from: "Social media", subject: `The "${name}"`, body: `Three finishes with the same ${n}, and the internet has named it: the "${name}". The highlight reels play it on a loop, the booth mentions it before every fight, and opponents will drill against it. Every time it lands from now on, it's bigger news.`, facts: [{ k: "Popularity", v: "+3", tone: "good" }] });
}

// ---------- reinvention ----------

const PILLAR_NAME: Record<Pillar, string> = { striking: "a striker's game", wrestling: "a wrestler's game", grappling: "a grappler's game" };

/** At 32 and over, after a bad run or two knockout losses, the team asks whether the style needs to change. */
function reinventCheck(w: World, f: Fighter): void {
  const fc = w.career.fc[f.id];
  if (!fc || fc.reinvent || (fc.reinventAsk ?? -9999) > w.day - 540) return;
  const age = ageAt(f.birth, w.day);
  const recent = f.bouts.slice(-4).map((id) => w.bouts[id]).filter((b) => b?.status === "done" && b.res);
  const lost = recent.filter((b) => b.res!.winner && (b.res!.winner === "a" ? b.a : b.b) !== f.id);
  const koLost = lost.filter((b) => endKind(b.res!.method, b.res!.detail) !== "injury" && (b.res!.method === "KO" || b.res!.method === "TKO")).length;
  if (age < 32 || (lost.length < 3 && koLost < 2)) return;
  fc.reinventAsk = w.day;
  notify(w, {
    kind: "training",
    fighter: f.id,
    ref: `reinvent:${f.id}:${w.day}`,
    from: "Head coach",
    subject: "Time to change the game?",
    body: `${plural(lost.length, "loss", "losses")} in the last ${recent.length}${koLost >= 2 ? `, ${koLost} of them on the feet` : ""}. The body at ${Math.floor(age)} won't do what it did at 26, but the head knows more than ever. Plenty of fighters have had a second career with a different game: less standing in the pocket, more wrestling, or more patience on the mat. Six months of rebuilding, and a new fighter comes out of it. Or keep doing what made ${you(w, f)} who ${w.career.mode === "manager" ? "they are" : "you are"}.`,
    actions: [
      { id: "reinvent:wrestling", label: "Become a wrestler", primary: true, hint: "Morale up. The wrestling grows half as fast again for six months, and the fight IQ with it." },
      { id: "reinvent:grappling", label: "Become a grappler", hint: "Morale up. The grappling grows half as fast again for six months, and the fight IQ with it." },
      { id: "reinvent:striking", label: "Sharpen the striking", hint: "Morale up. The striking grows half as fast again for six months, and the fight IQ with it." },
      { id: "reinvent:no", label: "Keep the old game", hint: "Nothing changes." },
    ],
  });
}

/** Six months of reinvention: the new game grows half as fast again, and the fight IQ with it. */
export function reinventFactor(w: World, f: Fighter, k: AttrKey): number {
  const r = w.career.fc[f.id]?.reinvent;
  if (!r || r.until < w.day) return 1;
  if ((ATTR_GROUPS[r.pillar] as readonly string[]).includes(k)) return 1.5;
  return k === "fightIQ" ? 1.3 : 1;
}

// ---------- the brain ----------

const SCANS = [110, 170, 230];
/** The rest the neurologist asks for: four months. */
const REST = 120;

/** The fight already made that falls before a day, if there is one. */
function comingBefore(w: World, f: Fighter, day: number): Bout | null {
  const b = f.booked ? w.bouts[f.booked] : undefined;
  return b && b.status === "booked" && !b.pending && b.day < day ? b : null;
}

function brainCheck(w: World, f: Fighter): void {
  const fc = w.career.fc[f.id];
  if (!fc) return;
  const at = SCANS.filter((s) => f.dmg >= s).length;
  if (at <= (fc.brain ?? 0)) return;
  fc.brain = at;
  // What it leaves for good: a little composure and fight IQ.
  f.attrs.composure = Math.max(1, f.attrs.composure - 0.4 * at);
  f.attrs.fightIQ = Math.max(1, f.attrs.fightIQ - 0.2 * at);
  const next = comingBefore(w, f, w.day + REST);
  const text =
    at === 1
      ? `The commission's scan after the last fight shows the first signs of wear: nothing that stops a career, but the neurologist wants fewer hard spars and a long rest between fights.`
      : at === 2
        ? `The neurologist is blunt: the scans have changed. Words come a beat slower in interviews, and the composure under fire isn't what it was. Every hard fight from here costs more than the last.`
        : `The latest scan worries everyone who reads it. The commission will license ${you(w, f)} for now, but the doctor's advice is to stop. What's left to win isn't worth what's left to lose.`;
  notify(w, {
    kind: "injury",
    fighter: f.id,
    ref: `brain:${f.id}:${at}`,
    from: "Neurologist",
    subject: at === 3 ? "The doctor says stop" : "The brain scan",
    body: text,
    facts: [
      { k: "Career damage", v: `${Math.round(f.dmg)}`, tone: "bad" },
      { k: "For good", v: `Composure −${(0.4 * at).toFixed(1)}, fight IQ −${(0.2 * at).toFixed(1)}`, tone: "bad" },
      ...(next ? [{ k: "The booked fight", v: `Resting takes it off: ${w.events[next.ev]?.name ?? "the card"}, ${fmtDate(next.day)}`, tone: "warn" as const }] : []),
    ],
    actions: [
      { id: "brain:rest", label: "Rest four months, no sparring", primary: true, hint: "Some of the damage heals. No fights until then: one inside those months comes off." },
      { id: "brain:on", label: "Carry on", hint: "No time lost, and the damage stays." },
    ],
  });
}

// ---------- trips abroad ----------

/**
 * Each trip: that game grows twice as fast for the month, and the place leaves its own mark
 * for good (the lift, more for the young), and one of its techniques learned a level deeper.
 */
const TRIPS: { id: string; place: string; pillar: Pillar; what: string; cost: number; lift: Partial<Record<AttrKey, number>>; tech: TechId; kind: StyleKind; groups: string[] }[] = [
  { id: "thai", place: "Phuket, Thailand", pillar: "striking", what: "twice-a-day Muay Thai with fighters who have had 200 fights: kicks, knees, the clinch and shins like wood", cost: 9000, lift: { kicks: 0.6, clinchStrikes: 0.6, toughness: 0.3, cardio: 0.3 }, tech: "plumKnees", kind: "strike", groups: ["Muay Thai"] },
  { id: "dutch", place: "Amsterdam, Netherlands", pillar: "striking", what: "Dutch kickboxing: hard sparring, punch-kick combinations and the low kick at the end of every one", cost: 7500, lift: { boxing: 0.5, kicks: 0.5, power: 0.2, strikeDef: 0.3 }, tech: "legKick", kind: "strike", groups: ["Kickboxing", "Striking"] },
  { id: "dag", place: "Makhachkala, Dagestan", pillar: "wrestling", what: "the wrestling rooms that made the best wrestlers in the sport: chain wrestling, the ride, and a gas tank that doesn't empty", cost: 8000, lift: { takedowns: 0.6, clinchControl: 0.4, topControl: 0.5, cardio: 0.4 }, tech: "singleLeg", kind: "wrestle", groups: ["Wrestling", "Sambo"] },
  { id: "bjj", place: "Rio de Janeiro, Brazil", pillar: "grappling", what: "the jiu-jitsu academies where the sport was born: rolls with black belts every day, the back and the chokes", cost: 8500, lift: { subs: 0.6, bottomGame: 0.5, passing: 0.4, subDef: 0.4 }, tech: "backTake", kind: "grapple", groups: ["Brazilian jiu-jitsu"] },
];

/** The days a fight has to be away for a month abroad to fit before it. */
const TRIP_GAP = 75;

/** The price climbs with the name: a known fighter gets the private sessions, the better hotel and the hangers-on. */
function tripCost(w: World, f: Fighter, t: (typeof TRIPS)[number]): number {
  const fame = 1 + Math.min(1.5, Math.max(0, f.pop - 20) / 40);
  return Math.round((t.cost * fame * (w.career.mode === "manager" ? 0.4 : 1)) / 100) * 100;
}

/** The young take more from a month abroad. */
function absorb(age: number): number {
  return age < 26 ? 1.2 : age < 31 ? 1 : 0.7;
}

function tripOffer(w: World, rng: Rng, f: Fighter): void {
  const fc = w.career.fc[f.id];
  if (!fc || fc.trip || (fc.tripAsk ?? -9999) > w.day - 300 || !rng.chance(0.25)) return;
  const b = f.booked ? w.bouts[f.booked] : null;
  if (b && b.status === "booked" && b.day - w.day < TRIP_GAP) return;
  fc.tripAsk = w.day;
  notify(w, {
    kind: "training",
    fighter: f.id,
    ref: `trip:${f.id}:${w.day}`,
    from: "Head coach",
    subject: "A month abroad?",
    body: `There's a gap before the next fight. A month away from the home gym, somewhere the sport is lived differently, does more than a month of the same sessions: that part of the game grows twice as fast while you're there, and the place leaves its mark for good, on the stats and on the styles it teaches. It's twice a day, though: expect to come home tired, and there's a small chance of an injury.${f.pop > 30 ? " And with your name, the trip costs more: private sessions, a better hotel, people who want a photo." : ""} Pick one.`,
    actions: [
      ...TRIPS.map((t) => ({ id: `trip:${t.id}`, label: `${t.place} (${money(tripCost(w, f, t))})`, hint: `${t.what}. For good: ${liftText(t.lift)}, the ${lowerStart(TECHNIQUES[t.tech].name)}, and ${t.groups[0]} styles.` })),
      { id: "trip:no", label: "Stay home", hint: "Nothing changes. The offer comes round again another year." },
    ],
    facts: [
      { k: "The cost of it", v: "Fatigue up when you're back; about a 1 in 12 chance of a training injury", tone: "warn" as const },
    ],
  });
}

/** On a trip: that game grows twice as fast for the month. */
export function tripFactor(w: World, f: Fighter, k: AttrKey): number {
  const t = w.career.fc[f.id]?.trip;
  if (!t || t.until < w.day) return 1;
  return (ATTR_GROUPS[t.pillar] as readonly string[]).includes(k) ? 2 : 1;
}

const ATTR_LABEL = (k: AttrKey) => k.replace(/([A-Z])/g, " $1").toLowerCase().replace("tdd", "takedown defence").replace("sub def", "submission defence").replace(/^subs$/, "submissions");

function liftText(lift: Partial<Record<AttrKey, number>>): string {
  return (Object.keys(lift) as AttrKey[]).map((k) => `${ATTR_LABEL(k)} +${lift[k]}`).join(", ");
}

function tripEnd(w: World, f: Fighter): void {
  const fc = w.career.fc[f.id];
  const t = fc?.trip;
  if (!t || t.until > w.day) return;
  fc.trip = undefined;
  (fc.trips ??= []).push({ place: t.place, day: w.day });
  moraleShift(w, f, 4, `Back from ${t.place}, refreshed`);
  const def = TRIPS.find((x) => x.id === t.id) ?? TRIPS.find((x) => x.place === t.place);
  const facts: Fact[] = [];
  let learned = "";
  let after = "";
  if (def) {
    // The styles the place teaches: the matching one a good step, any other of that kind a little.
    const st = fightStyle(f);
    const { id, m } = slotOf(st, def.kind);
    const match = def.groups.includes(FIGHT_STYLES[id]?.group ?? "");
    const gain = (match ? 5 : 2) * absorb(ageAt(f.birth, w.day)) * (1 - m / 125);
    setSlot(st, def.kind, id, Math.round(clamp(m + gain, 0, 99) * 10) / 10);
    facts.push({ k: FIGHT_STYLES[id].name, v: `${Math.round(m)} → ${Math.round(m + gain)}${match ? " (the style the place teaches)" : ""}`, tone: "good" });
    // Twice a day for a month: tired, and now and then hurt.
    f.fatigue = Math.min(100, f.fatigue + 15);
    facts.push({ k: "Fatigue", v: `+15, now ${Math.round(f.fatigue)}`, tone: "warn" });
    if (hashString(`${f.id}:${w.day}:trip`) % 12 === 0 && !f.injury) {
      const hurt: { name: string; area: Injury["area"] } = def.kind === "strike" ? { name: "Bruised shin", area: "leg" } : def.kind === "wrestle" ? { name: "Tweaked neck", area: "back" } : { name: "Sprained elbow", area: "arm" };
      f.injury = { name: hurt.name, area: hurt.area, until: w.day + 21, severity: 1, from: "training", start: w.day };
      facts.push({ k: "Injury", v: `${hurt.name}: three weeks`, tone: "bad" });
      after = ` It cost something: ${aHurt(hurt.name)} from the last week, three weeks to heal.`;
    }
  }
  if (def) {
    // What the place leaves for good.
    const k = absorb(ageAt(f.birth, w.day));
    for (const a of Object.keys(def.lift) as AttrKey[]) f.attrs[a] = Math.round(clamp(f.attrs[a] + def.lift[a]! * k, 1, 20) * 10) / 10;
    const lvl = f.tech[def.tech] ?? 0;
    if (lvl < 3) {
      f.tech[def.tech] = lvl + 1;
      learned = ` The ${lowerStart(TECHNIQUES[def.tech].name)} came home ${lvl ? "a level deeper" : "as something new"}.`;
      facts.push({ k: "Technique", v: `${TECHNIQUES[def.tech].name}: level ${lvl + 1} of 3`, tone: "good" });
    }
  }
  // The whole month, the faster training and the lift, against where it began.
  if (t.base) {
    const moved = (Object.keys(t.base) as AttrKey[]).map((a) => ({ a, d: Math.round((f.attrs[a] - t.base![a]!) * 10) / 10 })).filter((x) => x.d >= 0.1).sort((x, y) => y.d - x.d).slice(0, 6);
    for (const x of moved) facts.push({ k: ATTR_LABEL(x.a).replace(/^./, (c) => c.toUpperCase()), v: `${t.base[x.a]!.toFixed(1)} → ${f.attrs[x.a].toFixed(1)} (+${x.d.toFixed(1)})`, tone: "good" });
  }
  facts.push({ k: "Morale", v: "+4", tone: "good" });
  notify(w, { kind: "training", fighter: f.id, from: "Head coach", subject: `Back from ${t.place.split(",")[0]}`, body: `A month in ${t.place}: new partners, new habits, and a few tricks nobody at home has seen.${learned} The work shows, and the fighter came back hungry, if tired.${after}`, facts });
}

// ---------- the hooks ----------

export function arcWeekly(w: World, rng: Rng): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (!f || f.status !== "active") continue;
    tripEnd(w, f);
    brainCheck(w, f);
  }
  if (rng.chance(1 / 4)) for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (!f || f.status !== "active") continue;
    reinventCheck(w, f);
    tripOffer(w, rng, f);
  }
}

export function answerArc(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : null;
  const fc = f ? w.career.fc[f.id] : undefined;
  if (!f || !fc) return "";
  if (action.startsWith("reinvent:")) {
    const p = action.slice(9);
    if (p === "no") return "The old game stays. It got this far.";
    const pillar = p as Pillar;
    fc.reinvent = { pillar, from: w.day, until: w.day + 182 };
    if (f) moraleShift(w, f, 6, "A new side of the game to build");
    addNews(w, { kind: "other", fighters: [f.id], text: `${fullName(f)} is rebuilding: ${PILLAR_NAME[pillar]} for the second half of the career.` });
    touch(w);
    return `Six months of rebuilding toward ${PILLAR_NAME[pillar]}, until ${fmtDate(fc.reinvent.until)}. Set the training week to match.`;
  }
  if (action === "brain:rest") {
    const until = w.day + REST;
    // A fight inside those months comes off: the doctor doesn't clear it.
    const off = comingBefore(w, f, until);
    if (!f.injury || f.injury.until < until) f.injury = { name: "Neurological rest", area: "head", until, severity: 1, from: "training", start: w.day };
    f.dmg = Math.max(0, f.dmg - 6);
    if (off) {
      withdraw(w, new Rng(`${w.seed}:${w.day}:${f.id}:rest`), off, f.id, "medical rest");
      fc.camp = null;
    }
    touch(w);
    return `No sparring, no fights until ${fmtDate(until)}${off ? `: the fight on ${fmtDate(off.day)} is off, and the promotion finds somebody else for the card` : ""}. The doctor approves.`;
  }
  if (action === "brain:on") return "Carrying on. The doctor's note is in the file.";
  if (action.startsWith("trip:")) {
    const t = TRIPS.find((x) => `trip:${x.id}` === action);
    if (!t) return "Staying home.";
    // A fight made since the question came: the month away doesn't fit before it any more.
    const b = f.booked ? w.bouts[f.booked] : null;
    if (b && b.status === "booked" && b.day - w.day < TRIP_GAP) return `Staying home: the fight on ${fmtDate(b.day)} is too close now for a month away.`;
    const cost = tripCost(w, f, t);
    ledger(w, { amount: -cost, what: `Training trip: ${t.place}`, cat: "travel", fighter: f.id });
    const base: Partial<Record<AttrKey, number>> = {};
    for (const a of [...ATTR_GROUPS[t.pillar], ...(Object.keys(t.lift) as AttrKey[])] as AttrKey[]) base[a] = f.attrs[a];
    fc.trip = { place: t.place, pillar: t.pillar, until: w.day + 28, id: t.id, base };
    touch(w);
    return `Off to ${t.place} for a month.`;
  }
  return "";
}
