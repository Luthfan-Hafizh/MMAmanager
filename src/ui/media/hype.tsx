// How much the next fight sells, what that number is made of, and the days in front of the cameras.

import { bigFight } from "../../career/media";
import { fightHype, hypeLabel, hypeParts } from "../../career/rivals";
import { fmtDate } from "../../core/time";
import type { Bout, Fighter, World } from "../../model/types";
import { stakeFor } from "../../world/belts";
import { billNo } from "../../world/stories";
import { Panel } from "../components";
import { Link } from "../router";

const inDays = (n: number): string => (n <= 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`);

export function HypePanel({ w, f, b, opp }: { w: World; f: Fighter; b: Bout; opp: Fighter }) {
  const ev = w.events[b.ev];
  const hype = fightHype(w, b);
  const parts = hypeParts(w, b).filter((p) => p.v >= 0.5).sort((x, y) => y.v - x.v);
  const most = Math.max(1, ...parts.map((p) => p.v));
  const side = b.a === f.id ? "a" : "b";
  const days: { day: number; what: string; note: string; kind?: string; done?: boolean }[] = [];
  if (bigFight(w, b)) days.push({ day: Math.max(w.day, b.day - 42), what: "Press conference", note: "Both at one table", kind: "presser" });
  days.push({ day: b.day - 3, what: "Media day", note: "The questions of fight week", kind: "mediaday" });
  days.push({ day: b.day - 1, what: "Weigh-ins, face-off", note: b.weighIn ? `${b.weighIn[side].toFixed(1)} lb on the scale` : "The scale, then the cameras", done: !!b.weighIn });
  days.push({ day: b.day, what: "Fight night", note: ev ? `${ev.name}, ${ev.city}` : "" });
  const state = (d: (typeof days)[number]): JSX.Element => {
    const m = d.kind ? w.inbox.find((x) => x.ref === b.id && x.fighter === f.id && x.data?.kind === d.kind) : undefined;
    if (m?.needs && !m.done) return <Link to={`/inbox/${m.id}`} className="btn sm primary">Answer it</Link>;
    if (d.done || m?.done) return <span>Done</span>;
    return <span>{d.day === b.day && d.day <= w.day ? "Tonight" : inDays(d.day - w.day)}</span>;
  };
  const stake = stakeFor(w, b, f.id);
  return (
    <Panel title="How the fight sells" hint={`${opp.surname}${billNo(w, b)}${stake ? `, ${stake}` : ""}`}>
      <div className="md-hype">
        <p><b>{hype}</b><span>{hypeLabel(hype)}</span></p>
        <ul className="mn-bars">
          {parts.map((p) => (
            <li key={p.k}><span>{p.k}</span><b>{Math.round(p.v)}</b><i><s style={{ width: `${(p.v / most) * 100}%` }} /></i></li>
          ))}
        </ul>
      </div>
      <ol className="md-days">
        {days.map((d) => (
          <li key={d.what} className={d.day < w.day || d.done ? "past" : undefined}>
            <time>{fmtDate(d.day, { year: false })}</time>
            <div><b>{d.what}</b><small>{d.note}</small></div>
            {state(d)}
          </li>
        ))}
      </ol>
    </Panel>
  );
}
