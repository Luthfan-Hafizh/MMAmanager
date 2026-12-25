// Every fight: year by year at a glance, who has been met more than once, and the whole record in
// one table, this world's fights first and the real ones under them.

import { Fragment, useState } from "react";
import { clock, fmtDate, fmtLong, yearOf } from "../../core/time";
import { plural } from "../../core/util";
import type { Fighter, World } from "../../model/types";
import { useHistory, type FighterHistory } from "../../state/history";
import { useWorld } from "../../state/store";
import { boutsOf, fullName, resultFor } from "../../world/core";
import { PROMOTIONS } from "../../data/promotions";
import { Empty, FighterLink, Panel, Seg } from "../components";
import { go, Link, useVisit } from "../router";
import { useMedia } from "../screen";
import { FightRow } from "./overview";
import { everyFight, realFights, worldFights, type PastFight } from "./record";

const WORD = { W: "Beat", L: "Lost to", D: "Drew with", NC: "No contest with" } as const;

/** Every fight as a square on its year, stacked: the shape of the career. One under the pointer says itself below. */
function Years({ w, f, fights }: { w: World; f: Fighter; fights: PastFight[] }) {
  const [at, setAt] = useState<string | null>(null);
  const dated = fights.filter((x) => !x.undated);
  if (dated.length < 3) return null;
  const from = yearOf(dated[dated.length - 1].day);
  const to = Math.max(yearOf(dated[0].day), f.status === "retired" && f.retired ? yearOf(f.retired) : yearOf(w.day));
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const on = dated.find((x) => x.key === at) ?? dated[0];
  return (
    <Panel title="Year by year" hint={`${plural(fights.length, "fight")} since ${from}`}>
      <div className="fp-years" style={{ "--years": years.length } as React.CSSProperties} onPointerLeave={() => setAt(null)}>
        {years.map((y, i) => {
          const list = dated.filter((x) => yearOf(x.day) === y);
          return (
            <div key={y} className="fp-year">
              {list.map((x) => (
                <button
                  key={x.key} type="button" className={`${x.r}${x.belt ? " belt" : ""}${x.key === on.key && at ? " on" : ""}`}
                  aria-label={`${fmtDate(x.day)}: ${WORD[x.r].toLowerCase()} ${x.opp}, ${x.how}`}
                  onPointerEnter={() => setAt(x.key)} onFocus={() => setAt(x.key)}
                  onClick={() => (x.to ? go(x.to) : x.oid && w.fighters[x.oid] ? go(`/fighter/${x.oid}`) : setAt(x.key))}
                >{x.r === "NC" ? "N" : x.r}</button>
              ))}
              <span className={years.length > 12 && i % 2 && i !== years.length - 1 ? "odd" : undefined}>{y}</span>
            </div>
          );
        })}
      </div>
      <p className="fp-years-say" aria-live="polite"><b>{WORD[on.r]} {on.opp}</b> {on.how}{on.fin && on.round ? `, round ${on.round}` : ""}. <span>{fmtDate(on.day)}, {on.ev}{on.belt ? ", for a belt" : ""}</span></p>
    </Panel>
  );
}

/** Who has been met, and how it stands between them: the ones met more than once, or lost to. */
function Rivals({ w, f }: { w: World; f: Fighter }) {
  const met = new Map<string, { w: number; l: number; d: number }>();
  for (const id of f.bouts) {
    const b = w.bouts[id];
    if (!b || b.status !== "done") continue;
    const opp = b.a === f.id ? b.b : b.a;
    const r = resultFor(b, f.id);
    const cur = met.get(opp) ?? { w: 0, l: 0, d: 0 };
    if (r === "W") cur.w++;
    else if (r === "L") cur.l++;
    else cur.d++;
    met.set(opp, cur);
  }
  const rows = [...met.entries()].filter(([, v]) => v.w + v.l + v.d > 1 || v.l > 0).slice(-8).reverse();
  if (!rows.length) return null;
  return (
    <Panel title="Rivals" hint="Met more than once, or lost to">
      <div className="fp-rivals">
        {rows.map(([id, v]) => (
          <div key={id} className="list-row"><FighterLink w={w} id={id} rank /><b className="num">{v.w}-{v.l}{v.d ? `-${v.d}` : ""}</b></div>
        ))}
      </div>
    </Panel>
  );
}

type Show = "all" | "W" | "L" | "fin" | "belt";
const SHOWS: [Show, string][] = [["all", "All"], ["W", "Wins"], ["L", "Losses"], ["fin", "Finishes"], ["belt", "Big fights"]];
const shows = (x: PastFight, s: Show) => s === "all" || (s === "W" || s === "L" ? x.r === s : s === "fin" ? x.fin : x.belt || !!x.stake);

/** The real record as it stood when the world began: today's, less the world's own fights. */
function recordBefore(w: World, f: Fighter): string {
  const r = { ...f.rec };
  for (const b of boutsOf(w, f)) {
    if (b.status !== "done" || !b.res || PROMOTIONS[b.promo]?.tier === "amateur") continue;
    const x = resultFor(b, f.id);
    if (x === "W") r.w--;
    else if (x === "L") r.l--;
    else if (x === "D") r.d--;
  }
  return `${r.w}-${r.l}${r.d ? `-${r.d}` : ""}`;
}

/** Where the real record comes from, for the line that opens it. */
function source(hist: FighterHistory): React.ReactNode {
  const n = plural(hist.rows.length, "fight");
  if (hist.ev) return <>{n} in the {hist.ev.split(",").map((p) => (p === "ufc" ? "UFC" : p === "pfl" ? "PFL" : "Bellator")).join(" and ")}, from Wikipedia's event pages (CC BY-SA 4.0); fights elsewhere aren't listed</>;
  return <>{n} from <a href={`https://${hist.pl ? "pl" : "en"}.wikipedia.org/wiki/${encodeURIComponent((hist.pl ?? hist.title).replace(/ /g, "_"))}`} target="_blank" rel="noreferrer">{hist.pl ? "the Polish Wikipedia" : "Wikipedia"}</a> (CC BY-SA 4.0){hist.off ? "; a few may be missing" : ""}</>;
}

export function Fights({ f }: { f: Fighter }) {
  const w = useWorld();
  const hist = useHistory(f.id, f.real, w.start);
  const [show, setShow] = useVisit<Show>(`fighter.fights:${f.id}`, "all");
  const narrow = useMedia("(max-width: 640px)");
  const here = worldFights(w, f);
  const real = realFights(hist);
  const all = [...here, ...real];
  const rows = all.filter((x) => shows(x, show));
  const firstReal = rows.findIndex((x) => x.real);
  const cols = 8;
  const before = f.real && f.rec.w + f.rec.l + f.rec.d > 0 ? recordBefore(w, f) : null;
  return (
    <div className="stack">
      <Years w={w} f={f} fights={everyFight(w, f, hist)} />
      <Rivals w={w} f={f} />
      <Panel
        title="Every fight" hint={f.real && hist === undefined ? "Loading the real record…" : here.length ? `${plural(here.length, "fight")} in this world` : "None in this world yet"}
        acts={all.length > 2 ? <Seg<Show> value={show} onChange={setShow} options={SHOWS.map(([v, l]) => ({ v, label: `${l} ${all.filter((x) => shows(x, v)).length}` }))} /> : undefined}
      >
        {rows.length === 0 ? (
          <Empty title={all.length ? "None of those" : "No fights yet"} />
        ) : narrow ? (
          rows.map((x, i) => (
            <Fragment key={x.key}>
              {i === firstReal && <p className="fp-era"><b>Before this world</b>{before ? ` ${before}. ` : " "}{hist ? source(hist) : ""}</p>}
              <FightRow w={w} x={x} full />
            </Fragment>
          ))
        ) : (
          <div className="tbl-wrap stick">
            <table className="tbl fp-all">
              <thead><tr><th>Date</th><th>Opponent</th><th>Result</th><th>How</th><th className="c">Round</th><th className="c">Time</th><th>Card</th><th>What it was for</th></tr></thead>
              <tbody>
                {rows.map((x, i) => [
                  i === firstReal && firstReal >= 0 ? (
                    <tr key="era" className="era"><td colSpan={cols}><b>Before this world</b><span>{before ? `${before}: ` : ""}{hist ? source(hist) : ""}</span></td></tr>
                  ) : null,
                  <tr key={x.key} className={x.real ? "past" : undefined}>
                    <td className="nowrap">{x.undated ? "" : fmtDate(x.day)}</td>
                    <td>{x.oid && w.fighters[x.oid] ? <FighterLink w={w} id={x.oid} /> : <b>{x.opp}</b>}{x.b?.shortNotice && x.b.sub === f.id ? <div className="tiny dim">Short notice</div> : null}{x.amateur && !f.amateur ? <div className="tiny dim">Amateur</div> : null}</td>
                    <td><span className="form"><i className={x.r}>{x.r === "NC" ? "N" : x.r}</i></span></td>
                    <td>{x.how}</td>
                    <td className="c">{x.round ?? ""}</td>
                    <td className="c">{typeof x.time === "number" ? clock(x.time) : x.time ?? ""}</td>
                    <td className="small">{x.to ? <Link to={x.to} className="link">{x.ev}</Link> : x.ev}</td>
                    <td className="small">
                      {x.stake && <span className={`badge${x.b?.kind === "bmf" ? " bmf" : x.belt ? " gold" : ""}`}>{x.stake}</span>}
                      {x.note && <div className="muted">{x.note}</div>}
                    </td>
                  </tr>,
                ])}
              </tbody>
            </table>
          </div>
        )}
        {f.real && hist === null && before && (
          <p className="small muted" style={{ marginTop: 14 }}>The fight-by-fight record from before this world isn't available for {fullName(f)}: {before} as of {fmtLong(w.start)}, and the totals above are the real ones.</p>
        )}
      </Panel>
    </div>
  );
}
