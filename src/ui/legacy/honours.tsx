// The amateur honours: the world champions and the ones who went on to win a professional title,
// beside the medal table by country (this world's own medals, the real ones before it included).

import { countWord } from "../../core/util";
import { countryOf, landOf } from "../../data/countries";
import { DIVISIONS, DIVISION_IDS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import type { Fighter, Medal, World } from "../../model/types";
import { medalTable } from "../../world/championships";
import { fullName } from "../../world/core";
import { Fig } from "../art";
import { Empty, Flag, Panel } from "../components";
import { Link, useVisit } from "../router";
import { Stage } from "../stage";

/** Championships shown before "All". */
const LATEST = 6;

export function AmateurHonours({ w, tabs }: { w: World; tabs: React.ReactNode }) {
  const [all, setAll] = useVisit("legacy.champs", false);
  const table = medalTable(w, { real: true });
  const champs: { f: Fighter; m: Medal }[] = [];
  for (const f of Object.values(w.fighters)) for (const m of f.medals ?? []) if (m.color === "gold" && (m.kind === "worlds" || m.kind === "gamma")) champs.push({ f, m });
  champs.sort((a, b) => b.m.year - a.m.year || a.m.comp.localeCompare(b.m.comp));
  const onToTitles = [...new Set(champs.filter(({ f }) => f.reigns > 0).map((x) => x.f))];
  const first = [...champs.filter(({ f }) => f.reigns > 0)].sort((a, b) => a.m.year - b.m.year)[0];
  const top = table[0];
  // One block a championship: "IMMAF World Championships 2027, juniors", its champions by weight.
  const events: { title: string; real: boolean; list: typeof champs }[] = [];
  for (const x of champs) {
    const title = `${x.m.comp} ${x.m.year}${x.m.age && x.m.age !== "senior" && !/youth|junior/i.test(x.m.comp) ? `, ${x.m.age}s` : ""}`;
    const at = events.find((e) => e.title === title);
    if (at) at.list.push(x);
    else events.push({ title, real: !!x.m.real, list: [x] });
  }
  const weight = (m: Medal) => (m.div ? DIVISION_IDS.indexOf(m.div) : 99);
  for (const e of events) e.list.sort((a, b) => weight(a.m) - weight(b.m));
  return (
    <>
      <Stage
        className="lg-stage"
        tabs={tabs}
        eyebrow={<><span className="tag">Amateur honours</span><span>IMMAF and GAMMA, seniors and juniors</span></>}
        title={champs.length === 1 ? "One world champion" : `${champs.length} world champions`}
        say={first ? `${countWord(onToTitles.length)} of them went on to a professional title. The first was ${fullName(first.f)}, world champion in ${first.m.year}.` : champs.length ? "Not one of them has won a professional title yet." : "GAMMA's world championships are in October, IMMAF's in November."}
        figs={
          <>
            {top && <Fig n={top.g} k={`Golds for ${landOf(top.country)}, the most of any country`} tone="gold" />}
            <Fig n={Object.values(w.fighters).filter((f) => (f.medals ?? []).some((m) => m.real)).length} k="Real medallists, from before this world" />
          </>
        }
        acts={<><Link to="/amateur/championships" className="btn sm">The championships</Link><Link to="/amateur/medals" className="btn sm">Every medallist</Link></>}
      />
      <div className="wrap page-body lg-two">
        <Panel title="World champions" hint="The latest first; a professional belt since in gold">
          {champs.length === 0 ? <Empty title="No world champions yet">GAMMA's world championships are in October, IMMAF's in November.</Empty> : (
            <>
              <div className="lg-champs">
                {(all ? events : events.slice(0, LATEST)).map((e) => (
                  <section key={e.title} className={e.list.some((x) => !x.m.div && x.m.cls) ? "by-kg" : undefined}>
                    <h4>{e.title}{e.real && <span>real</span>}</h4>
                    <ol>
                      {e.list.map(({ f, m }, i) => (
                        <li key={i} className={f.reigns > 0 ? "belt" : undefined} title={f.reigns > 0 ? "Went on to a professional title" : undefined}>
                          <b title={m.div ? DIVISIONS[m.div].name : undefined}>{m.div ? DIVISIONS[m.div].short : m.cls ?? ""}</b>
                          <Flag code={f.country} />
                          <Link to={`/fighter/${f.id}`}>{fullName(f)}</Link>
                          <em>{f.status !== "active" ? "Retired" : f.amateur ? "Amateur" : f.promo ? PROMOTIONS[f.promo].short : "Free agent"}</em>
                        </li>
                      ))}
                    </ol>
                  </section>
                ))}
              </div>
              {events.length > LATEST && <button type="button" className="textlink lg-more" onClick={() => setAll(!all)}>{all ? "Only the latest" : `All ${champs.length} champions`}</button>}
            </>
          )}
        </Panel>
        <Panel title="Medal table" hint="Every championship, the real medals before this world included">
          {table.length === 0 ? <Empty title="No medals yet" /> : <MedalTable rows={table.slice(0, 20)} />}
        </Panel>
      </div>
    </>
  );
}

/** Countries by gold, silver and bronze, each medal in its own colour beside its number. */
export function MedalTable({ rows, total }: { rows: { country: string; g: number; s: number; b: number }[]; total?: boolean }) {
  return (
    <table className="tbl compact am-medals">
      <thead><tr><th>#</th><th>Country</th><th className="c"><i className="medal-dot gold" />Gold</th><th className="c"><i className="medal-dot silver" />Silver</th><th className="c"><i className="medal-dot" />Bronze</th>{total && <th className="c sm-hide">Total</th>}</tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.country}><td className="dim">{i + 1}</td><td className="nowrap"><Flag code={r.country} /> {countryOf(r.country).name}</td><td className="c"><b>{r.g}</b></td><td className="c">{r.s}</td><td className="c">{r.b}</td>{total && <td className="c dim sm-hide">{r.g + r.s + r.b}</td>}</tr>
        ))}
      </tbody>
    </table>
  );
}
