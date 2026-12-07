// A fighter's own team, beyond the gym: a striking, a wrestling and a grappling
// coach, a strength and conditioning coach and a nutritionist, each paid by the
// week. A coach of your own counts where the gym's is weaker; the nutritionist
// works every camp at no extra cost. And the camp's location: at home, at altitude
// for the gas tank, or at a top gym with its coaches for the weeks before the fight.

import type { Camp, CampSite, Fighter, Gym, StaffMember, TeamRole, World } from "../model/types";
import { Rng } from "../core/rng";
import { money } from "../core/util";
import { makePerson, qualityWord, specFits, staffName, wageFor } from "./people";
import { FIGHT_STYLES, slotOf } from "../data/fightstyles";
import { fightStyle } from "../world/fightstyle";
import { gymQuality } from "./moves";
import { ledger } from "./money";
import { notify } from "./inbox";
import { fullName } from "../world/core";
import type { SessionDef } from "./training";

export const STAFF_ROLES: { id: TeamRole; name: string; what: string }[] = [
  { id: "striking", name: "Striking coach", what: "Boxing, kickboxing and Muay Thai sessions, and striking styles" },
  { id: "wrestling", name: "Wrestling coach", what: "Wrestling sessions and takedown techniques" },
  { id: "grappling", name: "Grappling coach", what: "Jiu-jitsu sessions, submissions and grappling styles" },
  { id: "sc", name: "Strength and conditioning coach", what: "Strength, cardio and recovery sessions" },
  { id: "nutrition", name: "Nutritionist", what: "Every camp's weight cut, at no extra cost" },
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
  return specFits(p.spec, id) ? ` It's the style ${f.surname} fights in: the ${FIGHT_STYLES[id].name.toLowerCase()} will come on faster.` : "";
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
    body: `${fullName(f)} hires ${staffName(p)}, a ${qualityWord(p.q).toLowerCase()} ${r.name.toLowerCase()} known for ${p.spec.toLowerCase()}, at ${money(p.wage)} a week.${specLine(f, p)}${was ? ` ${staffName(was)} moves on.` : ""} ${r.what}: where the gym's coach is weaker, this one counts.`,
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
  const pay = notice && w.career.mode === "fighter" ? wageOf(p?.q ?? 0, p) * (fc.camp ? 2 : 1) : 0;
  if (pay) ledger(w, { amount: -pay, what: `Notice pay: ${p ? staffName(p) : r.name.toLowerCase()}`, cat: "gym", fighter: f.id });
  return `${p ? staffName(p) : r.name} let go${pay ? `, with ${money(pay)} notice` : ""}.`;
}

/** Monday: the wages of the fighter's own team, and a week more with each of them. */
export function staffWeekly(w: World): void {
  if (w.career.mode !== "fighter") return;
  for (const id of w.career.fighters) {
    const fc = w.career.fc[id];
    const f = w.fighters[id];
    if (!fc?.team || !f || f.status !== "active") continue;
    let total = 0;
    for (const role of Object.keys(fc.team) as TeamRole[]) {
      const q = fc.team[role];
      if (!q) continue;
      const p = fc.staff?.[role];
      total += wageOf(q, p);
      if (p) p.weeks = (p.weeks ?? 0) + 1;
    }
    if (total) ledger(w, { amount: -total, what: "Your own coaches and nutritionist", cat: "gym", fighter: id });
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

export function sitePrep(camp: Camp | null | undefined): number {
  return camp?.site === "altitude" ? 0.07 : camp?.site === "topgym" ? 0.05 : 0;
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
  const own = area === "head" ? undefined : fc?.team?.[area as TeamRole];
  if (own) q = Math.max(q, own) + oneOnOne(own);
  return Math.min(99, q);
}

/** The weight-cut help in this camp: the camp's own, or the team's nutritionist. */
export function nutritionOf(w: World, f: Fighter): 0 | 1 | 2 {
  const fc = w.career.fc[f.id];
  const camp = fc?.camp?.nutrition ?? 0;
  const own = fc?.team?.nutrition ?? 0;
  const mine = own >= 72 ? 2 : own > 0 ? 1 : 0;
  return Math.max(camp, mine) as 0 | 1 | 2;
}
