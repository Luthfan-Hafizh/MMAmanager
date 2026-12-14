// Since you were away: after a skip, one page with what happened — the fights, the fighters
// before and after, the money and the headlines — instead of a long message in the inbox.

import { fmtDate } from "../../core/time";
import { money } from "../../core/util";
import { readAway } from "../../career/skip";
import { blocking } from "../../career/inbox";
import { useWorld } from "../../state/store";
import { fullName } from "../../world/core";
import { DIVISIONS } from "../../data/divisions";
import { Link } from "../router";
import { Empty, Ovr, Panel } from "../components";
import { followedResults, followLine, followWhere } from "../../career/follow";

const METHOD: Record<string, string> = { KO: "KO", TKO: "TKO", SUB: "submission", DEC: "decision", DQ: "disqualification", NC: "no contest", DRAW: "draw" };

export function Away({ id }: { id?: string }) {
  const w = useWorld();
  const m = w.inbox.find((x) => x.id === id);
  const a = readAway(m?.data);
  if (!m || !a) return <Empty title="No summary here">Skip ahead from the Skip menu and the summary opens here.</Empty>;
  const days = a.to - a.from;
  const mine = new Set(a.f.map((x) => x.id));
  const fights = Object.values(w.bouts)
    .filter((b) => b.res && b.day > a.from && b.day <= a.to && (mine.has(b.a) || mine.has(b.b)))
    .sort((x, y) => x.day - y.day);
  const news = w.news.filter((n) => n.day > a.from && n.day <= a.to && (n.big || n.fighters?.some((f) => mine.has(f)))).slice(0, 10);
  const dm = a.money[1] - a.money[0];
  const waiting = blocking(w).filter((x) => !x.past);
  const rankText = (r: number | null) => (r === null ? "unranked" : r === 0 ? "champion" : `#${r}`);
  // The fighters the player follows: how they did in these days.
  const theirs = followedResults(w, a.from, a.to);
  return (
    <div className="away stack">
      <div className="away-head">
        <div className="away-days"><b>{days}</b><span>days on</span></div>
        <div>
          <div className="label">{fmtDate(a.from)} → {fmtDate(a.to)}</div>
          <p className="away-why">{/^d+ days$/.test(a.why) ? `The full ${a.why}: nothing stopped the clock.` : `Stopped: ${a.why}.`}</p>
        </div>
        <div className={`away-money ${dm >= 0 ? "good" : "bad"}`}>
          <span className="label">Money</span>
          <b>{dm >= 0 ? "+" : "−"}{money(Math.abs(dm))}</b>
          <span className="small">now {money(a.money[1])}</span>
        </div>
      </div>

      {waiting.length > 0 && (
        <div className="next-decision">
          <span>{waiting.length === 1 ? "A decision is waiting" : `${waiting.length} decisions are waiting`}: <b>{waiting[0].subject}</b></span>
          <Link to={`/inbox/${waiting[0].id}`} className="btn primary sm">Answer it</Link>
        </div>
      )}

      <Panel title={a.f.length === 1 ? "Your fighter" : "Your fighters"}>
        <div className="away-fighters">
          {a.f.map(({ id: fid, was, now }) => {
            const f = w.fighters[fid];
            if (!f) return null;
            const dOvr = now.ovr - was.ovr;
            const dPop = Math.round(now.pop - was.pop);
            const rankUp = was.rank !== now.rank;
            return (
              <Link key={fid} to={`/fighter/${fid}`} className="away-f">
                <div className="away-f-h">
                  <Ovr v={now.ovr} sm />
                  <div>
                    <div className="away-f-name">{fullName(f)}</div>
                    <div className="small dim">{DIVISIONS[f.div].name}</div>
                  </div>
                </div>
                <dl className="away-deltas">
                  <div><dt>Record</dt><dd>{was.rec === now.rec ? now.rec : <>{was.rec} <i>→</i> <b>{now.rec}</b></>}</dd></div>
                  <div><dt>Rank</dt><dd>{rankUp ? <>{rankText(was.rank)} <i>→</i> <b>{rankText(now.rank)}</b></> : rankText(now.rank)}</dd></div>
                  <div><dt>Overall</dt><dd className={dOvr >= 0.3 ? "good" : dOvr <= -0.3 ? "bad" : ""}>{Math.abs(dOvr) < 0.05 ? "—" : `${dOvr > 0 ? "+" : ""}${dOvr.toFixed(1)}`}</dd></div>
                  <div><dt>Popularity</dt><dd className={dPop > 0 ? "good" : dPop < 0 ? "bad" : ""}>{dPop === 0 ? "—" : `${dPop > 0 ? "+" : ""}${dPop}`}</dd></div>
                </dl>
              </Link>
            );
          })}
        </div>
      </Panel>

      {fights.length > 0 && (
        <Panel title="Fights" hint={`${fights.length} in these ${days} days`} flush>
          {fights.map((b) => {
            const me = mine.has(b.a) ? b.a : b.b;
            const side = me === b.a ? "a" : "b";
            const opp = w.fighters[me === b.a ? b.b : b.a];
            const r = b.res!;
            const out = r.winner === null ? "D" : r.winner === side ? "W" : "L";
            return (
              <Link key={b.id} to={`/event/${b.ev}`} className="list-row away-fight">
                <span className={`away-wl ${out === "W" ? "w" : out === "L" ? "l" : ""}`}>{out}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div><b>{fullName(w.fighters[me])}</b> vs {opp ? fullName(opp) : "?"}</div>
                  <div className="small dim">{METHOD[r.method] ?? r.method}{r.method !== "DEC" && r.round ? `, round ${r.round}` : ""} · {w.events[b.ev]?.name ?? ""} · {fmtDate(b.day)}</div>
                </div>
              </Link>
            );
          })}
        </Panel>
      )}

      {theirs.length > 0 && (
        <Panel title="Fighters you follow" hint={`${theirs.length} ${theirs.length === 1 ? "fight" : "fights"}`} flush>
          {theirs.slice(0, 12).map(({ f, b }) => {
            const won = b.res && b.res.winner !== null && b.res.method !== "NC" && b.res.winner === (b.a === f.id ? "a" : "b");
            const lost = b.res && b.res.winner !== null && b.res.method !== "NC" && !won;
            return (
              <Link key={b.id} to={`/event/${b.ev}`} className="list-row away-fight">
                <span className={`away-wl ${won ? "w" : lost ? "l" : ""}`}>{won ? "W" : lost ? "L" : b.res?.method === "NC" ? "NC" : "D"}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div><b>{fullName(f)}</b> · {followLine(w, f, b)}</div>
                  <div className="small dim">{followWhere(f)} · {w.events[b.ev]?.name ?? ""} · {fmtDate(b.day)}</div>
                </div>
              </Link>
            );
          })}
        </Panel>
      )}

      <Panel title="Headlines" flush>
        {news.length === 0 ? (
          <Empty title="A quiet stretch" />
        ) : (
          news.map((n) => (
            <div key={n.id} className="list-row away-news">
              <span className="small dim" style={{ width: 56, flex: "none" }}>{fmtDate(n.day, { year: false })}</span>
              <span>{n.text}</span>
            </div>
          ))
        )}
      </Panel>

      <div className="row">
        <Link to={`/inbox/${m.id}`} className="btn">The note in the inbox</Link>
        {a.msgs > 0 && <Link to="/inbox" className="btn">{a.msgs} new message{a.msgs === 1 ? "" : "s"}</Link>}
        <Link to="/news" className="btn ghost">All the news</Link>
      </div>
    </div>
  );
}
