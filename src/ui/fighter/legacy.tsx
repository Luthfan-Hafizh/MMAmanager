// What will be remembered: the legacy and where it comes from, the belts, the awards and the
// medals, the place in the record book, and the career month by month.

import { ageAt, dayOf, fmtDate, yearOf } from "../../core/time";
import { plural } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { brandOn, PROMO_IDS, realShort, reignShort } from "../../data/promotions";
import type { Fighter, World } from "../../model/types";
import { realTitleWin, useHistory, type FighterHistory } from "../../state/history";
import { pastDate, pastReignsOf, useLineage } from "../../state/lineage";
import { useWorld } from "../../state/store";
import { AWARD_NAME, awardsOf } from "../../world/awards";
import { medalTitle } from "../../world/amateur";
import { arcOf, rankArc } from "../../world/arc";
import { isChampion, fullName } from "../../world/core";
import { goatList, HOF_LEGACY, legacyWorth, recordStanding } from "../../world/legacy";
import { reignOver } from "../../world/titles";
import { Fig } from "../art";
import { LineChart } from "../charts";
import { Flag, Panel } from "../components";
import { Flow } from "../flow";
import { WhyList } from "../legacywhy";
import { RankOverTime } from "../rankchart";
import { Link } from "../router";
import { divWord } from "../world/divs";
import { dayFrom } from "./record";

interface Reigned {
  belt: string; to: string; interim: boolean; bmf?: boolean;
  won: string; day: number; until: string; now?: boolean; over: string; why?: string; bad?: boolean; defences: number;
  /** From before this world, or a date the record gives for one it began with. */
  mark?: string;
}

/** Every belt held: in this world, the real ones before it, and the BMF. */
function reignsOf(w: World, f: Fighter, hist: FighterHistory | null, lin: ReturnType<typeof useLineage>): Reigned[] {
  const rows: Reigned[] = [];
  if (f.real && lin) {
    for (const { promo, div, r } of pastReignsOf(lin, f.id))
      rows.push({
        belt: `${realShort(promo)} ${DIVISIONS[div].name}`, to: `/titles/${promo}/${div}`, interim: !!r.i, won: pastDate(r.w), day: dayFrom(r.w), until: r.u ? pastDate(r.u) : "–",
        over: reignOver(r.e) ?? "", why: r.why, bad: r.e === "stripped", defences: r.d, mark: "before this world",
      });
  }
  for (const id of PROMO_IDS) {
    for (const r of w.promos[id].reigns) {
      if (r.fighter !== f.id) continue;
      // A reign the world began with: if the record shows a different date, the reign data is from an estimate.
      const real = r.won < w.start && hist ? realTitleWin(hist, realShort(id)) : null;
      rows.push({
        belt: `${reignShort(r)} ${DIVISIONS[r.div].name}`, to: `/titles/${id}/${r.div}`, interim: !!r.interim, won: fmtDate(r.won), day: r.won, until: r.lost === undefined ? "Now" : fmtDate(r.lost), now: r.lost === undefined,
        over: r.lost === undefined ? "" : reignOver(r.ended, r.div, r.to) ?? "", bad: r.ended === "stripped", defences: r.defenses, mark: real && real.date !== undefined && dayFrom(real.date) === r.won ? "real" : undefined,
      });
    }
  }
  for (const r of w.promos.ufc?.bmf?.reigns ?? []) {
    if (r.fighter === f.id) rows.push({ belt: "UFC BMF", to: "/titles/ufc/bmf", interim: false, bmf: true, won: fmtDate(r.won), day: r.won, until: r.lost === undefined ? "Now" : fmtDate(r.lost), now: r.lost === undefined, over: r.lost === undefined ? "" : reignOver(r.ended) ?? "", defences: r.defenses });
  }
  return rows.sort((a, b) => b.day - a.day);
}

function Belts({ rows }: { rows: Reigned[] }) {
  return (
    <Panel title="Belts" hint={plural(rows.length, "reign")} className="gold">
      <ol className="fp-belts">
        {rows.map((r, i) => (
          <li key={i} className={r.now ? "now" : undefined}>
            <div className="fp-belt-n"><b>{r.defences}</b><span>{r.defences === 1 ? "defence" : "defences"}</span></div>
            <div>
              <Link to={r.to}><b>{r.belt}</b></Link>
              <span>{r.bmf ? "" : r.interim ? "Interim, " : ""}{r.won} to {r.now ? "now" : r.until}{r.mark ? ` (${r.mark})` : ""}</span>
              {r.over && <span className={r.bad ? "bad" : undefined} title={r.why}>{r.over}{r.why ? `: ${r.why}` : ""}</span>}
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

/** The figures at the top of the page: the belts, real ones included, and the awards; the record when there are none. */
export function LegacyFigs({ w, f, hist, children }: { w: World; f: Fighter; hist: FighterHistory | null; children: React.ReactNode }) {
  const belts = reignsOf(w, f, hist, useLineage());
  const aw = awardsOf(w, f.id).length;
  return (
    <>
      {belts.length > 0 && <Fig n={belts.length} k={belts.length === 1 ? "Reign" : "Reigns"} tone="gold" />}
      {belts.length > 0 && <Fig n={belts.reduce((s, x) => s + x.defences, 0)} k="Title defences" />}
      {aw > 0 && <Fig n={aw} k={aw === 1 ? "Award" : "Awards"} />}
      {belts.length === 0 && children}
    </>
  );
}

/** The place in the rankings month by month, title reigns marked (ui/rankchart.tsx). */
function RankPanel({ w, f }: { w: World; f: Fighter }) {
  const arc = rankArc(w, f);
  const ranked = arc.filter((p) => p.rank !== null);
  if (arc.length < 3 || !ranked.length) return null;
  const best = Math.min(...ranked.map((p) => p.rank!));
  const now = arc[arc.length - 1].rank;
  const word = (r: number | null) => (r === null ? "unranked" : `#${r}`);
  const hint = now === 0 ? "A belt holder now" : best === 0 ? `Has held a belt, now ${word(now)}` : best === now ? `Now ${word(now)}, the best so far` : `Best ${word(best)}, now ${word(now)}`;
  return <Panel title="Rank over time" hint={hint}><RankOverTime w={w} f={f} /></Panel>;
}

/** How good, month by month, since the world began (UFC, PFL and your own fighters). */
function OverallPanel({ f }: { f: Fighter }) {
  const arc = arcOf(f);
  if (arc.length < 3) return null;
  const years = [...new Set(arc.map((p) => yearOf(p.day)))];
  const best = arc.reduce((a, p) => (p.ovr > a.ovr ? p : a));
  return (
    <Panel title="Overall over time" hint={`Best ${best.ovr.toFixed(1)}, now ${arc[arc.length - 1].ovr.toFixed(1)}`}>
      <LineChart label="Overall" points={arc.map((p) => [p.day, p.ovr] as [number, number])} format={(v) => v.toFixed(1)} xLabels={years.map((y) => [0, String(y)] as [number, string])} height={168} />
    </Panel>
  );
}

function Awards({ w, f }: { w: World; f: Fighter }) {
  const list = awardsOf(w, f.id);
  if (!list.length) return null;
  return (
    <Panel title="Awards" jump="Honours">
      <ul className={`honours${f.ctrl || w.career.fc[f.id] ? " mine" : ""}`}>
        {list.map((a) => (
          <li key={`${a.year}-${a.promo}-${a.kind}`}><b>{AWARD_NAME[a.kind]} {a.year}</b> <span className="dim">{brandOn(a.promo, dayOf(a.year, 11, 31)).short}</span><div className="small dim">{a.why}</div></li>
        ))}
      </ul>
    </Panel>
  );
}

/** Where the fighter stands in the promotion's all-time record book, real history included. */
function RecordBook({ w, f }: { w: World; f: Fighter }) {
  const lines = recordStanding(w, f);
  if (!lines.length || !f.promo) return null;
  return (
    <Panel title="In the record book" acts={<Link to={`/legacy/records/${f.promo}`} className="textlink">All-time records</Link>}>
      <ul className="fp-book">
        {lines.map((t) => <li key={t} className={/^(Holds|Shares)/.test(t) ? "top" : undefined}>{t}</li>)}
      </ul>
    </Panel>
  );
}

/** Every amateur medal, the latest first: this world's and the real ones before it. */
function Medals({ f }: { f: Fighter }) {
  const ms = [...(f.medals ?? [])].sort((a, b) => b.year - a.year);
  if (!ms.length) return null;
  return (
    <Panel title="Amateur medals" hint={plural(ms.length, "medal")}>
      <ul className="fp-medals">
        {ms.map((m, i) => (
          <li key={i} title={medalTitle(m)}>
            <span className={`medal-dot ${m.color}`} aria-label={m.color} />
            <div><b>{m.comp}{m.age && m.age !== "senior" ? ` (${m.age}s)` : ""}</b><small>{[m.div ? DIVISIONS[m.div].name : m.cls, m.place, m.real ? "before this world" : ""].filter(Boolean).join(", ")}</small></div>
            <span>{m.year}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Whether there's anything to remember yet: the tab shows once there is. */
export function hasLegacy(w: World, f: Fighter): boolean {
  return Math.round(f.legacy ?? 0) >= 5 || !!f.medals?.length || awardsOf(w, f.id).length > 0 || PROMO_IDS.some((id) => w.promos[id].reigns.some((r) => r.fighter === f.id)) || (arcOf(f).length >= 3 && !!w.career.fc[f.id]);
}

/** Where the career places among the greatest: the names either side of it, or how far off the list is. */
function Around({ w, f }: { w: World; f: Fighter }) {
  const list = goatList(w, 30);
  const at = list.findIndex((x) => x.id === f.id);
  const mine = Math.round(f.legacy ?? 0);
  const last = list[list.length - 1];
  if (!last) return null;
  const from = at < 0 ? list.length - 4 : Math.max(0, Math.min(at - 2, list.length - 5));
  const rows = list.slice(Math.max(0, from), Math.max(0, from) + (at < 0 ? 4 : 5));
  return (
    <Panel title="Among the greatest" hint={at >= 0 ? `Number ${at + 1} of all time` : `${Math.max(1, Math.round(last.legacy ?? 0) - mine + 1)} short of the list`} acts={<Link to="/legacy" className="textlink">All-time list</Link>}>
      <ol className="lg-rows hf-line fp-around">
        {rows.map((x) => <li key={x.id} className={x.id === f.id ? "me" : undefined}><b>{list.indexOf(x) + 1}</b><Flag code={x.country} /><Link to={`/fighter/${x.id}`}>{fullName(x)}</Link><small>{divWord(x.div)}</small><em>{Math.round(x.legacy ?? 0)}</em></li>)}
        {at < 0 && <li className="me"><b>–</b><Flag code={f.country} /><Link to={`/fighter/${f.id}`}>{fullName(f)}</Link><small>{divWord(f.div)}</small><em>{mine}</em></li>}
      </ol>
    </Panel>
  );
}

/** The Hall of Fame's mark, and what the next ones are worth on the way to it. */
function Worth({ w, f }: { w: World; f: Fighter }) {
  const list = legacyWorth(f, isChampion(w, f)).slice(0, 6);
  if (f.status !== "active" || !list.length) return null;
  const n = Math.round(f.legacy ?? 0);
  const most = list[0].pts;
  return (
    <Panel title="What the next ones are worth" hint={n >= HOF_LEGACY ? "A Hall of Fame career already" : `${HOF_LEGACY - n} more to the Hall of Fame's ${HOF_LEGACY}`}>
      <ul className="why-list">
        {list.map((x) => (
          <li key={x.k}>
            <span>{x.k}</span>
            <b className="num">+{x.pts >= 1 ? Math.round(x.pts * 10) / 10 : x.pts.toFixed(1)}</b>
            <div className="heat"><i style={{ width: `${Math.max(2, (x.pts / most) * 100)}%` }} /></div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function Legacy({ f }: { f: Fighter }) {
  const w = useWorld();
  const hist = useHistory(f.id, f.real, w.start);
  const lin = useLineage();
  const belts = reignsOf(w, f, hist ?? null, lin);
  const age = Math.floor(ageAt(f.birth, w.day));
  return (
    <Flow min={400} max={2}>
      {belts.length > 0 && <Belts rows={belts} />}
      <Panel title="What it's made of">
        {Math.round(f.legacy ?? 0) > 0 ? <WhyList w={w} f={f} /> : <p className="small dim">Nothing yet at {age}. Belts, defences, wins over the best and time at the top of the pound-for-pound list all count.</p>}
      </Panel>
      <Worth w={w} f={f} />
      <Around w={w} f={f} />
      <RankPanel w={w} f={f} />
      <OverallPanel f={f} />
      <Awards w={w} f={f} />
      <RecordBook w={w} f={f} />
      <Medals f={f} />
    </Flow>
  );
}
