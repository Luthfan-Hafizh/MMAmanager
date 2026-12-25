// Picking how a fighter strikes, wrestles or grapples: the families as chips that wrap (the
// fighter's own background first, then the styles that suit the body best), the styles as
// tiles with how well each suits them, and a card for the chosen one: what it does in a
// fight on day one and mastered, the mastery it starts at, its signature techniques, what
// it is built on with the fighter's own numbers, and where it is fought. New Career shows
// one slot at a time at full size, the families and tiles on the left and the card beside them.

import { lowerStart } from "../core/util";
import { STYLE_LIFT } from "../world/shape";
import { styleExamples } from "../data/realstyles";
import { useEffect, useState } from "react";
import { ATTR_INFO, attrBand, type AttrKey } from "../model/attributes";
import type { BaseArt } from "../data/styles";
import { TECHNIQUES } from "../data/techniques";
import {
  FIGHT_STYLES, KIND_GROUPS, KIND_NAMES, TRAIT_NAMES, masteryName, styleFit, stylesForArt, styleTraits,
  type StyleGroup, type StyleId, type StyleKind, type TraitKey,
} from "../data/fightstyles";
import { StyleCounters } from "./stylematch";
import { styleRangeProfile } from "../engine/range";
import { masteryCurve } from "../world/fightstyle";
import { OWN_DEPTH, startMastery, type StartLevel } from "../world/create";
import { radioKeys, rovingTab } from "./components";
import { RangeStrip, clearRange } from "./range";

/** A tab of tiles: the fighter's own background's styles, the ones that suit the body best, or a family. */
type Tab = "own" | "best" | StyleGroup;

/** How many styles the "Best fits" chip holds. */
const BEST_N = 4;

/** How well a style suits the fighter against the best one available: a label and five dots. */
function fitLabel(fit: number, best: number): { label: string; dots: number } {
  const gap = best - fit;
  if (gap <= 4) return { label: "Natural fit", dots: 5 };
  if (gap <= 10) return { label: "Good fit", dots: 4 };
  if (gap <= 18) return { label: "Fair fit", dots: 3 };
  if (gap <= 28) return { label: "Hard work", dots: 2 };
  return { label: "Uphill", dots: 1 };
}

/**
 * How well one style suits the fighter, against the best of its kind with a real game of its
 * own (the tab over each picker says it too). A plain all-purpose style that suits the body
 * as well still reads as a natural fit.
 */
export function styleFitFor(kind: StyleKind, attrs: Record<AttrKey, number>, id: StyleId): { label: string; dots: number } {
  const best = Math.max(...Object.values(FIGHT_STYLES).filter((s) => s.kind === kind && deepStyle(s.id)).map((s) => styleFit(attrs, s.id)));
  return fitLabel(styleFit(attrs, id), best);
}

/** The five fit dots. */
export function FitDots({ n }: { n: number }) {
  return <span className="sp-dots" aria-hidden="true">{[1, 2, 3, 4, 5].map((k) => <s key={k} className={k <= n ? "on" : ""} />)}</span>;
}

/** A style with a real game of its own: not one of the plain all-purpose ones, whose traits add up to little. */
function deepStyle(id: StyleId): boolean {
  return Object.values(FIGHT_STYLES[id].t).reduce((a: number, v) => a + (v ?? 0), 0) >= 0.6;
}

/** What a trait's full bar means, in a word: how much of it the style brings once mastered. */
function traitWord(v: number): string {
  return v >= 0.7 ? "Strong" : v >= 0.4 ? "Solid" : "Light";
}

export function StylePicker({ kind, art, value, attrs, onChange, label, start, expect, known, now: fought }: {
  kind: StyleKind;
  art: BaseArt;
  value: StyleId;
  /** What the style fit is read from. */
  attrs: Record<AttrKey, number>;
  onChange: (id: StyleId) => void;
  label?: string;
  /** Where the career starts: the card then says the mastery the style starts at. */
  start?: StartLevel;
  /** The attributes the fighter will start with: "Built on" then shows their own numbers. */
  expect?: Record<AttrKey, number>;
  /** Styles trained before, each with the mastery it was left at. */
  known?: Partial<Record<StyleId, number>>;
  /** The style fought in now, when picking another in a career. */
  now?: StyleId;
}) {
  const own = stylesForArt(art, kind);
  const groups = KIND_GROUPS[kind].filter((g) => Object.values(FIGHT_STYLES).some((s) => s.kind === kind && s.group === g));
  const home: Tab = own.includes(value) ? "own" : FIGHT_STYLES[value].group;
  const [tab, setTab] = useState<Tab>(home);
  // A new background brings its own styles back to the front.
  useEffect(() => setTab(own.includes(value) ? "own" : FIGHT_STYLES[value].group), [art]);
  const all = Object.values(FIGHT_STYLES).filter((s) => s.kind === kind);
  const fits = Object.fromEntries(all.map((s) => [s.id, styleFit(attrs, s.id)])) as Record<StyleId, number>;
  const best = Math.max(...all.filter((s) => deepStyle(s.id)).map((s) => fits[s.id]));
  // The styles that suit the body best, from any family; the first one is tagged "Best fit" wherever it shows.
  // The plain all-purpose ones (a functional striker or wrestler) suit almost anyone and bring little: left out.
  const top = all.map((s) => s.id).filter(deepStyle).sort((a, b) => fits[b] - fits[a]).slice(0, BEST_N);
  const bestId = top[0];
  const list = tab === "own" ? own : tab === "best" ? top : all.filter((s) => s.group === tab).map((s) => s.id);
  const cur = FIGHT_STYLES[value];
  const mine = own.includes(value);
  const fit = fitLabel(fits[value], best);
  const traits = (Object.entries(styleTraits(cur.id)) as [TraitKey, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
  // The mastery it starts at, as the career will set it, and how much of each trait that is
  // on day one (the fight engine's own curve): the dark part of each bar.
  const m0 = start && expect ? startMastery(start, kind, styleFit(expect, value), mine) : null;
  const now = m0 == null ? 1 : masteryCurve(m0);
  const avg = expect ? Object.values(expect).reduce((a, v) => a + v, 0) / Object.values(expect).length : 0;
  // Where it's fought on the feet: every striking style says (the plain striker has no range of
  // its own), a wrestling or grappling style only when it has one, as the clinch fighters do.
  const rp = styleRangeProfile(cur.id);
  const clear = clearRange(rp);
  // The family chip the pick sits in gets a tick (not "Best fits": that one is a shortcut).
  const pickChip = (here: boolean) => (here ? <span className="sr-only">, your pick</span> : null);
  return (
    <div className="sp">
      <div className="spk-l">
        {label && <div className="sp-title">{label}</div>}
        <div className="sp-fams" role="tablist" aria-label={`${KIND_NAMES[kind]} families`}>
          <button type="button" role="tab" aria-selected={tab === "own"} className={`sp-fam sp-fam-own${tab === "own" ? " on" : ""}${mine ? " sp-has" : ""}`} onClick={() => setTab("own")} title={`${mine ? "Your pick is in here. " : ""}The styles your background comes with: they start ${OWN_DEPTH} mastery deeper. Any style can be built later.`}>
            Your background<i>{own.length}</i>{pickChip(mine)}
          </button>
          <button type="button" role="tab" aria-selected={tab === "best"} className={`sp-fam sp-fam-best${tab === "best" ? " on" : ""}`} onClick={() => setTab("best")} title={`The ${BEST_N} styles that suit your body best, from any family`}>
            Best fits<i>{top.length}</i>
          </button>
          {groups.map((g) => {
            const n = all.filter((s) => s.group === g).length;
            const here = !mine && cur.group === g;
            return (
              <button key={g} type="button" role="tab" aria-selected={tab === g} className={`sp-fam${tab === g ? " on" : ""}${here ? " sp-has" : ""}`} onClick={() => setTab(g)} title={here ? "Your pick is in here" : undefined}>
                {g === "Brazilian jiu-jitsu" ? "BJJ" : g}<i>{n}</i>{pickChip(here)}
              </button>
            );
          })}
        </div>
        <div className="sp-tiles" role="radiogroup" aria-label={label ?? `${KIND_NAMES[kind]} styles`} onKeyDown={(e) => radioKeys(e, list, onChange)}>
          {list.map((id) => {
            const s = FIGHT_STYLES[id];
            const f = fitLabel(fits[id], best);
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={id === value}
                tabIndex={rovingTab(list, value, id)}
                aria-label={`${s.name}, ${own.includes(id) ? "your background" : s.from}, ${f.label}${id === bestId ? ", the best fit" : ""}`}
                title={`${f.label}. ${s.desc}`}
                className={`sp-tile${id === value ? " on" : ""}`}
                onClick={() => onChange(id)}
              >
                <b>{s.name}</b>
                {/* In the background's own tab every tile is "your background": the line would only repeat the tab. */}
                {tab !== "own" && <span>{own.includes(id) ? "Your background" : s.from}</span>}
                <i>
                  <FitDots n={f.dots} />
                  {id === fought ? <em className="is-now">Now</em> : known?.[id] !== undefined ? <em className="is-known">Known, {known[id]}</em> : id === bestId ? <em>Best fit</em> : null}
                </i>
              </button>
            );
          })}
          {list.length === 0 && <span className="small dim">Nothing here for this background: pick a family above.</span>}
        </div>
      </div>
      <div className="sp-card">
        <div className="spk-h">
          <b>{cur.name}</b>
          <span className={`sp-fit d${fit.dots}`}>
            <FitDots n={fit.dots} />
            {fit.label}
          </span>
        </div>
        <div className="sp-from">
          <span>{cur.from}</span>
          {mine && <span className="sp-own">{start ? `Your background: +${OWN_DEPTH} mastery` : "Your background"}</span>}
          {m0 != null && <span>Starts at mastery <b>{m0}</b>, {masteryName(m0).toLowerCase()}</span>}
        </div>
        <p className="sp-desc">{cur.desc}</p>
        {styleExamples(cur.id).length > 0 && <p className="sp-like">Fights this way: {styleExamples(cur.id).join(", ")}</p>}
        <div className="sp-cols">
          <div>
            <div className="label">In the fight</div>
            <ul className="sp-how">{cur.how.map((h) => <li key={h}>{h}</li>)}</ul>
          </div>
          <div>
            <div className="label">What it does</div>
            <div className="sp-traits">
              {traits.map(([k, v]) => (
                <div key={k} className="sp-trait" title={m0 != null ? `${TRAIT_NAMES[k]}: ${Math.round(v * now * 100)} on day one, ${Math.round(v * 100)} mastered` : undefined}>
                  <span>{TRAIT_NAMES[k]}</span>
                  <b>{traitWord(v)}</b>
                  <i>
                    {m0 != null && <em className="sp-max" style={{ width: `${Math.min(100, Math.round(v * 100))}%` }} />}
                    <em style={{ width: `${Math.min(100, Math.round(v * now * 100))}%` }} />
                  </i>
                </div>
              ))}
            </div>
            {m0 != null && <div className="sp-key" aria-hidden="true"><i />Day one<i className="k-max" />Mastered</div>}
          </div>
        </div>
        <dl className="sp-foot">
          <dt>Signature</dt>
          <dd>{cur.tech.map((t) => TECHNIQUES[t].name).join(", ")}</dd>
          <dt>Built on</dt>
          <dd>
            {expect ? (
              <>
                {cur.keys.map((k, i) => (
                  <span key={k}>
                    {i ? ", " : ""}
                    {lowerStart(ATTR_INFO[k].name)} <b className={`a-${attrBand(Math.round(expect[k]))}`}>{Math.round(expect[k])}</b>
                  </span>
                ))}
                <span className="dim">. Your average is {Math.round(avg)}.{start ? ` Picking it lifts these by about ${STYLE_LIFT} each at the start.` : ""}</span>
              </>
            ) : (
              cur.keys.map((k) => lowerStart(ATTR_INFO[k].name)).join(", ")
            )}
          </dd>
          {(kind === "strike" || clear) && (
            <>
              <dt>Range</dt>
              <dd>{clear ? <RangeStrip rp={rp} compact /> : "No range of its own: it goes where the fight goes"}</dd>
            </>
          )}
        </dl>
      </div>
      <StyleCounters id={cur.id} />
    </div>
  );
}
