// The fighter's team: the gym's coaches, the people of the fighter's own (each with a name, three
// numbers, a specialty and a price), the market of those looking for work, and the manager.

import { useEffect, useState } from "react";
import type { Fighter, StaffMember, TeamRole, World } from "../../model/types";
import { changed, toast, useWorld } from "../../state/store";
import { confirmBox, Empty, Flag, Panel, Table, type Col } from "../components";
import { Link } from "../router";
import { money } from "../../core/util";
import { yearOf } from "../../core/time";
import { coachQuality } from "../../career/training";
import { fireStaff, hirePerson, oneOnOne, STAFF_ROLES, wageOf } from "../../career/staff";
import { prPct } from "../../career/pressbook";
import { hireBlock, marketOf, marketStale, plainNums, qualityWord, shownNums, STAFF_NUM_HELP, STAFF_NUMS, staffName } from "../../career/people";
import { addsPct, affordable, coachPick, roleNow, seenNum, seenQ, yourStyle } from "../../career/market";
import { scoutOf } from "../../career/scout";
import { JumpPage } from "../jump";
import { cap, heOf, moraleWord, trustOf, trustWord, unpaidStands } from "../../career/trust";
import type { TrustNote } from "../../model/types";

const COACHED = ["striking", "wrestling", "grappling", "sc"] as const;

function initials(p: StaffMember): string {
  return `${p.first[0] ?? ""}${p.last[0] ?? ""}`.toUpperCase();
}

function Nums({ w, p }: { w: World; p: StaffMember }) {
  const shown = shownNums(w, p);
  return (
    <div className="tm-nums">
      {STAFF_NUMS[p.role].map((label, i) => {
        const v = shown[i];
        const hi = Array.isArray(v) ? v[1] : v;
        const lo = Array.isArray(v) ? v[0] : v;
        return (
          <div key={label} className="tm-num" title={STAFF_NUM_HELP[p.role][i]}>
            <span>{label}</span>
            <i aria-hidden="true">
              {Array.isArray(v) && <s style={{ left: `${(lo / 20) * 100}%`, width: `${((hi - lo) / 20) * 100}%` }} />}
              <b style={{ width: `${(lo / 20) * 100}%` }} className={hi >= 16 ? "hi" : hi >= 11 ? "mid" : "lo"} />
            </i>
            <em>{Array.isArray(v) ? `${lo}–${hi}` : v}</em>
          </div>
        );
      })}
    </div>
  );
}

/** What a month together shows of someone: their loyalty and their ego (the temper shows at once). */
function known(p: StaffMember): string[] {
  if ((p.weeks ?? 0) < 4) return [];
  const out: string[] = [];
  if (p.loyalty >= 14) out.push("Loyal");
  else if (p.loyalty <= 6) out.push("Restless");
  if (p.ego >= 14) out.push("Strong-willed");
  else if (p.ego <= 5) out.push("Easy-going");
  return out;
}

function Who({ w, p }: { w: World; p: StaffMember }) {
  return (
    <div className="tm-who">
      <div className="tm-av" aria-hidden="true">{initials(p)}</div>
      <div>
        <b className="tm-name">{staffName(p)}</b>
        <div className="tm-meta">
          <Flag code={p.country} /> {yearOf(w.day) - p.born} · {p.spec} · {[p.temper === "fiery" ? "Fiery" : "Calm", ...known(p)].join(", ")}
        </div>
      </div>
    </div>
  );
}

/** The last reasons a number moved, newest first. */
export function Reasons({ log, n = 3 }: { log?: TrustNote[]; n?: number }) {
  const list = (log ?? []).slice(-n).reverse();
  if (!list.length) return null;
  return (
    <ul className="tm-why">
      {list.map((x, i) => (
        <li key={i}>
          <span className={x.d > 0 ? "good" : "bad"}>{x.d > 0 ? "+" : ""}{x.d}</span> {x.why}
        </li>
      ))}
    </ul>
  );
}

/** Trust between the fighter and someone on the team, with what moved it (career/trust.ts). */
function Trust({ p }: { p: StaffMember }) {
  const t = trustOf(p);
  const reads = p.role === "head" && p.reads && p.reads.right + p.reads.wrong > 0 ? p.reads : null;
  return (
    <div className="tm-trust">
      <div className="tm-num" title="Trust: built by time together, wins, raises and being listened to; lost by unpaid wages, refusals and being overruled when right. Low trust and they leave.">
        <span>Trust</span>
        <i aria-hidden="true"><b style={{ width: `${t}%` }} className={t >= 55 ? "hi" : t >= 35 ? "mid" : "lo"} /></i>
        <em>{trustWord(t)}</em>
      </div>
      {reads && <p className="tiny dim" style={{ margin: "2px 0 0" }}>Reads of the fight: {reads.right} right, {reads.wrong} wrong</p>}
      {(p.unpaid ?? 0) > 0 && <p className="tiny bad" style={{ margin: "2px 0 0" }}>Unpaid {p.unpaid} {p.unpaid === 1 ? "week" : "weeks"}: {cap(heOf(p))} leaves after {unpaidStands(p)}.</p>}
      <Reasons log={p.trustLog} />
    </div>
  );
}

/** What a role's person adds over the gym, in a line. */
function overGym(w: World, f: Fighter, role: TeamRole, q: number): string {
  if (role === "nutrition") return q >= 72 ? "Runs every camp's cut like a full cut team" : "Runs every camp's cut";
  if (role === "pr") return `Handles the press: about ${prPct(q)}% more popularity from each session, and the fallout of a bad day softened`;
  if (role === "scout") return `Writes every camp's report: about ${roleNow(w, f, "scout")}% of its lines right with a fair amount of tape`;
  const gq = coachQuality(w.gyms[f.gym], role);
  if (role === "head") return q >= gq ? `Runs your week, plan and corner in place of the gym's head coach (${gq})` : `Below the gym's head coach (${gq}), and running your week, plan and corner all the same`;
  return q > gq ? `Takes over from the gym's ${gq}, plus one-on-one time (+${oneOnOne(q)})` : `The gym's coach is as good (${gq}): one-on-one time still adds ${oneOnOne(q)}`;
}

function RoleCard({ w, f, role, open, onOpen }: { w: World; f: Fighter; role: TeamRole; open: boolean; onOpen: () => void }) {
  const fc = w.career.fc[f.id];
  const r = STAFF_ROLES.find((x) => x.id === role)!;
  const p = fc.staff?.[role];
  const q = fc.team?.[role];
  const gq = role === "nutrition" || role === "scout" || role === "pr" ? null : coachQuality(w.gyms[f.gym], role);
  const analyst = role === "scout" ? scoutOf(w, f) : null;
  return (
    <article className={`tm-card${p ? " has" : ""}${open ? " open" : ""}`}>
      <header>
        <span className="tm-role">{r.name}</span>
        {p && q ? <span className="tm-q">{qualityWord(q)}</span> : null}
      </header>
      {p && q ? (
        <>
          <Who w={w} p={p} />
          <Nums w={w} p={p} />
          <Trust p={p} />
          <p className="tm-line">{overGym(w, f, role, q)}</p>
          <footer>
            <span>{role === "head" ? <><b>{p.cut ?? 10}%</b> of each purse</> : role === "scout" ? <><b>{money(p.fee ?? 0)}</b> a camp</> : <><b>{money(wageOf(q, p))}</b> a week</>} · {p.weeks ? `${p.weeks} ${p.weeks === 1 ? "week" : "weeks"} with you` : "Just joined"}</span>
            <span className="tm-acts">
              <button className="btn sm ghost" aria-expanded={open} onClick={onOpen}>{open ? "Close the list" : "Look for another"}</button>
              <button
                className="btn sm ghost"
                onClick={() => {
                  void confirmBox({ title: `Let ${staffName(p)} go?`, body: role === "scout" ? `Paid by the camp, so there's no notice. ${w.career.difficulty === "easy" || w.career.difficulty === "normal" ? "The gym's analyst writes the reports again." : "You read the tape yourself again."}` : role === "head" ? `${cap(heOf(p))}'s paid by the fight, so there's no notice. The gym's head coach (${gq}) takes your week, plan and corner back, and the gym's cut goes back to ${w.gyms[f.gym]?.fee ?? 10}%.` : `A week's pay as notice${fc.camp ? ", two in a camp" : ""}: ${money(wageOf(q, p) * (fc.camp ? 2 : 1))}.${gq !== null ? ` The gym's coach (${gq}) takes the sessions back.` : " You cut on your own after that."}`, ok: "Let go", danger: true }).then((yes) => {
                    if (yes) {
                      toast(fireStaff(w, f, role));
                      changed();
                    }
                  });
                }}
              >
                Let go
              </button>
            </span>
          </footer>
        </>
      ) : (
        <>
          <p className="tm-empty">{gq !== null ? <>The gym's coach covers it: <b>{gq}</b></> : analyst ? (analyst.you ? "Nobody: you read the tape yourself" : <>The gym's analyst writes the report: <b>{roleNow(w, f, "scout")}%</b> right</>) : role === "pr" ? "Nobody: you face the press on your own" : "Nobody: every cut is your own work"}</p>
          <p className="tm-line">{r.what}.</p>
          <footer>
            <span />
            <button className="btn sm" aria-expanded={open} onClick={onOpen}>{open ? "Close the list" : `Find a ${r.name.toLowerCase()}`}</button>
          </footer>
        </>
      )}
    </article>
  );
}

/** What a role's sessions are called, for the market's lines. */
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

function hireOne(w: World, f: Fighter, p: StaffMember) {
  const fc = w.career.fc[f.id];
  const now = fc.staff?.[p.role];
  const r = STAFF_ROLES.find((x) => x.id === p.role)!;
  const go = () => {
    toast(hirePerson(w, f, p), "good");
    changed();
  };
  if (!now) return go();
  const notice = p.role === "head" ? "; a head coach is paid by the fight, so there's no notice" : p.role === "scout" ? "; a scout is paid by the camp, so there's no notice" : ` with ${money(wageOf(now.q, now) * (fc.camp ? 2 : 1))} notice`;
  void confirmBox({ title: `Replace ${staffName(now)}?`, body: `${staffName(p)} takes over as ${r.name.toLowerCase()}; ${staffName(now)} goes${notice}.`, ok: "Replace" }).then((yes) => {
    if (!yes) return;
    fireStaff(w, f, p.role);
    go();
  });
}

function Market({ w, f, role }: { w: World; f: Fighter; role: TeamRole }) {
  const r = STAFF_ROLES.find((x) => x.id === role)!;
  const [all, setAll] = useState(false);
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
    return <span className={v > 0 ? "good" : v < 0 ? "bad" : "dim"} title={role === "scout" ? "Points on each line's odds of being right" : undefined}>{v > 0 ? "+" : ""}{v}{role === "scout" ? " pts" : "%"}</span>;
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
          <div className="tiny dim"><Flag code={p.country} /> {yearOf(w.day) - p.born} · {p.spec}{p.temper === "fiery" ? " · Fiery" : ""}</div>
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
        if (block) return <span className="tiny dim" title={block}>Won't take you yet</span>;
        return <button className="btn sm primary" onClick={() => hireOne(w, f, p)}>Hire</button>;
      },
    },
  ];
  const why = pick
    ? head
      ? `${staffName(pick)}: ${addsPct(w, f, pick)}% more from the ${ROLE_SESSIONS.head}, for ${pick.cut ?? 10}% of each purse.`
      : role === "nutrition"
        ? `${staffName(pick)}: the best cut the bank can carry, at ${money(wageOf(pick.q, pick))} a week.`
        : role === "pr"
          ? `${staffName(pick)}: about ${prPct(pick.q)}% more from the press, at ${money(wageOf(pick.q, pick))} a week.`
        : role === "scout"
          ? `${staffName(pick)}: ${addsPct(w, f, pick)} points more on each line of the report, for ${money(pick.fee ?? 0)} a camp.`
        : `${staffName(pick)}: ${addsPct(w, f, pick)}% more from the ${ROLE_SESSIONS[role]}${yourStyle(f, pick) ? ", in your style," : ""} for ${money(wageOf(pick.q, pick))} a week.`
    : open.some((p) => !affordable(w, p))
      ? role === "scout" ? "Nobody here the bank can carry for four camps." : "Nobody here the bank can carry for six months."
      : head && open.length
        ? "Nobody here would run your camp better than the gym's head coach."
        : "";
  return (
    <Panel
      title={`Looking for a ${r.name.toLowerCase()}`}
      hint="New names on the first of each month"
      acts={pool.length > open.length ? (
        <label className="row tight small">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          The {pool.length - open.length} who won't take you yet
        </label>
      ) : undefined}
    >
      {head && <p className="small" style={{ marginTop: 0 }}>A head coach of your own builds the week, the game plan and leads the corner, in place of the gym's. They take 8–12% of each purse, and the gym's cut drops to 5%: you still train in its room. They come with you if you change gyms; in a garage gym they're the whole coaching staff.</p>}
      {!plain && <p className="small dim" style={{ marginTop: 0 }}>On this difficulty a stranger's numbers are a range: four weeks working together show what they really are. Click a column to sort.</p>}
      {why && <p className="small" style={{ marginTop: 0 }}>{pick ? <><b>{head ? "Best value" : "Coach's pick"}</b>: {why}</> : why}</p>}
      {list.length === 0 ? (
        <Empty title={pool.length ? "Nobody who would take you yet" : "Nobody looking right now"}>{pool.length ? "Tick the box above to see who's out there, and what they ask." : "New names come on the first of the month."}</Empty>
      ) : (
        <Table cols={cols} rows={list} rowKey={(p) => p.id} highlight={(p) => p.id === pick?.id} initial={{ key: "adds" }} compact />
      )}
    </Panel>
  );
}

export function Team({ id }: { id?: string }) {
  const w = useWorld();
  const [open, setOpen] = useState<TeamRole | null>(null);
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
  if (!fighter || !f || !fc) {
    return <Empty title="The agency's people are on the Clients page">Each client trains with their own gym; the agency's agents and analysts work for all of them.</Empty>;
  }
  const gym = w.gyms[f.gym];
  const weekly = (Object.keys(fc.team ?? {}) as TeamRole[]).reduce((a, r) => a + wageOf(fc.team?.[r] ?? 0, fc.staff?.[r]), 0);
  const m = fc.manager;
  return (
    <JumpPage page="team">
      <div className="stack">
        <Panel title="The gym" hint={gym?.name}>
          <div className="tm-gym">
            <div className="tm-head">
              <span className="tm-role">Head coach</span>
              <b className="tm-name">{gym?.headCoach || "Not on record"}</b>
              <span className="tm-meta">{fc.staff?.head && fc.team?.head ? <>The room's · {gym?.coaches.head ?? 55}. Your own, {staffName(fc.staff.head)}, runs your camp and corner</> : <>Plans the camp and works the corner · {gym?.coaches.head ?? 55}</>}</span>
              {!fc.team?.head && <button className="btn sm ghost" onClick={() => setOpen(open === "head" ? null : "head")} aria-expanded={open === "head"}>{open === "head" ? "Close the list" : "Hire your own"}</button>}
            </div>
            {COACHED.map((r) => (
              <div key={r} className="tm-gq">
                <span>{STAFF_ROLES.find((x) => x.id === r)!.name.replace(" coach", "").replace("Strength and conditioning", "S&C")}</span>
                <b>{coachQuality(gym, r)}</b>
              </div>
            ))}
          </div>
          <p className="tiny dim" style={{ marginBottom: 0 }}>The gym's coaches come with the membership and the cut of the purse. A coach of your own takes over where they're better, and adds one-on-one time the gym's coach, with a room to run, can't give. A head coach of your own takes 8–12% of each purse, and the gym's cut drops to 5%.</p>
        </Panel>

        <Panel title="Your own people" hint={weekly ? `${money(weekly)} a week` : "Nobody yet"}>
          <div className="tm-grid">
            {STAFF_ROLES.map((r) => (
              <RoleCard key={r.id} w={w} f={f} role={r.id} open={open === r.id} onOpen={() => setOpen(open === r.id ? null : r.id)} />
            ))}
          </div>
        </Panel>

        {open && <Market w={w} f={f} role={open} />}

        <Panel title="Morale" hint={`${moraleWord(f.morale)} · ${f.morale}`}>
          <p className="small" style={{ marginTop: 0 }}>A happy fighter puts a little more into every session, an unhappy one a little less. Wins, kept promises and goals met lift it; losses, refusals and trouble outside the gym take it down.</p>
          {fc.moraleLog?.length ? <Reasons log={fc.moraleLog} n={6} /> : <p className="tiny dim" style={{ margin: 0 }}>Nothing has moved it yet.</p>}
        </Panel>

        <Panel title="Manager" hint={m ? `${m.cut}% of purses and sponsorship` : "No manager yet"} acts={<Link to="/contracts" className="textlink">On Contracts</Link>}>
          <p className="small" style={{ margin: 0 }}>
            {m ? <><b>{m.person ?? m.name}</b> ({m.name}): {m.quality} of 100 at the table.</> : "Without a manager you keep the commission, but promotions open lower and sponsors call less. Hire one on the Contracts page."}
          </p>
        </Panel>
      </div>
    </JumpPage>
  );
}
