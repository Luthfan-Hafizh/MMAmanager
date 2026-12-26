// The two corners on a strip, the same over all four of the fight's pages: the names, the records, the
// days left between them, and the bookmakers' line as the split of one bar, red and blue. Under it
// each page gives its own answer.

import type { Bout, Fighter, World } from "../../model/types";
import { fmtDate } from "../../core/time";
import { noticeText } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { cardStanding } from "../../world/amateur";
import { isBeltFight, stakeFor } from "../../world/belts";
import { nameLines } from "../../world/core";
import { moneyline, oddsOf } from "../../world/odds";
import { billNo, seriesLine, storyLabel } from "../../world/stories";
import { awayText, boutLimit, limitText } from "../../career/shortnotice";
import { Link } from "../router";

export function FightStrip({ w, f, opp, b }: { w: World; f: Fighter; opp: Fighter; b: Bout }) {
  const ev = w.events[b.ev];
  const days = b.day - w.day;
  const mine = b.a === f.id ? "a" : "b";
  const odds = oddsOf(b);
  const p = b.odds === undefined ? null : mine === "a" ? b.odds : 1 - b.odds;
  const moved = b.open !== undefined && b.odds !== undefined && Math.abs(b.open - b.odds) >= 0.01 ? (mine === "a" ? b.open : 1 - b.open) : null;
  const away = awayText(f, b.div);
  const stake = isBeltFight(b) ? stakeFor(w, b, f.id, true) : null;
  const story = storyLabel(b, w);
  const series = seriesLine(w, b);
  const corner = (x: Fighter, side: "a" | "b") => {
    const s = cardStanding(w, x, ev?.promo);
    return (
      <div className={`fs-c ${side}`}>
        <Link to={`/fighter/${x.id}`}>{nameLines(x).last}</Link>
        <span>{s.rec}{s.am ? " amateur" : ""}{s.rank ? <> · {s.rank}</> : null}</span>
      </div>
    );
  };
  return (
    <section className="fs" aria-label={`${f.surname} against ${opp.surname}`}>
      <div className="wrap">
        <div className="fs-row">
          {corner(f, "a")}
          <div className="fs-m">
            <b>{days <= 0 ? "Tonight" : days}</b>
            <span>{days <= 0 ? ev?.city : `${days === 1 ? "day to go" : "days to go"}, ${fmtDate(b.day, { dow: true, year: false })}`}</span>
          </div>
          {corner(opp, "b")}
        </div>
        <div className="fs-line" aria-hidden="true"><i style={{ width: `${Math.round((p ?? 0.5) * 100)}%` }} /></div>
        <div className="fs-foot">
          {odds && p !== null && (
            <span className="fs-o a" title="What the bookmakers' line says, as a chance to win">
              <b>{mine === "a" ? odds.a : odds.b}</b> {Math.round(p * 100)}%{moved !== null && <i> opened {moneyline(moved)}</i>}
            </span>
          )}
          <p>
            {stake && <span className={`tag ${b.kind === "bmf" ? "bmf" : "gold"}`}>{stake}</span>}
            {b.farewell === f.id ? <span className="tag gold">Farewell fight</span> : story ? <span className="tag">{story}</span> : null}
            {ev && <><Link to={`/event/${ev.id}`} className="link">{ev.name}</Link>{billNo(w, b)} · {ev.venue}, {ev.city} · </>}
            {b.rounds} × {b.roundSec / 60} min · {b.limit ? `${b.limit} lb catchweight` : `${DIVISIONS[b.div].name}, ${limitText(b.div, boutLimit(b))}${away ? `, ${away}` : ""}`}
            {b.shortNotice && b.sub === f.id ? ` · stepped in on ${b.notice !== undefined ? noticeText(b.notice) : "short notice"}` : b.shortNotice ? " · new opponent on short notice" : ""}
            {series && <> · {series}</>}
          </p>
          {odds && p !== null && <span className="fs-o b"><b>{mine === "a" ? odds.b : odds.a}</b> {Math.round((1 - p) * 100)}%</span>}
        </div>
      </div>
    </section>
  );
}
