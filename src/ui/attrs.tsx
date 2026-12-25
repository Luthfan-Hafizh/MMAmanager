// The Attributes panel on a fighter's page. The 29 attributes in their five groups, a column each:
// - the group's 1-99 number, the same one the Style tab's top shows;
// - the tiers' colours in a key, the colour following the number shown;
// - in bold, what the fighter's three styles are built on;
// - for the player's own fighters, what has moved since the last fight;
// - a row opens to say what the attribute does, which sessions train it and which styles use it;
// - at the foot of each column what drives it: the style and how well it's known, the body's
//   clock, how the fighter thinks;
// - on a switch, where the UFC's best at the weight stand.
// On a phone, one group at a time under tabs.

import { Fragment, useMemo, useState } from "react";
import { ATTRS, ATTR_GROUPS, ATTR_INFO, GROUP_NAMES, attrBand, groupRating, groupScore, type AttrGroup, type AttrKey } from "../model/attributes";
import type { Fighter, World } from "../model/types";
import { FIGHT_STYLES, STYLE_KINDS, combosOf, masteryName, slotOf, type StyleId, type StyleKind } from "../data/fightstyles";
import { huntersOf } from "../data/matchups";
import { weakness } from "../engine/plan";
import { DIVISIONS } from "../data/divisions";
import { clockRead } from "../world/bodyclock";
import { primeText, primeWindow } from "../world/development";
import { fightStyle, iqSentence, thinkingFighter } from "../world/fightstyle";
import { SESSIONS } from "../career/training";
import { fmtDate } from "../core/time";
import { useJumpProps } from "./jump";
import { Link, useVisit } from "./router";
import { StyleEdges } from "./stylematch";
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
  const [tab, setTab] = useVisit<AttrGroup>("attrs.tab", "striking");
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
  const combos = combosOf(st);
  const body = clockRead(w, f);
  const [p0, p1] = primeWindow(f);
  const thinks = thinkingFighter(f);
  return (
    <section {...jump} className="panel at">
      <div className="panel-h">
        <h3>Attributes</h3>
        <span className="at-key" aria-label="What the colours mean">
          {TIERS.map(([b, label]) => <span key={b}><i className={`bg-a-${b}`} />{label}</span>)}
        </span>
        {elite && (
          <div className="acts">
            <button type="button" className={`btn sm${cmp ? " on" : ""}`} aria-pressed={cmp} onClick={toggle} title={`Mark, on every bar, the average of the UFC's champion and top 15 at ${DIVISIONS[f.div].name.toLowerCase()}`}>
              Show the UFC top 15
            </button>
          </div>
        )}
      </div>
      <div className="panel-b">
        {fog > 0 && <p className="small muted at-fog">Very hard: what you know of {f.surname} is a range, {fog} wide. Watching tape, a camp against {f.sex === "F" ? "her" : "him"} and a fight with {f.sex === "F" ? "her" : "him"} narrow it.</p>}
        {/* On a phone, one group at a time: a tab for each with its number. */}
        <div className="at-tabs" role="tablist" aria-label="Attribute groups">
          {GROUPS.map((g) => (
            <button key={g} type="button" role="tab" aria-selected={tab === g} className={tab === g ? "on" : ""} onClick={() => setTab(g)}>
              <b className={`a-${attrBand(groupScore(f.attrs, g))}`}>{fog ? "~" : ""}{groupRating(f.attrs, g)}</b>
              <span>{GROUP_NAMES[g]}</span>
            </button>
          ))}
        </div>
        <div className="at-cols">
          {GROUPS.map((g) => {
            const kind = SIDE_KIND[g];
            const slot = kind ? slotOf(st, kind) : null;
            const rating = groupRating(f.attrs, g);
            return (
              <div key={g} className={`at-g${tab === g ? " on" : ""}`}>
                <h4 title={`${rating} of 99: the ${GROUP_NAMES[g].toLowerCase()} attributes, weighted as the overall weighs them`}>
                  <b className={`a-${attrBand(groupScore(f.attrs, g))}`}>{fog ? "~" : ""}{rating}</b>{GROUP_NAMES[g]}
                </h4>
                <div>{(ATTR_GROUPS[g] as readonly AttrKey[]).map((k) => {
                  const [lo, hi] = attrRange(w, f, k, fog);
                  const v = fog ? (lo + hi) / 2 : f.attrs[k];
                  const d = since ? v - since.attrs[k] : 0;
                  const moved = !!since && Math.abs(d) >= 0.05;
                  const styles = built.get(k);
                  const isOpen = open === k;
                  return (
                    <Fragment key={k}>
                      <button type="button" className={`at-r${styles ? " key" : ""}${isOpen ? " open" : ""}`} aria-expanded={isOpen} aria-controls={isOpen ? `at-more-${k}` : undefined} onClick={() => setOpen(isOpen ? null : k)} title={`${ATTR_INFO[k].name}: ${ATTR_INFO[k].desc}`}>
                        <span className="nm">
                          {MID[k] ? (
                            <>
                              <span className="nm-full">{ATTR_INFO[k].name}</span>
                              <span className="nm-mid" aria-hidden="true">{MID[k]}</span>
                            </>
                          ) : ATTR_INFO[k].name}
                        </span>
                        {moved && (
                          <span className={`dl ${d > 0 ? "good" : "bad"}`} aria-label={`${d > 0 ? "up" : "down"} ${Math.abs(d).toFixed(1)}`}>
                            {d > 0 ? "▲" : "▼"}<span className="amt">{Math.abs(d).toFixed(1)}</span>
                          </span>
                        )}
                        <b className={`a-${shownBand(v)}`}>{fog ? `${lo}–${hi}` : Math.round(v)}</b>
                        <span className="at-bar" aria-hidden="true">
                          {fog ? <i className={`bg-a-${shownBand(v)} fog`} style={{ left: `${((lo - 1) / 20) * 100}%`, width: `${((hi - lo + 1) / 20) * 100}%` }} /> : <i className={`bg-a-${shownBand(v)}`} style={{ width: `${(v / 20) * 100}%` }} />}
                          {top && <em style={{ left: `${(top[k] / 20) * 100}%` }} />}
                        </span>
                      </button>
                      {isOpen && (
                        <div className="at-more" id={`at-more-${k}`}>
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
                                <dd>{huntersOf(k).map((id) => FIGHT_STYLES[id].name).join(", ")}{fog ? <span className="dim">: study the tape to know</span> : weakness(v) > 0 ? <b className="bad">: low enough for them to find</b> : <span className="dim">: not at {Math.round(v)}</span>}</dd>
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
                })}</div>
                {/* At the foot, what drives this side of the fighter. */}
                <div className="at-foot">
                  {kind && slot ? (
                    <>
                      <Link to={`/fighter/${f.id}/techniques`}>{FIGHT_STYLES[slot.id].name}</Link>
                      <i className="at-m" aria-hidden="true"><em style={{ width: `${Math.round(slot.m)}%` }} /></i>
                      <span>Mastery {Math.round(slot.m)}, {masteryName(slot.m).toLowerCase()}</span>
                      <StyleEdges id={slot.id} compact />
                    </>
                  ) : g === "physical" ? (
                    <>
                      <b>{f.status === "retired" ? "Retired" : primeText(f, w.day)}</b>
                      <span>The prime: about {p0} to {p1}.</span>
                      <span title={body.clock.desc}>Body clock: {body.clock.name.toLowerCase()}{body.sure ? "" : " (a scout's read)"}.</span>
                    </>
                  ) : (
                    <>
                      <b>{thinks === "twist" ? "Fight IQ twist" : thinks ? "Thinking style" : "Fight IQ"}</b>
                      <span>{iqSentence(f)}</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {combos.map((c) => <p key={c.name} className="at-combo"><b>{c.name}</b>{c.desc}</p>)}
        <p className="at-notes">
          <span><b>Bold</b>: what the styles are built on.</span>
          {since && <span><i className="good">▲</i><i className="bad">▼</i> since {since.fight ? "the last fight" : "the start"}, {fmtDate(since.day)}.</span>}
          {top && <span><i className="at-tick" aria-hidden="true" /> the UFC top-15 average.</span>}
          <span>Press a row for more.</span>
        </p>
      </div>
    </section>
  );
}
