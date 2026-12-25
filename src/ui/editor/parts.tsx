// The Editor's controls. Each change is kept as it's made (typed words when you leave the box or press
// Enter), and what stood there before waits beside it, to be put back.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { COUNTRY_LIST, countryOf } from "../../data/countries";
import { Range } from "../components";

export interface Was {
  text: string;
  back: () => void;
}

export function WasNow({ was }: { was: Was | null }) {
  return was && <button type="button" className="ed-was" onClick={(e) => { e.preventDefault(); was.back(); }} title={`Put it back: ${was.text}`}>was {was.text}</button>;
}

export function Field({ label, was, children, hint }: { label: string; was: Was | null; children: ReactNode; hint?: string }) {
  return (
    <div className={`ed-f${was ? " changed" : ""}`}>
      <div className="ed-l"><span>{label}</span><WasNow was={was} /></div>
      {children}
      {hint && <small>{hint}</small>}
    </div>
  );
}

/** Words: kept when you leave the box or press Enter; Escape leaves them as they were. */
export function Words({ label, value, onSet, placeholder, max }: { label: string; value: string; onSet: (v: string) => void; placeholder?: string; max: number }) {
  const [x, setX] = useState(value);
  useEffect(() => { setX(value); }, [value]);
  const keep = () => {
    if (x.trim() !== value) onSet(x);
    else setX(value);
  };
  return <input className="input" aria-label={label} value={x} maxLength={max} placeholder={placeholder} onChange={(e) => setX(e.target.value)} onBlur={keep} onKeyDown={(e) => { if (e.key === "Enter") keep(); else if (e.key === "Escape") setX(value); }} />;
}

/** A slider with its figure: the world hears of it once the thumb rests. */
export function Slide({ label, value, min, max, step, say, onSet, was, hint }: { label: string; value: number; min: number; max: number; step?: number; say: (v: number) => string; onSet: (v: number) => void; was: Was | null; hint?: string }) {
  const [x, setX] = useState(value);
  const last = useRef({ x, value, onSet });
  last.current = { x, value, onSet };
  useEffect(() => { setX(value); }, [value]);
  useEffect(() => {
    if (x === value) return;
    const t = setTimeout(() => { onSet(x); }, 200);
    return () => clearTimeout(t);
  }, [x]);
  // Gone before the thumb had rested: the change is kept all the same.
  useEffect(() => () => { const l = last.current; if (l.x !== l.value) l.onSet(l.x); }, []);
  return (
    <div className={`ed-f${was ? " changed" : ""}`}>
      <div className="ed-l"><span>{label}</span><WasNow was={was} /><b>{say(x)}</b></div>
      <Range value={x} min={min} max={max} step={step} onChange={setX} label={label} text={say(x)} />
      {hint && <small>{hint}</small>}
    </div>
  );
}

/** A small number with a step either side; it can be typed too. */
export function Steps({ label, value, min, max, onSet, tone }: { label: string; value: number; min: number; max: number; onSet: (v: number) => void; tone?: string }) {
  const [x, setX] = useState(String(value));
  useEffect(() => { setX(String(value)); }, [value]);
  const keep = () => {
    const n = Math.round(Number(x));
    if (x.trim() === "" || !Number.isFinite(n)) setX(String(value));
    else if (n !== value) {
      const v = Math.min(max, Math.max(min, n));
      setX(String(v));
      if (v !== value) onSet(v);
    }
  };
  return (
    <span className="ed-st">
      <button type="button" aria-label={`${label} down`} disabled={value <= min} onClick={() => onSet(value - 1)}>−</button>
      <input className={tone} inputMode="numeric" aria-label={label} value={x} onChange={(e) => setX(e.target.value)} onFocus={(e) => e.target.select()} onBlur={keep} onKeyDown={(e) => {
        if (e.key === "Enter") keep();
        else if (e.key === "Escape") setX(String(value));
        else if (e.key === "ArrowUp" && value < max) { e.preventDefault(); onSet(value + 1); }
        else if (e.key === "ArrowDown" && value > min) { e.preventDefault(); onSet(value - 1); }
      }} />
      <button type="button" aria-label={`${label} up`} disabled={value >= max} onClick={() => onSet(value + 1)}>+</button>
    </span>
  );
}

const BY_NAME = [...COUNTRY_LIST].sort((a, b) => a.name.localeCompare(b.name));

/** A country picker that keeps a code the list doesn't have (a host country, an old save's). */
export function CountrySelect({ label, value, onSet, any }: { label: string; value: string; onSet: (v: string) => void; any?: string }) {
  const known = BY_NAME.some((c) => c.code === value);
  return (
    <select className="input" aria-label={label} value={value} onChange={(e) => onSet(e.target.value)}>
      {any && <option value="">{any}</option>}
      {!known && value && <option value={value}>{countryOf(value).name}</option>}
      {BY_NAME.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
    </select>
  );
}
