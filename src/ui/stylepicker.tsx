// Picking how a fighter strikes, wrestles or grapples: the families as chips that wrap (the
// fighter's own background first), the styles as tiles with how well each suits them, and
// a card for the chosen one: what it does in a fight, its trait profile, its signature
// techniques and what it is built on. New Career shows one slot at a time at full size,
// the families and tiles on the left and the card beside them.

import { useEffect, useState } from "react";
import { ATTR_INFO, type AttrKey } from "../model/attributes";
import type { BaseArt } from "../data/styles";
import { TECHNIQUES } from "../data/techniques";
import {
  FIGHT_STYLES, KIND_GROUPS, KIND_NAMES, TRAIT_NAMES, styleFit, stylesForArt,
  type StyleGroup, type StyleId, type StyleKind, type TraitKey,
} from "../data/fightstyles";
import { RANGE_IDS, styleRangeProfile } from "../engine/range";
import { RangeStrip } from "./range";

type Tab = "own" | StyleGroup;

/** How well a style suits the fighter against the best one available: a label and five dots. */
function fitLabel(fit: number, best: number): { label: string; dots: number } {
  const gap = best - fit;
  if (gap <= 4) return { label: "Natural fit", dots: 5 };
  if (gap <= 10) return { label: "Good fit", dots: 4 };
  if (gap <= 18) return { label: "Fair fit", dots: 3 };
  if (gap <= 28) return { label: "Hard work", dots: 2 };
  return { label: "Uphill", dots: 1 };
}

/** How well one style suits the fighter, against the best of its kind (the tab over each picker says it too). */
export function styleFitFor(kind: StyleKind, attrs: Record<AttrKey, number>, id: StyleId): { label: string; dots: number } {
  const best = Math.max(...Object.values(FIGHT_STYLES).filter((s) => s.kind === kind).map((s) => styleFit(attrs, s.id)));
  return fitLabel(styleFit(attrs, id), best);
}

/** The five fit dots. */
export function FitDots({ n }: { n: number }) {
  return <i className="sp-dots" aria-hidden="true">{[1, 2, 3, 4, 5].map((k) => <em key={k} className={k <= n ? "on" : ""} />)}</i>;
}

export function StylePicker({ kind, art, value, attrs, onChange, label }: { kind: StyleKind; art: BaseArt; value: StyleId; attrs: Record<AttrKey, number>; onChange: (id: StyleId) => void; label?: string }) {
  const own = stylesForArt(art, kind);
  const groups = KIND_GROUPS[kind].filter((g) => Object.values(FIGHT_STYLES).some((s) => s.kind === kind && s.group === g));
  const home: Tab = own.includes(value) ? "own" : FIGHT_STYLES[value].group;
  const [tab, setTab] = useState<Tab>(home);
  // A new background brings its own styles back to the front.
  useEffect(() => setTab(own.includes(value) ? "own" : FIGHT_STYLES[value].group), [art]);
  const all = Object.values(FIGHT_STYLES).filter((s) => s.kind === kind);
  const fits = Object.fromEntries(all.map((s) => [s.id, styleFit(attrs, s.id)])) as Record<StyleId, number>;
  const best = Math.max(...Object.values(fits));
  const list = tab === "own" ? own : all.filter((s) => s.group === tab).map((s) => s.id);
  const cur = FIGHT_STYLES[value];
  const mine = own.includes(value);
  const fit = fitLabel(fits[value], best);
  const traits = (Object.entries(cur.t) as [TraitKey, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
  // Where it's fought on the feet: every striking style, and the wrestling styles built on the clinch.
  // The rest (a shot from open space, the ground game) would only show an empty strip.
  const rp = styleRangeProfile(cur.id);
  const ranged = kind === "strike" || RANGE_IDS.some((r) => rp[r] >= 0.1);
  return (
    <div className="sp">
      <div className="sp-list">
        {label && <div className="sp-title">{label}</div>}
        <div className="sp-fams" role="tablist" aria-label={`${KIND_NAMES[kind]} families`}>
          <button type="button" role="tab" aria-selected={tab === "own"} className={`sp-fam sp-fam-own${tab === "own" ? " on" : ""}${mine ? " sp-has" : ""}`} onClick={() => setTab("own")} title={mine ? "Your style is here" : undefined}>
            Your background<i>{own.length}</i>
          </button>
          {groups.map((g) => {
            const n = all.filter((s) => s.group === g).length;
            const here = !mine && cur.group === g;
            return (
              <button key={g} type="button" role="tab" aria-selected={tab === g} className={`sp-fam${tab === g ? " on" : ""}${here ? " sp-has" : ""}`} onClick={() => setTab(g)} title={here ? "Your style is here" : undefined}>
                {g === "Brazilian jiu-jitsu" ? "BJJ" : g}<i>{n}</i>
              </button>
            );
          })}
        </div>
        <div className="tiles sp-tiles" role="radiogroup" aria-label={label ?? `${KIND_NAMES[kind]} styles`}>
          {list.map((id) => {
            const s = FIGHT_STYLES[id];
            const f = fitLabel(fits[id], best);
            return (
              <button key={id} type="button" role="radio" aria-checked={id === value} aria-label={`${s.name}, ${own.includes(id) ? "your background" : s.from}, ${f.label}`} title={`${f.label}. ${s.desc}`} className={`tile sp-tile${id === value ? " on" : ""}`} onClick={() => onChange(id)}>
                <b>{s.name}</b>
                {/* In the background's own tab every tile is "your background": the line would only repeat the tab. */}
                {tab !== "own" && <span>{own.includes(id) ? "Your background" : s.from}</span>}
                <FitDots n={f.dots} />
              </button>
            );
          })}
          {list.length === 0 && <span className="small dim">Nothing here for this background: pick a family above.</span>}
        </div>
      </div>
      <div className="sp-card">
        <div className="sp-head">
          <b>{cur.name}</b>
          <span className={`sp-fit d${fit.dots}`}>
            <FitDots n={fit.dots} />
            {fit.label}
          </span>
        </div>
        <div className="sp-from">
          <span className="sp-tag">{cur.from}</span>
          {mine && <span className="sp-tag sp-own">Your background: starts deeper</span>}
        </div>
        <p className="sp-desc">{cur.desc}</p>
        <div className="sp-cols">
          <div>
            <div className="label">In the fight</div>
            <ul className="sp-how">{cur.how.map((h) => <li key={h}>{h}</li>)}</ul>
          </div>
          <div>
            <div className="label">What it does</div>
            <div className="sp-traits">
              {traits.map(([k, v]) => (
                <div key={k} className="sp-trait">
                  <span>{TRAIT_NAMES[k]}</span>
                  <i><em style={{ width: `${Math.round(v * 100)}%` }} /></i>
                </div>
              ))}
            </div>
          </div>
        </div>
        <dl className="sp-foot">
          <dt>Signature</dt>
          <dd>{cur.tech.map((t) => TECHNIQUES[t].name).join(", ")}</dd>
          <dt>Built on</dt>
          <dd>{cur.keys.map((k) => ATTR_INFO[k].name.toLowerCase()).join(", ")}</dd>
          {ranged && (
            <>
              <dt>Range</dt>
              <dd><RangeStrip rp={rp} compact /></dd>
            </>
          )}
        </dl>
      </div>
    </div>
  );
}
