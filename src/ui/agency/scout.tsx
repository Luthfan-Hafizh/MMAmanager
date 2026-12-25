// Scouting: the fighters worth a call today with why, the whole sport in a list with the odds they sign,
// and who has been asked lately.

import { useMemo } from "react";
import { clientCapacity, pitchChance, scoutAccuracy } from "../../career/agency";
import { cantSit, type Sitting } from "../../career/signing";
import { type Lead } from "../../career/stable";
import { ageYears, fmtDate } from "../../core/time";
import { plural } from "../../core/util";
import { DIVISIONS, DIVISION_IDS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, TIER_NAME, type Tier } from "../../data/promotions";
import { ovr } from "../../model/attributes";
import type { Fighter, World } from "../../model/types";
import { agencyById } from "../../world/agencies";
import { amRankLabel, bestMedal, medalTitle, prospectWatch } from "../../world/amateur";
import { recordText } from "../../world/core";
import { outlookRoom, potentialText } from "../../world/development";
import { pedigreeText } from "../../world/pedigree";
import { Empty, FighterLink, Ovr, Panel, PromoBadge, StickyTools, Table, type Col } from "../components";
import { go, Link, useVisit } from "../router";

const tone = (p: number) => (p >= 0.5 ? "good" : p >= 0.25 ? "fair" : "bad");
const recordOf = (f: Fighter) => (f.amateur ? `${f.am.w}-${f.am.l} amateur` : recordText(f));

export function LeadsPanel({ w, list }: { w: World; list: Lead[] }) {
  return (
    <Panel title="Worth a call" hint="Good or about to be, and likely enough to listen">
      {!list.length && <Empty title="Nobody stands out this week">The whole sport is one tab away.</Empty>}
      <ul className="ag-l">
        {list.map(({ f, p, why }) => (
          <li key={f.id}>
            <Ovr v={ovr(f.attrs)} />
            <div className="ag-n">
              <FighterLink w={w} id={f.id} rank />
              <span>{f.promo ? PROMOTIONS[f.promo].short : "Free agent"} {DIVISIONS[f.div].name.toLowerCase()}, {recordOf(f)}</span>
            </div>
            <p>{why}</p>
            <b className={`pct ${tone(p)}`}>{Math.round(p * 100)}%</b>
            <Link to={`/scouting/${f.id}`} className="btn sm">Sit down</Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

type Pool = Tier | "all" | "free" | "released" | "amateur";

/** Every fighter who could be signed, or the 50 best amateurs. */
export function EveryoneTable({ w, watch }: { w: World; watch?: boolean }) {
  const a = w.career.agency!;
  const [tier, setTier] = useVisit<Pool>("scouting.tier", "all");
  const [div, setDiv] = useVisit<DivisionId | "all">("scouting.div", "all");
  const acc = scoutAccuracy(w);
  const rows = useMemo(() => {
    if (watch) return prospectWatch(w, 50).map((x) => x.f).filter((f) => div === "all" || f.div === div);
    return Object.values(w.fighters).filter((f) => {
      if (f.status !== "active" || f.ctrl || (div !== "all" && f.div !== div)) return false;
      const t = f.promo ? PROMOTIONS[f.promo].tier : null;
      if (tier === "free") return !f.promo;
      if (tier === "released") return !f.promo && f.freeSince !== undefined && w.day - f.freeSince <= 45;
      if (tier === "amateur") return t === "amateur";
      if (tier === "all") return t !== "amateur";
      return t === tier;
    });
  }, [w, watch, tier, div, w.stamp]);
  const cols: Col<Fighter>[] = [
    {
      key: "n",
      label: "Fighter",
      render: (f) => (
        <>
          <FighterLink w={w} id={f.id} rank />
          <span className="sm-only tiny dim">{f.promo ? PROMOTIONS[f.promo].short : "Free"}, {recordOf(f)}, {ageYears(f.birth, w.day)}</span>
        </>
      ),
      sort: (f) => f.surname,
    },
    { key: "p", label: "Promotion", wide: true, render: (f) => (f.promo ? <PromoBadge p={f.promo} /> : <span className={`mini-tag${f.freeSince !== undefined && w.day - f.freeSince <= 45 ? " gold" : ""}`}>{f.freeSince !== undefined && w.day - f.freeSince <= 45 ? "Just released" : "Free"}</span>), sort: (f) => (f.promo ? PROMOTIONS[f.promo].prestige : 0) },
    { key: "d", label: "Weight", render: (f) => DIVISIONS[f.div].short },
    { key: "r", label: "Record", wide: true, render: (f) => (f.amateur ? `${f.am.w}-${f.am.l} am` : recordText(f)), align: "r", sort: (f) => (f.amateur ? f.am.w - f.am.l : f.rec.w - f.rec.l) },
    { key: "a", label: "Age", wide: true, render: (f) => ageYears(f.birth, w.day), align: "r", sort: (f) => -f.birth },
    {
      key: "m",
      label: watch ? "Standing" : "Honours",
      wide: true,
      render: (f) => {
        const m = bestMedal(f);
        const r = amRankLabel(w, f);
        return <span className="small">{m ? <span className={`medal-dot ${m.color}`} /> : null} {m ? medalTitle(m) : r ?? (f.pedigree ? pedigreeText(f.pedigree) : <span className="dim">-</span>)}</span>;
      },
    },
    { key: "pot", label: "Outlook", title: `How sure: about ${Math.round(acc * 100)}%`, render: (f) => <span className="small">{potentialText(f, w.day, acc)}</span>, sort: (f) => outlookRoom(f, w.day), wide: true },
    { key: "ag", label: "Managed by", render: (f) => <span className="small dim">{agencyById(w, f.agent)?.name ?? "-"}</span>, wide: true },
    { key: "o", label: "Overall", render: (f) => <Ovr v={ovr(f.attrs)} sm />, align: "c", sort: (f) => ovr(f.attrs) },
    { key: "c", label: "Signs", title: `The chance they sign at ${a.cut}%, before you've said a word`, render: (f) => { const p = pitchChance(w, f, a.cut).p; return <b className={`ag-pct ${tone(p)}`}>{Math.round(p * 100)}%</b>; }, align: "r", sort: (f) => pitchChance(w, f, a.cut).p },
  ];
  return (
    <div className="stack ag-all">
      <StickyTools>
        {!watch && (
          <select className="input" value={tier} onChange={(e) => setTier(e.target.value as Pool)} aria-label="Level">
            <option value="all">Every pro level</option>
            {(["major", "league", "regional", "local"] as Tier[]).map((t) => <option key={t} value={t}>{TIER_NAME[t]}</option>)}
            <option value="amateur">Amateurs</option>
            <option value="free">Free agents</option>
            <option value="released">Released lately</option>
          </select>
        )}
        <select className="input" value={div} onChange={(e) => setDiv(e.target.value as DivisionId | "all")} aria-label="Weight class">
          <option value="all">All weight classes</option>
          {DIVISION_IDS.map((d) => <option key={d} value={d}>{DIVISIONS[d].name}</option>)}
        </select>
        <span className="small dim">{plural(rows.length, "fighter")}. Pick one to sit down with them; nothing is said until you say it.</span>
      </StickyTools>
      <Table keep={`scouting-${watch ? "watch" : "all"}`} cols={cols} rows={rows} rowKey={(f) => f.id} onRow={(f) => go(`/scouting/${f.id}`)} initial={watch ? undefined : { key: "o" }} page={50} stick />
    </div>
  );
}

const END: Record<NonNullable<Sitting["end"]>, string> = { yes: "Signed", no: "No", left: "Left open" };

/** Who has been asked lately, and when they can be asked again. */
export function AskedPanel({ w }: { w: World }) {
  const met = new Map((w.career.sittings ?? []).filter((s) => s.end).map((s) => [s.fighter, s]));
  const list = [
    ...w.career.pitches.slice(-12).map((p) => ({ id: p.fighter, day: p.day, end: (p.ok ? "yes" : "no") as NonNullable<Sitting["end"]> })),
    ...[...met.values()].filter((s) => s.end === "left").map((s) => ({ id: s.fighter, day: s.day, end: "left" as const })),
  ].sort((a, b) => b.day - a.day).slice(0, 8);
  if (!list.length) return null;
  return (
    <Panel title="Who you've met" hint={`${w.career.fighters.length} of ${clientCapacity(w)} places taken`}>
      <ul className="ag-ps">
        {list.map((x) => {
          const f = w.fighters[x.id];
          const why = f && x.end !== "yes" ? cantSit(w, f) : null;
          return (
            <li key={`${x.id}${x.day}`}>
              <span className={`mini-tag${x.end === "yes" ? " good" : x.end === "no" ? " bad" : ""}`}>{END[x.end]}</span>
              <span>{f ? <FighterLink w={w} id={f.id} flag={false} /> : "A fighter"} {x.end === "yes" ? (w.career.fighters.includes(x.id) ? "is with you" : "was with you for a while") : why && !why.startsWith("The agency") ? why.split(". ")[1] ?? "" : f && !f.ctrl ? <Link to={`/scouting/${f.id}`} className="textlink">You can ask again</Link> : ""}</span>
              <time>{fmtDate(x.day, { year: false })}</time>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
