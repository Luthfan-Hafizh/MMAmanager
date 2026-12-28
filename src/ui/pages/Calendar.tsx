// The calendar: the month in weeks with what's on each day, and the day that's open at its side. What
// is known ahead comes from career/agenda.ts; what has been, from the messages and the fights.

import { useMemo } from "react";
import type { World } from "../../model/types";
import { agenda, topicOf, TOPIC_NAMES, TOPICS, type AgendaItem, type Topic } from "../../career/agenda";
import { dayOf, DOW, fmtDate, MONTHS_LONG, nextDow, ymd } from "../../core/time";
import { plural } from "../../core/util";
import { useWorld } from "../../state/store";
import { Empty, Panel } from "../components";
import { Icons } from "../icons";
import { go, Link, useRoute, useVisit } from "../router";
import { TopicDot, topicVar } from "../topics";

/** What has been on the days before today: your fights, and the messages of the days. */
function past(w: World, from: number, to: number): AgendaItem[] {
  const out: AgendaItem[] = [];
  for (const id of [...w.career.fighters, ...(w.career.retiredFighter ? [w.career.retiredFighter] : [])]) {
    const f = w.fighters[id];
    for (const bid of f?.bouts ?? []) {
      const b = w.bouts[bid];
      if (!b?.res || b.day < from || b.day >= to) continue;
      const opp = w.fighters[b.a === id ? b.b : b.a];
      const r = b.res;
      const won = r.winner === null ? "Drew with" : r.winner === (b.a === id ? "a" : "b") ? "Beat" : "Lost to";
      out.push({ day: b.day, topic: "fight", big: true, title: `${won} ${opp?.surname ?? "the opponent"}`, line: [r.method === "DEC" ? "decision" : `${r.method}, round ${r.round}`, w.events[b.ev]?.name].filter(Boolean).join(" · "), to: `/event/${b.ev}` });
    }
  }
  for (const m of w.inbox) if (m.day >= from && m.day < to && !m.data?.away && m.kind !== "result") out.push({ day: m.day, topic: topicOf(m), title: m.subject, line: m.from, to: `/inbox/${m.id}`, ...(m.kind === "title" || m.kind === "injury" || m.actions?.length ? {} : { small: true as const }) });
  return out;
}

const word = (x: AgendaItem) => x.short ?? x.title;
/** As many of a day's things as its square has room for, nothing cut: four lines, or three and "2 more". */
function fits(list: AgendaItem[]): AgendaItem[] {
  const out: AgendaItem[] = [];
  let used = 0;
  for (const x of list) {
    used += word(x).length > 14 ? 2 : 1;
    if (used > (list.length > out.length + 1 ? 3 : 4)) break;
    out.push(x);
  }
  return out;
}

export function Calendar() {
  const w = useWorld();
  const { query } = useRoute();
  const asked = Number(query.get("day") ?? NaN);
  const open = Number.isFinite(asked) && asked > 0 ? Math.round(asked) : w.day;
  const [off, setOff] = useVisit<Topic[]>("calendar.off", []);
  const t = ymd(open);
  const first = dayOf(t.y, t.m, 1);
  const next = t.m === 11 ? dayOf(t.y + 1, 0, 1) : dayOf(t.y, t.m + 1, 1);
  const from = nextDow(first - 6, 0);
  const weeks = Math.ceil((next - from) / 7);
  const all = useMemo(() => [...past(w, from, Math.min(w.day, from + weeks * 7)), ...agenda(w, Math.max(w.day, from), Math.max(0, from + weeks * 7 - Math.max(w.day, from)))], [w, w.day, w.inbox.length, from, weeks]);
  const items = all.filter((x) => !off.includes(x.topic));
  const on = items.filter((x) => x.day === open);
  const pick = (d: number) => go(`/calendar?day=${d}`);
  const month = (by: number) => {
    const m = t.m + by;
    const y = t.y + Math.floor(m / 12);
    const at = dayOf(y, ((m % 12) + 12) % 12, 1);
    pick(at <= w.day && w.day < at + 28 && ymd(w.day).m === ((m % 12) + 12) % 12 ? w.day : at);
  };
  const ahead = items.filter((x) => x.day > w.day && !x.small && x.topic !== "sport").slice(0, 7);
  return (
    <div className="wrap page-body cal">
      <section className="cal-m">
        <header>
          <button className="btn ghost sm" onClick={() => month(-1)} disabled={first <= w.start - 31} aria-label="The month before"><Icons.arrow /></button>
          <h2 className="cap">{MONTHS_LONG[t.m]} <span>{t.y}</span></h2>
          <button className="btn ghost sm" onClick={() => month(1)} aria-label="The month after"><Icons.arrow /></button>
          {open !== w.day && <button className="btn sm" onClick={() => pick(w.day)}>Today</button>}
          <div className="cal-t" role="group" aria-label="What to show">
            {TOPICS.map((x) => <button key={x} aria-pressed={!off.includes(x)} className={off.includes(x) ? "off" : undefined} style={topicVar(x)} onClick={() => setOff(off.includes(x) ? off.filter((y) => y !== x) : [...off, x])}><TopicDot topic={x} />{TOPIC_NAMES[x]}</button>)}
          </div>
        </header>
        <ol className="cal-g">
          {DOW.map((d) => <li key={d} className="dow" aria-hidden="true">{d}</li>)}
          {Array.from({ length: weeks * 7 }, (_, i) => {
            const d = from + i;
            const day = items.filter((x) => x.day === d);
            // Ahead, each thing by name; behind, the fights, and how many messages the day brought.
            const was = d < w.day;
            const list = [...day.filter((x) => !x.small && (!was || x.big)), ...day.filter((x) => x.small && !was)];
            const show = fits(list);
            const rest = day.length - show.length;
            const big = day.some((x) => x.big);
            return (
              <li key={d} className={[d < first || d >= next ? "other" : "", d === w.day ? "is-today" : "", d < w.day ? "past" : "", d === open ? "is-open" : "", big ? "night" : ""].filter(Boolean).join(" ") || undefined}>
                <button onClick={() => pick(d)} aria-pressed={d === open} aria-label={`${fmtDate(d, { dow: true })}, ${day.length ? plural(day.length, "thing") : "nothing"} on`}>
                  <b>{ymd(d).d}</b>
                  {show.map((x, k) => <span key={k} className={x.small ? "small" : x.big ? "big" : undefined} style={topicVar(x.topic)}>{word(x)}</span>)}
                  {rest > 0 && <em>{was ? plural(rest, "message") : `${rest} more`}</em>}
                  <u>{[...new Set(day.map((x) => x.topic))].slice(0, 4).map((x) => <TopicDot key={x} topic={x} />)}</u>
                </button>
              </li>
            );
          })}
        </ol>
      </section>
      <aside className="stack">
        <Panel title={open === w.day ? "Today" : fmtDate(open, { dow: true, year: false })} hint={open === w.day ? fmtDate(open, { dow: true }) : open > w.day ? `${plural(open - w.day, "day")} from now` : `${plural(w.day - open, "day")} ago`}>
          {!on.length && <Empty title="Nothing on this day">{open >= w.day ? "What the days bring by surprise isn't on here." : "A day in the gym like the others."}</Empty>}
          <ul className="cal-l">
            {on.map((x, i) => {
              const row = <><TopicDot topic={x.topic} /><span><b>{x.title}</b>{x.line && <small>{x.line}</small>}</span></>;
              return <li key={i}>{x.to ? <Link to={x.to}>{row}</Link> : <div>{row}</div>}</li>;
            })}
          </ul>
        </Panel>
        {ahead.length > 0 && (
          <Panel title="Next for you">
            <ul className="cal-l">
              {ahead.map((x, i) => (
                <li key={i}>
                  <Link to={x.to ?? `/calendar?day=${x.day}`}><TopicDot topic={x.topic} /><span><b>{x.title}</b><small>{fmtDate(x.day, { dow: true, year: false })}{x.day - w.day < 60 ? `, ${plural(x.day - w.day, "day")}` : ""}</small></span></Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </aside>
    </div>
  );
}
