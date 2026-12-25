// The Editor's gyms: the list, and the name, the place, the head coach and the levels of the one picked.

import { useMemo, useState } from "react";
import { countWord, plainName, plural } from "../../core/util";
import { countryOf } from "../../data/countries";
import { gymQuality } from "../../career/moves";
import type { Gym, World } from "../../model/types";
import { changed, toast, useWorld } from "../../state/store";
import { fullName, gymMembers } from "../../world/core";
import { applyEdit, editOf, gymValue, undoEdit, type EditValue } from "../../world/editor";
import { ovr } from "../../model/attributes";
import { Fig } from "../art";
import { Empty, Flag, Panel } from "../components";
import { go } from "../router";
import { EditFrame, type Scope } from "./frame";
import { CountrySelect, Field, Slide, Words, type Was } from "./parts";
import { changeLine, changesIn, sayValue } from "./words";

const MOST = 60;

export function GymEditor({ id, scope }: { id?: string; scope: Scope }) {
  const w = useWorld();
  const db = scope === "database";
  const [q, setQ] = useState("");
  const [land, setLand] = useState("");
  const hits = useMemo(() => {
    const s = plainName(q);
    return Object.values(w.gyms)
      .filter((g) => (!db || g.real) && (!land || g.country === land) && (s.length < 2 || plainName(`${g.name} ${g.city} ${g.headCoach}`).includes(s)))
      .map((g) => ({ g, m: gymQuality(g) }))
      .sort((a, b) => Number(!!b.g.real) - Number(!!a.g.real) || b.m - a.m || a.g.name.localeCompare(b.g.name));
  }, [q, land, w, w.stamp, db]);
  const g = id ? w.gyms[id] : undefined;
  const e = g && editOf(w, "gym", g.id);
  const list = changesIn(w, e);
  const members = g ? gymMembers(w, g.id).filter((f) => f.status === "active").sort((a, b) => ovr(b.attrs) - ovr(a.attrs)) : [];
  return (
    <EditFrame
      w={w}
      tab="gyms"
      scope={scope}
      title={g?.name ?? "Which gym?"}
      blank={!g}
      eyebrow={g && <><span><Flag code={g.country} /> {g.city ? `${g.city}, ` : ""}{countryOf(g.country).name}</span><span>{g.owner ? "Your own gym" : g.real ? "A real gym" : "One of the world's own gyms"}</span></>}
      say={g ? (list.length ? <><em>Changed: </em>{changeLine(list)}.</> : members.length ? `${members.slice(0, 3).map(fullName).join(", ")}${members.length > 3 ? ` and ${countWord(members.length - 3).toLowerCase()} more train` : " train"} here.` : "Nobody trains here now.") : "What a room is worth is how fast its fighters grow. A real gym's head coach is named in the game only where one is on record: here you can name one yourself."}
      figs={g && <><Fig n={gymQuality(g)} k="The room" /><Fig n={Math.round(g.rep)} k="Reputation" /><Fig n={members.length} k={members.length === 1 ? "Fighter" : "Fighters"} /></>}
      foot={g && { who: g.name, n: list.length, back: e?.was ? () => { if (undoEdit(w, "gym", g.id)) changed(); } : undefined }}
    >
      {id && !g && <Empty title="That gym isn't in this world any more">Pick one from the list.</Empty>}
      <div className={g ? "ed-two" : undefined}>
        <section className={`ed-find${g ? "" : " whole"}`} aria-label="Gyms">
          <div className="ed-by">
            <input className="input" type="search" placeholder="A gym, a city or a coach" aria-label="Search a gym" value={q} onChange={(x) => setQ(x.target.value)} />
            <CountrySelect label="Country" value={land} onSet={setLand} any="Every country" />
          </div>
          <div className="ed-hits" data-keep="ed-gyms">
            {hits.slice(0, MOST).map(({ g: x, m }) => (
              <button key={x.id} type="button" className={x.id === id ? "on" : ""} aria-current={x.id === id ? "true" : undefined} onClick={() => go(`/editor/gyms/${x.id}`)}>
                <Flag code={x.country} />
                <span><b>{x.name}</b><small>{x.city || countryOf(x.country).name}{x.real ? "" : ", the world's own"}</small></span>
                {editOf(w, "gym", x.id) && <em title="Changed">Changed</em>}
                <strong title="What the room is worth">{m}</strong>
              </button>
            ))}
            {!hits.length && <p className="dim">No gym like that.</p>}
          </div>
          {hits.length > MOST && <p className="ed-more">The first {MOST} of {hits.length.toLocaleString("en-US")}. A country or a name finds the rest.</p>}
        </section>
        {g && <GymForm key={g.id} w={w} g={g} n={members.length} />}
      </div>
    </EditFrame>
  );
}

const COACHES: [string, string, string][] = [
  ["coaches.head", "Head coach's level", "Counts for everything taught here, and most of all."],
  ["coaches.striking", "Striking", ""],
  ["coaches.wrestling", "Wrestling", ""],
  ["coaches.grappling", "Grappling", ""],
  ["coaches.sc", "Strength and conditioning", ""],
];

function GymForm({ w, g, n }: { w: World; g: Gym; n: number }) {
  const e = editOf(w, "gym", g.id);
  const v = (k: string) => gymValue(g, k);
  const set = (k: string, x: EditValue) => {
    if (Object.keys(applyEdit(w, { k: "gym", id: g.id, set: { [k]: x } })).length) changed();
    else if (k === "name" || k === "city") toast(`A gym needs a ${k}.`, "bad");
  };
  const was = (k: string): Was | null => (e?.was && k in e.was ? { text: sayValue(w, k, e.was[k]), back: () => { if (undoEdit(w, "gym", g.id, k)) changed(); } } : null);
  const text = (k: string, label: string, max: number, placeholder?: string) => <Field label={label} was={was(k)}><Words label={label} value={String(v(k))} max={max} placeholder={placeholder} onSet={(x) => set(k, x)} /></Field>;
  const slide = (k: string, label: string, hint?: string) => <Slide key={k} label={label} value={Number(v(k))} min={1} max={100} say={(x) => String(x)} onSet={(x) => set(k, x)} was={was(k)} hint={hint || undefined} />;
  return (
    <div className="ed-form">
      <button type="button" className="textlink ed-all" onClick={() => go("/editor/gyms")}>← All gyms</button>
      <div className="ed-cols">
        <div className="stack">
          <Panel title="Name and place">
            {text("name", "Name", 40)}
            {text("headCoach", "Head coach", 40, "Not named")}
            <div className="ed-g2">
              {text("city", "City", 40)}
              <Field label="Country" was={was("country")}><CountrySelect label="Country" value={g.country} onSet={(x) => set("country", x)} /></Field>
            </div>
          </Panel>
          <Panel title="The room">
            {slide("rep", "Reputation", "What it asks for a place, and who it takes.")}
            {slide("facilities", "Facilities", n ? `${plural(n, "fighter")} share them.` : undefined)}
          </Panel>
        </div>
        <Panel title="Coaching" hint="1 to 100">
          {COACHES.map(([k, label, hint]) => slide(k, label, hint))}
        </Panel>
      </div>
    </div>
  );
}
