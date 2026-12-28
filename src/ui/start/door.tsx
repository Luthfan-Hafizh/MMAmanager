// The talk at the gym door (career/door.ts): a coach asks, you answer, and the card on the right fills
// in with the fighter that makes. The last answer can be taken back; everything can be changed after.

import { useEffect, useRef, useState } from "react";
import { answerDoor, doorCard, doorLeft, doorMoves, openDoor, tellHome, tellName, TYPED, type Door as Talk } from "../../career/door";
import { COUNTRY_LIST, REGIONS, countryOf } from "../../data/countries";
import type { Sex } from "../../data/divisions";
import type { CreatedFighter } from "../../world/create";
import { Seg } from "../components";
import { Oct, SceneName, SceneStage, SideBox, SoFar, Transcript } from "../scene";
import { MakeBar, type Crumb } from "./frame";

const SHORT = ["age", "scale", "before", "hit", "nick"];

export function Door({ seed, crumbs, out, onDone, onHand }: { seed: number; crumbs: Crumb[]; out: { label: string; go: () => void }; onDone: (cf: CreatedFighter) => void; onHand: (cf: CreatedFighter) => void }) {
  // Every answer is kept, so the last one can be taken back.
  const [past, setPast] = useState<Talk[]>(() => [openDoor(seed)]);
  const d = past[past.length - 1];
  const say = (next: Talk) => next !== d && setPast([...past, next]);
  const typed = TYPED.includes(d.step);
  const left = doorLeft(d);
  return (
    <div className="mk mk-door">
      <div className="band mk-top"><div className="wrap"><MakeBar crumbs={crumbs} out={out} logo /></div></div>
      <SceneStage
        who={
          <>
            <Oct initials="HC" color="var(--p-coach)" size="lg" />
            <p className="tk-role">At the gym door</p>
            <SceneName name="The head coach" />
          </>
        }
        side={<SideBox title="How this works"><p className="tk-stand">Every answer fills in your card. All of it can be changed before the first day.</p></SideBox>}
        far={<SoFar title="Your card" facts={doorCard(d)} none="Nothing on it yet." />}
      >
        <Transcript
          id={`door:${seed}:${past.length}`}
          lines={d.log}
          live
          call="The head coach"
          replies={doorMoves(d)}
          short={SHORT.includes(d.step)}
          onReply={(c) => say(answerDoor(d, String(c.key)))}
          top={<p className="tk-top"><b>The first evening</b> {left}{past.length > 1 && <span><button type="button" className="textlink" onClick={() => setPast(past.slice(0, -1))}>Take the last answer back</button></span>}</p>}
          foot={
            typed ? (
              d.step === "name" ? <NameForm key="name" onSay={(f, s, x) => say(tellName(d, f, s, x))} /> : <HomeForm key="home" onSay={(c, t) => say(tellHome(d, c, t))} />
            ) : d.step === "end" ? (
              <div className="tk-end">
                <button type="button" className="btn primary lg" autoFocus onClick={() => onDone(d.cf)}>See who walked in</button>
                <span className="small">Look it over, change what you like, then start.</span>
              </div>
            ) : (
              <div className="tk-links"><button type="button" className="textlink" onClick={() => onHand(d.cf)}>Fill in the rest by hand</button></div>
            )
          }
        />
      </SceneStage>
    </div>
  );
}

function NameForm({ onSay }: { onSay: (first: string, surname: string, sex: Sex) => void }) {
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [sex, setSex] = useState<Sex>("M");
  const ok = first.trim() && last.trim();
  return (
    <form className="mk-say" onSubmit={(e) => { e.preventDefault(); if (ok) onSay(first, last, sex); }}>
      <label className="field">First name<input className="input" value={first} autoFocus onChange={(e) => setFirst(e.target.value)} /></label>
      <label className="field">Surname<input className="input" value={last} onChange={(e) => setLast(e.target.value)} /></label>
      <div className="field"><span>You'd fight in the</span><Seg value={sex} onChange={setSex} options={[{ v: "M", label: "Men's classes" }, { v: "F", label: "Women's classes" }]} /></div>
      <button type="submit" className="btn primary lg" disabled={!ok}>Say it</button>
    </form>
  );
}

function HomeForm({ onSay }: { onSay: (country: string, town: string) => void }) {
  const [country, setCountry] = useState("US");
  const [town, setTown] = useState(() => countryOf("US").cities[0]);
  const [other, setOther] = useState(false);
  const box = useRef<HTMLSelectElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  const cities = countryOf(country).cities;
  return (
    <form className="mk-say" onSubmit={(e) => { e.preventDefault(); if (town.trim()) onSay(country, town); }}>
      <label className="field">
        Country
        <select ref={box} className="input" value={country} onChange={(e) => { setCountry(e.target.value); setOther(false); setTown(countryOf(e.target.value).cities[0]); }}>
          {Object.values(REGIONS).map((r) => (
            <optgroup key={r.id} label={r.name}>{COUNTRY_LIST.filter((c) => c.region === r.id).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</optgroup>
          ))}
        </select>
      </label>
      <label className="field">
        Home town
        {other ? (
          <input className="input" value={town} maxLength={40} autoFocus placeholder={`A town in ${countryOf(country).name}`} onChange={(e) => setTown(e.target.value)} />
        ) : (
          <select className="input" value={town} onChange={(e) => { if (e.target.value) setTown(e.target.value); else { setOther(true); setTown(""); } }}>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="">Somewhere else…</option>
          </select>
        )}
      </label>
      <button type="submit" className="btn primary lg" disabled={!town.trim()}>Say it</button>
    </form>
  );
}
