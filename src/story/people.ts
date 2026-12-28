// The people in a career's life: who they are, how they stand with you and what they remember.
// Someone the game keeps a number for already (the head coach's trust, the matchmaker's terms, the
// heat with a rival) is read from there; the rest have a mood of their own.
//
// Real people don't get words put in their mouths here: a real gym's head coach is "Your head
// coach", a real partner "Your main sparring partner". A family is only given to a fighter the
// player made.

import type { Fighter, StaffMember, TeamRole, World } from "../model/types";
import { Rng, hashString } from "../core/rng";
import { clamp } from "../core/util";
import { PROMOTIONS, TIER_RANK, type PromoId, The } from "../data/promotions";
import { countryOf } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import { makeName } from "../data/names";
import { firstName, fullName, gymMembers } from "../world/core";
import { staffName } from "../career/people";
import { STAFF_ROLES } from "../career/staff";
import { trustOf, trustWord } from "../career/trust";
import { rapport, rapportLabel, ties } from "../career/promoter";
import { heatWord, rivalsOf } from "../career/rivals";
import { REPORTERS, outletOf } from "../career/media";
import type { Person, PersonState, Who } from "./types";
import { MOOD_START, arcOf, peekState, peekTalks, stateOf, talksOf } from "./state";

/** A colour for each kind of person, the scheme's own (ui/css/base.css, --p-*). */
const COLOR = Object.fromEntries((["coach", "staff", "manager", "matchmaker", "partner", "family", "reporter", "rival", "kid", "client", "agent"] as Who[]).map((x) => [x, `var(--p-${x})`])) as Record<Who, string>;

const roleName = (id: TeamRole): string => STAFF_ROLES.find((r) => r.id === id)?.name ?? "On your team";

function moodWord(who: Who, m: number): string {
  if (who === "matchmaker") return `${rapportLabel(m)} terms`;
  if (who === "family") return m >= 70 ? "Close" : m >= 50 ? "Fine" : m >= 30 ? "Distant" : "Hurt";
  if (who === "reporter" || who === "agent") return m >= 70 ? "Friendly" : m >= 45 ? "Fair" : m >= 28 ? "Wary" : "Cold";
  // A rival's mood is the heat between you the other way round.
  if (who === "rival") return heatWord(100 - m);
  return trustWord(m);
}

/** Two letters for a person; a promotion keeps its own ("UFC matchmaker", "ONE"), and lends them to its matchmaker ("Cage Warriors matchmaker": CW). */
export function initialsOf(whole: string): string {
  const name = whole.replace(/(\S) matchmaker$/, "$1");
  const own = /^([A-Z0-9]{3,4})(?![\w])/.exec(name)?.[1];
  if (own) return own;
  const parts = name.replace(/[^\p{L}\s'-]/gu, "").split(/[\s-]+/).filter(Boolean);
  const two = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2);
  return two.toUpperCase();
}

/** The gym's own partner for a fighter: someone near the weight, one of the game's own people if there is one. */
function partnerOf(w: World, f: Fighter, make: boolean): Fighter | null {
  const key = `${f.id}/partner`;
  const had = peekTalks(w)?.cast[key];
  const fits = (x: Fighter | undefined) => !!x && x.status === "active" && x.gym === f.gym && x.sex === f.sex && x.id !== f.id;
  if (had && fits(w.fighters[had])) return w.fighters[had];
  const limit = DIVISIONS[f.div].limit;
  const near = gymMembers(w, f.gym)
    .filter((x) => fits(x) && !x.ctrl && Math.abs(DIVISIONS[x.div].limit - limit) <= 35)
    .sort((a, b) => Number(!!a.real) - Number(!!b.real) || Math.abs(DIVISIONS[a.div].limit - limit) - Math.abs(DIVISIONS[b.div].limit - limit) || Math.abs(a.elo - f.elo) - Math.abs(b.elo - f.elo) || (a.id < b.id ? -1 : 1));
  const x = near[0] ?? null;
  if (x && make) talksOf(w).cast[key] = x.id;
  return x;
}

/** The older sister or brother of a fighter the player made: named once, the same ever after. */
export function siblingOf(w: World, f: Fighter): { name: string; sex: "M" | "F"; role: string } {
  const st = peekState(w, f, "family");
  if (st?.name) return { name: st.name, sex: st.sex ?? "F", role: st.role ?? "Your older sister" };
  const rng = new Rng(`${w.seed}:${f.id}:family`);
  const sex = rng.chance(0.6) ? "F" : "M";
  let name = makeName(rng, countryOf(f.country).culture, sex).first;
  if (name === f.first) name = makeName(rng, countryOf(f.country).culture, sex).first;
  return { name, sex, role: sex === "F" ? "Your older sister" : "Your older brother" };
}

function person(w: World, f: Fighter, who: Who, key: string, x: { name: string; call?: string; role: string; sex?: "M" | "F" | null; mood?: number; note?: string; fighter?: Fighter; start?: number }): Person {
  const st: PersonState | undefined = peekState(w, f, key);
  const mood = Math.round(clamp(x.mood ?? st?.mood ?? x.start ?? MOOD_START[who], 0, 100));
  const last = st?.mem[0];
  return {
    key,
    who,
    name: x.name,
    call: x.call ?? x.name.split(" ")[0],
    role: x.role,
    sex: x.sex ?? null,
    mood,
    word: moodWord(who, mood),
    note: x.note ?? last?.text ?? "",
    fighter: x.fighter,
    initials: initialsOf(x.name.replace(/^Your (?:main )?/, "").replace(/^The /, "")),
    color: COLOR[who],
    mem: st?.mem ?? [],
    last: st?.last,
  };
}

/** What moved a trust last, as the page says it. */
function lastWhy(p: StaffMember): string {
  const l = p.trustLog?.[p.trustLog.length - 1];
  return l ? `${l.why} (${l.d > 0 ? "+" : ""}${l.d})` : "";
}

function matchmaker(w: World, f: Fighter, promo: PromoId, key = "matchmaker"): Person {
  const agency = w.career.mode === "manager";
  const m = agency ? ties(w, promo) : rapport(w, f.id, promo);
  const log = w.career.fc[f.id]?.rapportLog?.find((e) => e.promo === promo);
  return person(w, f, "matchmaker", key, {
    name: `${The(promo)} matchmaker`,
    call: "The matchmaker",
    role: "Books the fights",
    mood: m,
    note: log ? `${log.why} (${log.d > 0 ? "+" : ""}${Math.round(log.d)})` : undefined,
  });
}

/** Everyone a fighter's career can talk to now, the closest first. */
export function peopleOf(w: World, f: Fighter, make = false): Person[] {
  const fc = w.career.fc[f.id];
  if (!fc) return [];
  const out: Person[] = [];
  const agency = w.career.mode === "manager";
  if (agency) {
    if (f.status === "active") out.push(person(w, f, "client", `client:${f.id}`, { name: fullName(f), call: firstName(f), role: "Your client", sex: f.sex, fighter: f }));
    if (f.promo && PROMOTIONS[f.promo].tier !== "amateur") out.push(matchmaker(w, f, f.promo, `matchmaker:${f.promo}`));
    // The other agent, once there has been a lunch (story/arcs/agency.ts).
    const lunch = arcOf(w, f, "lunch");
    if (lunch && lunch.step >= 1 && lunch.d.agent) out.push(person(w, f, "agent", "agent", { name: `${lunch.d.agent} ${lunch.d.agentLast}`, role: String(lunch.d.house ?? "Another agency"), sex: lunch.d.agentSex === "F" ? "F" : "M" }));
    return out;
  }
  if (f.status !== "active") return out;
  const g = w.gyms[f.gym];
  // Coach mode: you are the head coach.
  if (!w.career.coach) {
    const own = fc.staff?.head;
    if (own && fc.team?.head) out.push(person(w, f, "coach", "coach", { name: staffName(own), call: "Your coach", role: "Your own head coach", sex: own.sex ?? "M", mood: trustOf(own), note: lastWhy(own) || undefined }));
    else out.push(person(w, f, "coach", "coach", { name: g && !g.real && g.headCoach ? g.headCoach : "Your head coach", call: "Your coach", role: g ? `Head coach, ${g.name}` : "Head coach" }));
    if (fc.manager) out.push(person(w, f, "manager", "manager", { name: fc.manager.person ?? fc.manager.name, role: fc.manager.person ? `Your manager, ${fc.manager.name}` : "Your manager" }));
  }
  if (f.promo && PROMOTIONS[f.promo].tier !== "amateur") out.push(matchmaker(w, f, f.promo));
  const mate = partnerOf(w, f, make);
  if (mate && !mate.real) out.push(person(w, f, "partner", "partner", { name: fullName(mate), call: firstName(mate), role: "Your main sparring partner", sex: mate.sex, fighter: mate }));
  else out.push(person(w, f, "partner", "partner", { name: "Your main sparring partner", call: "Your partner", role: g ? g.name : "At the gym", sex: f.sex }));
  if (!f.real && !w.career.coach) {
    const s = siblingOf(w, f);
    out.push(person(w, f, "family", "family", { name: s.name, role: s.role, sex: s.sex }));
  }
  const kid = arcOf(w, f, "kid");
  if (kid && kid.step >= 1 && kid.d.name && kid.end !== "gone") out.push(person(w, f, "kid", "kid", { name: String(kid.d.name), role: "The kid at the back", sex: kid.d.sex === "F" ? "F" : "M" }));
  if (f.promo && levelOf(f) > 0 && (f.pop >= 8 || levelOf(f) >= 2)) {
    const who = reporterOf(w, f);
    out.push(person(w, f, "reporter", "reporter", { name: who, role: outletOf(who) }));
  }
  const rival = rivalsOf(w, f).find((x) => x.f.status === "active" && x.r.heat >= 25);
  if (rival) out.push(person(w, f, "rival", `rival:${rival.f.id}`, { name: fullName(rival.f), call: rival.f.surname, role: `Heat ${Math.round(rival.r.heat)} of 100`, sex: rival.f.sex, mood: 100 - rival.r.heat, fighter: rival.f, note: rival.r.notes[0]?.text }));
  for (const r of Object.keys(fc.team ?? {}) as TeamRole[]) {
    const p = fc.staff?.[r];
    if (r === "head" || !p || !fc.team?.[r]) continue;
    out.push(person(w, f, "staff", `staff:${r}`, { name: staffName(p), role: `Your ${roleName(r).toLowerCase()}`, sex: p.sex ?? "M", mood: trustOf(p), note: lastWhy(p) || undefined }));
  }
  return out;
}

/** 0 an amateur or no promotion, 1 a local show … 5 the UFC. */
export const levelOf = (f: Fighter): number => (f.promo ? TIER_RANK[PROMOTIONS[f.promo].tier] : 0);

/** The reporter who follows this career: the same one all along. */
export function reporterOf(w: World, f: Fighter): string {
  const had = peekTalks(w)?.cast[`${f.id}/reporter`];
  return had ?? REPORTERS[hashString(`${w.seed}:${f.id}:reporter`) % REPORTERS.length];
}

export function personOf(w: World, f: Fighter, key: string): Person | null {
  const have = peopleOf(w, f, true).find((p) => p.key === key);
  if (have) return have;
  // Someone who has gone from the list since (a rival who cooled off, a partner who left): what was said stays.
  const st = peekState(w, f, key);
  if (!st) return null;
  const who = key.split(":")[0] as Who;
  const other = w.fighters[key.split(":")[1] ?? ""];
  const called = who === "reporter" ? reporterOf(w, f) : who === "family" ? siblingOf(w, f).name : { coach: "Your head coach", partner: "Your main sparring partner", manager: "Your manager", matchmaker: "The matchmaker" }[who as string];
  return person(w, f, who, key, { name: other ? fullName(other) : st.name ?? called ?? "Someone you knew", role: "", fighter: other });
}

/** The state to write to, for someone who may not have one yet: a name given to the sister stays hers. */
export function keep(w: World, f: Fighter, p: Person): PersonState {
  const st = stateOf(w, f, p.key);
  if (p.who === "family" && !st.name) Object.assign(st, siblingOf(w, f));
  return st;
}

/** The mood a person's own number stands at, for those without one in the game's books. */
export function moodOf(p: Person, st: PersonState): number {
  return st.mood ?? p.mood;
}

/** How many people want a word with you now. */
export function wantsWord(w: World): number {
  return peekTalks(w)?.open.filter((s) => s.until !== undefined && !s.done && w.fighters[s.fighter]?.status === "active").length ?? 0;
}
