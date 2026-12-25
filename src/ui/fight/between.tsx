// The fight page with nothing booked: whom the matchmaker would look at next, which cards an offer
// could still come for, and what the last one left (career/between.ts). Nothing here changes the world.

import type { Fighter, World } from "../../model/types";
import { fmtDate, ymd, MONTHS } from "../../core/time";
import { plural } from "../../core/util";
import { PROMOTIONS } from "../../data/promotions";
import { likelyNext, nextDoors } from "../../career/between";
import { readerWords } from "../../career/clientwords";
import { methodPhrase } from "../../engine/sim";
import { cardStanding } from "../../world/amateur";
import { daysSinceFight, fullName, lastBout, resultFor, ringRust } from "../../world/core";
import { Flag, Form, Panel } from "../components";
import { Link } from "../router";

const WORD: Record<string, string> = { W: "Won", L: "Lost", D: "Drew", NC: "No contest" };

/** The names, best fit first, each with why and whether they're free. */
function Names({ w, f }: { w: World; f: Fighter }) {
  const list = likelyNext(w, f);
  if (!list.length) return null;
  return (
    <Panel title="Who could be next" hint="The matchmaker's own sums: level, ranking, form, history" acts={<Link to="/media" className="btn sm">Call one out</Link>}>
      <ol className="bt-names">
        {list.map(({ o, why, state, free, title }) => {
          const st = cardStanding(w, o, f.promo ?? undefined);
          return (
            <li key={o.id}>
              <Link to={`/fighter/${o.id}`}>
                <b className={`bt-rank${title ? " gold" : ""}`} title={st.rank}>{/#\d+/.exec(st.rank)?.[0] ?? (/^I?C$/.test(st.rank) ? st.rank : /champion/i.test(st.rank) ? "C" : "–")}</b>
                <span className="bt-who">
                  <strong><Flag code={o.country} />{fullName(o)}<small>{st.rec}</small></strong>
                  {why.length > 0 && <span>{why.map((x) => readerWords(w, f, x)).join(". ")}.</span>}
                </span>
                <Form w={w} f={o} n={4} brief />
                <em className={free ? "good" : undefined}>{state}</em>
              </Link>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

/** The next cards: how full, and what an offer for each waits for. */
function Doors({ w, f }: { w: World; f: Fighter }) {
  const list = nextDoors(w, f);
  if (!list.length || !f.promo) return null;
  return (
    <Panel title="The next cards" hint={PROMOTIONS[f.promo].short}>
      <ol className="bt-cards">
        {list.map(({ ev, made, size, open, say }) => {
          const t = ymd(ev.day);
          return (
            <li key={ev.id} className={open ? "open" : undefined}>
              <Link to={`/event/${ev.id}`}>
                <span className="bt-date"><b>{t.d}</b>{MONTHS[t.m]}</span>
                <span className="bt-who">
                  <strong>{ev.name}</strong>
                  <span>{readerWords(w, f, say)}</span>
                </span>
                <span className="bt-full" title={`${made} of ${size} fights made`}>
                  <i aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * made) / size)}%` }} /></i>
                  {ev.status === "planned" ? "Not made yet" : `${made} of ${size}`}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

/** The last fight, and how long the edge lasts. */
function LastOne({ w, f }: { w: World; f: Fighter }) {
  const b = lastBout(w, f);
  const r = b && resultFor(b, f.id);
  if (!b || !r || !b.res) return null;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const days = daysSinceFight(w, f);
  const why = w.career.whys?.[b.id] ?? [];
  return (
    <Panel title="The last one" hint={`${fmtDate(b.day)}, ${plural(days, "day")} ago`} acts={<Link to={`/event/${b.ev}`} className="btn sm">The report</Link>}>
      <p className="bt-last"><b className={r === "W" ? "good" : r === "L" ? "bad" : undefined}>{WORD[r]}</b> {r === "NC" ? "" : r === "D" ? "with" : r === "W" ? "against" : "to"} <Link to={`/fighter/${opp.id}`} className="link">{fullName(opp)}</Link>{["DRAW", "NC"].includes(b.res.method) ? "" : ` by ${methodPhrase(b.res.method, b.res.detail)}`}{["KO", "TKO", "SUB", "DQ"].includes(b.res.method) ? ` in round ${b.res.round}` : ""}.</p>
      {why.length > 0 && <ul className="bt-why">{why.slice(0, 3).map((l, i) => <li key={i} className={l.tone === "good" ? "is-good" : "is-bad"}>{readerWords(w, f, l.text)}</li>)}</ul>}
      <p className="muted">{ringRust(days) > 0 ? readerWords(w, f, `Ring rust has set in: you'll be a step slow at first, more with every month.`) : `Ring rust starts nine months after a fight: ${plural(Math.max(1, Math.round((270 - days) / 30.4)), "month")} left.`}</p>
    </Panel>
  );
}

export function Between({ w, f }: { w: World; f: Fighter }) {
  const names = f.promo ? <Names w={w} f={f} /> : null;
  return (
    <div className="bt">
      {names}
      <div className="bt-side">
        <Doors w={w} f={f} />
        <LastOne w={w} f={f} />
        <Panel title="What a camp is" jump="What a camp is">
          <p className="muted">When a fight is signed, its camp opens here: the opponent on tape and what the scout makes of them, the cut, the sparring partners, the game plan with a plan B, and fight week day by day.</p>
        </Panel>
      </div>
    </div>
  );
}
