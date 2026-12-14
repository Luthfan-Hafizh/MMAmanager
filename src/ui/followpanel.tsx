// Home's panel for the fighters the player follows (career/follow.ts): their next fights,
// then what happened in their last ones. Nothing is drawn until someone is followed.

import { MONTHS, ymd } from "../core/time";
import type { World } from "../model/types";
import { followed, followedNext, followedResults, followLine, followWhere } from "../career/follow";
import { fullName } from "../world/core";
import { Panel } from "./components";
import { Link } from "./router";

/** Results this recent sit under the next fights. */
const RECENT = 45;

export function FollowPanel({ w }: { w: World }) {
  const all = followed(w);
  if (!all.length) return null;
  const next = followedNext(w).slice(0, 4);
  const last = followedResults(w, w.day - RECENT, w.day).slice(0, 4);
  return (
    <Panel title="Following" hint={`${all.length} ${all.length === 1 ? "fighter" : "fighters"}`} acts={<Link to="/news?show=follow" className="textlink">Their news</Link>} flush>
      {next.map(({ f, b }) => {
        const t = ymd(b.day);
        const opp = w.fighters[b.a === f.id ? b.b : b.a];
        const ev = w.events[b.ev];
        return (
          <Link key={b.id} className="list-row" to={`/event/${b.ev}`}>
            <div className="date"><b>{t.d}</b><span>{MONTHS[t.m]}</span></div>
            <div style={{ minWidth: 0 }}>
              <div className="follow-l"><b>{f.surname}</b> vs {opp ? opp.surname : "?"}</div>
              <div className="tiny dim">{ev?.name ?? followWhere(f)}{ev ? ` · ${ev.city}` : ""}</div>
            </div>
          </Link>
        );
      })}
      {last.map(({ f, b }) => {
        const won = b.res && b.res.method !== "NC" && b.res.winner !== null && b.res.winner === (b.a === f.id ? "a" : "b");
        const lost = b.res && b.res.method !== "NC" && b.res.winner !== null && !won;
        return (
          <Link key={b.id} className="list-row" to={`/event/${b.ev}`}>
            <span className={`away-wl ${won ? "w" : lost ? "l" : ""}`}>{won ? "W" : lost ? "L" : b.res?.method === "NC" ? "NC" : "D"}</span>
            <div style={{ minWidth: 0 }}>
              <div className="follow-l"><b>{fullName(f)}</b></div>
              <div className="tiny dim">{followLine(w, f, b)}</div>
            </div>
          </Link>
        );
      })}
      {!next.length && !last.length && <p className="small dim follow-none">No fights booked for the {all.length === 1 ? "fighter" : "fighters"} you follow, and none in the last weeks.</p>}
    </Panel>
  );
}
