// The people around a fighter, and how they change: a teammate climbing the same ladder, a head
// coach who leaves to open a gym of their own, a private coach another camp wants, the long bond
// with one coach, the sparring partners who come and go, the nemesis who keeps winning, and the
// fans as the following grows.

import type { Rng } from "../core/rng";

import { clamp, money, plural } from "../core/util";
import { countryOf } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import { makeName } from "../data/names";
import { PROMOTIONS } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Bout, Fighter, Gym, Message, World } from "../model/types";
import { addLegacy, addNews, coachOf, fullName, gymMembers, nextId, rankOf, touch, touchRoster, gymPlace } from "../world/core";
import { isUfcPI } from "./moves";
import { notify } from "./inbox";
import { ledger } from "./money";
import { followers, compact } from "./rivals";
import { fireStaff, keepPrice, STAFF_ROLES } from "./staff";
import { staffName } from "./people";
import { moraleShift, trustOf, trustShift } from "./trust";
import type { TeamRole } from "../model/types";
import { gymsChanged } from "../world/create";

const mode = (w: World) => w.career.mode;
const who = (w: World, f: Fighter) => (mode(w) === "manager" ? fullName(f) : "you");

function moraleBy(w: World, f: Fighter, d: number, why = "The people around the fighter"): void {
  moraleShift(w, f, d, why);
}

/** Moves a fighter into a gym straight away (a coach's new gym, or away from a teammate). */
function moveTo(w: World, f: Fighter, g: Gym): void {
  const fc = w.career.fc[f.id];
  f.gym = g.id;
  touchRoster(w, f);
  if (fc) {
    fc.adapt = 3;
    fc.gymSince = w.day;
  }
}

// ---------- teammates ----------

/** A gym-mate in the same division and the same promotion, both near the top: one day they are in each other's way. */
function rivalMate(w: World, f: Fighter): Fighter | null {
  const fc = w.career.fc[f.id];
  if (!f.promo || !PROMOTIONS[f.promo].rankSize || !f.gym) return null;
  const me = rankOf(w, f);
  if (me === null) return null;
  for (const x of gymMembers(w, f.gym)) {
    if (x.id === f.id || x.status !== "active" || x.div !== f.div || x.promo !== f.promo || x.ctrl) continue;
    const r = rankOf(w, x);
    if (r === null || (fc?.mates ?? []).includes(x.id)) continue;
    // Both in the top ten (or one of them the champion), and not far apart.
    if (Math.max(me, r) <= 10 && Math.abs(me - r) <= 6) return x;
  }
  return null;
}

function mateMonthly(w: World, f: Fighter): void {
  const x = rivalMate(w, f);
  if (!x) return;
  const fc = w.career.fc[f.id];
  (fc.mates ??= []).push(x.id);
  const g = w.gyms[f.gym];
  const rx = rankOf(w, x);
  notify(w, {
    kind: "life",
    fighter: f.id,
    ref: `mate:${f.id}:${x.id}`,
    from: g ? coachLine(g) : "The team",
    subject: `Two of ours, one ladder: ${x.surname}`,
    body: `${fullName(x)} trains in the same room and is ${rx === 0 ? "the champion" : `#${rx}`} in the same division. The matchmaker has noticed, the media has noticed, and sooner or later someone will ask ${who(w, f)} the question. Fight a teammate, refuse to, or move on to another room.`,
    needs: false,
    data: { mate: x.id },
    actions: [
      { id: "mate:fight", label: "We'd fight if it's for the belt", primary: true, hint: "The matchmaker may make it when it matters. The room gets a little colder." },
      { id: "mate:refuse", label: "Never: teammates don't fight", hint: "Morale up. The matchmaker looks elsewhere." },
      { id: "mate:leave", label: "Find another gym", danger: true, hint: "Morale down, a new room and new coaches." },
    ],
  });
}

/** A message from the head coach: signed by name at a gym the game made up. */
function coachLine(g: Gym): string {
  return !g.real && g.headCoach ? `${g.headCoach}, head coach` : "Head coach";
}

function otherRoom(w: World, f: Fighter): Gym | null {
  const here = w.gyms[f.gym];
  const list = Object.values(w.gyms).filter((g) => g.id !== f.gym && !g.owner && g.country === f.country).sort((a, b) => b.rep - a.rep);
  return list.find((g) => !here || g.rep >= here.rep - 8) ?? list[0] ?? null;
}

// ---------- coaches ----------

function coachMonthly(w: World, rng: Rng, f: Fighter): void {
  const g = w.gyms[f.gym];
  const fc = w.career.fc[f.id];
  if (!g || g.owner || !fc) return;
  const years = fc.gymSince === undefined ? 3 : (w.day - fc.gymSince) / 365;
  // The bond: five years with one head coach.
  if (years >= 5 && !(fc.bond ?? []).includes(g.id)) {
    (fc.bond ??= []).push(g.id);
    moraleBy(w, f, 6, "Five years with one coach");
    notify(w, { kind: "training", fighter: f.id, from: coachLine(g), subject: "Five years", body: `Five years in the same room with ${coachOf(g, false)}. The coach knows how ${who(w, f)} breathe${mode(w) === "manager" ? "s" : ""} in the third round, what a bad week looks like, and what to say in the corner before anyone asks. That counts for a lot.`, facts: [{ k: "Morale", v: "+6", tone: "good" }] });
  }
  // A head coach leaves to open a place of their own, about once in four years. Never at a real
  // gym: its head coach is a real person or not on record, and no made-up name takes over its room.
  if (!g.real && g.headCoach && g.rep >= 55 && (fc.coachDay ?? 0) < w.day - 700 && rng.chance(1 / 48)) {
    fc.coachDay = w.day;
    const c = countryOf(g.country);
    const coach = g.headCoach;
    const surname = coach.split(" ").slice(-1)[0];
    const ng: Gym = {
      id: nextId(w, "gym"),
      name: `Team ${surname}`,
      country: g.country,
      city: g.city,
      rep: Math.max(40, g.rep - 6),
      facilities: Math.max(30, g.facilities - 18),
      coaches: { head: g.coaches.head, striking: Math.max(35, g.coaches.striking - 8), grappling: Math.max(35, g.coaches.grappling - 8), wrestling: Math.max(35, g.coaches.wrestling - 8), sc: Math.max(35, g.coaches.sc - 10) },
      headCoach: coach,
      fee: 10,
    };
    w.gyms[ng.id] = ng;
    gymsChanged(w);
    const n = makeName(rng, c.culture, "M");
    g.headCoach = `${n.first} ${n.last}`;
    const drop = rng.int(4, 9);
    g.coaches.head = Math.max(35, g.coaches.head - drop);
    addNews(w, { kind: "other", fighters: [f.id], text: `${coach} leaves ${g.name} to open ${ng.name} in ${gymPlace(ng)}. ${g.headCoach} takes over the room.` });
    notify(w, {
      kind: "training",
      fighter: f.id,
      ref: `coach:${f.id}:${w.day}`,
      from: coach,
      subject: `${coach} is leaving ${g.name}`,
      body: `${coach} is opening ${ng.name} across town and wants ${who(w, f)} along: the same head coach, a smaller room, rougher mats. ${g.name} keeps its name, its partners and its facilities, with ${g.headCoach} as the new head coach (${g.coaches.head}, down from ${g.coaches.head + drop}).`,
      data: { gym: ng.id },
      facts: [
        { k: "Follow", v: `${ng.name}: head coach ${ng.coaches.head}, facilities ${ng.facilities}` },
        { k: "Stay", v: `${g.name}: head coach ${g.coaches.head}, facilities ${g.facilities}` },
      ],
      actions: [
        { id: "coach:follow", label: `Follow ${surname}`, primary: true, hint: "Morale up. The same coach in a new gym, with its own rooms and sparring." },
        { id: "coach:stay", label: `Stay at ${g.name}`, hint: "The same room, and a new head coach." },
      ],
    });
  }
  // Another camp wants the fighter's own coach.
  const team = fc.team ?? {};
  const best = (Object.keys(team) as TeamRole[]).filter((r) => (team[r] ?? 0) >= 60).sort((a, b) => (team[b] ?? 0) - (team[a] ?? 0))[0];
  // The loyal are asked less (they say so to who asks); the ones who trust you least, more.
  const target = fc.staff?.[best ?? "head"];
  const pull = target ? (1.3 - target.loyalty / 20) * (trustOf(target) < 40 ? 1.5 : trustOf(target) >= 70 ? 0.7 : 1) : 1;
  if (best && (fc.poachDay ?? 0) < w.day - 500 && rng.chance(pull / 30)) {
    fc.poachDay = w.day;
    const q = team[best] ?? 60;
    const person = fc.staff?.[best];
    // Trusted and loyal: the offer is turned down before it reaches you.
    if (person && trustOf(person) >= 70 && person.loyalty >= 12) {
      trustShift(w, person, 3, "Turned down another camp to stay");
      notify(w, {
        kind: "training",
        fighter: f.id,
        from: staffName(person),
        subject: `${staffName(person)} turned down another camp`,
        body: `Another camp offered ${staffName(person)} a full-time job, and the answer was no before it reached you: "I'm where I want to be." Trust like that is earned.`,
      });
      return;
    }
    const keep = keepPrice(q, person);
    const r = STAFF_ROLES.find((x) => x.id === best)!;
    const rival = Object.values(w.gyms).filter((x) => x.rep >= 70 && x.id !== f.gym).sort((a, b) => b.rep - a.rep)[rng.int(0, 4)];
    notify(w, {
      kind: "training",
      fighter: f.id,
      ref: `poach:${f.id}:${w.day}`,
      from: r.name,
      subject: `${rival?.name ?? "A big camp"} wants your ${r.name.toLowerCase()}`,
      body: `${rival?.name ?? "A bigger camp"} has offered ${who(w, f) === "you" ? "your" : `${f.surname}'s`} ${r.name.toLowerCase()}${person ? `, ${staffName(person)},` : ""} (${q}) a full-time job. A retention bonus of ${money(keep)} keeps them; otherwise they go at the end of the week.`,
      data: { role: best, keep },
      needs: true,
      actions: [
        { id: "poach:keep", label: `Pay ${money(keep)} to keep them`, primary: true, hint: "They stay, and think more of you for it." },
        { id: "poach:let", label: "Let them go", hint: "The role stands empty until somebody new is hired." },
      ],
    });
  }
}

// ---------- sparring partners ----------

function partnersMonthly(w: World, rng: Rng, f: Fighter): void {
  // About once a year someone comes or goes: rooms don't turn over every season.
  if (!f.gym || !rng.chance(1 / 12)) return;
  const g = w.gyms[f.gym];
  const fc = w.career.fc[f.id];
  if (!g || g.owner || !fc) return;
  // Someone who came or went lately isn't part of the next story.
  const seen = new Set(fc.room ?? []);
  const note = (id: string) => (fc.room = [id, ...(fc.room ?? [])].slice(0, 16));
  const me = ovrOf(f.attrs);
  const mates = gymMembers(w, f.gym).filter((x) => x.id !== f.id && x.status === "active" && !x.ctrl && x.sex === f.sex && Math.abs(DIVISIONS[x.div].limit - DIVISIONS[f.div].limit) <= 20);
  if (rng.chance(0.5) && mates.length >= 2) {
    // A good partner leaves for another camp.
    const x = mates.filter((m) => !seen.has(m.id)).sort((a, b) => ovrOf(b.attrs) - ovrOf(a.attrs))[0];
    if (!x) return;
    const to = Object.values(w.gyms).filter((y) => y.id !== g.id && !y.owner && y.country === x.country && y.rep >= g.rep - 5 && (!isUfcPI(y) || x.promo === "ufc"));
    if (!to.length) return;
    const dest = rng.pick(to);
    x.gym = dest.id;
    touchRoster(w, x);
    note(x.id);
    notify(w, { kind: "training", fighter: f.id, from: coachLine(g), subject: `${fullName(x)} leaves the room`, body: `${fullName(x)} (${ovrOf(x.attrs)}), one of the best rounds in the room for ${who(w, f)}, has moved to ${dest.name}. The hard spars just got a bit easier, and that isn't good news.` });
  } else {
    // A strong fighter at about the weight walks in.
    const pool = Object.values(w.fighters).filter((x) => !seen.has(x.id) && x.status === "active" && !x.ctrl && !x.real && x.gym !== g.id && x.sex === f.sex && x.country === g.country && Math.abs(DIVISIONS[x.div].limit - DIVISIONS[f.div].limit) <= 15 && ovrOf(x.attrs) >= me - 2 && (w.gyms[x.gym]?.rep ?? 0) <= g.rep && (!isUfcPI(g) || x.promo === "ufc"));
    if (!pool.length) return;
    const x = rng.pick(pool.slice(0, 30));
    x.gym = g.id;
    touchRoster(w, x);
    note(x.id);
    notify(w, { kind: "training", fighter: f.id, from: coachLine(g), subject: `A new partner: ${x.surname}`, body: `${fullName(x)} (${ovrOf(x.attrs)}, ${DIVISIONS[x.div].name.toLowerCase()}) has joined ${g.name}. A real look in sparring for ${who(w, f)}, every week.` });
  }
}

// ---------- fans ----------

const MARKS = [10_000, 100_000, 500_000, 1_000_000, 5_000_000, 10_000_000];

function fansMonthly(w: World, f: Fighter): void {
  const fc = w.career.fc[f.id];
  if (!fc) return;
  const n = followers(f.pop);
  const at = MARKS.filter((m) => n >= m).length;
  if (fc.fans === undefined) {
    fc.fans = at;
    return;
  }
  if (at <= fc.fans) return;
  fc.fans = at;
  const mark = MARKS[at - 1];
  const big = mark >= 1_000_000;
  notify(w, {
    kind: "media",
    fighter: f.id,
    from: "Social media",
    subject: `${compact(mark)} followers`,
    body: big
      ? `You've passed ${compact(mark)} followers. Brands reach out by themselves now, strangers stop ${mode(w) === "manager" ? "the fighter" : "you"} in airports, and a fight announcement is news on its own.`
      : `You've passed ${compact(mark)} followers. ${mark >= 500_000 ? "The fan pages have fan pages." : mark >= 100_000 ? "A fan club in the home town has started meeting on fight nights." : "The comments are mostly from people who aren't family now."}`,
    facts: [{ k: "Followers", v: compact(n), tone: "good" }],
  });
  if (big) addNews(w, { kind: "other", fighters: [f.id], text: `${fullName(f)} passes ${compact(mark)} followers on social media.` });
  moraleBy(w, f, 2, "The following grows");
}

// ---------- the nemesis ----------

const lostTo = (w: World, f: Fighter, opp: string) =>
  f.bouts.map((id) => w.bouts[id]).filter((b) => b?.status === "done" && b.res?.winner && (b.a === opp || b.b === opp) && (b.res.winner === "a" ? b.a : b.b) === opp).length;

/** After a controlled fighter's fight: a second loss to the same fighter makes a nemesis; beating them ends it. */
export function nemesisAfterFight(w: World, b: Bout): void {
  if (!b.res) return;
  for (const side of ["a", "b"] as const) {
    const id = side === "a" ? b.a : b.b;
    const opp = side === "a" ? b.b : b.a;
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    const o = w.fighters[opp];
    if (!f || !fc || !o || !f.ctrl) continue;
    const won = b.res.winner === side;
    const lost = !!b.res.winner && !won;
    if (fc.nemesis?.id === opp && won) {
      fc.nemesis = { ...fc.nemesis, beaten: w.day };
      f.pop = clamp(f.pop + 4, 0, 100);
      addLegacy(f, { nemesis: 3 });
      moraleBy(w, f, 12, "Beat the nemesis at last");
      addNews(w, { kind: "result", fighters: [f.id, o.id], big: true, text: `${fullName(f)} finally beats ${fullName(o)}: the one name that always had the answer.` });
      notify(w, { kind: "result", fighter: f.id, from: "The team", subject: `${o.surname}, beaten at last`, body: `${fullName(o)} had beaten ${who(w, f)} ${plural(lostTo(w, f, opp), "time")}. Not tonight. Whatever comes next, this one is put to rest.`, facts: [{ k: "Morale", v: "+12", tone: "good" }, { k: "Legacy", v: "+3", tone: "good" }] });
      continue;
    }
    if (!lost || fc.nemesis?.id === opp) continue;
    const times = lostTo(w, f, opp);
    const title = b.kind === "title" || b.kind === "interim" || b.kind === "vacant";
    if (times >= 2 || (title && times >= 1 && (fc.rivals?.[opp]?.heat ?? 0) >= 50)) {
      fc.nemesis = { id: opp, since: w.day };
      notify(w, { kind: "life", fighter: f.id, from: "The team", subject: `${o.surname}: the nemesis`, body: `${times >= 2 ? `Twice now` : "With the belt on the line"}, ${fullName(o)} has had the answer. Every interview will ask about it until it's put right. The matchmaker knows a third fight sells itself.`, facts: [{ k: "Nemesis", v: fullName(o), tone: "bad" }] });
      fc.callout = { target: opp, until: w.day + 365 };
    }
  }
}

// ---------- monthly ----------

export function circleMonthly(w: World, rng: Rng): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (!f || f.status !== "active") continue;
    mateMonthly(w, f);
    coachMonthly(w, rng, f);
    partnersMonthly(w, rng, f);
    fansMonthly(w, f);
  }
}

export function answerCircle(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : null;
  const fc = f ? w.career.fc[f.id] : undefined;
  if (!f || !fc) return "";
  if (action.startsWith("mate:")) {
    const x = w.fighters[String(m.data?.mate)];
    if (!x) return "";
    if (action === "mate:fight") {
      f.mateOk = x.id;
      x.mateOk = f.id;
      moraleBy(w, f, -2);
      addNews(w, { kind: "other", fighters: [f.id, x.id], text: `${fullName(f)} on training partner ${fullName(x)}: "If the belt is on the line, we'd both take it. Business is business."` });
      touch(w);
      return `Open to fighting ${x.surname} for a reason that matters. The room is a little colder.`;
    }
    if (action === "mate:refuse") {
      moraleBy(w, f, 3);
      return `You and ${x.surname} won't fight. The matchmaker will look elsewhere.`;
    }
    const g = otherRoom(w, f);
    if (!g) return "No other gym in the country is a fit.";
    const old = w.gyms[f.gym];
    moveTo(w, f, g);
    moraleBy(w, f, -4);
    addNews(w, { kind: "signing", fighters: [f.id, x.id], text: `${fullName(f)} leaves ${old?.name ?? "the gym"} rather than share a ladder with ${fullName(x)}, and moves to ${g.name}.` });
    touch(w);
    return `Moved to ${g.name}.`;
  }
  if (action === "coach:follow" || action === "coach:stay") {
    const g = w.gyms[String(m.data?.gym)];
    if (action === "coach:stay" || !g) return "Staying put.";
    moveTo(w, f, g);
    moraleBy(w, f, 4);
    touch(w);
    return `Followed ${coachOf(g, false)} to ${g.name}.`;
  }
  if (action === "poach:keep" || action === "poach:let") {
    const role = String(m.data?.role) as TeamRole;
    if (action === "poach:keep") {
      const keep = Number(m.data?.keep ?? 0);
      ledger(w, { amount: -keep, what: "Retention bonus for a coach", cat: "camp", fighter: f.id });
      const p = f && w.career.fc[f.id]?.staff?.[role];
      if (p) trustShift(w, p, 6, "Kept, with a bonus, when another camp called");
      return "The coach stays.";
    }
    fireStaff(w, f, role, false);
    touch(w);
    return "The coach moves on. Hire another on the Team page.";
  }
  return "";
}
