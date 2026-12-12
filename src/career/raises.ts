// Raises after big wins (roadmap item 40, with 38): a title won, or a ranked man beaten in the big
// leagues, and the people who built it ask for more, a fifth more pay (a head coach, a point more of
// the purse). One question in the inbox for all of them: yes, and they trust you more; no, and the
// trust goes, and anyone with little of it left, or little loyalty and a temper, walks.

import type { Bout, Fighter, Message, StaffMember, TeamRole, World } from "../model/types";
import { money } from "../core/util";
import { notify } from "./inbox";
import { staffName } from "./people";
import { fireStaff, STAFF_ROLES, wageOf } from "./staff";
import { teamOf, trustOf, trustShift } from "./trust";
import { fullName } from "../world/core";
import { levers } from "./difficulty";

/** What a raise would be, in a line: a fifth more a week, a camp, or a point more of the purse. */
export function raiseOf(p: StaffMember): { now: string; next: string; apply: () => void } {
  if (p.role === "head") {
    const c = p.cut ?? 10;
    const n = Math.min(14, c + 1);
    return { now: `${c}%`, next: `${n}%`, apply: () => void (p.cut = n) };
  }
  if (p.role === "scout") {
    const c = p.fee ?? 0;
    const n = Math.round((c * 1.2) / 50) * 50;
    return { now: `${money(c)} a camp`, next: `${money(n)} a camp`, apply: () => void (p.fee = n) };
  }
  const c = wageOf(p.q, p);
  const n = Math.round((c * 1.2) / 10) * 10;
  return { now: `${money(c)} a week`, next: `${money(n)} a week`, apply: () => void (p.wage = n) };
}

/** After a big win: the team asks, once a year each at most. */
export function askRaises(w: World, f: Fighter, b: Bout, what: string): void {
  if (w.career.mode !== "fighter") return;
  const asking = teamOf(w, f).filter((p) => (p.weeks ?? 0) >= 8 && trustOf(p) >= 30 && w.day - (p.raised ?? -1e9) >= 365);
  if (!asking.length) return;
  for (const p of asking) p.raised = w.day;
  const name = (p: StaffMember) => `${staffName(p)}, ${STAFF_ROLES.find((r) => r.id === p.role)!.name.toLowerCase()}`;
  notify(w, {
    kind: "money",
    fighter: f.id,
    ref: `raise:${b.id}`,
    from: asking.length === 1 ? staffName(asking[0]) : "The team",
    subject: asking.length === 1 ? `${staffName(asking[0])} asks for a raise` : `The team asks for raises after ${what}`,
    body: `${what.charAt(0).toUpperCase() + what.slice(1)}, and the people who built it want their share: ${asking.length === 1 ? "a fifth more" : "a fifth more each"}${asking.some((p) => p.role === "head") ? " (a head coach, a point more of each purse)" : ""}. Say yes and they trust you more; say no and the trust goes, and anyone short of it, or of loyalty, may walk.`,
    needs: true,
    data: { ids: asking.map((p) => p.id).join(",") },
    facts: asking.map((p) => {
      const r = raiseOf(p);
      return { k: name(p), v: `${r.now} → ${r.next}` };
    }),
    actions: [
      { id: "raise:yes", label: asking.length === 1 ? "Give the raise" : "Give them all the raise", primary: true, hint: `About ${money(weeklyCost(w, asking))} a week more${asking.some((p) => p.role === "head") ? ", and a point of each purse" : ""}` },
      { id: "raise:no", label: "Say no", danger: true, hint: "Trust drops; the least loyal may leave" },
    ],
  });
}

function weeklyCost(w: World, ps: StaffMember[]): number {
  return Math.round(ps.filter((p) => p.role !== "head" && p.role !== "scout").reduce((a, p) => a + wageOf(p.q, p) * 0.2, 0) * levers(w).cost);
}

export function answerRaises(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const fc = f ? w.career.fc[f.id] : undefined;
  if (!f || !fc) return "";
  const ids = String(m.data?.ids ?? "").split(",");
  const people = (Object.keys(fc.staff ?? {}) as TeamRole[]).map((r) => fc.staff![r]).filter((p): p is StaffMember => !!p && ids.includes(p.id) && !!fc.team?.[p.role]);
  if (!people.length) return "Nobody left to answer.";
  if (action === "raise:yes") {
    for (const p of people) {
      raiseOf(p).apply();
      trustShift(w, p, 8, "Got the raise");
    }
    return `${people.length === 1 ? staffName(people[0]) : "The team"} got the raise.`;
  }
  const gone: string[] = [];
  for (const p of people) {
    trustShift(w, p, -15, "Raise refused");
    if (trustOf(p) < 30 || (p.loyalty <= 7 && p.temper === "fiery")) {
      gone.push(staffName(p));
      fireStaff(w, f, p.role, false);
    }
  }
  if (gone.length)
    notify(w, {
      kind: "training",
      fighter: f.id,
      from: "The team",
      subject: `${gone.join(" and ")} ${gone.length === 1 ? "has" : "have"} left`,
      body: `No raise after ${fullName(f)}'s big win, and ${gone.length === 1 ? "that was that" : "they won't stay for less"}. Hire again on the Team page.`,
    });
  return gone.length ? `No raises. ${gone.join(" and ")} left.` : "No raises. The team took it badly.";
}
