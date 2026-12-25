// How the fighter fights: the three styles and how well each is known, where at range they're at
// their best, and every technique with what it does.

import { FIGHT_STYLES, KIND_NAMES, STYLE_KINDS, TRAIT_NAMES, combosOf, masteryName, slotOf, styleFit, styleTraits, type StyleId, type TraitKey } from "../../data/fightstyles";
import { MASTERY_NAMES, TECHNIQUES, TECH_IDS, type TechGroup, type TechId } from "../../data/techniques";
import { provenOf } from "../../engine/ways";
import { ATTR_INFO } from "../../model/attributes";
import type { Fighter } from "../../model/types";
import { lowerStart, plural } from "../../core/util";
import { fightStyle, masteryCurve } from "../../world/fightstyle";
import { Empty, Panel } from "../components";
import { Flow } from "../flow";
import { FighterRange } from "../range";
import { StyleEdges } from "../stylematch";

function StyleCard({ f, id, m, kind }: { f: Fighter; id: StyleId; m: number; kind: string }) {
  const sd = FIGHT_STYLES[id];
  const fit = styleFit(f.attrs, id);
  const at = masteryCurve(m);
  const traits = (Object.entries(styleTraits(id)) as [TraitKey, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
  return (
    <section className="panel fp-style c4">
      <header>
        <p>{kind}, from {sd.from}</p>
        <h3>{sd.name}</h3>
        <div className="fp-master"><b>{Math.round(m)}</b><i aria-hidden="true"><em style={{ width: `${m}%` }} /></i><span>{masteryName(m)}</span></div>
      </header>
      <p>{sd.desc}</p>
      <ul className="style-how">{sd.how.map((h) => <li key={h}>{h}</li>)}</ul>
      <h4>In the cage, at this mastery</h4>
      <div className="fp-tr">
        {traits.map(([k, v]) => (
          <div key={k}>
            <span>{TRAIT_NAMES[k]}</span>
            <i title={`${Math.round(v * at * 100)} of ${Math.round(v * 100)} at full mastery`}><u style={{ width: `${Math.min(100, Math.round(v * 100))}%` }} /><em style={{ width: `${Math.min(100, Math.round(v * at * 100))}%` }} /></i>
          </div>
        ))}
      </div>
      <p className="small muted">Built on {sd.keys.map((k) => lowerStart(ATTR_INFO[k].name)).join(", ")}: {fit >= 70 ? "a natural fit" : fit >= 45 ? "a good fit" : "not where the strengths are"} ({fit}%).</p>
      <div className="row tight">
        {sd.tech.map((t) => (
          <span key={t} className={`badge${(f.tech[t] ?? 0) > 0 ? " info" : ""}`} title={TECHNIQUES[t].desc}>{TECHNIQUES[t].name}{(f.tech[t] ?? 0) > 0 ? ` ${"★".repeat(f.tech[t] ?? 0)}` : ""}</span>
        ))}
      </div>
      <StyleEdges id={id} />
    </section>
  );
}

const GROUP_ORDER: TechGroup[] = ["Boxing", "Kicks", "Clinch", "Wrestling", "Defence", "Top game", "Submissions"];

function Techniques({ f }: { f: Fighter }) {
  const known = TECH_IDS.filter((t) => (f.tech[t] ?? 0) > 0);
  if (!known.length) return <Panel title="Techniques"><Empty title="None drilled yet">{f.ctrl ? "Pick some on the Training page: a technique takes weeks, and shows up in the fights once it's sharp." : "Nothing stands out on tape."}</Empty></Panel>;
  // Wins by it on the real record: where a real fighter's techniques come from.
  const proven = f.real ? provenOf(f.id) : {};
  const groups = [...GROUP_ORDER, ...new Set(known.map((t) => TECHNIQUES[t].group).filter((g) => !GROUP_ORDER.includes(g)))].map((g) => ({ g, list: known.filter((t) => TECHNIQUES[t].group === g).sort((a, b) => (f.tech[b] ?? 0) - (f.tech[a] ?? 0)) })).filter((x) => x.list.length);
  return (
    <Flow min={360}>
      {groups.map(({ g, list }) => (
        <Panel key={g} title={g} hint={plural(list.length, "technique")}>
          <ul className="fp-tech">
            {list.map((t: TechId) => {
              const n = f.tech[t] ?? 0;
              return (
                <li key={t}>
                  <div><b>{TECHNIQUES[t].name}</b>{TECHNIQUES[t].exclusive && <span className="badge info">Signature</span>}</div>
                  <span title={MASTERY_NAMES[n]}><span className="stars">{"★".repeat(n)}<span className="off" aria-hidden>{"★".repeat(3 - n)}</span></span> {MASTERY_NAMES[n]}</span>
                  <p>{TECHNIQUES[t].desc}{proven[t] ? ` ${plural(proven[t]!, "win")} by it on the real record.` : ""}</p>
                </li>
              );
            })}
          </ul>
        </Panel>
      ))}
    </Flow>
  );
}

export function Style({ f }: { f: Fighter }) {
  const st = fightStyle(f);
  const known = Object.entries(st.known ?? {}) as [StyleId, number][];
  const combos = combosOf(st);
  return (
    <div className="stack">
      <div className="grid fp-styles">
        {STYLE_KINDS.map((k) => <StyleCard key={k} f={f} id={slotOf(st, k).id} m={slotOf(st, k).m} kind={KIND_NAMES[k]} />)}
      </div>
      {(combos.length > 0 || known.length > 0) && (
        <div className="fp-combos">
          {combos.map((c) => <p key={c.name}><b>{c.name}</b>{c.desc}</p>)}
          {known.length > 0 && <p><b>Also knows</b>{known.map(([id, m]) => `${FIGHT_STYLES[id].name} (${Math.round(m)})`).join(", ")}. Going back to one starts from there.</p>}
        </div>
      )}
      <FighterRange f={f} />
      <Techniques f={f} />
      <p className="small dim">Mastery grows with fights, years in the gym and style coaching{f.ctrl ? " (on the Training page)" : ""}.</p>
    </div>
  );
}
