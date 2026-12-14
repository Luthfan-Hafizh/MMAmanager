// The life story on the fighter page's Story tab: the career year by year (career/lifestory.ts),
// with the career in numbers alongside.

import { fmtDate } from "../core/time";
import { money } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import type { Fighter, World } from "../model/types";
import { careerRecap } from "../career/retire";
import { lifeStory, type StoryKind } from "../career/lifestory";
import { recordText } from "../world/core";
import { legacyText } from "../world/legacy";
import { FighterLink, Panel } from "./components";
import { Link } from "./router";

const KIND: Record<StoryKind, string> = {
  born: "Born",
  amateur: "Amateur",
  medal: "Medal",
  debut: "Debut",
  promo: "New stage",
  title: "Champion",
  "lost-title": "Title fight",
  win: "Win",
  loss: "Loss",
  draw: "Draw",
  life: "Life",
  press: "Press",
  retire: "Retired",
};

export function LifeTimeline({ w, f }: { w: World; f: Fighter }) {
  const years = lifeStory(w, f);
  const n = years.reduce((a, y) => a + y.entries.length, 0);
  const span = years.length > 1 ? `${years[0].year} to ${years[years.length - 1].year}` : `${years[0]?.year ?? ""}`;
  return (
    <Panel title="Life story" hint={`${n} chapter${n === 1 ? "" : "s"}, ${span}`}>
      <ol className="ls">
        {years.map((y) => (
          <li key={y.year} className="ls-year">
            <div className="ls-when"><b>{y.year}</b><span>Age {y.age}</span></div>
            <ul className="ls-entries">
              {y.entries.map((e, i) => (
                <li key={i} className={`ls-e k-${e.kind}`}>
                  <span className="ls-kind">{KIND[e.kind]}</span>
                  <div>
                    <b className="ls-title">{e.title}</b>
                    {e.text && <p className="ls-text">{e.text}</p>}
                    <span className="ls-date">
                      {fmtDate(e.day, { year: false })}
                      {e.who && w.fighters[e.who] ? <> · <FighterLink w={w} id={e.who} flag={false} /></> : null}
                      {e.ev && w.events[e.ev] ? <> · <Link to={`/event/${e.ev}`}>{w.events[e.ev].name}</Link></> : null}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

/** The career in numbers: the record, the finishes, the belts, what it paid (the player's own) and the legacy. */
export function CareerNumbers({ w, f }: { w: World; f: Fighter }) {
  const rc = careerRecap(w, f);
  const reigns = Object.values(w.promos).flatMap((p) => p.reigns.filter((r) => r.fighter === f.id && !r.interim));
  const belts = [...new Set(reigns.map((r) => `${PROMOTIONS[r.promo].short} ${DIVISIONS[r.div].name.toLowerCase()}`))];
  const mine = f.ctrl || f.id === w.career.retiredFighter;
  const earned = mine ? w.career.ledger.filter((e) => e.fighter === f.id && (e.cat === "purse" || e.cat === "bonus") && e.amount > 0).reduce((a, e) => a + e.amount, 0) : 0;
  return (
    <Panel title="The career in numbers">
      <dl className="kv">
        <dt>Record</dt><dd>{recordText(f)}</dd>
        <dt>Finishes</dt><dd>{f.rec.koW} by knockout, {f.rec.subW} by submission</dd>
        <dt>Belts</dt><dd>{belts.length ? belts.join(", ") : "None"}</dd>
        {reigns.length > 0 && <><dt>Title defences</dt><dd>{reigns.reduce((a, r) => a + r.defenses, 0)}</dd></>}
        {earned > 0 && <><dt>Earned</dt><dd>{money(earned)}</dd></>}
        <dt>Legacy</dt><dd>{Math.round(rc.legacy)}, {legacyText(rc.legacy).toLowerCase()}{rc.goat ? ` · #${rc.goat} all-time` : ""}</dd>
      </dl>
    </Panel>
  );
}
