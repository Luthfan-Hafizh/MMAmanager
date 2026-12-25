// The team: which hire would help most now, on the stage, with a button that makes it; then the eight
// roles in one list, each with whoever does the job (the gym's coach, or someone of the fighter's own
// with a name, three numbers and their trust), the number, and the best the market would add. The
// market of those looking for work opens over the page (/team?find=striking); morale and the manager
// stand under the list.

import { useEffect, useMemo } from "react";
import { currentWeek } from "../../career/coachweek";
import { addsPct, affordable, bestHire, coachPick, roleNow, seenNum, seenQ, yourStyle, type BestHire } from "../../career/market";
import { purseShares } from "../../career/money";
import { hireBlock, marketOf, marketStale, plainNums, qualityWord, shownNums, STAFF_NUM_HELP, STAFF_NUMS, staffName } from "../../career/people";
import { prPct } from "../../career/pressbook";
import { scoutOf } from "../../career/scout";
import { fireStaff, hirePerson, oneOnOne, STAFF_ROLES, wageOf } from "../../career/staff";
import { coachQuality } from "../../career/training";
import { cap, heOf, moraleWord, trustOf, trustWord, unpaidStands } from "../../career/trust";
import { yearOf } from "../../core/time";
import { countWord, listText, lowerStart, money, plural, withA } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import type { Fighter, StaffMember, TeamRole, TrustNote, World } from "../../model/types";
import { changed, toast, useWorld } from "../../state/store";
import { Band, Fig } from "../art";
import { confirmBox, Empty, Flag, Modal, Panel, Table, type Col } from "../components";
import { go, Link, useRoute, useVisit } from "../router";
import { Oct } from "../scene";
import { NextUp, Stage, type StageText } from "../stage";
import { voiceOf } from "../voice";

const roleOf = (id: TeamRole) => STAFF_ROLES.find((x) => x.id === id)!;
/** "Strength and conditioning coach" is too long for a headline: the strength coach. */
const shortRole = (id: TeamRole) => (id === "sc" ? "Strength coach" : roleOf(id).name);

/** What a role's sessions are called. */
const ROLE_SESSIONS: Record<TeamRole, string> = {
  head: "sparring, drilling and film",
  striking: "striking sessions",
  wrestling: "wrestling sessions",
  grappling: "jiu-jitsu sessions",
  sc: "strength and cardio sessions",
  nutrition: "cut",
  scout: "report",
  pr: "press work",
};

/** Whether the gym has somebody for the job; the others are nobody's until they're hired. */
const byGym = (role: TeamRole): role is "head" | "striking" | "wrestling" | "grappling" | "sc" => role !== "nutrition" && role !== "scout" && role !== "pr";

/** What somebody asks: a share of each purse, a fee a camp, a wage a week. */
const priceOf = (p: StaffMember): string => (p.role === "head" ? `${p.cut ?? 10}% of each purse` : p.role === "scout" ? `${money(p.fee ?? 0)} a camp` : `${money(wageOf(p.q, p))} a week`);

/** What they're known for, inside a line. */
const specOf = (p: StaffMember): string => lowerStart(p.spec, "Muay", "Greco");

/** What a month together shows of someone: their loyalty and their ego (the temper shows at once). */
function manner(p: StaffMember): string {
  const out = [p.temper === "fiery" ? "fiery" : "calm"];
  if ((p.weeks ?? 0) >= 4) {
    if (p.loyalty >= 14) out.push("loyal");
    else if (p.loyalty <= 6) out.push("restless");
    if (p.ego >= 14) out.push("strong-willed");
    else if (p.ego <= 5) out.push("easy-going");
  }
  return out.join(", ");
}

/** Somebody's three numbers as bars; on the harder settings a stranger's are ranges. */
function Nums({ w, p }: { w: World; p: StaffMember }) {
  const shown = shownNums(w, p);
  return (
    <div className="tm-nums">
      {STAFF_NUMS[p.role].map((label, i) => {
        const v = shown[i];
        const [lo, hi] = Array.isArray(v) ? v : [v, v];
        return (
          <div key={label} className="tm-num" title={STAFF_NUM_HELP[p.role][i]}>
            <span>{label}</span>
            <i aria-hidden="true">
              {hi > lo && <s style={{ left: `${(lo / 20) * 100}%`, width: `${((hi - lo) / 20) * 100}%` }} />}
              <b style={{ width: `${(lo / 20) * 100}%` }} className={hi >= 16 ? "hi" : hi >= 11 ? "mid" : "lo"} />
            </i>
            <em>{hi > lo ? `${lo}–${hi}` : lo}</em>
          </div>
        );
      })}
    </div>
  );
}

/** The last reasons a number moved, newest first. */
function Reasons({ log, n = 3 }: { log?: TrustNote[]; n?: number }) {
  const list = (log ?? []).slice(-n).reverse();
  if (!list.length) return null;
  return (
    <ul className="tm-why">
      {list.map((x, i) => (
        <li key={i}><b className={x.d > 0 ? "good" : "bad"}>{x.d > 0 ? "+" : "−"}{Math.abs(x.d)}</b> {x.why}</li>
      ))}
    </ul>
  );
}

/** Trust between the fighter and someone on the team, with what moved it (career/trust.ts). */
function Trust({ p }: { p: StaffMember }) {
  const t = trustOf(p);
  const reads = p.role === "head" && p.reads && p.reads.right + p.reads.wrong > 0 ? p.reads : null;
  return (
    <div className="tm-nums">
      <div className="tm-num" title="Trust: built by time together, wins, raises and being listened to; lost by unpaid wages, refusals and being overruled when right. Low trust and they leave.">
        <span>Trust</span>
        <i aria-hidden="true"><b style={{ width: `${t}%` }} className={t >= 55 ? "hi" : t >= 35 ? "mid" : "lo"} /></i>
        <em>{trustWord(t)}</em>
      </div>
      {(p.unpaid ?? 0) > 0 && <p className="bad">Unpaid {plural(p.unpaid!, "week")}: {cap(heOf(p))} leaves after {unpaidStands(p)}.</p>}
      {reads && <p>Reads of the fight: {reads.right} right, {reads.wrong} wrong</p>}
      <Reasons log={p.trustLog} />
    </div>
  );
}

/** What a role's person of the fighter's own adds over the gym, in a line. */
function overGym(w: World, f: Fighter, role: TeamRole, q: number): string {
  if (role === "nutrition") return q >= 72 ? "Runs every camp's cut like a full cut team" : "Runs every camp's cut";
  if (role === "pr") return `Handles the press: about ${prPct(q)}% more popularity from each session, and the fallout of a bad day softened`;
  if (role === "scout") return `Writes every camp's report: about ${roleNow(w, f, "scout")}% of its lines right with a fair amount of tape`;
  const gq = coachQuality(w.gyms[f.gym], role);
  if (role === "head") return q >= gq ? `Runs your week, plan and corner in place of the gym's head coach (${gq})` : `Below the gym's head coach (${gq}), and running your week, plan and corner all the same`;
  return q > gq ? `Takes over from the gym's ${gq}, plus one-on-one time (+${oneOnOne(q)})` : `The gym's coach is as good (${gq}): one-on-one time still adds ${oneOnOne(q)}`;
}

/** Hiring somebody, or putting them in the place of whoever has the job. */
function hireOne(w: World, f: Fighter, p: StaffMember, then?: () => void) {
  const fc = w.career.fc[f.id];
  const now = fc.staff?.[p.role];
  const go = () => {
    toast(hirePerson(w, f, p), "good");
    changed();
    then?.();
  };
  if (!now) return go();
  const notice = p.role === "head" ? "; a head coach is paid by the fight, so there's no notice" : p.role === "scout" ? "; a scout is paid by the camp, so there's no notice" : ` with ${money(wageOf(now.q, now) * (fc.camp ? 2 : 1))} notice`;
  void confirmBox({ title: `Replace ${staffName(now)}?`, body: `${staffName(p)} takes over as ${roleOf(p.role).name.toLowerCase()}; ${staffName(now)} goes${notice}.`, ok: "Replace" }).then((yes) => {
    if (!yes) return;
    fireStaff(w, f, p.role);
    go();
  });
}

function letGo(w: World, f: Fighter, p: StaffMember, q: number) {
  const fc = w.career.fc[f.id];
  const role = p.role;
  const body =
    role === "scout"
      ? `Paid by the camp, so there's no notice. ${w.career.difficulty === "easy" || w.career.difficulty === "normal" ? "The gym's analyst writes the reports again." : "You read the tape yourself again."}`
      : role === "head"
        ? `${cap(heOf(p))}'s paid by the fight, so there's no notice. The gym's head coach (${coachQuality(w.gyms[f.gym], "head")}) takes your week, plan and corner back, and the gym's cut goes back to ${w.gyms[f.gym]?.fee ?? 10}%.`
        : `A week's pay as notice${fc.camp ? ", two in a camp" : ""}: ${money(wageOf(q, p) * (fc.camp ? 2 : 1))}.${byGym(role) ? ` The gym's coach (${coachQuality(w.gyms[f.gym], role)}) takes the sessions back.` : role === "pr" ? " You face the press on your own after that." : " You cut on your own after that."}`;
  void confirmBox({ title: `Let ${staffName(p)} go?`, body, ok: "Let go", danger: true }).then((yes) => {
    if (yes) {
      toast(fireStaff(w, f, role));
      changed();
    }
  });
}

/** A gain as people say it: "23%", and "under 1%" for next to nothing. */
const whole = (v: number) => (Math.abs(v) >= 1 ? `${Math.round(Math.abs(v))}%` : "under 1%");

/** What somebody would add, in words that stand on their own: "14% more from the striking sessions". */
function gainText(w: World, f: Fighter, p: StaffMember): string {
  if (p.role === "nutrition") return seenQ(w, p) >= 72 ? "every cut run like a full cut team's" : "every camp's cut run";
  if (p.role === "pr") return `about ${prPct(seenQ(w, p))}% more from the press`;
  const v = addsPct(w, f, p);
  if (p.role === "scout") return `${v > 0 ? `${v} points` : "nothing"} more on each line of the report`;
  return `${v > 0 ? whole(v) : "nothing"} more from the ${ROLE_SESSIONS[p.role]}${v > 0 && yourStyle(f, p) ? ", in your style" : ""}`;
}

// ---------- the market ----------

function Market({ w, f, role, onClose }: { w: World; f: Fighter; role: TeamRole; onClose: () => void }) {
  const fc = w.career.fc[f.id];
  const own = fc.team?.[role] ? fc.staff?.[role] : undefined;
  const mine = own && staffName(own);
  const [all, setAll] = useVisit(`team.all:${role}`, false);
  const pool = (w.career.staffMarket?.pool ?? []).filter((p) => p.role === role);
  const open = pool.filter((p) => !hireBlock(w, f, p));
  const list = all ? pool : open;
  const plain = plainNums(w);
  const pick = coachPick(w, f, role, pool);
  const head = role === "head";
  const labels = STAFF_NUMS[role];
  const num = (i: 0 | 1 | 2): Col<StaffMember> => ({
    key: `n${i}`,
    label: labels[i],
    title: STAFF_NUM_HELP[role][i],
    align: "r",
    wide: i === 2,
    sort: (p) => seenNum(shownNums(w, p)[i]),
    render: (p) => {
      const v = shownNums(w, p)[i];
      const m = seenNum(v);
      return <span className={`tm-n ${m >= 15.5 ? "hi" : m >= 10.5 ? "mid" : "lo"}`}>{Array.isArray(v) ? `${v[0]}–${v[1]}` : v}</span>;
    },
  });
  const adds = (p: StaffMember) => {
    if (role === "nutrition") return seenQ(w, p) >= 72 ? "A full cut team" : "Runs the cut";
    if (role === "pr") return <span className="good">+{prPct(seenQ(w, p))}% press</span>;
    const v = addsPct(w, f, p);
    return <b className={v > 0 ? "good" : v < 0 ? "bad" : "dim"} title={role === "scout" ? "Points on each line's odds of being right" : undefined}>{v > 0 ? "+" : v < 0 ? "−" : ""}{role === "scout" ? `${Math.abs(v)} pts` : v ? whole(v).replace("under ", "<") : "0%"}</b>;
  };
  const cols: Col<StaffMember>[] = [
    {
      key: "who",
      label: "Who",
      sort: (p) => p.rep,
      title: "Sorted by reputation",
      render: (p) => (
        <div className="tm-row-who">
          <b>{staffName(p)}</b>
          {pick?.id === p.id && <span className="mini-tag gold" title="The most added for what you can pay">{head ? "Best value" : "Coach's pick"}</span>}
          {p.lure && <span className="mini-tag" title="Working with another camp: a quarter dearer to lure away">With another camp</span>}
          <p><Flag code={p.country} /> {yearOf(w.day) - p.born}, {specOf(p)}{p.temper === "fiery" ? ", fiery" : ""}</p>
        </div>
      ),
    },
    num(0),
    num(1),
    num(2),
    { key: "q", label: plain ? "Level" : "Rep", align: "r", sort: (p) => (plain ? p.q : p.rep), render: (p) => (plain ? <span title={qualityWord(p.q)}>{p.q}</span> : p.rep) },
    {
      key: "adds",
      label: role === "nutrition" || role === "pr" ? "Does" : "Adds",
      title: role === "nutrition" ? "What they take on" : role === "scout" ? "How much more often the report is right than now" : `What the ${ROLE_SESSIONS[role]} gain over who does it now`,
      align: "r",
      sort: (p) => (role === "nutrition" || role === "pr" ? seenQ(w, p) : addsPct(w, f, p)),
      render: adds,
    },
    ...(role === "striking" || role === "wrestling" || role === "grappling"
      ? [{ key: "fit", label: "Fit", wide: true, sort: (p: StaffMember) => (yourStyle(f, p) ? 1 : 0), render: (p: StaffMember) => (yourStyle(f, p) ? <span className="mini-tag gold" title="A specialist in the style you fight in: teaches it 30% faster">Your style</span> : null) } as Col<StaffMember>]
      : []),
    {
      key: "cost",
      label: head ? "Share" : role === "scout" ? "A camp" : "A week",
      title: head ? "Of each purse; the gym's cut drops to 5% while they're yours" : role === "scout" ? "The fee for each camp's report" : "Wages, before the difficulty's costs",
      align: "r",
      sort: (p) => (head ? p.cut ?? 10 : role === "scout" ? p.fee ?? 0 : wageOf(p.q, p)),
      render: (p) => <b>{head ? `${p.cut ?? 10}%` : role === "scout" ? money(p.fee ?? 0) : money(wageOf(p.q, p))}</b>,
    },
    {
      key: "act",
      label: "",
      align: "r",
      render: (p) => {
        const block = hireBlock(w, f, p);
        if (block) return <span className="small dim" title={block}>Won't take you yet</span>;
        return <button type="button" className="btn sm primary" onClick={() => hireOne(w, f, p, onClose)}>Hire</button>;
      },
    },
  ];
  const why = pick
    ? `${staffName(pick)}: ${head ? `${gainText(w, f, pick)}, for ${priceOf(pick)}` : role === "nutrition" ? `the best cut the bank can carry, at ${priceOf(pick)}` : `${gainText(w, f, pick)}, for ${priceOf(pick)}`}.`
    : open.some((p) => !affordable(w, p))
      ? role === "scout" ? "Nobody here the bank can carry for four camps." : "Nobody here the bank can carry for six months."
      : !open.length
        ? ""
        : head
          ? `Nobody here would run your camp better than ${mine ?? "the gym's head coach"}.`
          : `Nobody here would do more than ${mine ?? (byGym(role) ? "the gym's coach" : role === "scout" ? (scoutOf(w, f).you ? "you do yourself" : "the gym's analyst") : "you do yourself")}.`;
  return (
    <Modal title={`Looking for ${withA(lowerStart(roleOf(role).name))}`} onClose={onClose} wide>
      <div className="tm-say">
        {why && <p>{pick ? <><b>{head ? "Best value" : "The coach's pick"}</b>: {why}</> : why}</p>}
        {head && <p>A head coach of your own builds the week, the game plan and leads the corner, in place of the gym's. They take 8–12% of each purse, and the gym's cut drops to 5%: you still train in its room. They come with you if you change gyms; in a garage gym they're the whole coaching staff.</p>}
        {!plain && <p className="dim">On this difficulty a stranger's numbers are a range: four weeks working together show what they really are.</p>}
        {pool.length > open.length && (
          <label className="row tight">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
            Show the {pool.length - open.length} who won't take you yet
          </label>
        )}
      </div>
      {list.length === 0 ? (
        <Empty title={pool.length ? "Nobody who would take you yet" : "Nobody looking right now"}>{pool.length ? "Tick the box above to see who's out there, and what they ask." : "New names come on the first of the month."}</Empty>
      ) : (
        <Table keep={`team-${role}`} cols={cols} rows={list} rowKey={(p) => p.id} highlight={(p) => p.id === pick?.id} initial={{ key: "adds" }} compact cards />
      )}
      <p className="gf-note">Click a column to sort. New names come on the first of each month.</p>
    </Modal>
  );
}

// ---------- the list of roles ----------

/** What the market has for a job: whoever would help most, or why there's nobody. */
function marketFor(w: World, f: Fighter, role: TeamRole, mine: boolean) {
  const pool = (w.career.staffMarket?.pool ?? []).filter((x) => x.role === role);
  const pick = coachPick(w, f, role, pool);
  const text = pick ? `${staffName(pick)}: ${gainText(w, f, pick)}, ${priceOf(pick)}` : pool.some((x) => !hireBlock(w, f, x)) ? (mine ? "Nobody on the market would do more" : "Nobody on the market you can pay would add to it") : "Nobody looking who would take you yet";
  return { pick, text };
}

/** `said`: what the panel's head has already said about the market. */
function Role({ w, f, role, onFind, said }: { w: World; f: Fighter; role: TeamRole; onFind: () => void; said?: string | null }) {
  const fc = w.career.fc[f.id];
  const gym = w.gyms[f.gym];
  const r = roleOf(role);
  const p = fc.staff?.[role];
  const q = fc.team?.[role];
  const mine = !!p && !!q;
  const { pick, text: market } = marketFor(w, f, role, mine);
  const analyst = role === "scout" && !mine ? scoutOf(w, f) : null;
  // The number the job is done at now: a coach's quality, how often the scout's report is right.
  const now = byGym(role) ? (mine ? (role === "head" ? q : Math.max(q, coachQuality(gym, role))) : coachQuality(gym, role)) : role === "scout" ? `${roleNow(w, f, "scout")}%` : null;
  return (
    <li className={mine ? "own" : undefined}>
      <div className="tm-now">{now ?? "–"}</div>
      <div className="tm-role">
        <h4>{r.name}</h4>
        <p>{r.what}.</p>
      </div>
      {mine ? (
        <div className="tm-who">
          <Oct initials={`${p.first[0] ?? ""}${p.last[0] ?? ""}`.toUpperCase()} color="#6b3f22" />
          <div>
            <b>{staffName(p)}</b>
            <p><Flag code={p.country} /> {yearOf(w.day) - p.born}, {manner(p)}; {specOf(p)}</p>
          </div>
        </div>
      ) : (
        <div className="tm-who none">
          <b>{byGym(role) ? (role === "head" && gym?.headCoach ? gym.headCoach : "The gym's coach") : analyst ? (analyst.you ? "Nobody: you read the tape yourself" : "The gym's analyst") : role === "pr" ? "Nobody: you face the press on your own" : "Nobody: every cut is your own work"}</b>
          {market !== said && <p>{market}</p>}
        </div>
      )}
      <div className="tm-acts">
        {mine && <Link to={`/talk/${role === "head" ? "coach" : encodeURIComponent(`staff:${role}`)}`} className="btn sm">Talk</Link>}
        <button type="button" className="btn sm" onClick={onFind}>{mine ? "Look for another" : pick ? "See who's looking" : "Look for one"}</button>
        {mine && <button type="button" className="btn sm ghost" onClick={() => letGo(w, f, p, q)}>Let go</button>}
      </div>
      {mine && (
        <div className="tm-more">
          <Nums w={w} p={p} />
          <Trust p={p} />
          <p>{qualityWord(q)}. {overGym(w, f, role, q)}. <b>{priceOf(p)}</b>, {p.weeks ? `${plural(p.weeks, "week")} with you` : "just joined"}.</p>
        </div>
      )}
    </li>
  );
}

// ---------- the stage ----------

/** Somebody of the fighter's own who is about to go: unpaid first, then the lowest trust. */
function inTrouble(w: World, f: Fighter): StaffMember | null {
  const own = Object.values(w.career.fc[f.id]?.staff ?? {}).filter((p): p is StaffMember => !!p && !!w.career.fc[f.id]?.team?.[p.role]);
  return own.filter((p) => (p.unpaid ?? 0) > 0).sort((a, b) => b.unpaid! - a.unpaid!)[0] ?? own.filter((p) => trustOf(p) < 35).sort((a, b) => trustOf(a) - trustOf(b))[0] ?? null;
}

/** Why this hire and not another. */
function whyHire(w: World, f: Fighter, x: BestHire): string {
  const own = w.career.fc[f.id]?.staff?.[x.role];
  if (x.role === "nutrition") return `The cut is ${Math.round(((f.walk - cutTo(f)) / f.walk) * 1000) / 10}% of the body, and you make it on your own. A nutritionist runs every camp's, and a hard cut costs less on the night.`;
  if (x.role === "scout") return `The report on an opponent is right ${roleNow(w, f, "scout")}% of the time now. With somebody who does nothing but watch tape: ${roleNow(w, f, "scout") + x.adds}%.`;
  if (x.role === "pr") return `People know the name now, and nobody handles the press. ${cap(gainText(w, f, x.p))}, and smaller fines when a night goes wrong.`;
  return `${cap(countWord(x.n))} of the week's ten sessions ${x.n === 1 ? "is" : "are"} ${x.role === "head" ? "sparring, drilling or film" : x.role === "sc" ? "strength and cardio" : x.role === "grappling" ? "jiu-jitsu" : x.role}, and ${own ? staffName(own) : `the gym's coach is at ${coachQuality(w.gyms[f.gym], x.role as "striking")}`}${own ? " can be bettered" : ""}: that's where the work gains most.`;
}

const cutTo = (f: Fighter) => DIVISIONS[f.div].limit;

function teamStage(w: World, f: Fighter, best: BestHire | null, find: (r: TeamRole) => void): StageText {
  const fc = w.career.fc[f.id];
  const gym = w.gyms[f.gym];
  const roles = (Object.keys(fc.team ?? {}) as TeamRole[]).filter((r) => fc.team?.[r]);
  const weekly = roles.reduce((a, r) => a + (r === "head" || r === "scout" ? 0 : wageOf(fc.team?.[r] ?? 0, fc.staff?.[r])), 0);
  const cuts = purseShares(w, f);
  const trouble = inTrouble(w, f);
  const base = {
    eyebrow: <>{gym && <span>{gym.name}</span>}<span>{roles.length ? `${cap(countWord(roles.length))} of your own` : "The gym's coaches"}</span></>,
    figs: (
      <>
        <Fig n={roles.length || "0"} k="Of your own" />
        <Fig n={money(weekly)} k="Wages a week" />
        <Fig n={`${cuts.gym + cuts.head + cuts.manager}%`} k="Off each purse" />
        <Fig n={f.morale} k={`Morale: ${moraleWord(f.morale).toLowerCase()}`} tone={f.morale < 35 ? "bad" : f.morale >= 75 ? "good" : undefined} />
      </>
    ),
  };
  if (trouble) {
    const unpaid = trouble.unpaid ?? 0;
    const last = [...(trouble.trustLog ?? [])].reverse().find((x) => x.d < 0);
    const talk = `/talk/${trouble.role === "head" ? "coach" : encodeURIComponent(`staff:${trouble.role}`)}`;
    return {
      ...base,
      first: unpaid ? "Hasn't been paid" : "Losing faith",
      title: staffName(trouble),
      who: roleOf(trouble.role).name,
      say: unpaid ? `Owed ${plural(unpaid, "week")}, and gone after ${countWord(unpaidStands(trouble))}. The wages go out again as soon as the bank can carry them.` : `Trust is down to ${trustOf(trouble)} of 100${last ? `. What cost the most of it lately: ${lowerStart(last.why)}` : ""}. Any lower and another camp's call gets answered.`,
      right: (
        <NextUp k={unpaid ? "Where the money goes" : "Before it's too late"} title={unpaid ? "Look at the bank" : "Sit down with them"} acts={unpaid ? <Link to="/finances" className="btn sm primary">Money</Link> : <Link to={talk} className="btn sm primary">Talk</Link>}>
          <p>{unpaid ? "A cheaper team, a loan or a fight: the Money page shows what comes in and what goes out." : "Listening, paying more or giving them a say all bring trust back. So does time, and winning."}</p>
        </NextUp>
      ),
    };
  }
  if (best)
    return {
      ...base,
      first: "What would help most",
      title: withA(shortRole(best.role)).replace(/^a/, "A"),
      who: best.role === "head" ? undefined : voiceOf(w, "Head coach").name,
      say: whyHire(w, f, best),
      right: (
        <NextUp
          k={`Looking for work: ${specOf(best.p)}`}
          title={staffName(best.p)}
          acts={<><button type="button" className="btn sm primary" onClick={() => hireOne(w, f, best.p)}>Hire, {priceOf(best.p)}</button><button type="button" className="btn sm" onClick={() => find(best.role)}>See the others</button></>}
        >
          <p>{cap(gainText(w, f, best.p))}.</p>
          <Nums w={w} p={best.p} />
        </NextUp>
      ),
    };
  return {
    ...base,
    first: "The team",
    title: "Set for now",
    who: voiceOf(w, "Head coach").name,
    say: "Nobody looking for work that you can pay would add enough to matter. New names come on the first of the month, and a bigger stage brings better ones.",
  };
}

export function Team({ id }: { id?: string }) {
  const w = useWorld();
  const asked = useRoute().query.get("find");
  const f = w.fighters[id ?? w.career.fighters[0]];
  const fc = f ? w.career.fc[f.id] : undefined;
  const fighter = w.career.mode === "fighter";
  // The market, made on the first visit of a career that has none yet.
  useEffect(() => {
    if (fighter && marketStale(w)) {
      marketOf(w);
      changed();
    }
  }, [fighter, w]);
  const best = useMemo(() => (fighter && f && fc ? bestHire(w, f, currentWeek(w, f, fc.plan).week) : null), [w, f, fc, fighter, fc?.plan, w.day, w.stamp, w.career.staffMarket, w.career.money]);
  if (!fighter || !f || !fc)
    return (
      <Band eyebrow="Team" title="Each client has their own" sub="A client trains with the gym's coaches; the agency's own agents and analysts work for all of them.">
        <div className="row" style={{ marginTop: 22 }}><Link to="/agency" className="btn primary">The agency</Link><Link to="/training" className="btn">Training</Link></div>
      </Band>
    );
  const base = `/team${id ? `/${id}` : ""}`;
  const find = (r: TeamRole | null) => go(r ? `${base}?find=${r}` : base, { keepScroll: true });
  const role = STAFF_ROLES.find((x) => x.id === asked)?.id ?? null;
  const m = fc.manager;
  const own = STAFF_ROLES.filter((r) => fc.team?.[r.id] && fc.staff?.[r.id]);
  const rest = STAFF_ROLES.filter((r) => !own.includes(r));
  // Nobody for any of them: the usual reason is said once, over the list, and only another one stands in its row.
  const free = rest.map((r) => marketFor(w, f, r.id, false));
  const none = rest.length > 1 && free.every((x) => !x.pick) ? [...free].sort((a, b) => free.filter((x) => x.text === b.text).length - free.filter((x) => x.text === a.text).length)[0].text : null;
  const cuts = purseShares(w, f);
  const shares = `Of each purse, ${listText([`${cuts.gym}% goes to the gym`, cuts.head ? `${cuts.head}% to your head coach` : "", cuts.manager ? `${cuts.manager}% to your manager` : ""].filter(Boolean))}.`;
  return (
    <>
      <Stage {...teamStage(w, f, best, find)} size="md" />
      <div className="wrap page-body">
        <div className="stack">
          <Panel title="Your own people" hint={`${own.length ? "Then the jobs the gym or nobody does" : none ? "Who does each job now" : "Nobody yet: who does each job now, and what the market would add"}${none ? `. ${none}` : ""}`}>
            <ul className="tm">
              {[...own, ...rest].map((r) => <Role key={r.id} w={w} f={f} role={r.id} onFind={() => find(r.id)} said={none} />)}
            </ul>
            <p className="tm-note">{shares} The gym's coaches come with the membership and the cut of the purse. A coach of your own takes over where they're better, and adds one-on-one time the gym's coach, with a room to run, can't give. A head coach of your own takes 8–12% of each purse, and the gym's cut drops to 5%.</p>
          </Panel>
          <div className="grid">
            <div className="c7">
              <Panel title="Morale" hint={`${moraleWord(f.morale)}, ${f.morale} of 100`}>
                <Reasons log={fc.moraleLog} n={6} />
                {!fc.moraleLog?.length && <p>Nothing has moved it yet.</p>}
                <p className="tm-note">A happy fighter puts a little more into every session, an unhappy one a little less. Wins, kept promises and goals met lift it; losses, refusals and trouble outside the gym take it down.</p>
              </Panel>
            </div>
            <div className="c5">
              <Panel title="Manager" hint={m ? `${m.cut}% of purses and sponsorship` : "Nobody yet"} acts={<Link to="/contracts" className="textlink">On Contracts</Link>}>
                <p>{m ? <><b>{m.person ?? m.name}</b>{m.person ? `, ${m.name}` : ""}: {m.quality} of 100 at the table.</> : "Without a manager you keep the commission, but promotions open lower and sponsors call less. Hire one on the Contracts page."}</p>
                {m && <Link to="/talk/manager" className="btn sm">Talk</Link>}
              </Panel>
            </div>
          </div>
        </div>
      </div>
      {role && <Market w={w} f={f} role={role} onClose={() => find(null)} />}
    </>
  );
}
