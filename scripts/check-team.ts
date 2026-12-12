// The team's rules (src/career/staff.ts, people.ts, coachweek.ts; roadmap item 46 with 47).
//   - the market: one person a price band in every role, month after month, and a better one costs more;
//   - the coach's week is as good as the set week it replaces, with a job or without;
//   - every number on a coach's card does something, and a head coach of your own runs the room;
//   - the people hired, their terms and the market are the same people after a save and a reload;
//   - a real gym keeps the real head coach on record through a year of stories, and one with nobody
//     on record is never given a made-up one.
//   npm run check:team

import rosterJson from "../public/data/roster.json";
import fixesJson from "../src/data/gym-fixes.json";
import { createWorld } from "../src/world/create";
import type { RosterFile } from "../src/world/real";
import type { Fighter, StaffMember, TeamRole, TrainingPlan, World } from "../src/model/types";
import { Rng } from "../src/core/rng";
import { advanceDay, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { autoAnswer } from "../src/career/actions";
import { coachWeek, FOCUS_IDS } from "../src/career/coachweek";
import { coachQuality, templatePlan, trainingWeek } from "../src/career/training";
import { JOBS, lostSlots, setJob } from "../src/career/grind";
import { coachFor, hirePerson, STAFF_ROLES } from "../src/career/staff";
import { makePerson, marketOf, refreshMarket } from "../src/career/people";
import { packNow, unpack } from "../src/state/codec";

const roster = rosterJson as unknown as RosterFile;
const fails: string[] = [];
const ok = (what: string, yes: boolean, more = "") => {
  if (!yes) fails.push(`${what}${more ? ` (${more})` : ""}`);
  return yes;
};
const created = (country: string, div: string, sex: "M" | "F", age: number, start: string, art = "wrestling") =>
  ({ first: "Team", surname: "Check", sex, country, div, age, height: 70, reach: 72, stance: "orthodox", art, talent: "prospect", start });
const make = (seed: number, c = created("US", "LW", "M", 22, "regional")): World =>
  createWorld(roster, { name: "Team", seed, mode: "fighter", difficulty: "normal", created: c } as never);
const mine = (w: World) => w.fighters[w.career.fighters[0]];
const t0 = Date.now();

// ---- The market: one a price band ----
{
  const TOPS = [66, 76, 86];
  const band = (q: number) => TOPS.filter((top) => q >= top).length;
  let months = 0;
  let dear = 0;
  let pairs = 0;
  for (const seed of [21, 22, 23]) {
    const w = make(seed);
    const rng = new Rng(`market-${seed}`);
    for (let m = 0; m < 24; m++) {
      refreshMarket(w, rng);
      w.day += 30;
      months++;
      for (const role of STAFF_ROLES.map((r) => r.id)) {
        const of = marketOf(w).filter((p) => p.role === role);
        const bands = of.map((p) => band(p.q));
        ok(`the market: one ${role} a price band`, new Set(bands).size === bands.length, of.map((p) => p.q).join(", "));
        ok(`the market: a choice of ${role}s`, of.length >= (role === "head" ? 2 : 3), `${of.length}`);
        // Two bands apart, the better one always asks more.
        const price = (p: StaffMember) => (p.role === "head" ? p.cut ?? 0 : p.fee ?? p.wage);
        for (const a of of) for (const b of of) if (band(a.q) >= band(b.q) + 2) {
          pairs++;
          if (price(a) > price(b)) dear++;
        }
      }
    }
  }
  ok("the market: the better name asks more", dear / pairs > 0.98, `${dear} of ${pairs}`);
  console.log(`  market: ${months} months, one a band; two bands up costs more in ${Math.round((dear / pairs) * 100)}% of ${pairs} pairs`);
}

// ---- The coach's week against the set week ----
const sum = (g: Partial<Record<string, number>>) => Object.values(g).reduce((a: number, v) => a + (v ?? 0), 0);
{
  let coach = 0;
  let set = 0;
  let worst = { r: 9, what: "" };
  let n = 0;
  const who = [created("US", "LW", "M", 21, "debut", "wrestling"), created("BR", "FLY", "F", 24, "regional", "bjj"), created("GB", "WW", "M", 28, "regional", "boxing"), created("NG", "HW", "M", 19, "amateur", "kickboxing")];
  for (const [i, c] of who.entries()) {
    const w = make(31 + i, c);
    const f = mine(w);
    for (const q of [50, 66, 82]) for (const job of ["none", "full"] as const) for (const focus of FOCUS_IDS) {
      w.gyms[f.gym].coaches.head = q;
      setJob(w.career.fc[f.id], job);
      f.fatigue = 30;
      const plan: TrainingPlan = { ...templatePlan(focus), focus };
      const cw = coachWeek(w, f, plan);
      const lost = new Set(lostSlots(w, f));
      const run = (week: TrainingPlan["week"]) => {
        const g = trainingWeek(w, f, { ...plan, week: week.map((s, k) => (lost.has(k) ? "rest" : s)) }, new Rng("week"), false);
        return sum(g.growth);
      };
      const a = run(cw.week);
      const b = run(plan.week);
      coach += a;
      set += b;
      n++;
      if (a / b < worst.r) worst = { r: a / b, what: `${focus}, coach of ${q}, ${JOBS[job].name.toLowerCase()}` };
    }
  }
  ok("the coach's week grows the fighter as much as the set week", coach / set >= 0.99, `${((coach / set) * 100).toFixed(1)}%`);
  ok("and no single one is much behind", worst.r >= 0.9, `${(worst.r * 100).toFixed(0)}%: ${worst.what}`);
  console.log(`  the coach's week: ${((coach / set) * 100).toFixed(1)}% of the set week's growth over ${n} weeks; the lowest ${(worst.r * 100).toFixed(0)}% (${worst.what})`);
}

// ---- Every number does something, and a head coach of your own ----
const give = (w: World, f: Fighter, role: TeamRole, nums: [number, number, number], q: number): StaffMember => {
  const p = makePerson(w, new Rng(`t-${role}`), role, q, "US");
  p.n = nums;
  p.q = q;
  const fc = w.career.fc[f.id];
  fc.team = { ...(fc.team ?? {}), [role]: q };
  fc.staff = { ...(fc.staff ?? {}), [role]: p };
  return p;
};
{
  const w = make(41);
  const f = mine(w);
  const week = (plan = templatePlan("striking")) => trainingWeek(w, f, plan, new Rng("week"), false);
  give(w, f, "striking", [14, 14, 1], 70);
  const low = sum(week().growth);
  give(w, f, "striking", [14, 14, 20], 70);
  ok("a coach's Motivation grows the fighter more", sum(week().growth) > low);
  f.fatigue = 40;
  give(w, f, "sc", [12, 1, 10], 70);
  const tired = week().fatigue;
  give(w, f, "sc", [12, 20, 10], 70);
  ok("the S&C coach's Recovery leaves less fatigue", week().fatigue < tired);
  const g = w.gyms[f.gym];
  g.coaches.head = 70;
  const own = make(42);
  const h = mine(own);
  own.gyms[h.gym].coaches.head = 70;
  const gyms = sum(trainingWeek(own, h, templatePlan("balanced"), new Rng("week"), false).growth);
  give(own, h, "head", [10, 10, 10], 70);
  ok("a private head coach as good as the gym's grows the fighter the same", Math.abs(sum(trainingWeek(own, h, templatePlan("balanced"), new Rng("week"), false).growth) - gyms) < 1e-9);
  give(own, h, "head", [18, 18, 18], 92);
  ok("a better one runs the week in place of the gym's", coachFor(own, h, "head", coachQuality) === 92);
}

// ---- The same people after a save and a reload ----
{
  const w = make(51);
  const f = mine(w);
  w.career.money = 900000;
  f.pop = 60;
  const hired: string[] = [];
  for (const { id: role } of STAFF_ROLES) {
    const p = marketOf(w).find((x) => x.role === role && x.level <= 1);
    if (!p) continue;
    hirePerson(w, f, p);
    if (w.career.fc[f.id].staff?.[role]?.id === p.id) hired.push(role);
  }
  ok("people can be hired in every role", hired.length >= STAFF_ROLES.length - 1, hired.join(", "));
  for (let d = 0; d < 21; d++) {
    autoAnswer(w);
    for (let ev, k = 0; (ev = fightNight(w)) && k < 6; k++) for (const b of openFightNight(w, ev)) resolvePlayerBout(w, b, quickSim(w, b));
    advanceDay(w);
  }
  const back = unpack(JSON.parse(packNow(w)));
  const a = w.career.fc[f.id];
  const b = back.career.fc[f.id];
  ok("the team is the same after a reload", JSON.stringify(a.staff) === JSON.stringify(b.staff) && JSON.stringify(a.team) === JSON.stringify(b.team));
  ok("the market is the same after a reload", JSON.stringify(w.career.staffMarket) === JSON.stringify(back.career.staffMarket));
  console.log(`  a reload: ${hired.length} people hired, ${Object.keys(b.staff ?? {}).length} on the team three weeks later, the same after a reload`);
}

// ---- Real gyms keep their real coaches ----
{
  const fixes = (fixesJson as { fix: { hc?: string; name?: string }[] | Record<string, { hc?: string }> }).fix;
  const named = new Set<string>([...roster.gyms.map((g) => (g as { hc?: string }).hc ?? ""), ...(Array.isArray(fixes) ? fixes : Object.values(fixes)).map((x) => x.hc ?? "")].filter(Boolean));
  let seen = 0;
  let unnamed = 0;
  for (const [seed, take] of [[61, "ufc-belal-muhammad"], [62, "ufc-brandon-royval"]] as const) {
    const w = createWorld(roster, { name: "Gyms", seed, mode: "fighter", difficulty: "normal", takeover: take } as never);
    const real = () => Object.values(w.gyms).filter((g) => g.real && !g.owner);
    const at = new Map(real().map((g) => [g.id, g.headCoach]));
    for (let d = 0; d < 365; d++) {
      autoAnswer(w);
      for (let ev, k = 0; (ev = fightNight(w)) && k < 6; k++) for (const b of openFightNight(w, ev)) resolvePlayerBout(w, b, quickSim(w, b));
      advanceDay(w);
    }
    for (const g of real()) {
      if (g.headCoach) seen++;
      else unnamed++;
      ok(`${g.name} keeps its head coach`, g.headCoach === (at.get(g.id) ?? ""), `${at.get(g.id) || "nobody on record"} to ${g.headCoach || "nobody"}`);
      ok(`${g.name}'s head coach is on record`, !g.headCoach || named.has(g.headCoach), g.headCoach);
    }
  }
  console.log(`  real gyms: ${seen / 2} with a head coach on record and ${unnamed / 2} without, the same after a year in two worlds`);
}

console.log(`\n${((Date.now() - t0) / 1000).toFixed(1)} s`);
for (const f of [...new Set(fails)].slice(0, 30)) console.log(`  FAIL ${f}`);
console.log(fails.length ? `\n${new Set(fails).size} problem(s) with the team's rules` : "The team's rules hold.");
process.exit(fails.length ? 1 : 0);
