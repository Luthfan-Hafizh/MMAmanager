// Making a fighter by hand, a question a screen: who they are, the body, what they did before, how
// they fight, and what they're known for before the first day. The stage on top is the fighter so
// far; what the choices make of the attributes stands beside the screens that change them.

import { useEffect, useState, type ReactNode } from "react";
import { DIFFICULTY_NAMES, type Difficulty } from "../../career/difficulty";
import { artProfile, ART_LEAN, bodyWalk, chosenStyle, inches, leavesOpen, openWords, previewOf, START, startPromo, stylesLine, TALENT, townOf, withAge, withArt, withDivision, withHeight, withSex } from "../../career/made";
import { frameText as frameLine } from "../../career/moves";
import { lowerStart, heightText, withA } from "../../core/util";
import { apeBand, bodyEffects, BUILD_IDS, buildPounds, BUILDS, cutDifficulty, walkRange, type Build } from "../../data/body";
import { COUNTRY_LIST, REGIONS, countryOf } from "../../data/countries";
import { DIVISIONS, DIVISION_IDS, typicalWalk } from "../../data/divisions";
import { FIGHT_STYLES, KIND_NAMES, STYLE_KINDS, styleFit, stylesForArt, type StyleKind } from "../../data/fightstyles";
import { ARTS, type BaseArt } from "../../data/styles";
import { RANGE_K, jamOf, styleRangeProfile } from "../../engine/range";
import { ovrOf, type AttrKey } from "../../model/attributes";
import type { PedigreeLevel, Stance } from "../../model/types";
import { clamp } from "../../core/util";
import { ABILITY, abilityAllowed, ARC, arcOf, startMastery, startOvr, type Ability, type CareerArc, type CreatedFighter } from "../../world/create";
import { nickLine } from "../../world/core";
import { expectedAttrs } from "../../world/generate";
import { LEVEL_NAME, sportOfArt } from "../../world/pedigree";
import { createdAttrs } from "../../world/shape";
import { SIGNATURES, SIGNATURE_PICKS, type SignatureId } from "../../world/traits";
import { Fig } from "../art";
import { Flag, Panel, Range, Seg, radioKeys, rovingTab } from "../components";
import { FitDots, StylePicker, styleFitFor } from "../stylepicker";
import { huntersText } from "../stylematch";
import { LiveAttrs } from "./attrs";
import { MakeBar, MakeFoot, MakeStage, Picks, type Crumb } from "./frame";

export const CREATE_PARTS = ["Who", "Body", "Background", "Style", "Start"] as const;

const OTHER_TOWN = "__other";
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${inches(Math.abs(n))}`;

/** Everything the screens read off the choices, as the career will apply them. */
function read(cf: CreatedFighter, difficulty: string) {
  const d = DIVISIONS[cf.div];
  const build: Build = cf.build ?? "athletic";
  const walk = bodyWalk(cf);
  const cut = cutDifficulty(cf.div, walk);
  const ape = Math.round((cf.reach - cf.height) * 2) / 2;
  const fx = Object.fromEntries((Object.entries(bodyEffects(cf.div, cf.height, walk, build)) as [AttrKey, number][]).filter(([, v]) => Math.abs(v) >= 0.15)) as Partial<Record<AttrKey, number>>;
  const target = startOvr(cf);
  const base = expectedAttrs({ div: cf.div, ovr: target, art: cf.art, age: cf.age, height: cf.height, walk, build });
  const picks = STYLE_KINDS.map((k) => chosenStyle(cf, k));
  // As the styles shape them (what the moved points start from), and with those points: the career's own numbers.
  const shaped = createdAttrs(base, picks, target);
  const canMove = difficulty === "easy";
  const expect = createdAttrs(base, picks, target, canMove ? cf.edits : undefined);
  const talent = TALENT.find((t) => t.v === cf.talent)!;
  const start = START.find((t) => t.v === cf.start)!;
  return { d, build, walk, cut, ape, band: apeBand(ape), fx, target, picks, shaped, canMove, expect, talent, start, ovr: Math.round(ovrOf(expect)), promo: startPromo(cf) };
}
type Made = ReturnType<typeof read>;

/** What the height does, against the division's average in the UFC. */
function heightLine(h: number, avg: number, div: string): string {
  const d = Math.round((h - avg) * 2) / 2;
  if (Math.abs(d) < 1) return `Right on the ${div} average.`;
  return d > 0 ? `${inches(d)} over the ${div} average: lighter on the feet at range, a little less strength in the clinch.` : `${inches(-d)} under the ${div} average: stronger in the clinch, a little slower on the feet.`;
}

export function CreateForm({ cf, setCf, onBack, onNext, part = 0, setPart = () => {}, difficulty = "normal", before = [], out, logo, rules }: {
  cf: CreatedFighter;
  setCf: (c: CreatedFighter) => void;
  onBack: () => void;
  onNext: () => void;
  part?: number;
  setPart?: (n: number) => void;
  difficulty?: string;
  /** The steps that came before this one ("Career"). */
  before?: Crumb[];
  out?: { label: string; go: () => void };
  logo?: boolean;
  /** What was set on the first screen, for the last one: difficulty, challenge, guide. */
  rules?: { k: string; v: string; go: () => void }[];
}) {
  const m = read(cf, difficulty);
  const cities = countryOf(cf.country).cities;
  const [otherTown, setOtherTown] = useState(() => !!cf.hometown && !cities.includes(cf.hometown));
  const townMissing = otherTown && !cf.hometown?.trim();
  const missing = !cf.first.trim() || !cf.surname.trim() ? "Give your fighter a first name and a surname" : townMissing ? "Type the home town, or pick one from the list" : null;
  const last = part === CREATE_PARTS.length - 1;
  // Each screen opens at its top.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [part]);
  const crumbs: Crumb[] = [...before, ...CREATE_PARTS.map((label, k): Crumb => ({ key: label, label, state: k === part ? "on" : k < part ? "done" : "", go: k === part ? undefined : () => setPart(k) }))];
  const named = cf.surname.trim() || cf.first.trim();
  const first = nickLine(cf.first.trim(), cf.nick?.trim(), cf.nickAt).trim();
  const attrs = <LiveAttrs final={m.expect} picks={m.picks} body={m.fx} moves={m.canMove ? { edits: cf.edits, shaped: m.shaped, onChange: (edits) => setCf({ ...cf, edits }) } : undefined} />;
  return (
    <div className="mk">
      <MakeStage
        bar={<MakeBar crumbs={crumbs} logo={logo} out={out ?? { label: "Not now", go: onBack }} />}
        eyebrow={part > 0 && !last ? undefined : <><span><Flag code={cf.country} /> {townOf(cf)}, {countryOf(cf.country).name}</span><span>{m.d.name}</span><span>{cf.age} years old</span></>}
        first={named ? first || undefined : undefined}
        title={named ? cf.surname.trim() || "…" : "Who are you?"}
        blank={!named}
        say={<StageLine cf={cf} m={m} part={part} />}
        figs={<StageFigs cf={cf} m={m} part={part} />}
      />
      <div className={`wrap page-body mk-body mk-p${part}`} key={part}>
        {part === 0 && <Who cf={cf} setCf={setCf} m={m} otherTown={otherTown} setOtherTown={setOtherTown} />}
        {part === 1 && <Body cf={cf} setCf={setCf} m={m} attrs={attrs} />}
        {part === 2 && <Background cf={cf} setCf={setCf} attrs={attrs} />}
        {part === 3 && <Styles cf={cf} setCf={setCf} m={m} attrs={attrs} />}
        {part === 4 && <Start cf={cf} setCf={setCf} m={m} setPart={setPart} rules={rules} difficulty={difficulty} />}
      </div>
      <MakeFoot
        who={[first, cf.surname.trim()].filter(Boolean).join(" ") || "Your fighter"}
        say={`${m.ovr} overall now, potential about ${m.talent.pot}`}
        missing={missing ? { text: missing, fix: part === 0 ? undefined : () => setPart(0) } : null}
        back={{ go: () => (part === 0 ? onBack() : setPart(part - 1)) }}
        next={{ label: last ? "Start career" : "Next", to: last ? undefined : CREATE_PARTS[part + 1], go: () => (last ? onNext() : setPart(part + 1)) }}
      />
    </div>
  );
}

// ---------- the stage ----------

function StageLine({ cf, m, part }: { cf: CreatedFighter; m: Made; part: number }): ReactNode {
  if (part === 1) return cf.div === "HW" && m.cut.lb === 0 ? `Fights at ${m.walk} lb: a heavyweight can be anything up to ${m.d.limit}. ${m.walk < 235 ? "Light for one: quick feet and a deep tank against bigger, stronger men." : m.walk > 255 ? "One of the big ones: strength and power, and slower for it." : "About the middle of the class."}` : m.cut.lb === 0 ? `No cut: fights at ${m.walk} lb, giving size away to those who cut.` : `Cuts ${m.cut.lb} lb (${Math.round(m.cut.pct * 100)}%) to make ${m.d.limit}: ${m.cut.label === "brutal" ? "a brutal cut" : `${m.cut.label === "easy" ? "an" : "a"} ${m.cut.label} cut`}.`;
  if (part === 2) {
    const open = leavesOpen(cf.art);
    return <>{ARTS[cf.art].desc} {open.length ? <em title={`Hunted by: ${open.map((k) => huntersText(k, 2)).join("; ")}`}>It leaves {openWords(open)}.</em> : "It leaves nothing wide open."}</>;
  }
  if (part === 3) return `${stylesLine(cf)}.`;
  if (part === 4) return `${ARTS[cf.art].name}, then ${lowerStart(stylesLine(cf))}. ${heightText(cf.height)} with ${withA(inches(cf.reach))} reach, ${withA(BUILDS[m.build].name.toLowerCase())} build walking at ${m.walk} lb.`;
  return `${m.start.label} at ${m.promo.name}. ${m.talent.desc}`;
}

function StageFigs({ cf, m, part }: { cf: CreatedFighter; m: Made; part: number }) {
  if (part === 1)
    return (
      <>
        <Fig n={heightText(cf.height)} k={`${Math.round(cf.height * 2.54)} cm`} />
        <Fig n={inches(cf.reach)} k={`Reach, ${Math.round(cf.reach * 2.54)} cm`} />
        <Fig n={signed(m.ape) === inches(0) ? "0" : signed(m.ape)} k={`${m.band.label} arms`} tone={m.band.tone === "gold" ? "gold" : m.band.tone === "good" ? "good" : m.band.tone === "short" ? "bad" : undefined} />
        <Fig n={m.walk} k={m.cut.lb > 0 ? `lb, ${m.cut.lb} to cut` : "lb, no cut"} tone={m.cut.label === "hard" || m.cut.label === "brutal" ? "bad" : undefined} />
      </>
    );
  if (part === 3)
    return (
      <>
        {STYLE_KINDS.map((k, i) => {
          const id = m.picks[i];
          return <Fig key={k} n={startMastery(cf.start, k, styleFit(m.expect, id), stylesForArt(cf.art, k).includes(id))} k={`${KIND_NAMES[k]} mastery`} />;
        })}
        <Fig n={m.ovr} k="Overall" />
      </>
    );
  return (
    <>
      <Fig n={m.ovr} k="Overall now" />
      <Fig n={m.talent.pot} k="Potential, about" tone={cf.talent === "phenom" ? "gold" : undefined} />
      <Fig n={m.start.record} k={cf.start === "amateur" ? "As an amateur" : "As a pro"} />
      <Fig n={cf.age} k="Years old" />
    </>
  );
}

// ---------- 1: who ----------

function Who({ cf, setCf, m, otherTown, setOtherTown }: { cf: CreatedFighter; setCf: (c: CreatedFighter) => void; m: Made; otherTown: boolean; setOtherTown: (v: boolean) => void }) {
  const set = <K extends keyof CreatedFighter>(k: K, v: CreatedFighter[K]) => setCf({ ...cf, [k]: v });
  const cities = countryOf(cf.country).cities;
  const ability = cf.ability && abilityAllowed(cf.ability, cf.talent) ? cf.ability : "standard";
  const arc = arcOf(cf);
  const [more, setMore] = useState(ability !== "standard" || arc !== "steady");
  const need = (list?: string[]) => (list ? `Needs ${list.map((t) => withA(TALENT.find((x) => x.v === t)!.label.toLowerCase())).join(" or ")}` : undefined);
  return (
    <div className="mk-two">
      <Panel title="The name on the card">
        <div className="mk-form">
          <label className="field">First name<input className="input" value={cf.first} autoFocus={!cf.first} onChange={(e) => set("first", e.target.value)} placeholder="First name" /></label>
          <label className="field">Surname<input className="input" value={cf.surname} onChange={(e) => set("surname", e.target.value)} placeholder="Surname" /></label>
          <label className="field">Nickname<input className="input" value={cf.nick} maxLength={30} onChange={(e) => set("nick", e.target.value)} placeholder="Optional" /></label>
          <div className="field">
            <span>Nickname goes</span>
            <Seg value={cf.nickAt === "front" ? "front" : "middle"} onChange={(v) => set("nickAt", v === "front" ? "front" : undefined)} options={[{ v: "middle", label: "In the middle" }, { v: "front", label: "In front" }]} />
          </div>
          <label className="field">
            Country
            <select className="input" value={cf.country} onChange={(e) => { setOtherTown(false); setCf({ ...cf, country: e.target.value, hometown: countryOf(e.target.value).cities[0] }); }}>
              {Object.values(REGIONS).map((r) => (
                <optgroup key={r.id} label={r.name}>
                  {COUNTRY_LIST.filter((c) => c.region === r.id).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="field" title="Where the fans back home are: the fan club, the hospital visit and the parade after a title all happen there.">
            Home town
            <select className="input" value={otherTown ? OTHER_TOWN : cf.hometown || cities[0]} onChange={(e) => { setOtherTown(e.target.value === OTHER_TOWN); set("hometown", e.target.value === OTHER_TOWN ? "" : e.target.value); }}>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              <option value={OTHER_TOWN}>Somewhere else…</option>
            </select>
            {otherTown && <input className="input" value={cf.hometown ?? ""} maxLength={40} autoFocus aria-label="Your home town" placeholder={`A town in ${countryOf(cf.country).name}`} onChange={(e) => set("hometown", e.target.value)} />}
          </label>
          <div className="field">
            <span>Fights in the</span>
            <Seg value={cf.sex} onChange={(v) => setCf(withSex(cf, v))} options={[{ v: "M", label: "Men's classes" }, { v: "F", label: "Women's classes" }]} />
          </div>
          <div className="field">
            <span className="mk-lv">Age<b>{cf.age}</b></span>
            <Range value={cf.age} min={16} max={34} label="Age" onChange={(age) => setCf(withAge(cf, age))} />
            <small>{cf.age < 18 ? "Under 18: an amateur start only." : cf.age >= 30 ? "A late start: less time to reach the ceiling." : "The prime runs from the late twenties to about 32."}</small>
          </div>
        </div>
      </Panel>
      <div className="stack">
        <Panel title="How far it could go" hint={m.talent.desc}>
          <Picks label="Talent" cols={3} value={cf.talent} onChange={(v) => setCf({ ...cf, talent: v, ability: cf.ability && !abilityAllowed(cf.ability, v) ? "standard" : cf.ability })} options={TALENT.map((t) => ({ v: t.v, label: t.label, sub: `Potential about ${t.pot}` }))} />
        </Panel>
        <Panel title="Where it starts" hint={m.start.desc}>
          <Picks label="Start" cols={3} value={cf.start} onChange={(v) => setCf({ ...cf, start: v, age: v !== "amateur" && cf.age < 18 ? 18 : cf.age })} options={START.map((t) => ({ v: t.v, label: t.label, sub: `${t.record}, ${startPromo(cf, t.v).short}` }))} />
        </Panel>
        {/* Most careers leave these as they are: folded, saying what they are set to. */}
        <div className="mk-more">
          <button type="button" aria-expanded={more} onClick={() => setMore(!more)}><b>How good already, and how soon</b><span>{ABILITY[ability].label}, {ARC[arc].label.toLowerCase()}</span></button>
          {more && (
            <div>
              <div className="label">Ability now: starts at {m.target} overall</div>
              <Picks<Ability> label="Ability now" cols={4} value={ability} onChange={(v) => setCf({ ...cf, ability: v })} options={(Object.keys(ABILITY) as Ability[]).map((k) => ({ v: k, label: ABILITY[k].label, sub: ABILITY[k].sub, title: ABILITY[k].desc, off: abilityAllowed(k, cf.talent) ? undefined : need(ABILITY[k].needs) }))} />
              <p>{ABILITY[ability].desc} The potential stays the talent's: the further ahead now, the less left to grow.</p>
              <div className="label">Development</div>
              <Picks<CareerArc> label="Development" cols={4} value={arc} onChange={(v) => setCf({ ...cf, arc: v, early: v === "early" || v === "prodigy" })} options={(Object.keys(ARC) as CareerArc[]).map((k) => ({ v: k, label: ARC[k].label, sub: ARC[k].sub, title: ARC[k].title, off: !ARC[k].needs || ARC[k].needs!.includes(cf.talent) ? undefined : need(ARC[k].needs) }))} />
              <p>{ARC[arc].desc}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- 2: the body ----------

function Body({ cf, setCf, m, attrs }: { cf: CreatedFighter; setCf: (c: CreatedFighter) => void; m: Made; attrs: ReactNode }) {
  const { d, build, walk } = m;
  const [lo, hi] = walkRange(cf.div);
  // A new build carries its usual walking weight with it.
  const setBuild = (b: Build) => setCf({ ...cf, build: b, walk: clamp(walk + Math.round(buildPounds(cf.div, b) - buildPounds(cf.div, build)), lo, hi) });
  const edge = cf.reach - d.reach;
  // Inside, long arms get jammed; a striking style built for close range folds them (at full mastery).
  const inside = FIGHT_STYLES[m.picks[0]];
  const jam = clamp(edge, 0, 8) * (0.45 * RANGE_K.jamShort + 0.55 * RANGE_K.jamLong);
  const jamStyle = jamOf({ rp: styleRangeProfile(inside.id), reach: cf.reach, height: cf.height }, { rp: styleRangeProfile(inside.id), reach: d.reach, height: d.height });
  return (
    <div className="mk-side">
      <div>
        <div className="pills mk-divs" role="radiogroup" aria-label="Weight class">
        {DIVISION_IDS.filter((x) => DIVISIONS[x].sex === cf.sex).map((x) => (
          <button key={x} type="button" role="radio" aria-checked={cf.div === x} className={`pill${cf.div === x ? " on" : ""}`} onClick={() => setCf(withDivision(cf, x))}>
            {DIVISIONS[x].name.replace("Women's ", "")} <small>{DIVISIONS[x].limit}</small>
          </button>
        ))}
        </div>
        <div className="mk-half">
          <Panel title="The frame">
            <div className="mk-sl">
              <span className="mk-lv">Height<b>{heightText(cf.height)}</b></span>
              <Range value={cf.height} min={Math.round(d.height - 6)} max={Math.round(d.height + 6)} label="Height" text={heightText(cf.height)} onChange={(v) => setCf(withHeight(cf, v))} />
              <small>{heightLine(cf.height, d.height, d.name.toLowerCase())}</small>
            </div>
            <div className="mk-sl" title="Long arms win at long range and get jammed inside, where the shorter fighter wants to be, unless the style is built for close range: elbows and knees need no reach.">
              <span className="mk-lv">Reach<b>{inches(cf.reach)}</b></span>
              <Range value={cf.reach} min={cf.height - 5} max={cf.height + 9} step={0.5} label="Reach" text={inches(cf.reach)} onChange={(v) => setCf({ ...cf, reach: v })} />
              <small>{m.band.note}</small>
            </div>
            <div className="mk-sl" title={cf.div === "HW" ? "Lighter is quicker and fitter, heavier is stronger and hits harder. Only past 265 is there a cut to make." : "Heavier is stronger on fight night; a harder cut drains the gas tank and the chin and makes missing weight likelier."}>
              <span className="mk-lv">Walking weight<b>{walk} lb</b></span>
              <Range value={walk} min={lo} max={hi} label="Walking weight" text={`${walk} pounds`} onChange={(v) => setCf({ ...cf, walk: v })} />
              <small>{frameLine(cf.height, walk, cf.div, build, cf.age, cf.reach)}</small>
            </div>
          </Panel>
          <Panel title="Build and stance" hint={BUILDS[build].sub}>
            <Picks label="Build" cols={2} value={build} onChange={setBuild} options={BUILD_IDS.map((b) => ({ v: b, label: BUILDS[b].name, sub: BUILDS[b].sub }))} />
            <p className="mk-note">{BUILDS[build].desc}</p>
            <Seg<Stance> value={cf.stance} onChange={(v) => setCf({ ...cf, stance: v })} options={[{ v: "orthodox", label: "Orthodox" }, { v: "southpaw", label: "Southpaw" }, { v: "switch", label: "Switch" }]} />
            <p className="mk-note">{cf.stance === "southpaw" ? "One fighter in five: awkward to prepare for." : cf.stance === "switch" ? "Both stances: the angles change mid-fight." : "Four fighters in five lead with the left foot."}</p>
            {/* The engine's numbers for punches and kicks, against an average body of the division. */}
            <ul className="mk-reach" title={`Against an average ${d.name.toLowerCase()}: ${heightText(d.height)}, ${withA(inches(Math.round(d.reach * 2) / 2))} reach, walking at ${typicalWalk(cf.div)} lb.`}>
              {Math.abs(edge) < 1 && <li>The division's usual reach: nothing given, nothing extra</li>}
              {Math.abs(edge) >= 1 && <li className={edge > 0 ? "good" : "bad"}>At long range {edge > 0 ? "+" : "−"}{(Math.min(8, Math.abs(edge)) * RANGE_K.reachLong * 100).toFixed(1)}% accuracy</li>}
              {edge >= 1 && <li className="bad">Inside −{(jam * 100).toFixed(1)}%: long arms get jammed</li>}
              {edge >= 1 && jam - jamStyle > 0.004 && <li className="good">{inside.name}, once mastered: only −{(jamStyle * 100).toFixed(1)}% inside</li>}
              {edge <= -1 && <li className="good">Inside, the longer arms are the other one's problem</li>}
            </ul>
          </Panel>
        </div>
      </div>
      {attrs}
    </div>
  );
}

// ---------- 3: what they did before ----------

/** The arts of the mat and of the feet, each row with one at its end that is neither. */
const ART_ROWS: { name: string; arts: BaseArt[] }[] = [
  { name: "On the mat", arts: ["wrestling", "greco", "sambo", "judo", "bjj", "mma"] },
  { name: "On the feet", arts: ["boxing", "kickboxing", "muaythai", "karate", "taekwondo", "brawler"] },
];
const ART_ORDER: BaseArt[] = ART_ROWS.flatMap((r) => r.arts);
const PEDIGREE: (PedigreeLevel | "none")[] = ["none", "national", "continental", "world", "olympic"];

/** The background's open doors, with who walks through them. */
function openTitle(art: BaseArt): string {
  const ks = leavesOpen(art);
  return ks.length ? `Leaves open: ${ks.map((k) => `${openWords([k])} (hunted by ${huntersText(k, 2)})`).join("; ")}.` : "Leaves nothing wide open.";
}

function Background({ cf, setCf, attrs }: { cf: CreatedFighter; setCf: (c: CreatedFighter) => void; attrs: ReactNode }) {
  const sport = sportOfArt(cf.art);
  const young = cf.age < 21;
  const pick = (a: BaseArt) => setCf({ ...withArt(cf, a), pedigree: sportOfArt(a) ? cf.pedigree : undefined });
  const offOf = (l: PedigreeLevel | "none") => (l === "none" ? undefined : !sport ? "Not for this background" : (l === "world" || l === "olympic") && young ? "From 21 years old" : undefined);
  const subOf = (l: PedigreeLevel | "none") => (l === "none" ? "Up through MMA itself" : l === "national" ? "+0.8 in what it built" : l === "continental" ? "+1.2, regional interest" : l === "world" ? "+1.6, straight to a pro debut" : "+2, the big shows call early");
  return (
    <div className="mk-side">
      <div>
        <div className="mk-arts" role="radiogroup" aria-label="Martial arts background" onKeyDown={(e) => radioKeys(e, ART_ORDER, pick)}>
          {ART_ROWS.map((r) => (
            <div key={r.name}>
              <h3>{r.name}</h3>
              <div>
                {r.arts.map((a) => {
                  const p = artProfile(a);
                  return (
                    <button key={a} type="button" role="radio" aria-checked={a === cf.art} tabIndex={rovingTab(ART_ORDER, cf.art, a)} className={a === cf.art ? "on" : ""} title={`${ARTS[a].desc} ${openTitle(a)}`} onClick={() => pick(a)}>
                      <b>{ARTS[a].name}</b>
                      <span>{ART_LEAN[a]}</span>
                      <span className="mk-prof" aria-label={STYLE_KINDS.map((k) => `${KIND_NAMES[k]} ${p[k]} of 5`).join(", ")}>
                        {STYLE_KINDS.map((k) => <span key={k}><u>{KIND_NAMES[k]}</u><i style={{ ["--n" as string]: p[k] }} className={p[k] >= 4 ? "hi" : ""} /></span>)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <Panel title="How far you got in it" hint={sport ? `${ARTS[cf.art].name}: points in what it built, and promoters read it like a medal table` : "A wrestler, a judoka, a boxer or a kickboxer can have been at the top of the sport"}>
          <Picks label="Pedigree" cols={5} value={cf.pedigree ?? "none"} onChange={(v) => setCf({ ...cf, pedigree: v === "none" ? undefined : v })} options={PEDIGREE.map((l) => ({ v: l, label: l === "none" ? "Nowhere special" : LEVEL_NAME[l], sub: subOf(l), off: offOf(l) }))} />
          {cf.pedigree && sport && <p className="mk-note">{cf.pedigree === "world" || cf.pedigree === "olympic" ? "A world-level athlete can turn pro without an amateur career: the regional promotion calls with a pro debut, and the bigger shows take an early look." : "It helps a pitch and a first deal, and the local and regional shows notice."}</p>}
        </Panel>
      </div>
      {attrs}
    </div>
  );
}

// ---------- 4: how they fight ----------

const ASK: Record<StyleKind, string> = { strike: "How you strike", wrestle: "How you wrestle", grapple: "How you grapple" };

function Styles({ cf, setCf, m, attrs }: { cf: CreatedFighter; setCf: (c: CreatedFighter) => void; m: Made; attrs: ReactNode }) {
  // One of the three at a time, at full size.
  const [kind, setKind] = useState<StyleKind>("strike");
  const attrsNow = previewOf(cf);
  return (
    <div className="mk-side">
      <div>
        <div className="mk-kinds" role="tablist" aria-label="Which style to pick">
          {STYLE_KINDS.map((k, i) => {
            const f = styleFitFor(k, attrsNow, m.picks[i]);
            return (
              <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>
                <small><span>{ASK[k]}</span><span>{KIND_NAMES[k]}</span></small>
                <b>{FIGHT_STYLES[m.picks[i]].name}</b>
                <span className={`sp-fit d${f.dots}`}><FitDots n={f.dots} />{f.label}</span>
              </button>
            );
          })}
        </div>
        {/* All three are on the page (each remembers its family), only the chosen one shows. */}
        {STYLE_KINDS.map((k, i) => (
          <div key={k} role="tabpanel" aria-label={ASK[k]} hidden={kind !== k}>
            <StylePicker kind={k} art={cf.art} value={m.picks[i]} attrs={attrsNow} start={cf.start} expect={m.expect} onChange={(id) => setCf({ ...cf, [k]: id })} />
          </div>
        ))}
      </div>
      {attrs}
    </div>
  );
}

// ---------- 5: known for, and the first day ----------

function Start({ cf, setCf, m, setPart, rules, difficulty }: { cf: CreatedFighter; setCf: (c: CreatedFighter) => void; m: Made; setPart: (n: number) => void; rules?: { k: string; v: string; go: () => void }[]; difficulty: string }) {
  const pick = SIGNATURE_PICKS.find((p) => p.id === cf.signature);
  const ability = cf.ability && abilityAllowed(cf.ability, cf.talent) ? cf.ability : "standard";
  const rows: { k: string; v: ReactNode; go?: () => void }[] = [
    { k: "Who", v: `${townOf(cf)}, ${countryOf(cf.country).name}, ${cf.age} years old`, go: () => setPart(0) },
    { k: "Talent", v: `${m.talent.label}, ${ABILITY[ability].label.toLowerCase()}, ${ARC[arcOf(cf)].label.toLowerCase()}`, go: () => setPart(0) },
    { k: "First contract", v: `${m.start.label} at ${m.promo.name}`, go: () => setPart(0) },
    { k: "Body", v: `${m.d.name}, ${heightText(cf.height)}, ${inches(cf.reach)} reach, ${BUILDS[m.build].name.toLowerCase()}, ${cf.stance}`, go: () => setPart(1) },
    { k: "Background", v: `${ARTS[cf.art].name}${cf.pedigree && sportOfArt(cf.art) ? `, ${LEVEL_NAME[cf.pedigree].toLowerCase()}` : ""}`, go: () => setPart(2) },
    { k: "Styles", v: stylesLine(cf), go: () => setPart(3) },
    ...(rules ?? [{ k: "Difficulty", v: DIFFICULTY_NAMES[difficulty as Difficulty] ?? difficulty }]),
  ];
  return (
    <div className="mk-two even">
      <Panel title="What you're known for" hint="One thing, at a cost. Or nothing yet">
        <Picks
          label="Signature trait"
          cols={3}
          value={cf.signature ?? "none"}
          onChange={(v) => setCf({ ...cf, signature: v === "none" ? undefined : (v as SignatureId) })}
          options={[{ v: "none" as const, label: "Nothing yet", sub: "Balanced" }, ...SIGNATURE_PICKS.map((p) => ({ v: p.id, label: SIGNATURES[p.id].name, sub: p.costText }))]}
        />
        <p className="mk-note">{pick ? `${SIGNATURES[pick.id].desc}${SIGNATURES[pick.id].effect ? ` ${SIGNATURES[pick.id].effect}` : ""} The cost: ${pick.costText}.` : "The attributes stay as the background and the body make them."} Traits are also earned, and lost, over a career.</p>
      </Panel>
      <Panel title="Before the first day">
        <dl className="mk-sum">
          {rows.map((r) => (
            <div key={r.k}>
              <dt>{r.k}</dt>
              <dd>{r.v}</dd>
              {r.go && <button type="button" className="textlink" onClick={r.go} aria-label={`Change: ${r.k}`}>Change</button>}
            </div>
          ))}
        </dl>
        <p className="mk-note">The career saves itself in this browser after every step of the calendar. A file of it can be exported from Settings.</p>
      </Panel>
    </div>
  );
}
