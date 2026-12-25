// What the team did this week, a line each, for Home (roadmap items 4 and 25). The week runs on a
// Monday (sim/advance.ts weekly); this reads back what it did: the sessions each person ran and
// what came of them, the fatigue, the weight and the scout's work. Every number is the week's own.

import { lowerStart } from "../core/util";
import type { Bout, Fighter, SessionId, TeamRole, World } from "../model/types";
import { ATTR_GROUPS, ATTR_INFO, type AttrKey } from "../model/attributes";
import { fmtDate } from "../core/time";
import { boutLimit, cutWord } from "./shortnotice";
import { reportNow, reportStage, scoutOf } from "./scout";
import { headCoachOf, STAFF_ROLES } from "./staff";
import { staffName } from "./people";
import { SESSIONS } from "./training";

export interface TeamLine {
  role: TeamRole | "gym";
  name: string;
  /** Their job, short: "Head coach". */
  job: string;
  line: string;
  /** One of the fighter's own people. */
  own: boolean;
  tone?: "good" | "warn" | "bad";
}

const COUNT = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, one: string, many = `${one}s`) => `${COUNT[n] ?? n} ${n === 1 ? one : many}`;
const join = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

const JOB: Record<TeamRole, string> = { head: "Head coach", striking: "Striking coach", wrestling: "Wrestling coach", grappling: "Grappling coach", sc: "S&C coach", nutrition: "Nutritionist", scout: "Scout", pr: "Publicist" };
const ROOM: Record<"striking" | "wrestling" | "grappling", string> = { striking: "striking", wrestling: "wrestling", grappling: "jiu-jitsu" };
const MOVES: Record<"striking" | "wrestling" | "grappling" | "sc", readonly AttrKey[]> = { striking: ATTR_GROUPS.striking, wrestling: ATTR_GROUPS.wrestling, grappling: ATTR_GROUPS.grappling, sc: ATTR_GROUPS.physical };

/** The two attributes of a side the week moved most, "boxing +0.04, kicks +0.02". */
function best(growth: Partial<Record<AttrKey, number>>, keys: readonly AttrKey[], n = 2): string {
  return keys
    .map((k) => [k, growth[k] ?? 0] as const)
    .filter(([, v]) => v >= 0.005)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, v]) => `${lowerStart(ATTR_INFO[k].name)} +${v.toFixed(2)}`)
    .join(", ");
}

/** A fighter's booked fight with a camp under way. */
function campBout(w: World, f: Fighter): Bout | null {
  const b = f.booked ? w.bouts[f.booked] : undefined;
  const camp = w.career.fc[f.id]?.camp;
  return b && camp && camp.bout === b.id && b.status === "booked" && !b.pending ? b : null;
}

/** What everyone did in the week that ran last, the head coach first; empty before the first week. */
export function teamWeek(w: World, f: Fighter): TeamLine[] {
  const fc = w.career.fc[f.id];
  const wk = fc?.week;
  if (!fc || !wk?.ran) return [];
  const ran = wk.ran;
  const count = (id: SessionId) => ran.filter((s) => s === id).length;
  const out: TeamLine[] = [];
  const own = (role: TeamRole) => (fc.team?.[role] ? fc.staff?.[role] ?? null : null);

  // The head coach: the week as built, or the hand-written one he ran.
  const hc = headCoachOf(w, f);
  const spar = count("sparring");
  const film = count("film");
  const drill = count("drilling");
  const led = [spar && `${plural(spar, "sparring session")}`, drill && `${plural(drill, "drilling session")}`, film && `${plural(film, "film session")}`].filter(Boolean) as string[];
  out.push({
    role: "head",
    name: /^Your head coach$/.test(hc.name) ? "The head coach" : hc.name,
    job: "Head coach",
    own: !!hc.own,
    line: wk.why ? wk.why : `Ran the week you wrote${led.length ? `: ${join(led)}` : ""}.`,
  });

  // The striking, wrestling, grappling and strength rooms: your own coach a line each, the gym's in one.
  const gym: string[] = [];
  let gymRan = 0;
  let gymGain: string[] = [];
  for (const area of ["striking", "wrestling", "grappling", "sc"] as const) {
    const n = ran.filter((s) => SESSIONS[s].area === area && s !== "recovery").length;
    const p = own(area);
    const g = best(wk.growth, MOVES[area]);
    const rec = count("recovery");
    if (p) {
      const work = area === "sc" ? [n && plural(n, "session"), rec && `${plural(rec, "recovery", "recoveries")}`].filter(Boolean).join(" and ") : n ? `${plural(n, "session")} of ${ROOM[area]}` : "";
      out.push({
        role: area,
        name: staffName(p),
        job: JOB[area],
        own: true,
        line: work ? `${cap(work)}${g ? `: ${g}` : ""}.` : `No ${area === "sc" ? "strength" : ROOM[area]} this week.`,
      });
    } else if (n) {
      gymRan += n;
      gym.push(`${COUNT[n] ?? n} ${area === "sc" ? "strength and cardio" : ROOM[area]}`);
      const top = best(wk.growth, MOVES[area], 1);
      if (top) gymGain.push(top);
    }
  }
  if (gym.length) {
    gymGain = gymGain.slice(0, 3);
    out.push({ role: "gym", name: w.gyms[f.gym]?.name ?? "The gym", job: "The gym's coaches", own: false, line: `${cap(join(gym))} ${gymRan > 1 ? "sessions" : "session"}${gymGain.length ? `: ${gymGain.join(", ")}` : ""}.` });
  }

  const b = campBout(w, f);
  const nut = own("nutrition");
  if (nut) {
    // The pounds themselves are in the fighter's condition; this is what they come to on the scale.
    const cut = b ? Math.max(0, ((f.walk - boutLimit(b)) / f.walk) * 100) : 0;
    const off = fc.walkTarget !== undefined ? Math.round((fc.walkTarget - f.walk) * 10) / 10 : 0;
    const line = b
      ? cut > 0
        ? `${cut.toFixed(1)}% of the body to cut by the scale: ${cut > 9 ? "a" : "an"} ${cutWord(cut).text} cut.`
        : "On the weight already: nothing to cut."
      : Math.abs(off) >= 0.5
        ? `${Math.abs(off)} lb to ${off > 0 ? "put on" : "take off"} to the walking weight you set.`
        : "The walking weight holds between camps.";
    out.push({ role: "nutrition", name: staffName(nut), job: JOB.nutrition, own: true, line, tone: cut > 12 ? "warn" : undefined });
  }

  const s = scoutOf(w, f);
  const sc = own("scout");
  if (b && !s.you) {
    const camp = fc.camp!;
    const opp = w.fighters[b.a === f.id ? b.b : b.a];
    const rep = reportNow(w, f, b);
    const n = (x: string) => rep?.lines.filter((l) => l.sure === x).length ?? 0;
    const read = [n("sure") && `${n("sure")} sure`, n("likely") && `${n("likely")} likely`, n("hunch") && `${n("hunch")} ${n("hunch") === 1 ? "hunch" : "hunches"}`].filter(Boolean).join(", ");
    const stage = reportStage(w, camp, b);
    const len = b.day - camp.start;
    const next = stage === 0 && len >= 21 ? b.day - Math.floor(len / 2) : stage < 2 ? b.day - 7 : null;
    if (camp.told !== undefined || stage > 0)
      out.push({
        role: "scout",
        name: sc ? staffName(sc) : "The gym's analyst",
        job: sc ? JOB.scout : "Scouting",
        own: !!sc,
        line: `${["First read", "Updated report", "Final report"][stage]} on ${opp?.surname ?? "the opponent"}${read ? `: ${read}` : ""}.${next !== null ? ` More on ${fmtDate(next, { year: false })}.` : ""}`,
      });
  } else if (sc) {
    out.push({ role: "scout", name: staffName(sc), job: JOB.scout, own: true, line: "Waiting for the next opponent: paid by the camp." });
  }
  return out;
}

/** The role's full name, for a title. */
export const roleName = (r: TeamRole | "gym") => (r === "gym" ? "The gym's coaches" : STAFF_ROLES.find((x) => x.id === r)?.name ?? "");
