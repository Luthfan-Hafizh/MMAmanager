// A fighter's own team, beyond the gym: a striking, a wrestling and a grappling
// coach, a strength and conditioning coach and a nutritionist, each paid by the
// week. A coach of your own counts where the gym's is weaker; the nutritionist
// works every camp at no extra cost. And the camp's location: at home, at altitude
// for the gas tank, or at a top gym with its coaches for the weeks before the fight.

import type { Bout, CampSite, Fighter, Gym, StaffMember, TeamRole, World } from "../model/types";
import { Rng } from "../core/rng";
import { lowerStart, money, withA } from "../core/util";
import { makePerson, qualityWord, specFits, staffName, wageFor } from "./people";
import { FIGHT_STYLES, slotOf } from "../data/fightstyles";
import { fightStyle } from "../world/fightstyle";
import { gymQuality } from "./moves";
import { ledger } from "./money";
import { notify } from "./inbox";
import type { SessionDef } from "./training";
import { levers } from "./difficulty";
import { PROMOTIONS } from "../data/promotions";
import { isBeltFight } from "../world/belts";
import { teamTrust, trustShift, unpaidStands } from "./trust";
import { cantPay } from "./bank";

export const STAFF_ROLES: { id: TeamRole; name: string; what: string }[] = [
  { id: "head", name: "Head coach", what: "Builds the week, the game plan and leads the corner, in place of the gym's head coach; paid a share of each purse" },
  { id: "striking", name: "Striking coach", what: "Boxing, kickboxing and Muay Thai sessions, and striking styles" },
  { id: "wrestling", name: "Wrestling coach", what: "Wrestling sessions and takedown techniques" },
  { id: "grappling", name: "Grappling coach", what: "Jiu-jitsu sessions, submissions and grappling styles" },
  { id: "sc", name: "Strength and conditioning coach", what: "Strength, cardio and recovery sessions" },
  { id: "nutrition", name: "Nutritionist", what: "Every camp's weight cut, at no extra cost" },
  { id: "scout", name: "Scout", what: "Watches the opponent's tape and writes each camp's report; paid by the camp" },
  { id: "pr", name: "Publicist", what: "Handles the press: more popularity from press sessions, smaller fines and fallout, and the opponent's jabs answered for you" },
];

export const STAFF_TIERS: { q: number; name: string; wage: number }[] = [
  { q: 60, name: "Good", wage: 250 },
  { q: 72, name: "Very good", wage: 600 },
  { q: 85, name: "Elite", wage: 1500 },
];

/** A role's weekly pay: the person's own, else the old tiers' (or what the quality would ask). */
export function wageOf(q: number, p?: StaffMember): number {
  return p?.wage ?? STAFF_TIERS.find((t) => t.q === q)?.wage ?? wageFor(q);
}

/** A coach hired by quality alone (a story's offer): somebody of that quality joins. */
export function hireStaff(w: World, f: Fighter, role: TeamRole, q: number): string {
  const p = makePerson(w, new Rng(`hire-${f.id}-${role}-${w.day}`), role, q, w.gyms[f.gym]?.country ?? f.country);
  p.q = q;
  p.level = 0;
  p.wage = wageOf(q);
  return hirePerson(w, f, p);
}

/** A person joins the fighter's own team, in place of whoever had the role. */
/** A specialist in the fighter's own style says so on the hire. */
function specLine(f: Fighter, p: StaffMember): string {
  const kind = p.role === "striking" ? "strike" : p.role === "wrestling" ? "wrestle" : p.role === "grappling" ? "grapple" : null;
  if (!kind) return "";
  const id = slotOf(fightStyle(f), kind).id;
  return specFits(p.spec, id) ? ` It's the style you fight in: the ${lowerStart(FIGHT_STYLES[id].name)} will come on faster.` : "";
}

export function hirePerson(w: World, f: Fighter, p: StaffMember): string {
  const fc = w.career.fc[f.id];
  if (!fc) return "";
  const r = STAFF_ROLES.find((x) => x.id === p.role)!;
  const was = fc.staff?.[p.role];
  fc.team = { ...(fc.team ?? {}), [p.role]: p.q };
  fc.staff = { ...(fc.staff ?? {}), [p.role]: { ...p, since: w.day, weeks: 0 } };
  if (w.career.staffMarket) w.career.staffMarket.pool = w.career.staffMarket.pool.filter((x) => x.id !== p.id);
  notify(w, {
    kind: "training",
    fighter: f.id,
    from: staffName(p),
    subject: `${staffName(p)} joins as ${r.name.toLowerCase()}`,
    body: `You hire ${staffName(p)}${p.lure ? `, lured away from another camp` : ""}, ${withA(qualityWord(p.q).toLowerCase())} ${r.name.toLowerCase()} known for ${p.spec.toLowerCase()}, ${p.role === "scout" ? `for ${money(p.fee ?? 0)} a camp. The report on every opponent is ${p.first}'s now` : p.role === "head" ? `for ${p.cut ?? 10}% of each purse. The gym's cut drops to 5%: the room and its other coaches stay, the week, the plan and the corner are ${p.first}'s now` : `at ${money(p.wage)} a week`}.${specLine(f, p)}${was ? ` ${staffName(was)} moves on.` : ""} ${r.what}: where the gym's coach is weaker, this one counts.`,
  });
  return `${staffName(p)} hired.`;
}

/** Let a person go: a week's pay as notice, two in a camp. */
export function fireStaff(w: World, f: Fighter, role: TeamRole, notice = true): string {
  const fc = w.career.fc[f.id];
  if (!fc?.team?.[role]) return "";
  const p = fc.staff?.[role];
  const next = { ...fc.team };
  delete next[role];
  fc.team = next;
  if (fc.staff) {
    const s = { ...fc.staff };
    delete s[role];
    fc.staff = s;
  }
  const r = STAFF_ROLES.find((x) => x.id === role)!;
  // Firing in the middle of a camp unsettles the rest of the room.
  if (notice && fc.camp) teamTrust(w, f, -4, "Someone let go in the middle of a camp");
  const owed = notice && w.career.mode === "fighter" ? wageOf(p?.q ?? 0, p) * (fc.camp ? 2 : 1) : 0;
  // An empty account: they go without it, and the rest of the room hears about it.
  const stiffed = owed > 0 && !!cantPay(w, owed);
  if (stiffed) teamTrust(w, f, -6, "Someone let go without their notice pay");
  const pay = stiffed ? 0 : owed;
  if (pay) ledger(w, { amount: -pay, what: `Notice pay: ${p ? staffName(p) : r.name.toLowerCase()}`, cat: "gym", fighter: f.id });
  return `${p ? staffName(p) : r.name} let go${pay ? `, with ${money(pay)} notice` : stiffed ? `, without the ${money(owed)} notice: the account can't cover it, and the rest of the team knows` : ""}.`;
}

/** Monday: the wages of the fighter's own team, and a week more with each of them. */
export function staffWeekly(w: World): void {
  if (w.career.mode !== "fighter") return;
  for (const id of w.career.fighters) {
    const fc = w.career.fc[id];
    const f = w.fighters[id];
    if (!fc?.team || !f || f.status !== "active") continue;
    let total = 0;
    const paid: TeamRole[] = [];
    for (const role of Object.keys(fc.team) as TeamRole[]) {
      const q = fc.team[role];
      if (!q) continue;
      const p = fc.staff?.[role];
      const wage = wageOf(q, p);
      total += wage;
      if (wage > 0) paid.push(role);
      if (p) {
        p.weeks = (p.weeks ?? 0) + 1;
        // Time together builds trust, a little a month, up to a point.
        if (p.weeks % 4 === 0 && (p.trust ?? 50) < 75) trustShift(w, p, 2, "Another month together");
      }
    }
    const cost = Math.round(total * levers(w).cost);
    if (!cost) continue;
    if (w.career.money >= cost) {
      ledger(w, { amount: -cost, what: "Your own coaches and nutritionist", cat: "gym", fighter: id });
      for (const r of paid) if (fc.staff?.[r]) fc.staff[r]!.unpaid = 0;
      continue;
    }
    // The bank can't cover the week: nobody is paid, trust goes, and past what their loyalty stands they leave.
    const gone: string[] = [];
    const waiting: string[] = [];
    for (const r of paid) {
      const p = fc.staff?.[r];
      if (!p) continue;
      p.unpaid = (p.unpaid ?? 0) + 1;
      trustShift(w, p, -10, "Wages not paid");
      if (p.unpaid > unpaidStands(p)) {
        gone.push(`${staffName(p)} (${STAFF_ROLES.find((x) => x.id === r)!.name.toLowerCase()})`);
        fireStaff(w, f, r, false);
      } else waiting.push(`${staffName(p)}: ${unpaidStands(p) - p.unpaid + 1} more ${unpaidStands(p) - p.unpaid + 1 === 1 ? "week" : "weeks"} at most`);
    }
    notify(w, {
      kind: "money",
      fighter: id,
      from: "The team",
      subject: gone.length ? `${gone.length === 1 ? gone[0].split(" (")[0] : `${gone.length} of the team`} ${gone.length === 1 ? "has" : "have"} walked out` : "The wages weren't paid this week",
      body: `The week's wages come to ${money(cost)} and the bank holds ${money(Math.max(0, w.career.money))}, so nobody was paid. ${gone.length ? `Gone, unpaid: ${gone.join(", ")}. ` : ""}${waiting.length ? "The rest are waiting, not for long. " : ""}A fight's purse, a loan or a smaller team settles it.`,
      facts: [...waiting.map((x) => ({ k: "Waiting", v: x, tone: "warn" as const })), ...gone.map((x) => ({ k: "Walked out", v: x, tone: "bad" as const }))],
    });
  }
}

/** The best camp away from home: the strongest room in the world, the home gym aside. */
export function topGymFor(w: World, f: Fighter): Gym | null {
  return Object.values(w.gyms).filter((g) => g.id !== f.gym).sort((a, b) => gymQuality(b) - gymQuality(a))[0] ?? null;
}

export const SITE_NAMES: Record<CampSite, string> = { home: "Home gym", altitude: "Altitude camp", topgym: "A top gym" };

/** The camp's location, by the week: altitude for the gas tank, a top gym for its coaches. */
export function siteCostPerWeek(site: CampSite | undefined): number {
  return site === "altitude" ? 1500 : site === "topgym" ? 2000 : 0;
}

type Area = SessionDef["area"];

/** The coach for a kind of session: the gym's, a top gym's during an away camp, or your own, whichever is best. */
/**
 * What a private coach adds on top of the better of the two coaches: one-on-one time the
 * gym's coach, with a room to run, can't give. A good coach 2, a very good one 4, an elite one 6.
 */
export function oneOnOne(q: number): number {
  return Math.max(0, Math.round((2 + (q - 60) / 6) * 10) / 10);
}

export function coachFor(w: World, f: Fighter, area: Area, base: (g: Gym | undefined, a: Area) => number): number {
  const fc = w.career.fc[f.id];
  let q = base(w.gyms[f.gym], area);
  const camp = fc?.camp;
  if (camp?.site === "topgym" && camp.guest && w.gyms[camp.guest]) q = Math.max(q, base(w.gyms[camp.guest], area));
  // A head coach of your own runs the week in place of the gym's: no better for being private.
  if (area === "head") return Math.min(99, fc?.team?.head ?? q);
  const own = fc?.team?.[area as TeamRole];
  if (own) q = Math.max(q, own) + oneOnOne(own);
  // In a garage gym the head coach of your own is the whole coaching staff.
  const g = w.gyms[f.gym];
  const head = fc?.team?.head;
  if (head && g && (g.garage || (!g.real && !g.owner && g.name.endsWith(" Garage Gym")))) q = Math.max(q, head - 6);
  return Math.min(99, q);
}

/**
 * Who runs the camp and the corner: a head coach of your own, or the gym's. The gym's numbers are
 * read from its quality; a private coach's are his own.
 */
export function headCoachOf(w: World, f: Fighter): { name: string; q: number; tactics: number; motivation: number; own: StaffMember | null } {
  const fc = w.career.fc[f.id];
  const p = fc?.team?.head ? fc.staff?.head ?? null : null;
  if (p) return { name: staffName(p), q: p.q, tactics: p.n[1], motivation: p.n[2], own: p };
  const g = w.gyms[f.gym];
  const q = g?.coaches.head ?? 55;
  const n = Math.max(1, Math.min(20, Math.round((q - 40) / 3)));
  // A real gym's coach isn't quoted by name (world/core.ts coachOf).
  return { name: (!g?.real && g?.headCoach) || (w.career.mode === "manager" ? "The head coach" : "Your head coach"), q, tactics: n, motivation: 10, own: null };
}

/**
 * The corner on fight night (team-and-camp.md 1.1): the head coach as chief and up to two more
 * from the fighter's own team, three at a title fight in the big leagues, one at the amateurs;
 * the S&C coach first, for the minute's breathing, then the coaches by quality. The promotion
 * provides the cutman.
 */
export function cornerOf(w: World, f: Fighter, b?: Bout): { chief: string; crew: StaffMember[]; seats: number } {
  const fc = w.career.fc[f.id];
  const tier = b ? PROMOTIONS[b.promo].tier : "local";
  const seats = tier === "amateur" ? 1 : (tier === "major" || tier === "league") && b && isBeltFight(b) ? 3 : 2;
  const crew = (["sc", "striking", "wrestling", "grappling"] as TeamRole[])
    .map((r) => (fc?.team?.[r] ? fc.staff?.[r] : undefined))
    .filter((p): p is StaffMember => !!p)
    .sort((a, c) => (a.role === "sc" ? -1 : c.role === "sc" ? 1 : c.q - a.q))
    .slice(0, seats);
  const hc = headCoachOf(w, f);
  // Who stands there is a fact, so a real gym's head coach has their name on the list.
  return { chief: hc.own ? hc.name : w.gyms[f.gym]?.headCoach || hc.name, crew, seats };
}

/**
 * How sharp the corner's calls are, 0..1: the head coach's Tactics (or the gym's head coach),
 * and a little more for each striking, wrestling or grappling coach of your own in the corner.
 */
export function cornerEye(w: World, f: Fighter | undefined): number {
  if (!f) return 0.55;
  const h = headCoachOf(w, f);
  const base = h.own ? (40 + 3 * h.tactics) / 100 : h.q / 100;
  const b = f.booked ? w.bouts[f.booked] : undefined;
  const coaches = cornerOf(w, f, b).crew.filter((p) => p.role !== "sc").length;
  return Math.min(1, base + Math.min(0.04, coaches * 0.02));
}

/** What it costs to keep a person another camp wants: ten weeks' pay, or for a head coach a sum on his name. */
export function keepPrice(q: number, p?: StaffMember): number {
  if (p?.role === "head") return Math.round((q * 150) / 500) * 500;
  if (p?.role === "scout") return (p.fee ?? 1000) * 4;
  return wageOf(q, p) * 10;
}

/**
 * One of the own team's numbers (1-20) for a role (career/people.ts STAFF_NUMS names them), or 10,
 * neutral, without one: what the third number does, and the ones the quality doesn't cover.
 */
export function staffNum(w: World, f: Fighter, role: TeamRole, i: 0 | 1 | 2): number {
  const fc = w.career.fc[f.id];
  const p = fc?.staff?.[role];
  return p && fc?.team?.[role] ? p.n[i] : 10;
}

/** The weight-cut help in this camp: the camp's own (or the one being weighed up), or the team's nutritionist. */
export function nutritionOf(w: World, f: Fighter, as?: 0 | 1 | 2): 0 | 1 | 2 {
  const fc = w.career.fc[f.id];
  const camp = as ?? fc?.camp?.nutrition ?? 0;
  const own = fc?.team?.nutrition ?? 0;
  const mine = own >= 72 ? 2 : own > 0 ? 1 : 0;
  return Math.max(camp, mine) as 0 | 1 | 2;
}
