// The year-end awards: the last year's Fighter of the Year on the stage with the other five beside
// it, who'd win this year's if it ended today, then every year, with a Fighter of the Year in each
// of the other ranked promotions.

import { useMemo } from "react";
import { dayOf, ymd } from "../../core/time";
import { countWord } from "../../core/util";
import { brandOn } from "../../data/promotions";
import type { Award, AwardKind, World } from "../../model/types";
import { AWARD_NAME, awardRace, firstAwardYear } from "../../world/awards";
import { fullName, nameLines } from "../../world/core";
import { Flag, Panel } from "../components";
import { Icons } from "../icons";
import { Link } from "../router";
import { Stage } from "../stage";

const ORDER: AwardKind[] = ["fighter", "fight", "ko", "sub", "upset", "newcomer"];

/** What each goes by: said while nobody has it yet. */
const GOES_TO: Record<AwardKind, string> = {
  fighter: "Two wins or more in the year: finishes, belts and the ranks beaten count most.",
  fight: "The best fight of the year, a title on the line a little ahead.",
  ko: "A rare strike, a fast one, a name beaten with it.",
  sub: "A rare hold, a fast one, a name beaten with it.",
  upset: "The longest odds that came in.",
  newcomer: "Two wins or more in a first year in the UFC.",
};

export function Awards({ w, tabs }: { w: World; tabs: React.ReactNode }) {
  const all = w.awards ?? [];
  const years = [...new Set(all.map((a) => a.year))].sort((a, b) => b - a);
  // Yours: a fighter of this career (still yours, or retired from it).
  const yours = (a: Award) => a.fighters.some((id) => w.fighters[id]?.ctrl || !!w.career.fc[id]);
  const ufcOf = (y: number) => all.filter((a) => a.year === y && a.promo === "ufc").sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  const who = (a: Award) => a.fighters.map((id, i) => <span key={id}>{i > 0 && " and "}<Link to={`/fighter/${id}`}>{w.fighters[id] ? fullName(w.fighters[id]) : "?"}</Link></span>);
  const top = years.length ? ufcOf(years[0])[0] : undefined;
  const f = top?.kind === "fighter" ? w.fighters[top.fighters[0]] : undefined;
  const won = all.filter(yours);
  const { y: now } = ymd(w.day);
  const first = firstAwardYear(w);
  const race = useMemo(() => awardRace(w), [w, w.day]);
  const mine = race.filter(yours);
  return (
    <>
      {f && top ? (
        <Stage
          className="lg-stage"
          tabs={tabs}
          eyebrow={<><span className="tag gold">{years[0]}</span>{yours(top) && <span className="tag red">Yours</span>}<span>The UFC's Fighter of the Year</span></>}
          first={nameLines(f).first}
          title={<Link to={`/fighter/${f.id}`}>{nameLines(f).last}</Link>}
          say={top.why}
          right={
            <dl className="ab-side">
              {ufcOf(years[0]).slice(1).map((a) => <div key={a.kind}><dt>{AWARD_NAME[a.kind]}</dt><dd>{who(a)}</dd></div>)}
            </dl>
          }
        />
      ) : (
        <Stage
          className="lg-stage"
          tabs={tabs}
          eyebrow="Year-end awards"
          title={`The first are in January ${first + 1}`}
          say={now < first ? `They're for a whole year, so this world's first is ${first}. Every January the year just gone gets its six from the UFC, and a Fighter of the Year in every other ranked promotion.` : "Every January the year just gone gets its six from the UFC, and a Fighter of the Year in every other ranked promotion."}
        />
      )}
      <div className="wrap page-body stack">
        <Panel title={now < first ? "What there is to win" : `The race for ${now}`} hint={now < first ? `From 1 January ${first}` : "If the year ended today"}>
          {mine.length > 0 && <p className="ab-won">{Icons.trophy()} {mine.length === 1 ? `Yours to lose: ${AWARD_NAME[mine[0].kind]}${mine[0].promo === "ufc" ? "" : ` in ${brandOn(mine[0].promo, w.day).short}`}.` : `${countWord(mine.length)} of these are yours to lose.`}</p>}
          <ul className="ab-grid">
            {ORDER.map((k) => {
              const a = race.find((x) => x.promo === "ufc" && x.kind === k);
              return (
                <li key={k} className={a ? (yours(a) ? "mine" : undefined) : now < first ? undefined : "open"}>
                  {now >= first && <p>{AWARD_NAME[k]}{a && yours(a) && <span className="mini-tag gold">Yours</span>}</p>}
                  <h4>{a ? who(a) : now < first ? AWARD_NAME[k] : "Nobody yet"}</h4>
                  <small>{a ? a.why : GOES_TO[k]}</small>
                </li>
              );
            })}
          </ul>
        </Panel>
        {years.length > 0 && (<>
          {won.length > 0 && <p className="ab-won">{Icons.trophy()} {won.length === 1 ? `One of these is yours: ${AWARD_NAME[won[0].kind]}, ${won[0].year}.` : `${countWord(won.length)} of these are yours.`}</p>}
          {years.map((y) => {
            const rest = all.filter((a) => a.year === y && a.promo !== "ufc");
            return (
              <Panel key={y} title={String(y)} hint={`Handed out in January ${y + 1}`}>
                <ul className="ab-grid">
                  {ufcOf(y).map((a) => (
                    <li key={a.kind} className={yours(a) ? "mine" : undefined}>
                      <p>{AWARD_NAME[a.kind]}{yours(a) && <span className="mini-tag gold">Yours</span>}</p>
                      <h4>{who(a)}</h4>
                      <small>{a.why}</small>
                    </li>
                  ))}
                </ul>
                {rest.length > 0 && (
                  <>
                    <h4 className="ab-h">Fighter of the Year, promotion by promotion</h4>
                    <ul className="ab-list">
                      {rest.map((a) => {
                        const x = w.fighters[a.fighters[0]];
                        return (
                          <li key={`${a.promo}-${a.kind}`} className={yours(a) ? "mine" : undefined}>
                            <b>{brandOn(a.promo, dayOf(a.year, 11, 31)).short}</b>
                            <span><Flag code={x?.country ?? "US"} /> <Link to={`/fighter/${a.fighters[0]}`}>{x ? fullName(x) : "?"}</Link>{yours(a) && <span className="mini-tag gold">Yours</span>}</span>
                            <small>{a.why}</small>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
              </Panel>
            );
          })}
        </>)}
      </div>
    </>
  );
}
