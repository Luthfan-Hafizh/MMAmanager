// The office: what the agency asks of new clients and what that does to the ones worth calling, the
// agents at their desks, the three specialists with what each level gives, and what the month costs.

import { useMemo, useState } from "react";
import { AGENT_COST, AGENTS_MAX, cantLetAgentGo, clientCapacity, fireRole, hireRole, hireStaff, letAgentGo, ROLES, rolesCost, scoutAccuracy } from "../../career/agency";
import { SHARE_HIGH, SHARE_LOW } from "../../career/share";
import { monthlyIn, yesAt, type Lead } from "../../career/stable";
import { countWord, money, plural } from "../../core/util";
import { the } from "../../data/promotions";
import type { StaffRole, World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { Panel, Range } from "../components";
import { Link } from "../router";

/** The commission for new clients, with how often the ones worth a call would say yes to it. */
export function CutPanel({ w, list }: { w: World; list: Lead[] }) {
  const a = w.career.agency!;
  const [at, setAt] = useState(a.cut);
  const marks = useMemo(() => [10, 15, 20, 25].map((c) => ({ c, p: yesAt(w, list, c) })), [w, list, w.stamp]);
  const p = yesAt(w, list, at);
  return (
    <Panel title="What you ask of new clients" hint="Nobody's contract changes: every client keeps the cut they signed for">
      <div className="ag-ask">
        <p><b>{at}%</b><span>of every purse, and 20% of what the sponsors pay</span></p>
        {list.length > 0 && <p><b>{Math.round(p * 100)}%</b><span>say yes to it, of the {countWord(list.length).toLowerCase()} most worth a call</span></p>}
      </div>
      <Range min={SHARE_LOW} max={SHARE_HIGH} value={at} label="The cut asked of new clients" text={`${at}%`} onChange={(v) => { setAt(v); a.cut = v; changed(); }} />
      {list.length > 0 && (
        <ol className="ag-marks">
          {marks.map((m) => (
            <li key={m.c} className={Math.abs(m.c - at) <= 2 ? "on" : ""}>
              <button onClick={() => { setAt(m.c); a.cut = m.c; changed(); }}>{m.c}%</button>
              <i><s style={{ height: `${Math.max(4, Math.round(m.p * 100))}%` }} /></i>
              <span>{Math.round(m.p * 100)}%</span>
            </li>
          ))}
        </ol>
      )}
      <p className="ag-note">Most managers in the sport take 10 to 20%. The number is where the talk starts: at the table you can still go lower for somebody you want.</p>
    </Panel>
  );
}

/** What each level of a specialist comes to. */
function levelText(r: StaffRole, lvl: number): string {
  if (r === "scout") return `Outlooks ${Math.round((0.6 + 0.12 * lvl) * 100)}% sure`;
  if (r === "liaison") return lvl ? `Every pitch ${5 * lvl} points likelier, needs heard early` : "The needs everybody hears";
  return lvl ? `Deals go ${3 * lvl}% further${lvl >= 2 ? `, no right to match for ${the("pfl")}` : ""}` : "Deals as the promotions write them";
}

export function StaffPanel({ w }: { w: World }) {
  const a = w.career.agency!;
  const n = w.career.fighters.length;
  const cap = clientCapacity(w);
  const no = cantLetAgentGo(w);
  return (
    <Panel title="The staff" hint={`${money(a.staff * AGENT_COST + rolesCost(a))} a month`}>
      <ul className="ag-st">
        <li>
          <div>
            <b>Agents</b>
            <p>Each one is a desk and a telephone: room for two more clients.</p>
          </div>
          <Level n={a.staff} of={AGENTS_MAX} />
          <p className="ag-now">{n} of {cap} places taken</p>
          <div className="ag-hire">
            <button className="btn sm" disabled={a.staff >= AGENTS_MAX} onClick={() => { toast(hireStaff(w)); changed(); }}>{a.staff >= AGENTS_MAX ? "Every desk taken" : `Hire one, ${money(AGENT_COST)}`}</button>
            {a.staff > 0 && <button className="textlink" disabled={!!no} title={no ?? undefined} onClick={() => { toast(letAgentGo(w)); changed(); }}>Let one go</button>}
          </div>
        </li>
        {(Object.keys(ROLES) as StaffRole[]).map((r) => {
          const lvl = a.roles?.[r] ?? 0;
          return (
            <li key={r}>
              <div>
                <b>{ROLES[r].name}</b>
                <p>{ROLES[r].does}</p>
              </div>
              <Level n={lvl} of={3} />
              <p className="ag-now">{levelText(r, lvl)}{lvl < 3 && <span>Level {lvl + 1}: {levelText(r, lvl + 1).charAt(0).toLowerCase() + levelText(r, lvl + 1).slice(1)}</span>}</p>
              <div className="ag-hire">
                <button className="btn sm" disabled={lvl >= 3} onClick={() => { toast(hireRole(w, r)); changed(); }}>{lvl >= 3 ? "As good as they come" : lvl ? `Somebody better, ${money(ROLES[r].cost)} more` : `Hire, ${money(ROLES[r].cost)}`}</button>
                {lvl > 0 && <button className="textlink" onClick={() => { toast(fireRole(w, r)); changed(); }}>{lvl > 1 ? "Step down" : "Let go"}</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function Level({ n, of }: { n: number; of: number }) {
  return <span className="ag-lvl" role="img" aria-label={`${n} of ${of}`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < n ? "on" : ""} />)}</span>;
}

/** The office's month and what the clients have brought in a year. */
export function OfficeMoney({ w }: { w: World }) {
  const a = w.career.agency!;
  const rent = w.career.living;
  const agents = a.staff * AGENT_COST;
  const roles = rolesCost(a);
  const { purses, sponsors } = monthlyIn(w);
  return (
    <Panel title="Does it pay?" acts={<Link to="/finances" className="textlink">All the money</Link>}>
      <dl className="ag-money">
        <div><dt>The office, travel and the phone bill</dt><dd>{money(-rent)}</dd></div>
        <div><dt>{a.staff ? plural(a.staff, "agent") : "No agents"}</dt><dd>{agents ? money(-agents) : "$0"}</dd></div>
        <div><dt>{Object.values(a.roles ?? {}).filter(Boolean).length ? "Specialists" : "No specialists"}</dt><dd>{roles ? money(-roles) : "$0"}</dd></div>
        <div className="sum"><dt>Every month</dt><dd>{money(-(rent + agents + roles))}</dd></div>
        <div className="in"><dt>Commission from purses, a month on average</dt><dd>{money(purses)}</dd></div>
        <div className="in"><dt>A fifth of the sponsors, a month on average</dt><dd>{money(sponsors)}</dd></div>
      </dl>
      <p className="ag-note">{accuracyLine(w)}</p>
    </Panel>
  );
}

const accuracyLine = (w: World) => (scoutAccuracy(w) < 0.7 ? "Without a scout, the outlooks on the scouting page are a guess: about six in ten are right." : `Your scout gets ${Math.round(scoutAccuracy(w) * 10)} outlooks in ten right.`);
