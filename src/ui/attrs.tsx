// The Attributes panel on a fighter's page. The 29 attributes in their five groups:
// - each group with the same 1-99 number as the hero's pillars;
// - the tiers' colours in a key, the colour following the number shown;
// - in bold, what the fighter's three styles are built on;
// - for the player's own fighters, what has moved since the last fight;
// - a row opens to say what the attribute does, which sessions train it and which styles use it;
// - under each fighting side, the style and how well it's known;
// - on a switch, where the UFC's best at the weight stand.
// On a phone, one group at a time under tabs.

import { Fragment, useMemo, useState } from "react";
import { ATTRS, ATTR_GROUPS, ATTR_INFO, GROUP_NAMES, attrBand, groupRating, groupScore, type AttrGroup, type AttrKey } from "../model/attributes";
import type { Fighter, World } from "../model/types";
import { FIGHT_STYLES, KIND_NAMES, STYLE_KINDS, masteryName, slotOf, type StyleId, type StyleKind } from "../data/fightstyles";
import { huntersOf } from "../data/matchups";
import { weakness } from "../engine/plan";
import { DIVISIONS } from "../data/divisions";
import { fightStyle } from "../world/fightstyle";
import { SESSIONS } from "../career/training";
import { fmtDate } from "../core/time";
import { useJumpProps } from "./jump";
import { attrRange, fogWidth } from "../career/intel";

const GROUPS = Object.keys(ATTR_GROUPS) as AttrGroup[];
const SIDE_KIND: Partial<Record<AttrGroup, StyleKind>> = { striking: "strike", wrestling: "wrestle", grappling: "grapple" };

/** The tiers as the numbers on screen read them. */
export const TIERS: [ReturnType<typeof attrBand>, string][] = [
  ["elite", "Elite 18+"], ["great", "Great 16–17"], ["good", "Good 13–15"], ["fair", "Fair 10–12"], ["weak", "Weak 6–9"], ["poor", "Poor 1–5"],
];

/** The tier of the number shown: a 15.4 reads 15 and is good, never a hidden decimal's colour. */
export const shownBand = (v: number) => attrBand(Math.round(v));

/** Shorter names for the longest labels, for a narrow column: every row stays on one line. */
const MID: Partial<Record<AttrKey, string>> = {
  subDef: "Sub defence", tdd: "TD defence", groundStrikes: "Ground & pound", strikeDef: "Strike defence", counters: "Counters", clinchStrikes: "Clinch strikes", clinchControl: "Clinch control",
};

/** The training sessions that build an attribute, the biggest share first. */
function trainedBy(k: AttrKey): string[] {
  return Object.values(SESSIONS)
    .filter((s) => (s.attrs[k] ?? 0) >= 0.15)
    .sort((a, b) => (b.attrs[k] ?? 0) - (a.attrs[k] ?? 0))
    .slice(0, 3)
    .map((s) => (s.how?.[k] ? `${s.name} (${s.how[k]})` : s.name));
}

/** The average of the UFC's champion and top 15 at the fighter's weight (the fighter left out). */
function eliteAverage(w: World, f: Fighter): Record<AttrKey, number> | null {
  const ps = w.promos.ufc;
  if (!ps) return null;
  const ids = [ps.champs[f.div], ...(ps.ranks[f.div] ?? []).slice(0, 15)].filter((id): id is string => !!id && id !== f.id);
  const fs = ids.map((id) => w.fighters[id]).filter(Boolean);
  if (fs.length < 5) return null;
  const a = {} as Record<AttrKey, number>;
  for (const k of ATTRS) a[k] = fs.reduce((s, x) => s + x.attrs[k], 0) / fs.length;
  return a;
}

const PREF = "mma4.attrTop15";
function readPref(): boolean {
  try {
    return localStorage.getItem(PREF) === "1";
  } catch {
    return false;
  }
}
function writePref(on: boolean): void {
  try {
    localStorage.setItem(PREF, on ? "1" : "0");
  } catch {
    /* a private window: the switch still works for this visit */
  }
}

export function AttrPanel({ w, f }: { w: World; f: Fighter }) {
  const jump = useJumpProps("Attributes");
  const [open, setOpen] = useState<AttrKey | null>(null);
  const [tab, setTab] = useState<AttrGroup>("striking");
  const [cmp, setCmp] = useState(readPref);
  const elite = useMemo(() => eliteAverage(w, f), [w, f]);
  const top = cmp ? elite : null;
  const since = w.career.fc[f.id]?.since;
  // Very hard: an opponent shows as ranges until he has been studied.
  const fog = fogWidth(w, f);
  const st = fightStyle(f);
  // Which of the fighter's styles each attribute carries.
  const built = new Map<AttrKey, StyleId[]>();
  for (const kind of STYLE_KINDS) {
    const id = slotOf(st, kind).id;
    for (const k of FIGHT_STYLES[id].keys) built.set(k, [...(built.get(k) ?? []), id]);
  }
  const toggle = () => {
    writePref(!cmp);
    setCmp(!cmp);
  };
  return (
    <section {...jump} className="sec attr-sec">
      <div className="sec-h attr-h">
        <h2>Attributes</h2>
        <div className="attr-key" aria-label="What the colours mean">
          {TIERS.map(([b, label]) => (
            <span key={b}><i className={`bg-a-${b}`} />{label}</span>
          ))}
        </div>
        {elite && (
          <button type="button" className={`btn sm attr-cmp${cmp ? " on" : " ghost"}`} aria-pressed={cmp} onClick={toggle} title={`Mark, on every bar, the average of the UFC's champion and top 15 at ${DIVISIONS[f.div].name.toLowerCase()}`}>
            UFC top 15
          </button>
        )}
      </div>
      <div className="panel">
        <div className="panel-b">
          {fog > 0 && <p className="small dim" style={{ marginTop: 0 }}>Very hard: what you know of {f.surname} is a range, {fog} wide. Watching tape, a camp against {f.sex === "F" ? "her" : "him"} and a fight with {f.sex === "F" ? "her" : "him"} narrow it.</p>}
          {/* On a phone, one group at a time: a tab for each with its number. */}
          <div className="attr-tabs" role="tablist" aria-label="Attribute groups">
            {GROUPS.map((g) => (
              <button key={g} type="button" role="tab" aria-selected={tab === g} className={tab === g ? "on" : ""} onClick={() => setTab(g)}>
                <span>{GROUP_NAMES[g]}</span>
                <b className={`a-${attrBand(groupScore(f.attrs, g))}`}>{fog ? "~" : ""}{groupRating(f.attrs, g)}</b>
              </button>
            ))}
          </div>
          <div className="attr-cols">
            {GROUPS.map((g) => {
              const kind = SIDE_KIND[g];
              const slot = kind ? slotOf(st, kind) : null;
              const rating = groupRating(f.attrs, g);
              return (
                <div key={g} className={`attr-group${tab === g ? " on" : ""}`}>
                  <h4 title={`${rating} of 99, the number in the banner: the ${GROUP_NAMES[g].toLowerCase()} attributes, weighted as the overall weighs them`}>
                    {GROUP_NAMES[g]} <span className={`a-${attrBand(groupScore(f.attrs, g))}`}>{fog ? "~" : ""}{rating}</span>
                  </h4>
                  {(ATTR_GROUPS[g] as readonly AttrKey[]).map((k) => {
                    const [lo, hi] = attrRange(w, f, k, fog);
                    const v = fog ? (lo + hi) / 2 : f.attrs[k];
                    const d = since ? v - since.attrs[k] : 0;
                    const moved = !!since && Math.abs(d) >= 0.05;
                    const styles = built.get(k);
                    const isOpen = open === k;
                    return (
                      <Fragment key={k}>
                        <button type="button" className={`attr${styles ? " key" : ""}${isOpen ? " open" : ""}`} aria-expanded={isOpen} aria-controls={isOpen ? `attr-more-${k}` : undefined} onClick={() => setOpen(isOpen ? null : k)}>
                          <span className="nm">
                            {MID[k] ? (
                              <>
                                <span className="nm-full">{ATTR_INFO[k].name}</span>
                                <span className="nm-mid" aria-hidden="true">{MID[k]}</span>
                              </>
                            ) : ATTR_INFO[k].name}
                          </span>
                          <b className={`a-${shownBand(v)}`}>
                            {fog ? `${lo}–${hi}` : Math.round(v)}
                            {moved && (
                              <span className={`delta ${d > 0 ? "good" : "bad"}`} aria-label={`${d > 0 ? "up" : "down"} ${Math.abs(d).toFixed(1)}`}>
                                {d > 0 ? "▲" : "▼"}<span className="amt">{Math.abs(d).toFixed(1)}</span>
                              </span>
                            )}
                          </b>
                          <span className="meter-s" aria-hidden="true">
                            {fog ? <i className={`bg-a-${shownBand(v)} fog`} style={{ left: `${((lo - 1) / 20) * 100}%`, width: `${((hi - lo + 1) / 20) * 100}%` }} /> : <i className={`bg-a-${shownBand(v)}`} style={{ width: `${(v / 20) * 100}%` }} />}
                            {top && <em style={{ left: `${(top[k] / 20) * 100}%` }} />}
                          </span>
                        </button>
                        {isOpen && (
                          <div className="attr-more" id={`attr-more-${k}`}>
                            <p>{ATTR_INFO[k].desc}</p>
                            <dl>
                              <dt>Trained by</dt>
                              <dd>{trainedBy(k).join(", ") || "No training session builds it"}</dd>
                              {styles && (
                                <>
                                  <dt>Styles on it</dt>
                                  <dd>{styles.map((id) => FIGHT_STYLES[id].name).join(", ")}</dd>
                                </>
                              )}
                              {huntersOf(k).length > 0 && (
                                <>
                                  <dt>Hunted by</dt>
                                  <dd>{huntersOf(k).map((id) => FIGHT_STYLES[id].name).join(", ")}{fog ? <span className="dim"> · study the tape to know</span> : weakness(v) > 0 ? <b className="bad"> · low enough for them to find</b> : <span className="dim"> · not low enough to find</span>}</dd>
                                </>
                              )}
                              {since && (
                                <>
                                  <dt>Since {fmtDate(since.day)}</dt>
                                  <dd className={moved ? (d > 0 ? "good" : "bad") : undefined}>{moved ? `${d > 0 ? "Up" : "Down"} ${Math.abs(d).toFixed(1)}` : "No change"}</dd>
                                </>
                              )}
                              {top && (
                                <>
                                  <dt>UFC top 15</dt>
                                  <dd>{top[k].toFixed(1)} on average</dd>
                                </>
                              )}
                            </dl>
                          </div>
                        )}
                      </Fragment>
                    );
                  })}
                  {/* Under each side of the game: the style it's fought in, and how well it's known. */}
                  {kind && slot && (
                    <div className="attr-foot">
                      <span className="af-k">{KIND_NAMES[kind]} style</span>
                      <b>{FIGHT_STYLES[slot.id].name}</b>
                      <span className="af-bar" aria-hidden="true"><i style={{ width: `${Math.round(slot.m)}%` }} /></span>
                      <span className="af-m">Mastery {Math.round(slot.m)} · {masteryName(slot.m)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="attr-notes">
            <span><b>Bold</b>: what the styles are built on.</span>
            {since && <span><i className="good">▲</i><i className="bad">▼</i> since {since.fight ? "the last fight" : "the start"}, {fmtDate(since.day)}.</span>}
            {top && <span><i className="attr-tick" aria-hidden="true" /> the UFC top-15 average.</span>}
            <span>Click or tap a row for more.</span>
          </p>
        </div>
      </div>
    </section>
  );
}
