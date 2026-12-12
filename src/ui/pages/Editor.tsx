// The data editor, opened from the title screen as in FIFA: on your database (changes to the
// real fighters and gyms, put into new careers that start with it) or on a career's world
// without playing it. The changes travel as data-pack files (world/editor.ts).

import { useMemo, useRef, useState } from "react";
import { ageYears } from "../../core/time";
import { plainName } from "../../core/util";
import { COUNTRY_LIST, countryOf } from "../../data/countries";
import { ATTR_GROUPS, ATTR_INFO, GROUP_NAMES, ovr, type AttrGroup, type AttrKey } from "../../model/attributes";
import type { Fighter, Gym } from "../../model/types";
import { changed, closeEditor, toast, useWorld } from "../../state/store";
import { clearDatabase, databasePack } from "../../state/database";
import { confirmBox } from "../components";
import { fullName } from "../../world/core";
import { applyEdit, FIGHTER_FIELDS, fighterValue, GYM_FIELDS, gymValue, loadPack, packOf, type EditValue } from "../../world/editor";
import { downloadText } from "../download";
import { runScenario, SCENARIOS } from "../../world/scenarios";
import { go, Link } from "../router";
import { Empty, Flag, Ovr, Panel, Tabs } from "../components";

type Tab = "fighters" | "gyms" | "pack" | "scenarios";
/** What is being edited: your database (only the real fighters and gyms, the same in every career) or a career. */
export type Scope = "database" | "career";

export function Editor({ tab, id, scope = "career" }: { tab?: string; id?: string; scope?: Scope }) {
  const w = useWorld();
  const db = scope === "database";
  const t: Tab = tab === "gyms" || tab === "pack" || (tab === "scenarios" && !db) ? tab : "fighters";
  const n = w.edits?.length ?? 0;
  const tabs: { id: Tab; label: string }[] = [{ id: "fighters", label: "Fighters" }, { id: "gyms", label: "Gyms" }, { id: "pack", label: db ? (n ? `My database (${n})` : "My database") : n ? `Data pack (${n})` : "Data pack" }];
  if (!db) tabs.push({ id: "scenarios", label: "Scenarios" });
  return (
    <div className="stack">
      <Tabs<Tab> value={t} onChange={(x) => go(`/editor/${x}`)} tabs={tabs} />
      {t === "fighters" && <FighterEditor id={id} db={db} />}
      {t === "gyms" && <GymEditor id={id} db={db} />}
      {t === "pack" && (db ? <DatabasePanel /> : <PackPanel />)}
      {t === "scenarios" && <ScenarioPanel />}
    </div>
  );
}

/** One-click sandbox scenarios: the world reshaped into a story to play out. */
function ScenarioPanel() {
  const w = useWorld();
  return (
    <Panel title="Scenarios" hint="Each one changes this world for good: export a save first to keep the old one" flush>
      {SCENARIOS.map((s) => (
        <div key={s.id} className="list-row">
          <div style={{ flex: 1 }}><b>{s.name}</b><div className="small dim">{s.what}</div></div>
          <button className="btn sm" onClick={() => { if (window.confirm(`${s.name}: this changes the world and can't be undone. Go ahead?`)) { toast(runScenario(w, s.id) || "Done.", "good"); changed(); } }}>Play it</button>
        </div>
      ))}
    </Panel>
  );
}

const COUNTRIES_BY_NAME = [...COUNTRY_LIST].sort((a, b) => a.name.localeCompare(b.name));

/** A country picker that keeps a code the list doesn't have (a host country, an old save's). */
function CountrySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const known = COUNTRIES_BY_NAME.some((c) => c.code === value);
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {!known && <option value={value}>{countryOf(value).name}</option>}
      {COUNTRIES_BY_NAME.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
    </select>
  );
}

function Num({ label, value, min, max, onChange, title }: { label: string; value: EditValue; min: number; max: number; onChange: (v: EditValue) => void; title?: string }) {
  return (
    <label className="field" title={title}>
      {label}
      <input className="input" type="number" min={min} max={max} value={value} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} />
    </label>
  );
}

function Text({ label, value, onChange, placeholder }: { label: string; value: EditValue; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="field">
      {label}
      <input className="input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function bounds(spec: (typeof FIGHTER_FIELDS)[string]): [number, number] {
  return spec.t === "num" ? [spec.min, spec.max] : [0, 0];
}

function FighterEditor({ id, db }: { id?: string; db: boolean }) {
  const w = useWorld();
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const s = plainName(q);
    if (s.length < 2) return [];
    return Object.values(w.fighters)
      .filter((f) => (!db || f.real) && plainName(`${fullName(f)} ${f.nick ?? ""}`).includes(s))
      .sort((a, b) => Number(b.status === "active") - Number(a.status === "active") || b.pop - a.pop)
      .slice(0, 12);
  }, [q, w, w.stamp, db]);
  const f = id ? w.fighters[id] : undefined;
  return (
    <div className="grid">
      <div className="c4 stack ed-side">
        <Panel title="Find a fighter">
          <input className="input" placeholder="Search a name" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: "100%" }} aria-label="Search a fighter" />
          <div className="ed-hits">
            {hits.map((x) => (
              <button key={x.id} className={`ed-hit${x.id === id ? " on" : ""}`} onClick={() => go(`/editor/fighters/${x.id}`)}>
                <Flag code={x.country} /> <b>{fullName(x)}</b> <span className="dim small">{x.status === "active" ? x.promo?.toUpperCase() ?? "free agent" : "retired"}</span>
              </button>
            ))}
            {q.trim().length >= 2 && !hits.length && <p className="small dim">Nobody by that name.</p>}
          </div>
        </Panel>
        <p className="small dim">{db ? "The real fighters, as every new career starts them. A change is kept in your database at once, for careers that start with it." : "A change is made in this career's world at once and kept for the data pack. Your own fighter can be edited too: that one is on you."}</p>
      </div>
      <div className="c8">{f ? <FighterForm key={`${f.id}:${w.stamp}`} f={f} /> : <Empty title="Pick a fighter">Search a name: a real fighter{db ? "" : " or one of the world's own"}.</Empty>}</div>
    </div>
  );
}

function FighterForm({ f }: { f: Fighter }) {
  const w = useWorld();
  const init = () => Object.fromEntries(Object.keys(FIGHTER_FIELDS).map((k) => [k, fighterValue(f, k)])) as Record<string, EditValue>;
  const [d, setD] = useState<Record<string, EditValue>>(init);
  const age0 = ageYears(f.birth, w.day);
  const [age, setAge] = useState<EditValue>(age0);
  const set = (k: string, v: EditValue) => setD((x) => ({ ...x, [k]: v }));
  const attrs = Object.fromEntries((Object.values(ATTR_GROUPS).flat() as AttrKey[]).map((k) => [k, Math.min(20, Math.max(1, Number(d[k]) || 1))])) as Record<AttrKey, number>;
  const gyms = useMemo(() => Object.values(w.gyms).sort((a, b) => a.name.localeCompare(b.name)), [w]);
  const save = () => {
    const out: Record<string, EditValue> = { ...d };
    delete out.birth;
    if (typeof age === "number" && age !== age0) out.birth = f.birth - Math.round((age - age0) * 365.25);
    const done = applyEdit(w, { k: "fighter", id: f.id, set: out });
    const n = Object.keys(done).length;
    if (n) {
      changed();
      toast(`${fullName(f)}: ${n} change${n > 1 ? "s" : ""} saved.`, "good");
    } else toast("Nothing changed.");
  };
  return (
    <Panel title={fullName(f)} acts={<span className="row tight"><span className="small dim">Overall</span> <Ovr v={ovr(attrs)} sm /></span>}>
      <div className="stack">
        <div className="grid">
          <div className="c4"><Text label="First name" value={d.first} onChange={(v) => set("first", v)} /></div>
          <div className="c4"><Text label="Surname" value={d.surname} onChange={(v) => set("surname", v)} /></div>
          <div className="c4"><Text label="Nickname" value={d.nick} onChange={(v) => set("nick", v)} placeholder="None" /></div>
          <div className="c4">
            <label className="field">
              Nickname goes
              <select className="input" value={d.nickAt === "front" ? "front" : ""} onChange={(e) => set("nickAt", e.target.value)}>
                <option value="">In the middle</option>
                <option value="front">In front</option>
              </select>
            </label>
          </div>
          <div className="c6"><label className="field">Nationality<CountrySelect value={String(d.country)} onChange={(v) => set("country", v)} /></label></div>
          <div className="c6"><Text label="Hometown" value={d.hometown} onChange={(v) => set("hometown", v)} /></div>
          <div className="c3"><Num label="Age" value={age} min={15} max={60} onChange={setAge} /></div>
          <div className="c3"><Num label="Height (in)" value={d.height} min={bounds(FIGHTER_FIELDS.height)[0]} max={bounds(FIGHTER_FIELDS.height)[1]} onChange={(v) => set("height", v)} /></div>
          <div className="c3"><Num label="Reach (in)" value={d.reach} min={bounds(FIGHTER_FIELDS.reach)[0]} max={bounds(FIGHTER_FIELDS.reach)[1]} onChange={(v) => set("reach", v)} /></div>
          <div className="c3">
            <label className="field">Stance
              <select className="input" value={String(d.stance)} onChange={(e) => set("stance", e.target.value)}>
                <option value="orthodox">Orthodox</option>
                <option value="southpaw">Southpaw</option>
                <option value="switch">Switch</option>
              </select>
            </label>
          </div>
          <div className="c6">
            <label className="field">Gym
              <select className="input" value={String(d.gym)} onChange={(e) => set("gym", e.target.value)}>
                {gyms.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.city ? `${g.city}, ` : ""}{countryOf(g.country).name})</option>)}
              </select>
            </label>
          </div>
          <div className="c3"><Num label="Potential" title="The ceiling the fighter grows toward (hidden in the game)" value={d.pot} min={30} max={99} onChange={(v) => set("pot", v)} /></div>
          <div className="c3"><Num label="Popularity" value={d.pop} min={0} max={100} onChange={(v) => set("pop", v)} /></div>
        </div>
        {(Object.keys(ATTR_GROUPS) as AttrGroup[]).map((g) => (
          <div key={g}>
            <div className="section-h">{GROUP_NAMES[g]}</div>
            <div className="ed-attrs">
              {(ATTR_GROUPS[g] as readonly AttrKey[]).map((k) => (
                <Num key={k} label={ATTR_INFO[k].name} title={ATTR_INFO[k].desc} value={d[k]} min={1} max={20} onChange={(v) => set(k, v)} />
              ))}
            </div>
          </div>
        ))}
        <div className="row">
          <button className="btn primary" onClick={save}>Save changes</button>
          <button className="btn ghost" onClick={() => { setD(init()); setAge(age0); }}>Undo</button>
        </div>
      </div>
    </Panel>
  );
}

function GymEditor({ id, db }: { id?: string; db: boolean }) {
  const w = useWorld();
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const s = plainName(q);
    if (s.length < 2) return [];
    return Object.values(w.gyms)
      .filter((g) => (!db || g.real) && plainName(`${g.name} ${g.city}`).includes(s))
      .sort((a, b) => Number(!!b.real) - Number(!!a.real) || b.rep - a.rep)
      .slice(0, 12);
  }, [q, w, w.stamp, db]);
  const g = id ? w.gyms[id] : undefined;
  return (
    <div className="grid">
      <div className="c4 stack ed-side">
        <Panel title="Find a gym">
          <input className="input" placeholder="Search a gym or a city" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: "100%" }} aria-label="Search a gym" />
          <div className="ed-hits">
            {hits.map((x) => (
              <button key={x.id} className={`ed-hit${x.id === id ? " on" : ""}`} onClick={() => go(`/editor/gyms/${x.id}`)}>
                <Flag code={x.country} /> <b>{x.name}</b> <span className="dim small">{x.city}</span>
              </button>
            ))}
            {q.trim().length >= 2 && !hits.length && <p className="small dim">No gym by that name.</p>}
          </div>
        </Panel>
        <p className="small dim">A real gym's head coach is named in the game only where one is on record: here you can name one yourself.</p>
      </div>
      <div className="c8">{g ? <GymForm key={`${g.id}:${w.stamp}`} g={g} /> : <Empty title="Pick a gym">Search a gym's name or its city.</Empty>}</div>
    </div>
  );
}

/** The changes list's names for the fields that aren't attributes. */
const FIELD_NAMES: Record<string, string> = {
  first: "first name",
  surname: "surname",
  nick: "nickname",
  country: "nationality",
  hometown: "hometown",
  birth: "age",
  height: "height",
  reach: "reach",
  stance: "stance",
  gym: "gym",
  pot: "potential",
  pop: "popularity",
  name: "name",
  city: "city",
  headCoach: "head coach",
  rep: "reputation",
  facilities: "facilities",
  "coaches.head": "head coach level",
  "coaches.striking": "striking coach",
  "coaches.grappling": "grappling coach",
  "coaches.wrestling": "wrestling coach",
  "coaches.sc": "strength coach",
};

const fieldName = (k: string) => (k in ATTR_INFO ? ATTR_INFO[k as AttrKey].name.toLowerCase() : FIELD_NAMES[k] ?? k);

const COACHES: [string, string][] = [
  ["coaches.head", "Head coach level"],
  ["coaches.striking", "Striking"],
  ["coaches.grappling", "Grappling"],
  ["coaches.wrestling", "Wrestling"],
  ["coaches.sc", "Strength & conditioning"],
];

function GymForm({ g }: { g: Gym }) {
  const w = useWorld();
  const init = () => Object.fromEntries(Object.keys(GYM_FIELDS).map((k) => [k, gymValue(g, k)])) as Record<string, EditValue>;
  const [d, setD] = useState<Record<string, EditValue>>(init);
  const set = (k: string, v: EditValue) => setD((x) => ({ ...x, [k]: v }));
  const save = () => {
    const done = applyEdit(w, { k: "gym", id: g.id, set: d });
    const n = Object.keys(done).length;
    if (n) {
      changed();
      toast(`${g.name}: ${n} change${n > 1 ? "s" : ""} saved.`, "good");
    } else toast("Nothing changed.");
  };
  return (
    <Panel title={g.name} hint={g.owner ? "Your own gym" : g.real ? "A real gym" : "One of the world's own gyms"}>
      <div className="stack">
        <div className="grid">
          <div className="c6"><Text label="Name" value={d.name} onChange={(v) => set("name", v)} /></div>
          <div className="c6"><Text label="Head coach" value={d.headCoach} onChange={(v) => set("headCoach", v)} placeholder="Not named" /></div>
          <div className="c6"><Text label="City" value={d.city} onChange={(v) => set("city", v)} /></div>
          <div className="c6"><label className="field">Country<CountrySelect value={String(d.country)} onChange={(v) => set("country", v)} /></label></div>
          <div className="c6"><Num label="Reputation" value={d.rep} min={1} max={100} onChange={(v) => set("rep", v)} /></div>
          <div className="c6"><Num label="Facilities" value={d.facilities} min={1} max={100} onChange={(v) => set("facilities", v)} /></div>
        </div>
        <div>
          <div className="section-h">Coaching</div>
          <div className="ed-attrs">
            {COACHES.map(([k, label]) => <Num key={k} label={label} value={d[k]} min={1} max={100} onChange={(v) => set(k, v)} />)}
          </div>
        </div>
        <div className="row">
          <button className="btn primary" onClick={save}>Save changes</button>
          <button className="btn ghost" onClick={() => setD(init())}>Undo</button>
        </div>
      </div>
    </Panel>
  );
}

/** Your database: what it changes, a file of it to keep or share, a file to add, and back to the official data. */
function DatabasePanel() {
  const w = useWorld();
  const file = useRef<HTMLInputElement>(null);
  const edits = w.edits ?? [];
  const fighters = edits.filter((e) => e.k === "fighter").length;
  const load = async (fl: File) => {
    try {
      const r = loadPack(w, JSON.parse(await fl.text()));
      changed();
      toast(`Added to your database: ${r.fields} change${r.fields === 1 ? "" : "s"} to ${r.applied} real fighter${r.applied === 1 ? "" : "s"} and gym${r.applied === 1 ? "" : "s"}${r.missing ? `; ${r.missing} left out (not real ones)` : ""}.`, "good");
    } catch (e) {
      toast(e instanceof SyntaxError ? "That file isn't a data pack." : (e as Error).message, "bad");
    }
  };
  const reset = async () => {
    if (!(await confirmBox({ title: "Back to the official data?", body: "Every change in your database is removed. Careers already started keep theirs. Export it first to keep a copy.", ok: "Remove my changes", danger: true }))) return;
    clearDatabase();
    await closeEditor();
    go("/editor");
    toast("Your database is the official data again.", "good");
  };
  return (
    <div className="grid">
      <div className="c6 stack">
        <Panel title="What it changes">
          {edits.length ? (
            <div className="ed-list">
              {edits.slice(-60).reverse().map((e) => {
                const name = e.k === "fighter" ? (w.fighters[e.id] ? fullName(w.fighters[e.id]) : e.id) : w.gyms[e.id]?.name ?? e.id;
                return (
                  <div key={`${e.k}:${e.id}`} className="ed-row">
                    <Link to={`/editor/${e.k === "fighter" ? "fighters" : "gyms"}/${e.id}`}><b>{name}</b></Link>
                    <span className="small dim">{Object.keys(e.set).map(fieldName).join(", ").replace(/^./, (c) => c.toUpperCase())}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="muted">The official data, unchanged. Edit a real fighter or gym and the change is listed here.</p>
          )}
        </Panel>
      </div>
      <div className="c6 stack">
        <Panel title="My database" hint="For new careers">
          <p className="muted">{edits.length ? `${fighters} fighter${fighters === 1 ? "" : "s"} and ${edits.length - fighters} gym${edits.length - fighters === 1 ? "" : "s"} changed.` : "No changes yet."} Start a career with it from New career: "My database". Careers already started keep the data they began with; to change one, use "Edit this world" in its menu on the title screen.</p>
          <div className="row">
            <button className="btn" disabled={!edits.length} onClick={() => { downloadText("mma-manager-database.json", JSON.stringify(databasePack({ edits, at: 0 }), null, 1), "application/json"); toast("Database saved as a file.", "good"); }}>Export as a file</button>
            <button className="btn" onClick={() => file.current?.click()}>Add a file</button>
            <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const fl = e.target.files?.[0]; if (fl) void load(fl); e.target.value = ""; }} />
          </div>
          {edits.length > 0 && <div className="row"><button className="btn danger" onClick={() => void reset()}>Back to the official data</button></div>}
        </Panel>
      </div>
    </div>
  );
}

function PackPanel() {
  const w = useWorld();
  const file = useRef<HTMLInputElement>(null);
  const edits = w.edits ?? [];
  const fighters = edits.filter((e) => e.k === "fighter").length;
  const load = async (fl: File) => {
    try {
      const r = loadPack(w, JSON.parse(await fl.text()));
      changed();
      toast(`Data pack loaded: ${r.fields} change${r.fields === 1 ? "" : "s"} to ${r.applied} fighter${r.applied === 1 ? "" : "s"} and gym${r.applied === 1 ? "" : "s"}${r.missing ? `; ${r.missing} not in this world` : ""}.`, "good");
    } catch (e) {
      toast(e instanceof SyntaxError ? "That file isn't a data pack." : (e as Error).message, "bad");
    }
  };
  return (
    <div className="grid">
      <div className="c6 stack">
        <Panel title="This career's changes">
          {edits.length ? (
            <div className="ed-list">
              {edits.slice(-60).reverse().map((e) => {
                const name = e.k === "fighter" ? (w.fighters[e.id] ? fullName(w.fighters[e.id]) : e.id) : w.gyms[e.id]?.name ?? e.id;
                return (
                  <div key={`${e.k}:${e.id}`} className="ed-row">
                    <Link to={`/editor/${e.k === "fighter" ? "fighters" : "gyms"}/${e.id}`}><b>{name}</b></Link>
                    <span className="small dim">{Object.keys(e.set).map(fieldName).join(", ").replace(/^./, (c) => c.toUpperCase())}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="muted">No changes yet. Edit a fighter or a gym and the change is listed here.</p>
          )}
        </Panel>
      </div>
      <div className="c6 stack">
        <Panel title="Data pack" hint="A file of changes to load into another career">
          <p className="muted">{edits.length ? `${fighters} fighter${fighters === 1 ? "" : "s"} and ${edits.length - fighters} gym${edits.length - fighters === 1 ? "" : "s"} changed in this career.` : "Save this career's changes as a file, or load a file of changes made in another career."} Changes name fighters and gyms by id: the real ones are the same in every career, the world's own made-up ones only in the career they came from.</p>
          <div className="row">
            <button className="btn" disabled={!edits.length} onClick={() => { downloadText(`mma-manager-data-pack-day${w.day}.json`, JSON.stringify(packOf(w), null, 1), "application/json"); toast("Data pack saved.", "good"); }}>Save data pack</button>
            <button className="btn" onClick={() => file.current?.click()}>Load a data pack</button>
            <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const fl = e.target.files?.[0]; if (fl) void load(fl); e.target.value = ""; }} />
          </div>
        </Panel>
      </div>
    </div>
  );
}
