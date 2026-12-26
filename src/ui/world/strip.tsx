// The strip over the World pages, as sports sites have it: the last card's results, the next card
// with its odds, and the headlines since. It shows only what fits, whole, and stands still.

import { useMemo, type CSSProperties, type ReactNode } from "react";
import { fmtDate } from "../../core/time";
import type { Bout, MMAEvent, News, World } from "../../model/types";
import { upcomingOf } from "../../world/calendar";
import { oddsOf } from "../../world/odds";
import { isHeadline } from "../headline";
import { Link } from "../router";
import { useWidth } from "../screen";
import { onSeries } from "../../world/oneseries";

const fights = (w: World, e: MMAEvent) => e.bouts.map((id) => w.bouts[id]).filter((b): b is Bout => !!b && b.status !== "cancelled");

/** The last card in the books and the next one made, at the UFC and wherever your fighters are. */
function cards(w: World): { last?: MMAEvent; next?: MMAEvent; news: News[] } {
  const own = new Set(w.career.fighters.map((id) => w.fighters[id]?.promo).filter((p): p is NonNullable<typeof p> => !!p));
  const mine = (e: MMAEvent) => e.promo === "ufc" || own.has(e.promo);
  let last: MMAEvent | undefined;
  for (const e of Object.values(w.events)) if (e.status === "done" && mine(e) && w.day - e.day < 45 && (!last || e.day > last.day || (e.day === last.day && own.has(e.promo)))) last = e;
  const next = [...new Set(["ufc" as const, ...own])]
    .flatMap((p) => upcomingOf(w, p).filter((e) => !e.series || w.career.fighters.some((id) => w.fighters[id]?.promo === e.promo && onSeries(w, w.fighters[id], e))).slice(0, 3))
    .filter((e) => fights(w, e).length > 0)
    .sort((a, b) => a.day - b.day)[0];
  const news = w.news.filter((n) => ["title", "upset", "signing", "retire"].includes(n.kind) && n.ev !== last?.id && w.day - n.day < 30 && isHeadline(w, n)).slice(0, 3);
  return { last, next, news };
}

const HOW: Record<string, string> = { KO: "KO", TKO: "TKO", SUB: "Sub", DEC: "Dec", DRAW: "Draw", NC: "NC", DQ: "DQ" };

function Done({ w, b }: { w: World; b: Bout }) {
  const r = b.res!;
  const [x, y] = r.winner === "b" ? [b.b, b.a] : [b.a, b.b];
  return (
    <Link to={`/event/${b.ev}`} className="ws-i">
      <b>{w.fighters[x]?.surname}</b><em>{HOW[r.method]}{r.method !== "DEC" && r.method !== "DRAW" ? ` ${r.round}` : ""}</em>
      <span className={r.winner ? "off" : undefined}>{w.fighters[y]?.surname}</span>
    </Link>
  );
}

function Ahead({ w, b }: { w: World; b: Bout }) {
  const o = oddsOf(b);
  return (
    <Link to={`/event/${b.ev}`} className="ws-i">
      <span>{w.fighters[b.a]?.surname}</span><em>{o?.a}</em>
      <span>{w.fighters[b.b]?.surname}</span><em>{o?.b}</em>
    </Link>
  );
}

export function ScoreStrip({ w }: { w: World }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const s = useMemo(() => cards(w), [w, w.day, w.news.length]);
  if (!s.last && !s.next) return null;
  const done = s.last ? fights(w, s.last).filter((b) => b.res) : [];
  const next = s.next ? fights(w, s.next) : [];
  // What fits, in the order it matters: a result, the next main event, a headline, and round again.
  const phone = width > 0 && width < 620;
  const n = { done: 0, next: 0, news: 0 };
  const have = { done: done.length, next: next.length, news: s.news.length };
  const cost = { done: 142, next: 142, news: 236 };
  let room = phone ? 0 : width - (s.last ? 138 : 0) - (s.next ? 150 : 0);
  for (const k of ["done", "next", "done", "news", "next", "done", "news", "next", "done", "news", "next", "done"] as const) {
    if (n[k] >= have[k] || cost[k] > room) continue;
    n[k]++;
    room -= cost[k];
  }
  if (phone) Object.assign(n, { done: Math.min(1, have.done), next: Math.min(1, have.next), news: 0 });
  // What's left over goes to every one of them alike.
  const spare = phone ? 0 : Math.max(0, Math.floor(room / Math.max(1, n.done + n.next + n.news)));
  const block = (ev: MMAEvent, line: string, items: ReactNode[]) => (
    <section key={ev.id}>
      <Link to={`/event/${ev.id}`} className="ws-h"><b>{ev.name.replace(/:.*$/, "")}</b><span>{line}</span></Link>
      {items}
    </section>
  );
  return (
    <div className="ws" aria-label="Scores and what's next">
      <div className={`ws-in${phone ? " phone" : ""}`} ref={box} style={{ "--spare": `${spare}px` } as CSSProperties}>
        {width > 0 && s.last && done.length > 0 && block(s.last, `Final, ${fmtDate(s.last.day, { year: false })}`, done.slice(0, n.done).map((b) => <Done key={b.id} w={w} b={b} />))}
        {width > 0 && s.next && block(s.next, s.next.day === w.day ? "Tonight" : fmtDate(s.next.day, { year: false, dow: true }), next.slice(0, n.next).map((b) => <Ahead key={b.id} w={w} b={b} />))}
        {n.news > 0 && (
          <section>
            {s.news.slice(0, n.news).map((x) => (
              <Link key={x.id} to={x.ev ? `/event/${x.ev}` : "/news"} className="ws-n"><span>{x.text}</span></Link>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
