// The menu down the side: who you are on top, the three pages of every day, then the five places with
// a word on how each stands. The place you're in stands open with its pages under it; the pointer on
// another shows its pages beside it, so every page of the game is one press away. What the player
// pinned comes last, and the game's own pages stand at the foot.

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { World } from "../../model/types";
import { guard } from "../../core/faults";
import { DIVISIONS } from "../../data/divisions";
import { togglePin, usePins } from "../../state/pins";
import { nameLines, rankLabel, recordText, amRecordText } from "../../world/core";
import { canFull, toggleFull, useFull } from "../../state/screen";
import { plural } from "../../core/util";
import { Icons } from "../icons";
import { Link } from "../router";
import { OWN_PAGES, pageOn, type Place, type PlacePage } from "../places";
import { SoundToggle } from "../Sound";
import { initialsOf } from "../../story/people";

/** Whose career this is: the fighter, or the agency. */
function Me({ w }: { w: World }) {
  const id = w.career.fighters[0] ?? w.career.retiredFighter;
  const f = w.career.mode === "fighter" && id ? w.fighters[id] : undefined;
  if (!f) {
    const name = w.career.agency?.name ?? w.career.name;
    return (
      <Link to="/agency" className="side-me">
        <span className="oct">{initialsOf(name)}</span>
        <span><b className={name.length > 12 ? "long" : undefined} title={name}>{name}</b><small>{w.career.fighters.length ? plural(w.career.fighters.length, "client") : "No clients yet"}</small></span>
      </Link>
    );
  }
  const n = nameLines(f);
  // (Rankings that can't be read take your place off the menu, not the menu off the screen.)
  const rl = f.status === "active" ? guard(w, "the menu, your place", () => rankLabel(w, f)) ?? "" : "";
  return (
    <Link to="/fighter" className={`side-me${rl === "C" ? " champ" : ""}`}>
      <span className="oct">{`${(n.first || n.last)[0] ?? ""}${n.first ? n.last[0] ?? "" : ""}`.toUpperCase()}</span>
      <span><b className={n.last.length > 12 ? "long" : undefined} title={`${n.first} ${n.last}`}>{n.last}</b><small>{[rl === "C" ? "Champion" : rl || DIVISIONS[f.div].name, f.amateur ? amRecordText(f) : recordText(f)].join(" · ")}</small></span>
    </Link>
  );
}

const Count = ({ n, quiet }: { n?: number; quiet?: boolean }) => (n ? <i className={quiet ? "quiet" : undefined} aria-label={`${n} waiting`}>{n}</i> : null);

function Pages({ p, at, tab }: { p: Place; at: string; tab: string }) {
  return (
    <ul className="side-sub">
      {p.pages.map((x) => {
        const on = pageOn(x, at, tab);
        return (
          <li key={x.to}>
            <Link to={x.to} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}><span>{x.label}</span>{x.count ? <Count n={x.count} quiet={x.quiet} /> : x.note && <em>{x.note}</em>}</Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Full screen (Alt+Enter does the same). */
export function FullButton({ words }: { words?: boolean }) {
  const full = useFull();
  if (!canFull()) return null;
  const label = full ? "Leave full screen" : "Full screen";
  return (
    <button className={words ? "btn sm" : undefined} onClick={() => void toggleFull()} aria-label={label} title={`${label} (Alt+Enter)`}>
      {full ? <Icons.unfull /> : <Icons.full />}
      {words && label}
    </button>
  );
}

export function SideMenu({ w, list, at, tab, onJump }: { w: World; list: Place[]; at: string; tab: string; onJump: () => void }) {
  const [day, ...places] = list;
  const pins = usePins();
  const here = places.find((p) => p.pages.some((x) => pageOn(x, at, tab) || pageOn({ ...x, tab: undefined }, at)));
  // On a page of the day the fight's place stands open (or the first there is): it's the one gone to next.
  const open = here ?? places[0];
  const [fly, setFly] = useState<{ id: string; top: number } | null>(null);
  const timer = useRef(0);
  const later = (go: () => void, ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(go, ms);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => setFly(null), [at, tab]);
  const out = places.find((p) => p.id === fly?.id);
  const row = (x: PlacePage, extra?: ReactNode) => {
    const on = pageOn(x, at, tab);
    return <Link key={x.to} to={x.to} className={`sr${on ? " on" : ""}`} aria-current={on ? "page" : undefined} title={x.label}>{x.icon()}<span>{x.label}</span>{extra}</Link>;
  };
  return (
    <aside className="side" onMouseLeave={() => later(() => setFly(null), 160)}>
      <Me w={w} />
      <nav className="side-nav" aria-label="Main">
        <div className="side-day">
          {day.pages.map((x) => row(x, <Count n={x.count ?? (x === day.pages[0] ? day.count : undefined)} quiet={x.quiet} />))}
          <button className="sr" onClick={onJump} title="Search for a page, an option or a fighter (Ctrl+K)"><Icons.search /><span>Search</span><kbd>Ctrl K</kbd></button>
        </div>
        {places.map((p) => {
          const is = p === open;
          return (
            <div key={p.id} className={`side-g${is ? " open" : ""}`} onMouseEnter={(e) => { const top = e.currentTarget.getBoundingClientRect().top; later(() => setFly({ id: p.id, top }), fly ? 60 : 180); }}>
              <Link to={p.to} className={`sr${p === here ? " in" : ""}`} aria-expanded={is} title={p.label}>
                {p.icon()}<span>{p.label}</span>
                {p.count ? <Count n={p.count} /> : p.line && <em className={p.hot ? "hot" : undefined}>{p.line}</em>}
              </Link>
              {is && <Pages p={p} at={at} tab={tab} />}
            </div>
          );
        })}
        {pins.length > 0 && (
          <div className="side-pins">
            <p>Pinned</p>
            <ul className="side-sub">
              {pins.map((x) => (
                <li key={x.to}><Link to={x.to}><span>{x.label}</span></Link><button onClick={() => togglePin(x)} aria-label={`Unpin ${x.label}`} title="Unpin"><Icons.x /></button></li>
              ))}
            </ul>
          </div>
        )}
      </nav>
      <div className="side-own">
        {OWN_PAGES.map((p) => <Link key={p.to} to={p.to} className={at === p.to.slice(1) ? "on" : ""} title={p.label}>{p.icon()}<span>{p.label}</span></Link>)}
        <SoundToggle settingsHref="#/settings" />
        <FullButton />
      </div>
      {out && fly && (
        <div className={`side-fly${out === open ? " same" : ""}`} style={{ top: Math.min(fly.top, window.innerHeight - 62 - out.pages.length * 34) }} onMouseEnter={() => window.clearTimeout(timer.current)}>
          <b>{out.label}</b>
          <Pages p={out} at={at} tab={tab} />
        </div>
      )}
    </aside>
  );
}
