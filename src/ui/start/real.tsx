// Taking over a real fighter: the one picked has the stage, the rosters stand under it, and the way on
// stays at the foot however far down the list you are.

import { useMemo, useState } from "react";
import { fmtLong } from "../../core/time";
import { plainName } from "../../core/util";
import { countryOf } from "../../data/countries";
import { DIVISIONS, DIVISION_IDS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { ovr } from "../../model/attributes";
import type { Fighter } from "../../model/types";
import { nameLines } from "../../world/core";
import { potentialText } from "../../world/development";
import { isRealRegional, realFighter, REAL_REGIONAL, rosterContext, startDayOf, type RealFighter, type RosterFile } from "../../world/real";
import { Fig } from "../art";
import { Flag, Ovr, Seg, rowLink } from "../components";
import { MakeBar, MakeFoot, MakeStage, type Crumb } from "./frame";

interface Row {
  rf: RealFighter;
  f: Fighter;
  rank: number | null;
  interim: boolean;
}

const placeOf = (r: Row) => (r.interim ? "Interim champion" : r.rank === 0 ? "Champion" : r.rank ? `Number ${r.rank}` : "Unranked");
const recordOf = (r: Row) => `${r.rf.r[0]}-${r.rf.r[1]}${r.rf.r[2] ? `-${r.rf.r[2]}` : ""}`;

/** Ready lists, for who hasn't somebody in mind already. */
const LISTS: { v: string; label: string; ok: (r: Row) => boolean }[] = [
  { v: "all", label: "Everybody", ok: () => true },
  { v: "champ", label: "Champions", ok: (r) => r.rank === 0 || r.interim },
  { v: "top", label: "Top five", ok: (r) => !!r.rank && r.rank <= 5 },
  { v: "young", label: "24 and under", ok: (r) => r.rf.a <= 24 },
  { v: "clean", label: "Unbeaten", ok: (r) => r.rf.r[1] === 0 },
  { v: "old", label: "37 and over", ok: (r) => r.rf.a >= 37 },
];

export function RealPicker({ roster, seed, value, onPick, crumbs, out, onBack, onStart, busy }: { roster: RosterFile; seed: number; value: string | null; onPick: (id: string) => void; crumbs: Crumb[]; out: { label: string; go: () => void }; onBack: () => void; onStart: () => void; busy?: boolean }) {
  const [from, setFrom] = useState<"ufc" | "pfl" | "regional">("ufc");
  const [div, setDiv] = useState<DivisionId | "all">("all");
  const [list, setList] = useState("all");
  const [q, setQ] = useState("");
  const ctx = useMemo(() => rosterContext(roster), [roster]);
  const interim = useMemo(() => new Set(Object.values(roster.pfl.interim)), [roster]);
  // The regional scene's real names, by the promotions that have any (KSW, and the LFA's one).
  const scene = useMemo(() => REAL_REGIONAL.filter((p) => roster.fighters.some((f) => f.p === p)), [roster]);
  const rowOf = (rf: RealFighter): Row => ({ rf, f: realFighter(rf, ctx, seed), rank: ctx.rankOf(rf.id), interim: interim.has(rf.id) || !!ctx.interim?.(rf.id) });
  const rows = useMemo(() => {
    // Fighters released or retired since the source aren't on a roster to take over.
    const named = plainName(q);
    const ok = LISTS.find((x) => x.v === list)!.ok;
    return roster.fighters
      .filter((f) => (named ? plainName(f.n).includes(named) || (!!f.k && plainName(f.k).includes(named)) : from === "regional" ? isRealRegional(f.p) : f.p === from) && !f.rel && !f.ret && (div === "all" || f.d === div))
      .map(rowOf)
      .filter(ok)
      .sort((a, b) => (a.interim ? 0.5 : a.rank ?? 99) - (b.interim ? 0.5 : b.rank ?? 99) || ovr(b.f.attrs) - ovr(a.f.attrs));
  }, [roster, ctx, interim, seed, from, div, list, q]);
  const pickedRf = value ? roster.fighters.find((f) => f.id === value) : undefined;
  const p = useMemo(() => (pickedRf ? rowOf(pickedRf) : null), [pickedRf, ctx, seed]);
  const name = p ? nameLines(p.f) : null;
  const mixed = !!q.trim() || (from === "regional" && scene.length > 1);
  return (
    <div className="mk">
      <MakeStage
        bar={<MakeBar crumbs={crumbs} out={out} logo />}
        eyebrow={p ? <><span><Flag code={p.rf.c} /> {countryOf(p.rf.c).name}</span><span>{DIVISIONS[p.rf.d].name}, {PROMOTIONS[p.rf.p].short}</span><span>{placeOf(p)}</span></> : <span>{roster.fighters.filter((f) => !f.rel && !f.ret).length.toLocaleString("en-US")} real fighters, as they stood on {fmtLong(startDayOf(roster))}</span>}
        first={name?.first}
        title={name?.last ?? "Whose career is it?"}
        blank={!p}
        say={p ? <>You take over on {fmtLong(startDayOf(roster))}: the record, the ranking, the contract and the rivals are yours from that day.</> : "Pick anybody. Their past stays real; what comes next is yours."}
        figs={p ? <><Fig n={recordOf(p)} k="Record" /><Fig n={ovr(p.f.attrs)} k="Overall" /><Fig n={p.rf.a} k="Years old" /></> : undefined}
      />
      <div className="wrap page-body mk-body">
        <section className="panel">
        <div className="mk-find">
          <Seg value={from} onChange={setFrom} options={[{ v: "ufc", label: "UFC" }, { v: "pfl", label: "PFL" }, ...(scene.length ? [{ v: "regional" as const, label: scene.map((x) => PROMOTIONS[x].short).join(", ") }] : [])]} />
          <select className="input" value={div} aria-label="Weight class" onChange={(e) => setDiv(e.target.value as DivisionId | "all")}>
            <option value="all">All weight classes</option>
            {DIVISION_IDS.map((d) => <option key={d} value={d}>{DIVISIONS[d].name}</option>)}
          </select>
          <input className="input" type="search" placeholder="Search every name" aria-label="Search a name" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="pills">{LISTS.map((x) => <button key={x.v} type="button" className={`pill${list === x.v ? " on" : ""}`} onClick={() => setList(x.v)}>{x.label}</button>)}</div>
        </div>
        <table className="tbl mk-real">
          <thead><tr><th>Rank</th><th>Fighter</th><th className="sm-hide">Weight class</th><th className="r">Record</th><th className="r sm-hide">Age</th><th className="c">Overall</th><th className="sm-hide">Outlook</th></tr></thead>
          <tbody>
            {rows.slice(0, 300).map((r) => (
              <tr key={r.rf.id} className={`click${value === r.rf.id ? " me" : ""}`} aria-selected={value === r.rf.id} {...rowLink(() => onPick(r.rf.id))}>
                <td>{r.interim ? <span className="rank ic" title="Interim champion">IC</span> : r.rank === 0 ? <span className="rank c">C</span> : r.rank ? <span className="rank">{r.rank}</span> : <span className="dim">–</span>}</td>
                <td><Flag code={r.rf.c} /> <b>{r.rf.n}</b>{r.rf.k && <span className="dim sm-hide"> "{r.rf.k}"</span>}</td>
                <td className="sm-hide">{DIVISIONS[r.rf.d].name}{mixed ? <span className="dim">, {PROMOTIONS[r.rf.p].short}</span> : null}</td>
                <td className="r">{recordOf(r)}</td>
                <td className="r sm-hide">{r.rf.a}</td>
                <td className="c"><Ovr v={ovr(r.f.attrs)} sm /></td>
                <td className="sm-hide">{potentialText(r.f, 0, 0.7)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="mk-none">Nobody fits all of that. Try another weight class, or everybody.</p>}
        {rows.length > 300 && <p className="mk-none">The first 300 of {rows.length}. A weight class or a name finds the rest.</p>}
        </section>
      </div>
      <MakeFoot who={p ? p.rf.n : "Nobody picked yet"} say={p ? `${placeOf(p)}, ${DIVISIONS[p.rf.d].name.toLowerCase()}, ${PROMOTIONS[p.rf.p].short}` : `${rows.length} on this list`} back={{ go: onBack }} next={{ label: "Start career", go: onStart }} missing={p ? null : { text: "Pick a fighter from the list" }} busy={busy} />
    </div>
  );
}
