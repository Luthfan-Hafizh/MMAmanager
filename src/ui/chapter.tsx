// The career's current chapter: the goal, how far along it is, the deadline, and the chapters closed.

import { fmtDate, fmtMonth } from "../core/time";
import { money } from "../core/util";
import type { Fighter, World } from "../model/types";
import { chapterLabel, chapterProgress } from "../career/chapters";
import { Link } from "./router";
import { Panel } from "./components";

/** `home`: the goals waiting to be picked are in the band above, so only a chapter under way or closed shows. */
export function ChapterPanel({ w, f, home }: { w: World; f: Fighter; home?: boolean }) {
  const fc = w.career.fc[f.id];
  if (!fc) return null;
  const c = fc.chapter;
  const past = fc.chapters ?? [];
  const open = w.inbox.find((m) => m.fighter === f.id && m.ref?.startsWith("chapter:") && !m.done);
  if (!c && !past.length && (!open || home)) return null;
  const p = c ? chapterProgress(w, f, c) : null;
  const left = c ? Math.max(0, Math.round((c.until - w.day) / 30.4)) : 0;
  return (
    <Panel title="The goal" jump="The goal" acts={open && !home ? <Link to={`/inbox/${open.id}`} className="textlink">Pick the next goal</Link> : undefined}>
      {c && p ? (
        <>
          <div className="goal-n">{chapterLabel(c)}</div>
          <p className="goal-t">{p.text}</p>
          <span className="bar goal-b" title="How much of the time has gone"><i style={{ width: `${Math.round(Math.min(1, Math.max(0.02, (w.day - c.set) / Math.max(1, c.until - c.set))) * 100)}%` }} /></span>
          <p className="goal-k">By {fmtMonth(c.until)}, {left} month{left === 1 ? "" : "s"} left · {money(c.pay)} bonus</p>
        </>
      ) : (
        <p className="small muted">{open ? "The next goal is yours to pick." : "No goal right now."}</p>
      )}
      {past.length > 0 && (
        <div className="tiny dim" style={{ marginTop: 10 }}>
          {past.slice(0, 4).map((x) => (
            <div key={`${x.id}-${x.day}`}><span className={x.ok ? "good" : "bad"}>{x.ok ? "✓" : "✗"}</span> {x.label} · {fmtDate(x.day, { year: true })}</div>
          ))}
        </div>
      )}
    </Panel>
  );
}
