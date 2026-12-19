// Any two fighters side by side, the way a broadcast puts them up before a fight: the two of
// them face to face, the tale of the tape with the better side marked and by how much, their
// shapes on one chart, the styles head to head and the keys for each, the odds from simulated
// fights and how each would win, their history and the opponents they share, every attribute.
// Opens on your fighter against the next opponent; a click swaps to the champion or the #1.

import { useEffect, useMemo, useState } from "react";
import { ageYears } from "../../core/time";
import { hashString } from "../../core/rng";
import { heightText, plainName, reachText } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { ATTR_GROUPS, ATTR_INFO, GROUP_NAMES, ovr, type AttrGroup, type AttrKey } from "../../model/attributes";
import type { Bout, Fighter, World } from "../../model/types";
import { methodText, simulate } from "../../engine/sim";
import { FIGHT_STYLES, KIND_NAMES, STYLE_KINDS, slotOf } from "../../data/fightstyles";
import { onNight, sizeGap } from "../../career/shortnotice";
import { fightStyle } from "../../world/fightstyle";
import { rankLabel, recordText, resultFor, fullName } from "../../world/core";
import { useWorld } from "../../state/store";
import { go, Link } from "../router";
import { Empty, Flag, Form, Panel, RadarChart, TapeRow } from "../components";
import { Band } from "../art";
import { SIGNATURES, signaturesOf } from "../../world/traits";
import { MatchupEdges } from "../stylematch";

const GROUPS = Object.keys(ATTR_GROUPS) as AttrGroup[];
const groupAvg = (f: Fighter, g: AttrGroup) => {
  const ks = ATTR_GROUPS[g] as readonly AttrKey[];
  return ks.reduce((a, k) => a + f.attrs[k], 0) / ks.length;
};

/** The pairs a click away: your fighter and the next opponent, the champion, the #1. */
function quickPairs(w: World, A?: Fighter, B?: Fighter): { label: string; a: string; b: string }[] {
  const out: { label: string; a: string; b: string }[] = [];
  const me = w.career.fighters.map((id) => w.fighters[id]).find((f) => f && f.status === "active");
  if (me) {
    const bout = me.booked ? w.bouts[me.booked] : undefined;
    if (bout && bout.status === "booked") out.push({ label: "You vs next opponent", a: me.id, b: bout.a === me.id ? bout.b : bout.a });
    const ps = me.promo ? w.promos[me.promo] : undefined;
    const champ = ps?.champs[me.div];
    if (champ && champ !== me.id && w.fighters[champ]) out.push({ label: "You vs the champion", a: me.id, b: champ });
    const top = ps?.ranks[me.div]?.find((id) => id !== me.id && id !== champ);
    if (top && w.fighters[top]) out.push({ label: "You vs the #1", a: me.id, b: top });
  }
  if (A && B) out.push({ label: "Swap sides ⇄", a: B.id, b: A.id });
  return out;
}

export function Compare({ a, b }: { a?: string; b?: string }) {
  const w = useWorld();
  const A = a ? w.fighters[a] : undefined;
  const B = b ? w.fighters[b] : undefined;
  const set = (side: "a" | "b", id: string) => go(`/compare/${side === "a" ? id : A?.id ?? "-"}/${side === "b" ? id : B?.id ?? "-"}`);
  const quick = quickPairs(w, A, B);
  // Nothing picked: straight to your fighter against the next opponent, or the champion.
  useEffect(() => {
    if (!a && !b && quick.length) window.location.replace(`#/compare/${quick[0].a}/${quick[0].b}`);
  }, [a, b]);
  return (
    <>
      <Band eyebrow="Head to head" title={A && B ? `${A.surname} vs ${B.surname}` : "Compare fighters"} sub="Any two fighters side by side: the tale of the tape, their shapes, the styles, the odds and how each would win." />
      <div className="wrap page-body">
        <div className="cmp-pick">
          <Picker w={w} label="Red corner" value={A} onPick={(id) => set("a", id)} />
          <span className="cmp-vs">vs</span>
          <Picker w={w} label="Blue corner" value={B} onPick={(id) => set("b", id)} />
        </div>
        {quick.length > 0 && (
          <div className="cmp-quick" role="group" aria-label="Quick pairs">
            {quick.map((q) => (
              <button key={q.label} type="button" className={`chip${A?.id === q.a && B?.id === q.b ? " on" : ""}`} onClick={() => go(`/compare/${q.a}/${q.b}`)}>{q.label}</button>
            ))}
          </div>
        )}
        {A && B ? <Head w={w} A={A} B={B} /> : <div className="panel"><Empty title="Pick two fighters">Search by name: any fighter in the world, active or retired.</Empty></div>}
      </div>
    </>
  );
}

function Picker({ w, label, value, onPick }: { w: World; label: string; value?: Fighter; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const t = plainName(q);
    if (t.length < 2) return [];
    return Object.values(w.fighters)
      .filter((f) => plainName(fullName(f)).includes(t))
      .sort((x, y) => Number(y.status === "active") - Number(x.status === "active") || y.pop - x.pop)
      .slice(0, 8);
  }, [q, w]);
  return (
    <div className="cmp-picker">
      <div className="label">{label}</div>
      {value && <div className="cmp-cur"><Flag code={value.country} /> <b>{value.first} {value.surname}</b> <span className="dim small">{recordText(value)}</span></div>}
      <input className="input" placeholder={value ? "Change…" : "Search by name"} aria-label={`${label}: search by name`} value={q} onChange={(e) => setQ(e.target.value)} />
      {hits.length > 0 && (
        <ul className="cmp-hits" role="listbox" aria-label={`${label}: matches`}>
          {hits.map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => { onPick(f.id); setQ(""); }}>
                <Flag code={f.country} /> {fullName(f)} <span className="dim small">{recordText(f)} · {DIVISIONS[f.div].short}{f.status === "retired" ? " · retired" : f.promo ? ` · ${PROMOTIONS[f.promo].short}` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The two of them face to face: name, flag, record, where they stand, and the overall. */
function FaceOff({ w, A, B }: { w: World; A: Fighter; B: Fighter }) {
  const where = (f: Fighter) => {
    if (f.status === "retired") return "Retired";
    if (!f.promo) return "Free agent";
    const r = rankLabel(w, f);
    return `${PROMOTIONS[f.promo].short} · ${r === "C" ? "Champion" : r === "IC" ? "Interim champion" : r || "Unranked"}`;
  };
  const side = (f: Fighter, c: "a" | "b") => {
    const o = Math.round(ovr(f.attrs));
    return (
      <div className={`fo-side ${c}`}>
        <div className="fo-ovr" title="Overall rating">{o}<small>overall</small></div>
        <div className="fo-who">
          <div className="fo-flag"><Flag code={f.country} lg /> <span>{DIVISIONS[f.div].name}</span></div>
          <Link to={`/fighter/${f.id}`} className="fo-name"><span className="fo-first">{f.first}</span> {f.surname}</Link>
          <div className="fo-rec">{recordText(f)} <span className="dim">· {where(f)}</span></div>
        </div>
      </div>
    );
  };
  return (
    <section className="faceoff" aria-label={`${fullName(A)} against ${fullName(B)}`}>
      {side(A, "a")}
      <div className="fo-vs">VS</div>
      {side(B, "b")}
    </section>
  );
}

function Head({ w, A, B }: { w: World; A: Fighter; B: Fighter }) {
  const finRate = (f: Fighter) => (f.rec.w ? (f.rec.koW + f.rec.subW) / f.rec.w : -1);
  const inch = (n: number) => `${Math.round(n)}"`;
  const yrs = (n: number) => `${Math.round(n)} yr${Math.round(n) === 1 ? "" : "s"}`;
  const ageA = ageYears(A.birth, w.day);
  const ageB = ageYears(B.birth, w.day);
  return (
    <div className="stack">
      <FaceOff w={w} A={A} B={B} />
      <div className="grid">
        <div className="c7 stack">
          <Panel title="Tale of the tape" hint="The better side in green, and by how much">
            <div className="tt">
              <TapeRow label="Record" a={recordText(A)} b={recordText(B)} d={A.rec.w - A.rec.l - (B.rec.w - B.rec.l)} />
              <TapeRow label="Age" a={ageA} b={ageB} d={ageB - ageA} gap={yrs} title="Younger is marked" />
              <TapeRow label="Height" a={heightText(A.height)} b={heightText(B.height)} d={A.height - B.height} gap={inch} />
              <TapeRow label="Reach" a={reachText(A)} b={reachText(B)} d={A.reach - B.reach} gap={inch} />
              <TapeRow label="Stance" a={cap(A.stance)} b={cap(B.stance)} />
              {STYLE_KINDS.map((k) => (
                <TapeRow key={k} label={`${KIND_NAMES[k]} style`} a={FIGHT_STYLES[slotOf(fightStyle(A), k).id].name} b={FIGHT_STYLES[slotOf(fightStyle(B), k).id].name} />
              ))}
              <TapeRow label="Overall" a={Math.round(ovr(A.attrs))} b={Math.round(ovr(B.attrs))} d={Math.round(ovr(A.attrs)) - Math.round(ovr(B.attrs))} gap={(n) => String(n)} />
              <TapeRow label="Finish rate" a={finRate(A) < 0 ? "–" : `${Math.round(finRate(A) * 100)}%`} b={finRate(B) < 0 ? "–" : `${Math.round(finRate(B) * 100)}%`} d={finRate(A) < 0 || finRate(B) < 0 ? undefined : finRate(A) - finRate(B)} />
              <TapeRow label="KO wins" a={A.rec.koW} b={B.rec.koW} d={A.rec.koW - B.rec.koW} />
              <TapeRow label="Sub wins" a={A.rec.subW} b={B.rec.subW} d={A.rec.subW - B.rec.subW} />
              <TapeRow label="Streak" a={streakText(A.streak)} b={streakText(B.streak)} d={A.streak - B.streak} />
              <TapeRow label="Traits" a={signaturesOf(A).map((t) => SIGNATURES[t].name).join(", ") || "–"} b={signaturesOf(B).map((t) => SIGNATURES[t].name).join(", ") || "–"} />
              <TapeRow label="Form" a={<Form w={w} f={A} n={5} />} b={<Form w={w} f={B} n={5} />} />
            </div>
          </Panel>
          <MatchupEdges a={A} b={B} />
        </div>
        <div className="c5 stack">
          <Odds A={A} B={B} />
          <Panel title="Their shapes" hint="Each side of the game, the average of its attributes">
            <RadarChart axes={GROUPS.map((g) => GROUP_NAMES[g])} a={GROUPS.map((g) => groupAvg(A, g))} b={GROUPS.map((g) => groupAvg(B, g))} names={[A.surname, B.surname]} />
          </Panel>
          <History w={w} A={A} B={B} />
          <Shared w={w} A={A} B={B} />
        </div>
      </div>
      <Panel title="Attributes" hint="The better of the two in green">
        <div className="cmp-attrs">
          {GROUPS.map((g) => (
            <div key={g} className="cmp-group">
              <h4>{GROUP_NAMES[g]}</h4>
              {(ATTR_GROUPS[g] as readonly AttrKey[]).map((k) => {
                const x = A.attrs[k];
                const y = B.attrs[k];
                const up = x > y + 0.4 ? 1 : y > x + 0.4 ? -1 : 0;
                return (
                  <div key={k} className="cmp-attr" title={ATTR_INFO[k].desc}>
                    <b className={up > 0 ? "better" : ""}>{x.toFixed(0)}</b>
                    <span className={`cmp-bar l${up > 0 ? " on" : ""}`}><i style={{ width: `${(x / 20) * 100}%` }} /></span>
                    <span className="cmp-k">{ATTR_INFO[k].name}</span>
                    <span className={`cmp-bar${up < 0 ? " on" : ""}`}><i style={{ width: `${(y / 20) * 100}%` }} /></span>
                    <b className={up < 0 ? "better" : ""}>{y.toFixed(0)}</b>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function streakText(n: number): string {
  return n > 0 ? `Won ${n}` : n < 0 ? `Lost ${-n}` : "–";
}

type Way = "KO" | "SUB" | "DEC";
const WAYS: Way[] = ["KO", "SUB", "DEC"];
const WAY_NAMES: Record<Way, string> = { KO: "KO/TKO", SUB: "Submission", DEC: "Decision" };

/**
 * The odds from sixty simulated fights at the heavier of the two weights, three rounds, played
 * as soon as the page opens (ten at a time, so it never stalls): who wins, the line, and how
 * each would do it.
 */
function Odds({ A, B }: { A: Fighter; B: Fighter }) {
  const N = 60;
  const div = DIVISIONS[A.div].limit >= DIVISIONS[B.div].limit ? A.div : B.div;
  const [res, setRes] = useState<{ n: number; a: Record<Way, number>; b: Record<Way, number>; draw: number } | null>(null);
  useEffect(() => {
    let alive = true;
    const seed = hashString(`${A.id}:${B.id}`);
    // Whoever comes up a weight for it gives away the size, and a short frame pays for carrying it.
    const a = onNight(A, { div });
    const b = onNight(B, { div });
    const size = sizeGap(A, B, div, DIVISIONS[div].limit);
    const acc = { n: 0, a: { KO: 0, SUB: 0, DEC: 0 }, b: { KO: 0, SUB: 0, DEC: 0 }, draw: 0 };
    setRes(null);
    const batch = () => {
      if (!alive) return;
      for (let k = 0; k < 10 && acc.n < N; k++, acc.n++) {
        const o = simulate({ a, b, condA: size === undefined ? undefined : { size }, condB: size === undefined ? undefined : { size: -size }, rounds: 3, roundSec: 300, div, seed: (seed + acc.n * 7919) >>> 0, log: false, tier: 5 });
        const way: Way = o.method === "SUB" ? "SUB" : o.method === "KO" || o.method === "TKO" ? "KO" : "DEC";
        if (o.winner === "a") acc.a[way]++;
        else if (o.winner === "b") acc.b[way]++;
        else acc.draw++;
      }
      setRes({ ...acc, a: { ...acc.a }, b: { ...acc.b } });
      if (acc.n < N) window.setTimeout(batch, 0);
    };
    const t = window.setTimeout(batch, 30);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [A.id, B.id]);
  const sum = (r: Record<Way, number>) => r.KO + r.SUB + r.DEC;
  const p = res && res.n ? (sum(res.a) + res.draw / 2) / res.n : 0.5;
  const line = (q: number) => (q >= 0.5 ? `-${Math.round((q / Math.max(0.01, 1 - q)) * 100)}` : `+${Math.round(((1 - q) / Math.max(0.01, q)) * 100)}`);
  return (
    <Panel title="The odds" hint={res && res.n < N ? `Playing the fight… ${res.n} of ${N}` : `${N} simulated fights, three rounds${A.div === B.div ? "" : ` at ${DIVISIONS[div].name.toLowerCase()}`}`}>
      <div className="cmp-odds">
        <div><div className="big">{Math.round(p * 100)}%</div><div className="small dim">{A.surname} · {line(p)}</div></div>
        <div className="r2"><div className="big">{Math.round((1 - p) * 100)}%</div><div className="small dim">{B.surname} · {line(1 - p)}</div></div>
      </div>
      {res && res.n > 0 && (
        <>
          <div className="way-bar" role="img" aria-label={`${A.surname}: ${WAYS.map((x) => `${WAY_NAMES[x]} ${Math.round((res.a[x] / res.n) * 100)}%`).join(", ")}. ${B.surname}: ${WAYS.map((x) => `${WAY_NAMES[x]} ${Math.round((res.b[x] / res.n) * 100)}%`).join(", ")}.`}>
            {WAYS.map((x) => res.a[x] > 0 && <i key={`a${x}`} className={`a ${x}`} style={{ flexGrow: res.a[x] }}>{res.a[x] / res.n >= 0.08 ? x === "KO" ? "KO" : x === "SUB" ? "SUB" : "DEC" : ""}</i>)}
            {res.draw > 0 && <i className="draw" style={{ flexGrow: res.draw }} />}
            {[...WAYS].reverse().map((x) => res.b[x] > 0 && <i key={`b${x}`} className={`b ${x}`} style={{ flexGrow: res.b[x] }}>{res.b[x] / res.n >= 0.08 ? x === "KO" ? "KO" : x === "SUB" ? "SUB" : "DEC" : ""}</i>)}
          </div>
          <div className="way-cols">
            {([[A, res.a], [B, res.b]] as [Fighter, Record<Way, number>][]).map(([f, r], i) => (
              <ul key={f.id} className={i ? "b" : "a"}>
                {WAYS.map((x) => <li key={x}><span>{WAY_NAMES[x]}</span><b>{Math.round((r[x] / res.n) * 100)}%</b></li>)}
              </ul>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}

function doneBouts(w: World, f: Fighter): Bout[] {
  return f.bouts.map((id) => w.bouts[id]).filter((b) => b && b.status === "done" && b.res);
}

function History({ w, A, B }: { w: World; A: Fighter; B: Fighter }) {
  const met = doneBouts(w, A).filter((b) => b.a === B.id || b.b === B.id);
  return (
    <Panel title="Against each other">
      {met.length === 0 ? (
        <p className="small dim">They haven't fought in this world.</p>
      ) : (
        <ul className="cmp-list">
          {met.map((b) => {
            const r = resultFor(b, A.id);
            return (
              <li key={b.id}>
                <b>{r === "W" ? `${A.surname} won` : r === "L" ? `${B.surname} won` : r === "NC" ? "No contest" : "Draw"}</b> · {methodText(b.res!.method, b.res!.detail)}
                <div className="tiny dim">{w.events[b.ev]?.name ?? ""}</div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/** Opponents both have fought, and how each did. */
function Shared({ w, A, B }: { w: World; A: Fighter; B: Fighter }) {
  const res = (f: Fighter) => {
    const m = new Map<string, string[]>();
    for (const b of doneBouts(w, f)) {
      const o = b.a === f.id ? b.b : b.a;
      if (o === A.id || o === B.id) continue;
      const r = resultFor(b, f.id);
      const how = b.res!.method === "DEC" ? "DEC" : b.res!.method === "TKO" ? "KO" : b.res!.method;
      (m.get(o) ?? m.set(o, []).get(o)!).push(`${r} ${how}`);
    }
    return m;
  };
  const ra = res(A);
  const rb = res(B);
  const common = [...ra.keys()].filter((o) => rb.has(o) && w.fighters[o]);
  return (
    <Panel title="Common opponents" flush>
      {common.length === 0 ? (
        <Empty title="None in this world yet" />
      ) : (
        <table className="tbl compact">
          <thead><tr><th className="r">{A.surname}</th><th className="c">Opponent</th><th>{B.surname}</th></tr></thead>
          <tbody>
            {common.map((o) => (
              <tr key={o}>
                <td className="r">{ra.get(o)!.map((x, i) => <span key={i} className={`cmp-r ${x[0]}`}>{x}</span>)}</td>
                <td className="c"><Link to={`/fighter/${o}`}>{w.fighters[o].first} {w.fighters[o].surname}</Link></td>
                <td>{rb.get(o)!.map((x, i) => <span key={i} className={`cmp-r ${x[0]}`}>{x}</span>)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
