// The fighter's team: the gym's coaches, the people of the fighter's own (each with a name, three
// numbers, a specialty and a price), the market of those looking for work, and the manager.

import { useEffect, useState } from "react";
import type { Fighter, StaffMember, TeamRole, World } from "../../model/types";
import { changed, toast, useWorld } from "../../state/store";
import { confirmBox, Empty, Flag, Panel } from "../components";
import { Link } from "../router";
import { money } from "../../core/util";
import { yearOf } from "../../core/time";
import { coachQuality } from "../../career/training";
import { fireStaff, hirePerson, oneOnOne, STAFF_ROLES, wageOf } from "../../career/staff";
import { slotOf } from "../../data/fightstyles";
import { fightStyle } from "../../world/fightstyle";
import { hireBlock, specFits, LEVEL_TEXT, marketOf, plainNums, qualityWord, shownNums, STAFF_NUMS, staffName } from "../../career/people";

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
          <div key={label} className="tm-num">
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

function Who({ w, p }: { w: World; p: StaffMember }) {
  return (
    <div className="tm-who">
      <div className="tm-av" aria-hidden="true">{initials(p)}</div>
      <div>
        <b className="tm-name">{staffName(p)}</b>
        <div className="tm-meta">
          <Flag code={p.country} /> {yearOf(w.day) - p.born} · {p.spec} · {p.temper === "fiery" ? "Fiery" : "Calm"}
        </div>
      </div>
    </div>
  );
}

/** What a role's person adds over the gym, in a line. */
function overGym(w: World, f: Fighter, role: TeamRole, q: number): string {
  if (role === "nutrition") return q >= 72 ? "Runs every camp's cut like a full cut team" : "Runs every camp's cut";
  const gq = coachQuality(w.gyms[f.gym], role);
  return q > gq ? `Takes over from the gym's ${gq}, plus one-on-one time (+${oneOnOne(q)})` : `The gym's coach is as good (${gq}): one-on-one time still adds ${oneOnOne(q)}`;
}

function RoleCard({ w, f, role, open, onOpen }: { w: World; f: Fighter; role: TeamRole; open: boolean; onOpen: () => void }) {
  const fc = w.career.fc[f.id];
  const r = STAFF_ROLES.find((x) => x.id === role)!;
  const p = fc.staff?.[role];
  const q = fc.team?.[role];
  const gq = role === "nutrition" ? null : coachQuality(w.gyms[f.gym], role);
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
          <p className="tm-line">{overGym(w, f, role, q)}</p>
          <footer>
            <span><b>{money(wageOf(q, p))}</b> a week · {p.weeks ? `${p.weeks} ${p.weeks === 1 ? "week" : "weeks"} with you` : "Just joined"}</span>
            <span className="tm-acts">
              <button className="btn sm ghost" aria-expanded={open} onClick={onOpen}>{open ? "Close the list" : "Look for another"}</button>
              <button
                className="btn sm ghost"
                onClick={() => {
                  void confirmBox({ title: `Let ${staffName(p)} go?`, body: `A week's pay as notice${fc.camp ? ", two in a camp" : ""}: ${money(wageOf(q, p) * (fc.camp ? 2 : 1))}.${gq !== null ? ` The gym's coach (${gq}) takes the sessions back.` : " You cut on your own after that."}`, ok: "Let go", danger: true }).then((yes) => {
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
          <p className="tm-empty">{gq !== null ? <>The gym's coach covers it: <b>{gq}</b></> : "Nobody: every cut is your own work"}</p>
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

function Market({ w, f, role }: { w: World; f: Fighter; role: TeamRole }) {
  const fc = w.career.fc[f.id];
  const r = STAFF_ROLES.find((x) => x.id === role)!;
  const now = fc.staff?.[role];
  const list = (w.career.staffMarket?.pool ?? []).filter((p) => p.role === role);
  const plain = plainNums(w);
  return (
    <Panel title={`Looking for a ${r.name.toLowerCase()}`} hint="New names on the first of each month">
      {!plain && <p className="small dim" style={{ marginTop: 0 }}>On this difficulty a stranger's numbers are a range: four weeks working together show what they really are.</p>}
      {list.length === 0 ? (
        <Empty title="Nobody looking right now">New names come on the first of the month.</Empty>
      ) : (
        <div className="tm-market">
          {list.map((p) => {
            const block = hireBlock(w, f, p);
            return (
              <div key={p.id} className={`tm-cand${block ? " locked" : ""}`}>
                <Who w={w} p={p} />
                <Nums w={w} p={p} />
                <div className="tm-deal">
                  <span className="tm-q">{plain ? qualityWord(p.q) : `Rep ${p.rep}`}</span>
                  {yourStyle(f, p) && <span className="mini-tag gold" title="A specialist in the style you fight in: teaches it 30% faster">Your style</span>}
                  <b>{money(p.wage)}<small> a week</small></b>
                  <span className="tiny dim">{block ?? LEVEL_TEXT[p.level]}</span>
                  <button
                    className="btn sm primary"
                    disabled={!!block}
                    onClick={() => {
                      const go = () => {
                        toast(hirePerson(w, f, p), "good");
                        changed();
                      };
                      if (!now) return go();
                      void confirmBox({ title: `Replace ${staffName(now)}?`, body: `${staffName(p)} takes over as ${r.name.toLowerCase()}; ${staffName(now)} goes with ${money(wageOf(now.q, now) * (fc.camp ? 2 : 1))} notice.`, ok: "Replace" }).then((yes) => {
                        if (!yes) return;
                        fireStaff(w, f, role);
                        go();
                      });
                    }}
                  >
                    Hire
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

/** A coach whose specialty is the style the fighter fights in. */
function yourStyle(f: Fighter, p: StaffMember): boolean {
  const kind = p.role === "striking" ? "strike" : p.role === "wrestling" ? "wrestle" : p.role === "grappling" ? "grapple" : null;
  return !!kind && specFits(p.spec, slotOf(fightStyle(f), kind).id);
}

export function Team({ id }: { id?: string }) {
  const w = useWorld();
  const [open, setOpen] = useState<TeamRole | null>(null);
  const f = w.fighters[id ?? w.career.fighters[0]];
  const fc = f ? w.career.fc[f.id] : undefined;
  const fighter = w.career.mode === "fighter";
  // The market, made on the first visit of a career that has none yet.
  useEffect(() => {
    if (fighter && !w.career.staffMarket) {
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
    <div className="stack">
      <Panel title="The gym" hint={gym?.name}>
        <div className="tm-gym">
          <div className="tm-head">
            <span className="tm-role">Head coach</span>
            <b className="tm-name">{gym?.headCoach || "Not on record"}</b>
            <span className="tm-meta">Plans the camp and works the corner · {gym?.coaches.head ?? 55}</span>
          </div>
          {COACHED.map((r) => (
            <div key={r} className="tm-gq">
              <span>{STAFF_ROLES.find((x) => x.id === r)!.name.replace(" coach", "").replace("Strength and conditioning", "S&C")}</span>
              <b>{coachQuality(gym, r)}</b>
            </div>
          ))}
        </div>
        <p className="tiny dim" style={{ marginBottom: 0 }}>The gym's coaches come with the membership and the cut of the purse. A coach of your own takes over where they're better, and adds one-on-one time the gym's coach, with a room to run, can't give.</p>
      </Panel>

      <Panel title="Your own people" hint={weekly ? `${money(weekly)} a week` : "Nobody yet"}>
        <div className="tm-grid">
          {STAFF_ROLES.map((r) => (
            <RoleCard key={r.id} w={w} f={f} role={r.id} open={open === r.id} onOpen={() => setOpen(open === r.id ? null : r.id)} />
          ))}
        </div>
      </Panel>

      {open && <Market w={w} f={f} role={open} />}

      <Panel title="Manager" hint={m ? `${m.cut}% of purses and sponsorship` : "No manager yet"} acts={<Link to="/contracts" className="textlink">On Contracts</Link>}>
        <p className="small" style={{ margin: 0 }}>
          {m ? <><b>{m.person ?? m.name}</b> ({m.name}): {m.quality} of 100 at the table.</> : "Without a manager you keep the commission, but promotions open lower and sponsors call less. Hire one on the Contracts page."}
        </p>
      </Panel>
    </div>
  );
}
