// The numbers: how the strikes and the takedowns land, every rate against the rest of the division
// and against the real record, and what the finishes were.

import { clock, fmtMonth } from "../../core/time";
import { ordinal, plural } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS, the } from "../../data/promotions";
import type { Fighter, World } from "../../model/types";
import { useWorld } from "../../state/store";
import { boutsOf, resultFor } from "../../world/core";
import { finishTally } from "../../world/finishes";
import { Donut } from "../art";
import { Panel } from "../components";

/** The rates a fighter is measured by, from one source: this world's fights or the official numbers. */
interface Rates {
  land: number; take: number; acc: number; def: number; td: number; tdDef: number | null; sub: number; kd: number;
}

/** From this world's fights, once there's been a fight's worth. */
function hereRates(f: Fighter): Rates | null {
  const s = f.stats;
  const m = s.secs / 60;
  if (!s.fights || m <= 0) return null;
  const of = (n: number, d: number) => (d > 0 ? (n / d) * 100 : 0);
  return {
    land: s.sigL / m, take: s.sigAbs / m, acc: of(s.sigL, s.sigA), def: of(s.sigAbsA - s.sigAbs, s.sigAbsA),
    td: (s.tdL / m) * 15, tdDef: s.tdAbsA ? of(s.tdAbsA - s.tdAbs, s.tdAbsA) : null, sub: (s.subA / m) * 15, kd: (s.kd / m) * 15,
  };
}
function realRates(f: Fighter): Rates | null {
  const o = f.official;
  return o ? { land: o.slpm, take: o.sapm, acc: o.acc, def: o.def, td: o.td, tdDef: o.tdDef, sub: o.sub, kd: o.kd } : null;
}

const two = (v: number) => v.toFixed(2);
const pct = (v: number) => `${Math.round(v)}%`;
/** Each rate: its name, the ends of its line, how it's written, and whether more is better. */
const ROWS: [keyof Rates, string, number, number, (v: number) => string, 1 | -1][] = [
  ["land", "Strikes landed a minute", 0, 9, two, 1],
  ["take", "Strikes taken a minute", 0, 9, two, -1],
  ["acc", "Striking accuracy", 20, 75, pct, 1],
  ["def", "Striking defence", 25, 80, pct, 1],
  ["td", "Takedowns in 15 minutes", 0, 7, two, 1],
  ["tdDef", "Takedown defence", 0, 100, pct, 1],
  ["sub", "Submission tries in 15 minutes", 0, 4, two, 1],
  ["kd", "Knockdowns in 15 minutes", 0, 2.5, two, 1],
];

/** Where a number stands among the others: the average, and the place counted from the best. */
function among(v: number, others: number[], better: 1 | -1): { avg: number; place: number; of: number } | null {
  if (others.length < 7) return null;
  return { avg: others.reduce((s, x) => s + x, 0) / others.length, place: 1 + others.filter((x) => (x - v) * better > 1e-9).length, of: others.length + 1 };
}

/** `spot`: the average and the place among the others; `avg` alone where there's no better or worse. */
function Rate({ name, real, here, lo, hi, say, spot, avg = spot?.avg ?? null }: { name: string; real: number | null; here: number | null; lo: number; hi: number; say: (v: number) => string; spot: ReturnType<typeof among>; avg?: number | null }) {
  const at = (v: number) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100))}%`;
  const said = [here !== null && `This world ${say(here)}`, real !== null && `real ${say(real)}`, avg !== null && `the division's average ${say(avg)}`, spot && `${spot.place === 1 ? "best" : ordinal(spot.place)} of ${spot.of}`].filter(Boolean).join(", ");
  return (
    <div className="rc-row" role="row" title={`${name}. ${said}.`}>
      <span className="rc-k" role="rowheader">{name}</span>
      <b className="rc-v" role="cell">{here !== null ? say(here) : real !== null ? say(real) : "–"}</b>
      <span className="rc-line" aria-hidden="true">
        {real !== null && here !== null && <em style={{ left: `min(${at(real)}, ${at(here)})`, right: `calc(100% - max(${at(real)}, ${at(here)}))` }} />}
        {avg !== null && <u style={{ left: at(avg) }} />}
        {real !== null && <i className="rc-dot real" style={{ left: at(real) }} />}
        {here !== null && <i className="rc-dot" style={{ left: at(here) }} />}
      </span>
      <span className="rc-p" role="cell">{spot ? <><b className={spot.place <= 3 ? "good" : undefined}>{spot.place === 1 ? "Best" : ordinal(spot.place)}</b> of {spot.of}</> : avg !== null ? <>usual: {say(avg)}</> : ""}</span>
    </div>
  );
}

/** Shares of a whole in one bar, each part named with its number. */
function Shares({ parts }: { parts: [string, number][] }) {
  const sum = parts.reduce((s, x) => s + x[1], 0);
  if (!sum) return <p className="small dim">Nothing counted yet.</p>;
  return (
    <div className="fp-end-bar shares">
      {parts.map(([k, v], i) => (
        <div key={k} className={["ko", "sub", "dec"][i]} style={{ flexGrow: Math.max(v, 0.001) }}><i /><b>{Math.round((v / sum) * 100)}%</b><span>{k}</span></div>
      ))}
    </div>
  );
}

/** What the wins were finished with: real ones before this world, and this world's. */
function Finishes({ w, f }: { w: World; f: Fighter }) {
  const t = finishTally(w, f);
  if (!t.all.length) return null;
  const most = t.all[0].n;
  const real = new Map(t.real.map((x) => [x.name, x.n]));
  return (
    <Panel title="What finished them" hint={plural(t.all.reduce((s, x) => s + x.n, 0), "finish", "finishes")}>
      <ul className="fp-fin">
        {t.all.slice(0, 10).map((x) => {
          const r = real.get(x.name) ?? 0;
          return (
            <li key={x.name} title={r && x.n - r ? `${r} before this world, ${x.n - r} in it` : r ? "Before this world" : "In this world"}>
              <span>{x.name.replace(/^./, (c) => c.toUpperCase())}</span>
              <i aria-hidden="true"><em style={{ width: `${(r / most) * 100}%` }} /><b style={{ width: `${((x.n - r) / most) * 100}%` }} /></i>
              <strong>{x.n}</strong>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function Numbers({ f }: { f: Fighter }) {
  const w = useWorld();
  const s = f.stats;
  const o = f.official;
  const here = hereRates(f);
  const real = realRates(f);
  if (!here && !real)
    return <Panel title="The numbers start with the first fight"><p className="small dim">{f.surname} hasn't fought in this world yet, and has no official numbers from before it. Strikes, takedowns, accuracy and defence are counted from the first fight on, and set against the rest of the division.</p></Panel>;
  // Everybody else at the weight in the same promotion, each by what there is of them.
  const others = f.promo && f.status === "active" ? Object.values(w.fighters).filter((x) => x.id !== f.id && x.promo === f.promo && x.div === f.div && x.status === "active") : [];
  const peers = others.map((x) => (x.stats.fights >= 2 ? hereRates(x) : null) ?? realRates(x)).filter((x): x is Rates => !!x);
  const mine = here ?? real!;
  const spots = ROWS.map(([k, , , , , better]) => (mine[k] === null ? null : among(mine[k]!, peers.map((x) => x[k]).filter((v): v is number => v !== null), better)));
  const compared = spots.find((x) => x);
  // Shares of the wins, before this world and in it.
  const won = { n: 0, ko: 0, sub: 0, dec: 0 };
  for (const b of boutsOf(w, f)) {
    if (b.status !== "done" || !b.res || resultFor(b, f.id) !== "W" || PROMOTIONS[b.promo]?.tier === "amateur") continue;
    won.n++;
    if (b.res.method === "KO" || b.res.method === "TKO") won.ko++;
    else if (b.res.method === "SUB") won.sub++;
    else won.dec++;
  }
  const before = { ko: f.rec.koW - won.ko, sub: f.rec.subW - won.sub, dec: f.rec.decW - won.dec };
  const beforeN = before.ko + before.sub + before.dec;
  // How the others win, for whoever has won five or more: what's usual here, with no better or worse.
  const winners = others.map((x) => x.rec).filter((r) => r.w >= 5);
  const usual = (k: "koW" | "subW" | "decW") => (winners.length < 7 ? null : (winners.reduce((s, r) => s + r[k] / r.w, 0) / winners.length) * 100);
  const of = (n: number, d: number) => (d > 0 ? (n / d) * 100 : null);
  const useReal = !here && o?.stand !== undefined;
  const pos: [string, number][] = useReal ? [["Standing", o!.stand ?? 0], ["Clinch", o!.clinch ?? 0], ["Ground", o!.ground ?? 0]] : [["Standing", s.dist], ["Clinch", s.clinch], ["Ground", s.ground]];
  const tgt: [string, number][] = useReal ? [["Head", o!.head ?? 0], ["Body", o!.body ?? 0], ["Legs", o!.leg ?? 0]] : [["Head", s.head], ["Body", s.body], ["Legs", s.leg]];
  const n = f.prior?.n ?? 0;
  // The takedowns: their own when they shoot, else how many they stop, here or by the official count.
  const td = here && s.tdA ? { k: "Takedowns finished", v: s.tdL / s.tdA, of: `${s.tdL} of ${s.tdA}` }
    : here && s.tdAbsA ? { k: "Takedowns stopped", v: 1 - s.tdAbs / s.tdAbsA, of: `${s.tdAbsA - s.tdAbs} of ${s.tdAbsA}` }
    : o?.tdDef !== undefined ? { k: "Takedowns stopped", v: o.tdDef / 100, of: "official UFC number" } : null;
  return (
    <div className="stack">
      <div className="fp-four">
        <div className="fp-acc">
          <Donut value={(here ?? real)!.acc / 100} />
          <div><h4>Strikes on target</h4><b>{Math.round((here ?? real)!.acc)}%</b><small>{here ? `${s.sigL} of ${s.sigA}` : "official UFC number"}</small></div>
        </div>
        <div className="fp-acc">
          <Donut value={td ? td.v : 0} color="var(--ink)" />
          <div><h4>{td ? td.k : "Takedowns"}</h4><b>{td ? `${Math.round(td.v * 100)}%` : "–"}</b><small>{td ? td.of : "none tried yet, either way"}</small></div>
        </div>
        <div><h4>Where they land</h4><Shares parts={tgt} /></div>
        <div><h4>From where</h4><Shares parts={pos} /></div>
      </div>
      <Panel title={compared ? "Against the division" : "Rate by rate"} hint={compared ? `${compared.of} at ${DIVISIONS[f.div].name.toLowerCase()} in ${the(f.promo!)}` : undefined}>
        <div className="rc-legend">
          {here && <span><i className="rc-dot" /> This world: {plural(s.fights, "fight")}, {clock(s.secs / Math.max(1, s.fights))} on average, {plural(s.kd, "knockdown")}</span>}
          {real && <span><i className="rc-dot real" /> Real: {n ? `${plural(n, "UFC fight")} before ${fmtMonth(w.start)}` : `before ${fmtMonth(w.start)}`}</span>}
          {compared && <span><u /> The division's average</span>}
        </div>
        <div className="rc-rows" role="table" aria-label="Each rate, against the division's average and the real one">
          {ROWS.map(([k, name, lo, hi, say], i) => <Rate key={k} name={name} real={real ? real[k] : null} here={here ? here[k] : null} lo={lo} hi={hi} say={say} spot={spots[i]} />)}
          {([["Wins by knockout", "ko", "koW"], ["Wins by submission", "sub", "subW"], ["Wins by decision", "dec", "decW"]] as const).map(([name, k, all]) => (
            <Rate key={k} name={name} real={f.real ? of(before[k], beforeN) : null} here={of(won[k], won.n)} lo={0} hi={100} say={pct} spot={null} avg={usual(all)} />
          ))}
        </div>
        {here && s.fights < 4 && <p className="small dim rc-few">{plural(s.fights, "fight")} say little yet{f.real ? ": the two come together over a career" : ""}.</p>}
      </Panel>
      <Finishes w={w} f={f} />
    </div>
  );
}
