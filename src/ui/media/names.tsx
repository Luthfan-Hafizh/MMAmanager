// Who's worth calling out, the best first: a fight that can be made, that the fans would take
// seriously, with somebody who might say yes. The words themselves are on the call-out's own page.

import { useState } from "react";
import { wordsFor } from "../../career/clientwords";
import { assists } from "../../career/difficulty";
import { callNames, howTheyAre, type CallName } from "../../career/feud";
import { seriesOf } from "../../career/rivals";
import { calloutCheck } from "../../career/social";
import { fmtDate } from "../../core/time";
import { countWord, pct } from "../../core/util";
import { PROMOTIONS } from "../../data/promotions";
import type { Fighter, World } from "../../model/types";
import { amRankOf } from "../../world/amateur";
import { amRecordText, rankLabel, rankOf, signedFight } from "../../world/core";
import { Empty, Flag, Panel } from "../components";
import { Link } from "../router";

const callPath = (w: World, f: Fighter, t: Fighter) => `/media/callout/${t.id}${w.career.fighters.length > 1 ? `/${f.id}` : ""}`;

/** Why this name, in a line: where they stand from where you do, and what they're coming off. */
export function callLine(w: World, f: Fighter, x: CallName): string {
  const { t, ck } = x;
  if (ck.bmf) return "Holds the BMF title: a call for the belt";
  if (!ck.credible) return "Too big a jump today: the fans would laugh";
  const am = t.amateur && t.promo === f.promo ? amRankOf(w, t) : null;
  if (t.amateur && t.promo === f.promo) return `${am?.champ ? "The circuit's champion" : am?.rank ? `Number ${am.rank} on your circuit` : "Unranked on your circuit"}, ${amRecordText(t)}`;
  if (!ck.bookable) return t.promo ? `Talk and heat only: fights for ${PROMOTIONS[t.promo].short}` : "Talk and heat only: no promotion";
  const me = rankOf(w, f) ?? 16;
  const gap = me - (x.rank ?? 16);
  const met = seriesOf(w, f.id, t.id);
  const place =
    x.rank === 0 ? "The belt"
    : met.l > met.w ? "A loss to avenge"
    : me === 0 ? (x.rank && x.rank <= 5 ? "A challenger for your belt" : "Not in line for your belt yet")
    : x.rank === null ? "Unranked"
    : gap > 0 ? `${countWord(gap)} ${gap === 1 ? "place" : "places"} above you`
    : gap < 0 ? `${countWord(-gap)} ${gap === -1 ? "place" : "places"} below you` : "Level with you";
  const b = signedFight(w, t);
  const form = b ? `fighting on ${fmtDate(b.day, { year: false })}` : t.streak >= 3 ? `on a run of ${t.streak}` : t.streak <= -2 ? `on ${countWord(-t.streak).toLowerCase()} losses in a row` : t.streak < 0 ? "coming off a loss" : t.streak > 0 ? "coming off a win" : "nothing booked";
  return `${place}, ${form}${x.heat >= 20 ? `. Heat ${x.heat} between you` : ""}`;
}

export function NamesPanel({ w, f }: { w: World; f: Fighter }) {
  const [all, setAll] = useState(false);
  if (f.status !== "active") return null;
  const list = callNames(w, f);
  const show = assists(w).odds;
  // Said to anybody, the reason is the same: a few days' quiet after the last one.
  const wait = list.length ? calloutCheck(w, f, list[0].t).why : undefined;
  const cut = all ? list : list.slice(0, 5);
  const say = wordsFor(w, f);
  const drawn = f.amateur;
  return (
    <Panel title="Call someone out" hint={show && !wait ? "The best ones first, with the chance of a yes" : "The best ones first"}>
      {!list.length && <Empty title="Nobody to call out">Get into a promotion and the names come.</Empty>}
      {(wait || drawn) && <p className="md-wait">{wait ?? "Amateur bouts are drawn, not asked for: this is talk, and it brings heat and followers."}</p>}
      <ul className="bt-names md-names">
        {cut.map((x) => {
          const am = x.t.amateur ? amRankOf(w, x.t) : null;
          const label = am ? (am.champ ? "C" : am.rank ? `#${am.rank}` : "") : x.rank === null ? "" : rankLabel(w, x.t);
          return (
            <li key={x.t.id}>
              <Link to={wait ? `/fighter/${x.t.id}` : callPath(w, f, x.t)}>
                <span className={`bt-rank${label === "C" ? " gold" : ""}`}>{label || "–"}</span>
                <span className="bt-who"><strong><Flag code={x.t.country} /> {x.t.first} {x.t.surname}</strong><span>{say(callLine(w, f, x))}</span></span>
                {!wait && <em className={x.ck.credible && x.yes >= 0.4 ? "good" : undefined}>{show && x.ck.credible ? `${pct(x.yes)} yes` : ""}</em>}
                {!wait && <span className="md-go">Call out</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      {list.length > 5 && <button className="textlink md-more" onClick={() => setAll(!all)}>{all ? "Fewer names" : `${list.length - 5} more names`}</button>}
    </Panel>
  );
}

/** On another fighter's page: what calling them out would be worth, and the way to it. */
export function CallOutPanel({ w, f, target }: { w: World; f: Fighter; target: Fighter }) {
  if (f.status !== "active") return null;
  const ck = calloutCheck(w, f, target);
  return (
    <Panel title={`Call out ${target.surname}`} jump="Call someone out">
      {ck.ok ? (
        <>
          <p className="md-how">{howTheyAre(w, f, target)}</p>
          <ul className="ck">
            <li className={ck.credible ? "ok" : "no"}>{ck.credible ? "The fans will take it seriously" : "Too big a jump: the fans will laugh"}</li>
            <li className={ck.bookable ? "ok" : "info"}>{ck.bookable ? "The matchmaker can make this fight" : f.amateur && target.promo === f.promo ? "Amateur bouts are drawn: talk only" : "Another promotion or division: talk only"}</li>
            {ck.bmf && <li className="ok">A call for the BMF title</li>}
          </ul>
          <Link to={callPath(w, f, target)} className="btn">Say it in public</Link>
        </>
      ) : (
        <p className="small">{ck.why}</p>
      )}
    </Panel>
  );
}
