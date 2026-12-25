// After a skip: how long it was, what stopped it, and what it changed. The fights, the fighters before
// and after, the money and the headlines on one page, instead of a long message in the inbox.

import { fmtDate } from "../../core/time";
import { money, plural } from "../../core/util";
import { readAway, type AwayData } from "../../career/skip";
import { blocking } from "../../career/inbox";
import { followedResults, followLine, followWhere } from "../../career/follow";
import { DIVISIONS } from "../../data/divisions";
import type { Bout, World } from "../../model/types";
import { useWorld } from "../../state/store";
import { fullName } from "../../world/core";
import { Band, Fig, Figs } from "../art";
import { Empty, Panel } from "../components";
import { TopStories } from "../homeparts";
import { Link } from "../router";

const METHOD: Record<string, string> = { KO: "KO", TKO: "TKO", SUB: "submission", DEC: "decision", DQ: "disqualification", NC: "no contest", DRAW: "draw" };

/** W, L, D or NC, from one side of a finished fight. */
function outcome(b: Bout, id: string): "W" | "L" | "D" | "NC" {
  const r = b.res!;
  return r.method === "NC" ? "NC" : r.winner === null ? "D" : r.winner === (b.a === id ? "a" : "b") ? "W" : "L";
}

/** One result: the letter, the fight, and where and how. */
function ResultRow({ w, b, out, children, where }: { w: World; b: Bout; out: string; children: React.ReactNode; where?: string }) {
  return (
    <Link to={`/event/${b.ev}`} className="list-row">
      <span className="form"><i className={out}>{out === "NC" ? "N" : out}</i></span>
      <span className="aw-r">
        <span>{children}</span>
        <small>{[where, w.events[b.ev]?.name, fmtDate(b.day)].filter(Boolean).join(" · ")}</small>
      </span>
    </Link>
  );
}

const rankText = (r: number | null) => (r === null ? "Unranked" : r === 0 ? "Champion" : `#${r}`);

/** What it was, and what it is now: one figure where nothing changed. */
function Change({ was, now, tone }: { was: string; now: string; tone?: string }) {
  return was === now ? <td>{now}</td> : <td><s>{was}</s> <b className={tone}>{now}</b></td>;
}

function Fighters({ w, a }: { w: World; a: AwayData }) {
  return (
    <div className="tbl-wrap">
      <table className="tbl aw-t">
        <thead><tr><th>{w.career.mode === "manager" ? "Client" : "Fighter"}</th><th>Record</th><th>Rank</th><th>Overall</th><th>Popularity</th></tr></thead>
        <tbody>
          {a.f.map(({ id, was, now }) => {
            const f = w.fighters[id];
            if (!f) return null;
            const up = (x: number, y: number) => (y > x ? "good" : "bad");
            // Unranked is under every number, and the champion over them.
            const place = (r: number | null) => (r === null ? 99 : r);
            return (
              <tr key={id}>
                <td><Link to={`/fighter/${id}`} className="link"><b>{fullName(f)}</b></Link> <span className="small dim">{DIVISIONS[f.div].name}</span></td>
                <Change was={was.rec} now={now.rec} />
                <Change was={rankText(was.rank)} now={rankText(now.rank)} tone={up(place(now.rank), place(was.rank))} />
                <Change was={was.ovr.toFixed(1)} now={now.ovr.toFixed(1)} tone={up(was.ovr, now.ovr)} />
                <Change was={String(Math.round(was.pop))} now={String(Math.round(now.pop))} tone={up(was.pop, now.pop)} />
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Away({ id }: { id?: string }) {
  const w = useWorld();
  const m = w.inbox.find((x) => x.id === id);
  const a = readAway(m?.data);
  if (!m || !a)
    return (
      <>
        <Band size="md" title="Nothing skipped" sub="Skip ahead from the menu beside Continue, and what happened is told here." />
        <div className="wrap page-body"><Link to="/" className="btn">Back to today</Link></div>
      </>
    );
  const days = a.to - a.from;
  const mine = new Set(a.f.map((x) => x.id));
  const fights = Object.values(w.bouts)
    .filter((b) => b.res && b.day > a.from && b.day <= a.to && (mine.has(b.a) || mine.has(b.b)))
    .sort((x, y) => x.day - y.day);
  const news = w.news.filter((n) => n.day > a.from && n.day <= a.to && (n.big || n.fighters?.some((f) => mine.has(f)))).slice(0, 7);
  const dm = a.money[1] - a.money[0];
  const waiting = blocking(w).filter((x) => !x.past);
  // The fighters the player follows: how they did in these days.
  const theirs = followedResults(w, a.from, a.to);
  const won = fights.filter((b) => outcome(b, mine.has(b.a) ? b.a : b.b) === "W").length;
  const quiet = !fights.length && !theirs.length;
  const lost = fights.filter((b) => outcome(b, mine.has(b.a) ? b.a : b.b) === "L").length;
  return (
    <>
      <Band
        eyebrow={`${fmtDate(a.from)} to ${fmtDate(a.to)}`}
        title={`${plural(days, "day")} on`}
        sub={/^\d+ days$/.test(a.why) ? "Nothing stopped the clock." : `The clock stopped: ${a.why}.`}
        right={
          <div className="aw-go">
            {waiting.length > 0 ? (
              <>
                <Link to={`/inbox/${waiting[0].id}`} className="btn primary lg">{waiting.length === 1 ? "Answer it" : `Answer ${waiting.length} messages`}</Link>
                <p>{waiting[0].subject}</p>
              </>
            ) : (
              <Link to="/" className="btn primary lg">Back to today</Link>
            )}
            {a.msgs > 0 && <Link to="/inbox" className="textlink">{plural(a.msgs, "new message")}</Link>}
          </div>
        }
      >
        <Figs>
          {fights.length > 0 && <Fig n={`${won}–${lost}`} k={plural(fights.length, "fight")} tone={won > lost ? "good" : lost > won ? "bad" : undefined} />}
          {Math.abs(dm) >= 1 ? <Fig n={`${dm > 0 ? "+" : "−"}${money(Math.abs(dm))}`} k={`Money, now ${money(a.money[1])}`} tone={dm > 0 ? "good" : "bad"} /> : <Fig n={money(a.money[1])} k="In the bank, as it was" />}
          {a.f.length === 1 && a.f[0].was.rank !== a.f[0].now.rank && <Fig n={rankText(a.f[0].now.rank)} k={`It was ${rankText(a.f[0].was.rank).replace(/^U/, "u").replace(/^C/, "c")}`} />}
        </Figs>
      </Band>
      <div className="wrap page-body">
        {/* With no results to tell, the news takes the width. */}
        <div className={quiet ? "stack" : "grid"}>
          <div className={quiet ? undefined : "c7 stack"}>
            <Panel title={w.career.mode === "manager" ? "Your clients, before and after" : "Before and after"}><Fighters w={w} a={a} /></Panel>
            {fights.length > 0 && (
              <Panel title={fights.length === 1 ? "The fight" : "The fights"}>
                {fights.map((b) => {
                  const me = mine.has(b.a) ? b.a : b.b;
                  const opp = w.fighters[me === b.a ? b.b : b.a];
                  const r = b.res!;
                  return (
                    <ResultRow key={b.id} w={w} b={b} out={outcome(b, me)} where={`${(METHOD[r.method] ?? r.method).replace(/^./, (c) => c.toUpperCase())}${r.method !== "DEC" && r.method !== "DRAW" && r.round ? `, round ${r.round}` : ""}`}>
                      <b>{fullName(w.fighters[me])}</b> vs {opp ? fullName(opp) : "?"}
                    </ResultRow>
                  );
                })}
              </Panel>
            )}
            {theirs.length > 0 && (
              <Panel title="Fighters you follow" hint={plural(theirs.length, "fight")}>
                {theirs.slice(0, 12).map(({ f, b }) => (
                  <ResultRow key={b.id} w={w} b={b} out={b.res ? outcome(b, f.id) : "D"} where={followWhere(f)}><b>{fullName(f)}</b> · {followLine(w, f, b)}</ResultRow>
                ))}
              </Panel>
            )}
          </div>
          <div className={quiet ? undefined : "c5 stack"}>
            {news.length > 0 ? <TopStories w={w} items={news} title="Meanwhile" narrow={!quiet} /> : <Panel title="Meanwhile"><Empty title="A quiet stretch">Nothing in these days made the front pages.</Empty></Panel>}
          </div>
        </div>
      </div>
    </>
  );
}
