// The Editor's fighters: a list to browse or search, and everything about the one picked, changed in place.

import { useMemo, useState } from "react";
import { ageYears } from "../../core/time";
import { cmOf, heightText, plainName } from "../../core/util";
import { countryOf } from "../../data/countries";
import { DIVISIONS, DIVISION_IDS, type DivisionId } from "../../data/divisions";
import { FIGHT_STYLES, KIND_GROUPS, KIND_NAMES, STYLE_KINDS, type StyleId, type StyleKind } from "../../data/fightstyles";
import { PROMOTIONS, PROMO_IDS, type PromoId } from "../../data/promotions";
import { ATTR_GROUPS, ATTR_INFO, GROUP_NAMES, attrBand, groupRating, ovr, type AttrGroup, type AttrKey } from "../../model/attributes";
import type { Fighter, World } from "../../model/types";
import { changed, toast, useWorld } from "../../state/store";
import { fullName, isInterim, nameLines, rankLabel, rankOf, recordText } from "../../world/core";
import { applyEdit, editOf, fighterValue, undoEdit, type EditValue } from "../../world/editor";
import { Fig } from "../art";
import { Empty, Flag, Ovr, Panel, Seg } from "../components";
import { go } from "../router";
import { FitDots, styleFitFor } from "../stylepicker";
import { EditFrame, type Scope } from "./frame";
import { CountrySelect, Field, Slide, Steps, WasNow, Words, type Was } from "./parts";
import { changeLine, changesIn, sayValue } from "./words";

const MOST = 60;

type From = PromoId | "all" | "free";

/** "Champion, ", "#4 " or nothing, before the weight class. */
const placeIn = (w: World, f: Fighter): string => (rankOf(w, f) === 0 ? "Champion, " : isInterim(w, f) ? "Interim champion, " : rankLabel(w, f) ? `${rankLabel(w, f)} ` : "");

function useList(w: World, db: boolean) {
  const [q, setQ] = useState("");
  const [from, setFrom] = useState<From>("ufc");
  const [div, setDiv] = useState<DivisionId | "all">("all");
  const pool = useMemo(() => Object.values(w.fighters).filter((f) => !db || f.real), [w, w.stamp, db]);
  const promos = useMemo(() => {
    const has = new Set(pool.filter((f) => f.status === "active").map((f) => f.promo));
    return PROMO_IDS.filter((p) => has.has(p));
  }, [pool]);
  const hits = useMemo(() => {
    const s = plainName(q);
    // A name is looked for everywhere, the retired included; without one the lists above it count.
    const list = s.length >= 2
      ? pool.filter((f) => plainName(`${fullName(f)} ${f.nick ?? ""}`).includes(s))
      : pool.filter((f) => f.status === "active" && (from === "all" || (from === "free" ? !f.promo : f.promo === from)));
    const place = (f: Fighter) => (isInterim(w, f) ? 0.5 : rankOf(w, f) ?? 99);
    return list
      .filter((f) => div === "all" || f.div === div)
      .map((f) => ({ f, p: from === "all" || s ? 0 : place(f), o: ovr(f.attrs) }))
      .sort((a, b) => Number(b.f.status === "active") - Number(a.f.status === "active") || a.p - b.p || b.o - a.o);
  }, [pool, q, from, div]);
  return { q, setQ, from, setFrom, div, setDiv, promos, hits };
}

export function FighterEditor({ id, scope }: { id?: string; scope: Scope }) {
  const w = useWorld();
  const db = scope === "database";
  const l = useList(w, db);
  const f = id ? w.fighters[id] : undefined;
  const list = (
    <section className={`ed-find${f ? "" : " whole"}`} aria-label="Fighters">
      <div className="ed-by">
        <input className="input" type="search" placeholder="Search every name" aria-label="Search a fighter" value={l.q} onChange={(e) => l.setQ(e.target.value)} />
        <select className="input" aria-label="Promotion" value={l.from} onChange={(e) => l.setFrom(e.target.value as From)}>
          <option value="all">Any promotion</option>
          {l.promos.map((p) => <option key={p} value={p}>{PROMOTIONS[p].short}</option>)}
          <option value="free">Free agents</option>
        </select>
        <select className="input" aria-label="Weight class" value={l.div} onChange={(e) => l.setDiv(e.target.value as DivisionId | "all")}>
          <option value="all">Any weight</option>
          {DIVISION_IDS.map((d) => <option key={d} value={d}>{DIVISIONS[d].name}</option>)}
        </select>
      </div>
      <div className="ed-hits" data-keep="ed-fighters">
        {l.hits.slice(0, MOST).map(({ f: x, o }) => (
          <button key={x.id} type="button" className={x.id === id ? "on" : ""} aria-current={x.id === id ? "true" : undefined} onClick={() => go(`/editor/fighters/${x.id}`)}>
            <Flag code={x.country} />
            <span><b>{fullName(x)}</b><small>{x.status === "retired" ? "Retired" : `${placeIn(w, x)}${DIVISIONS[x.div].name}${l.from === x.promo && l.q.trim().length < 2 ? "" : x.promo ? `, ${PROMOTIONS[x.promo].short}` : ", free agent"}`}</small></span>
            {editOf(w, "fighter", x.id) && <em title="Changed">Changed</em>}
            <Ovr v={o} sm />
          </button>
        ))}
        {!l.hits.length && <p className="dim">Nobody by that name here.</p>}
      </div>
      {l.hits.length > MOST && <p className="ed-more">The first {MOST} of {l.hits.length.toLocaleString("en-US")}. A weight class or a name finds the rest.</p>}
    </section>
  );
  const e = f && editOf(w, "fighter", f.id);
  const list0 = changesIn(w, e);
  const name = f && nameLines(f);
  const as = db ? "As the official data has them." : "As this career has them.";
  return (
    <EditFrame
      w={w}
      tab="fighters"
      scope={scope}
      first={name?.first}
      title={name?.last ?? "Who needs changing?"}
      blank={!f}
      eyebrow={f && <><span><Flag code={f.country} /> {countryOf(f.country).name}</span><span>{DIVISIONS[f.div].name}{f.promo ? `, ${PROMOTIONS[f.promo].short}` : ""}</span>{f.status === "retired" ? <span>Retired</span> : null}</>}
      say={f ? (list0.length ? <><em>Changed: </em>{changeLine(list0)}.</> : `${as} Change anything: it's kept at once, and can be put back.`) : db ? "Names, bodies, gyms, styles and attributes of the real fighters. A career you start with your database has them the way you leave them here." : "Anybody in this career's world, your own fighter too: that one is on you."}
      figs={f && <><Fig n={ovr(f.attrs)} k="Overall" /><Fig n={Math.round(f.hid.pot)} k="Potential" /><Fig n={ageYears(f.birth, w.day)} k="Years old" /><Fig n={recordText(f)} k="Record" /></>}
      foot={f && { who: fullName(f), n: list0.length, back: e?.was ? () => { if (undoEdit(w, "fighter", f.id)) changed(); } : undefined }}
    >
      {id && !f && <Empty title="They aren't in this world any more">Pick somebody from the list.</Empty>}
      <div className={f ? "ed-two" : undefined}>
        {list}
        {f && <FighterForm key={f.id} w={w} f={f} />}
      </div>
    </EditFrame>
  );
}

const NAMES_OF: Record<StyleKind, { style: string; m: string }> = { strike: { style: "strike", m: "strikeM" }, wrestle: { style: "wrestle", m: "wrestleM" }, grapple: { style: "grapple", m: "grappleM" } };
const COLS: AttrGroup[][] = [["striking", "physical"], ["wrestling", "grappling", "mental"]];

function FighterForm({ w, f }: { w: World; f: Fighter }) {
  const e = editOf(w, "fighter", f.id);
  const v = (k: string) => fighterValue(f, k);
  const set = (k: string, x: EditValue) => {
    if (Object.keys(applyEdit(w, { k: "fighter", id: f.id, set: { [k]: x } })).length) changed();
    else if (k === "surname") toast("A fighter needs a surname.", "bad");
  };
  const was = (k: string): Was | null => (e?.was && k in e.was ? { text: sayValue(w, k, e.was[k]), back: () => { if (undoEdit(w, "fighter", f.id, k)) changed(); } } : null);
  const gyms = useMemo(() => Object.values(w.gyms).sort((a, b) => a.name.localeCompare(b.name)), [w, w.stamp]);
  // The age moves the birthday by whole years from the real one, so back to where it was is exactly that.
  const born = Number(e?.was?.birth ?? f.birth);
  const text = (k: string, label: string, max: number, placeholder?: string) => <Field label={label} was={was(k)}><Words label={label} value={String(v(k))} max={max} placeholder={placeholder} onSet={(x) => set(k, x)} /></Field>;
  return (
    <div className="ed-form">
      <button type="button" className="textlink ed-all" onClick={() => go("/editor/fighters")}>← All fighters</button>
      <div className="ed-cols">
        <div className="stack">
          <Panel title="Name and home">
            <div className="ed-g2">
              {text("first", "First name", 30)}
              {text("surname", "Surname", 30)}
              {text("nick", "Nickname", 30, "None")}
              <Field label="Nickname goes" was={was("nickAt")}><Seg value={v("nickAt") === "front" ? "front" : "mid"} options={[{ v: "mid", label: "In the middle" }, { v: "front", label: "In front" }]} onChange={(x) => set("nickAt", x === "front" ? "front" : "")} /></Field>
              <Field label="Nationality" was={was("country")}><CountrySelect label="Nationality" value={f.country} onSet={(x) => set("country", x)} /></Field>
              {text("hometown", "Home town", 40)}
            </div>
            <Field label="Gym" was={was("gym")}>
              <select className="input" aria-label="Gym" value={f.gym} onChange={(x) => set("gym", x.target.value)}>
                {gyms.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.city ? `${g.city}, ` : ""}{countryOf(g.country).name})</option>)}
              </select>
            </Field>
          </Panel>
          <Panel title="Body and future">
            <Slide label="Age" value={ageYears(f.birth, w.day)} min={15} max={60} say={(x) => String(x)} onSet={(x) => set("birth", born - Math.round((x - ageYears(born, w.day)) * 365.25))} was={was("birth")} />
            <Slide label="Height" value={Number(v("height"))} min={58} max={86} say={(x) => `${heightText(x)}`} onSet={(x) => set("height", x)} was={was("height")} hint={`${cmOf(Number(v("height")))} cm. The usual height here is ${heightText(DIVISIONS[f.div].height)}.`} />
            <Slide label="Reach" value={Number(v("reach"))} min={56} max={92} step={0.5} say={(x) => `${x}"`} onSet={(x) => set("reach", x)} was={was("reach")} hint={`${cmOf(Number(v("reach")))} cm${f.reachGuess ? ". No reach is on record: the usual one for the height stands in." : `. The usual reach here is ${Math.round(DIVISIONS[f.div].reach * 2) / 2}".`}`} />
            <Field label="Stance" was={was("stance")}><Seg value={f.stance} options={[{ v: "orthodox", label: "Orthodox" }, { v: "southpaw", label: "Southpaw" }, { v: "switch", label: "Switch" }]} onChange={(x) => set("stance", x)} /></Field>
            <Slide label="Potential" value={Number(v("pot"))} min={30} max={99} say={(x) => String(x)} onSet={(x) => set("pot", x)} was={was("pot")} hint={Number(v("pot")) <= ovr(f.attrs) ? "No higher than the overall now: there's nothing left to grow." : "The overall they grow toward. The game only hints at it."} />
            <Slide label="Popularity" value={Number(v("pop"))} min={0} max={100} say={(x) => String(x)} onSet={(x) => set("pop", x)} was={was("pop")} hint="Purses, sponsors and main events go by it." />
          </Panel>
        </div>
        <div className="stack">
          <Panel title="Fighting styles">
            {STYLE_KINDS.map((kind) => {
              const k = NAMES_OF[kind];
              const id = String(v(k.style)) as StyleId;
              const fit = styleFitFor(kind, f.attrs, id);
              return (
                <div key={kind} className="ed-sty">
                  <Field label={KIND_NAMES[kind]} was={was(k.style)}>
                    <select className="input" aria-label={`${KIND_NAMES[kind]} style`} value={id} onChange={(x) => set(k.style, x.target.value)}>
                      {KIND_GROUPS[kind].map((g) => {
                        const of = Object.values(FIGHT_STYLES).filter((s) => s.kind === kind && s.group === g);
                        return of.length > 0 && <optgroup key={g} label={g}>{of.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>;
                      })}
                    </select>
                  </Field>
                  <Slide label="Mastery" value={Number(v(k.m))} min={1} max={100} say={(x) => String(x)} onSet={(x) => set(k.m, x)} was={was(k.m)} />
                  <p><FitDots n={fit.dots} /> {fit.label} for their attributes</p>
                </div>
              );
            })}
          </Panel>
          <Panel title="Attributes" hint="1 to 20" acts={<span className="ed-ov"><b>{ovr(f.attrs)}</b> overall</span>}>
            <div className="ed-at">
              {COLS.map((col) => <div key={col[0]}>{col.map((g) => (
                <div key={g} className="la-g">
                  <h4>{GROUP_NAMES[g]}<b>{groupRating(f.attrs, g)}</b></h4>
                  {(ATTR_GROUPS[g] as readonly AttrKey[]).map((k) => {
                    const n = Number(v(k));
                    return (
                      <div key={k} className={`ed-a${was(k) ? " changed" : ""}`} title={ATTR_INFO[k].desc}>
                        <span>{ATTR_INFO[k].name}</span>
                        <WasNow was={was(k)} />
                        <Steps label={ATTR_INFO[k].name} value={n} min={1} max={20} tone={`a-${attrBand(n)}`} onSet={(x) => set(k, x)} />
                      </div>
                    );
                  })}
                </div>
              ))}</div>)}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
