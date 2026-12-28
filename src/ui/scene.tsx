// A conversation on the screen (docs/plans/version-6.md): one stage with a place and a light of its own,
// who it's with on top of it and how they stand with you, what's being said now in large letters, and
// your answers as cards: how each sounds, and what it does or risks. Beside it, what they want, what
// they remember, what it has moved. The Talk page, the press room, the table and the gym door use
// these pieces, so a voice always looks like a voice.

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Fact } from "../model/types";
import type { SceneLine, Tone } from "../story/types";
import type { Effect } from "../story/look";
import { Link } from "./router";
import { emOf } from "./screen";

/** Whether the page keeps still: the system's own setting for it. */
export const still = (): boolean => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Somebody's initials in the shape of the cage. */
export function Oct({ initials, color, size }: { initials: string; color?: string; size?: "sm" | "lg" }) {
  return <span className={`oct${size ? ` ${size}` : ""}`} style={color ? ({ "--oct": color } as CSSProperties) : undefined} aria-hidden="true">{initials}</span>;
}

// ---------- the words, one after the other ----------

const PACE_KEY = "mma4.talkPace";
export type Pace = "said" | "atonce";
export function talkPace(): Pace {
  try {
    return localStorage.getItem(PACE_KEY) === "atonce" ? "atonce" : "said";
  } catch {
    return "said";
  }
}
export function setTalkPace(p: Pace): void {
  try {
    localStorage.setItem(PACE_KEY, p);
  } catch {
    /* storage unavailable: line by line, as it was */
  }
}

const FX_KEY = "mmam:talkFx";
/** Whether an answer says what it does before it's given (Settings): yes, unless it's switched off. */
export function talkFx(): boolean {
  try {
    return localStorage.getItem(FX_KEY) !== "0";
  } catch {
    return true;
  }
}
export function setTalkFx(on: boolean): void {
  try {
    if (on) localStorage.removeItem(FX_KEY);
    else localStorage.setItem(FX_KEY, "0");
  } catch {
    /* storage unavailable */
  }
}

/** How many lines of each conversation have been said on this screen: going back to one doesn't say them again. */
const heard = new Map<string, number>();

/** The time a line takes before the next one: longer after a longer one, never long enough to wait for. */
const pause = (was: SceneLine | undefined): number => (!was ? 0 : was.by === "you" ? 460 : Math.min(1500, 420 + was.text.length * 8));

/**
 * Lines said one after the other: how many are out, whether more are coming, and a way to hear them all now.
 * Your own words are there the moment you say them.
 */
function useSaid(id: string, lines: SceneLine[], live: boolean): { n: number; more: boolean; all: () => void } {
  const total = lines.length;
  const atonce = !live || still() || talkPace() === "atonce";
  const mine = lines.reduce((at, l, i) => (l.by === "you" ? i + 1 : at), 0);
  const [, redraw] = useState(0);
  const n = atonce ? total : Math.min(total, Math.max(heard.get(id) ?? 1, mine, 1));
  useEffect(() => {
    heard.set(id, n);
    if (n >= total) return;
    const t = setTimeout(() => {
      heard.set(id, n + 1);
      redraw((x) => x + 1);
    }, pause(lines[n - 1]));
    return () => clearTimeout(t);
  }, [id, n, total, lines]);
  const all = useCallback(() => {
    heard.set(id, total);
    redraw((x) => x + 1);
  }, [id, total]);
  return { n, more: n < total, all };
}

export interface Choice {
  key: string | number;
  text: string;
  hint?: ReactNode;
  /** Why it can't be said now. */
  off?: string;
  /** How it sounds: its name and its colour. */
  tone?: Tone;
  /** The tone in other words, for a room that has its own ("Respect"). */
  sound?: string;
  /** What it does, worked out ahead (story/look.ts). */
  fx?: Effect[];
  /** It can go two ways. */
  risk?: { p: number; good: string; bad: string };
}

export const TONE_NAMES: Record<Tone, string> = { warm: "Warm", honest: "Honest", firm: "Firm", joke: "Joke", cold: "Cold", ask: "Ask", quiet: "Quiet" };

/** What an answer does, in its own few words: arrows for a mood, a number for a sum. */
function Effects({ list }: { list: Effect[] }) {
  return (
    <span className="tk-fx">
      {list.map((x, i) => (
        <i key={i} className={x.tone}>
          {x.k}
          {x.arrows ? <b aria-label={x.arrows > 0 ? "up" : "down"}>{(x.arrows > 0 ? "▲" : "▼").repeat(Math.abs(x.arrows))}</b> : <b>{x.v}</b>}
        </i>
      ))}
    </span>
  );
}

function Reply({ r, i, onPick }: { r: Choice; i: number; onPick: () => void }) {
  const pc = r.risk ? Math.round(r.risk.p * 100) : 0;
  return (
    <button className={`tk-reply${r.tone ? ` tn-${r.tone}` : ""}`} disabled={!!r.off} title={r.off} onClick={onPick}>
      <kbd>{i + 1}</kbd>
      <span className="tk-r">
        {(r.sound || r.tone) && <em>{r.sound ?? TONE_NAMES[r.tone!]}</em>}
        <span>{r.text}</span>
        {/* (A hint that only counts what's counted under it is said once.) */}
        {(r.off ?? r.hint) && !(r.fx?.length && !r.off && typeof r.hint === "string" && /[+−-]\d/.test(r.hint)) && <small>{r.off ?? r.hint}</small>}
        {r.risk && <span className="tk-risk"><i className="good"><b>{pc}%</b> {r.risk.good}</i><i className="bad"><b>{100 - pc}%</b> {r.risk.bad}</i></span>}
        {!!r.fx?.length && <Effects list={r.fx} />}
      </span>
    </button>
  );
}

/** A key pressed for the page itself: not while something is being typed, nor with a dialog open. */
export const forPage = (e: KeyboardEvent): boolean =>
  !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "") && !document.querySelector(".modal-back, .jump-back, .menu-sheet.open, .gd-note");

/**
 * What's said and what can be said back. `call`: who it's with, for the reader's voice. The lines
 * come one at a time; a click on them, or Space, brings the rest at once.
 */
export function Transcript({ id, lines, live, call, replies, onReply, foot, top, lead, ask, short }: { id: string; lines: SceneLine[]; live: boolean; call: string; replies: Choice[]; onReply: (c: Choice, i: number) => void; foot?: ReactNode; /** The line over the stage: where this is, and when. */ top?: ReactNode; /** What stands where the words would, before there are any. */ lead?: ReactNode; /** A line over the answers. */ ask?: ReactNode; /** Many short answers: three abreast. */ short?: boolean }) {
  const { n, more, all } = useSaid(id, lines, live);
  const end = useRef<HTMLDivElement>(null);
  // What's being said now stands out: everything since your last words. What went before is dimmed, and
  // what's older than your last answer waits behind a link.
  const from = lines.slice(0, n).reduce((at, l, i) => (l.by === "you" ? i : at), -1);
  const [whole, setWhole] = useState(!live);
  const start = whole || lines.length < 5 ? 0 : Math.max(0, lines.slice(0, Math.max(0, from)).reduce((at, l, i) => (l.by === "you" ? i : at), -1));
  const open = !more && replies.length > 0;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!forPage(e)) return;
      if (more && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        all();
        return;
      }
      const i = Number(e.key) - 1;
      if (open && Number.isInteger(i) && i >= 0 && i < replies.length && !replies[i].off) onReply(replies[i], i);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [more, all, open, replies, onReply]);
  // The newest words, and the replies, stay in view: down, never up.
  useEffect(() => {
    const el = end.current;
    if (!el) return;
    const low = window.innerHeight - (window.innerWidth <= 900 ? 76 : 14);
    const over = el.getBoundingClientRect().bottom - low;
    if (over > 0) window.scrollBy({ top: over, behavior: still() ? ("instant" as ScrollBehavior) : "smooth" });
  }, [n, open, lines.length]);
  return (
    <div className="tk-mid">
      {top}
      <div className={`tk-log${live ? "" : " read"}`} aria-live="polite" onClick={more ? all : undefined}>
        {start > 0 && <button type="button" className="textlink tk-early" onClick={(e) => { e.stopPropagation(); setWhole(true); }}>From the start</button>}
        {lines.slice(start, n).map((l, i) => (
          <Line key={start + i} l={l} call={call} old={live && start + i < from} />
        ))}
        {more && <p className="tk-dots" aria-hidden="true"><i /><i /><i /></p>}
        {!more && lead}
        {open && ask && <p className="tk-else">{ask}</p>}
      </div>
      {open && (
        <div className={`tk-replies${short ? " short" : ""}${replies.length === 1 ? " one" : ""}`} role="group" aria-label="Your answer">
          {replies.map((r, i) => <Reply key={r.key} r={r} i={i} onPick={() => onReply(r, i)} />)}
        </div>
      )}
      {!more && foot}
      <div ref={end} />
    </div>
  );
}

function Line({ l, call, old }: { l: SceneLine; call: string; old: boolean }) {
  if (l.by === "scene") return <p className="tk-set">{l.text}</p>;
  if (l.by === "you")
    return (
      <p className={`tk-you${old ? " old" : ""}`}>
        <span className="sr-only">You: </span>
        {l.text}
      </p>
    );
  return (
    <p className={`tk-say${old ? " old" : l.text.length > 170 ? " long" : ""}`}>
      {l.by === "other" ? <b>{l.who}</b> : <span className="sr-only">{call}: </span>}
      {l.text}
    </p>
  );
}

/** Whose evening it is, in letters as large as the longest word of the name lets them be. */
export function SceneName({ name, to }: { name: string; to?: string }) {
  const em = Math.max(1, ...name.split(/\s+/).map(emOf));
  return <h1 className={name.length > 15 ? "long" : ""} style={{ "--em": em.toFixed(2) } as CSSProperties}>{to ? <Link to={to}>{name}</Link> : name}</h1>;
}

/** The light a place has: a gym's lamps, a kitchen's, a phone in the dark, the flashes of a press room. */
export type Light = "gym" | "home" | "phone" | "office" | "press" | "night";
export function lightOf(place: string | undefined): Light {
  const t = (place ?? "").toLowerCase();
  if (/\b(phone|message|messages|call|voicemail|text|screen|video)\b/.test(t)) return "phone";
  if (/\b(gym|mat|mats|cage|ring|bag|bags|pads|bench|whistle|sauna|locker)\b/.test(t)) return /\b(night|dark|late|closing|empty)\b/.test(t) ? "night" : "gym";
  if (/\b(kitchen|home|sofa|house|dinner|garden|flat|stove|shop|doorstep|family)\b/.test(t)) return "home";
  if (/\b(office|desk|lawyer|hotel|lobby|lunch|restaurant|café|cafe|coffee|coffees|room)\b/.test(t)) return "office";
  if (/\b(press|camera|cameras|microphone|microphones|stage)\b/.test(t)) return "press";
  if (/\b(night|late|dark|corridor|car park|bus|train|street|evening)\b/.test(t)) return "night";
  return "gym";
}

/**
 * The stage of a conversation. `who`: whom it's with, and how it stands (their octagon, name and meters);
 * `side`: what's worth knowing beside it, in boxes; `far`: what it has moved; `plain`: a head without an octagon.
 */
export function SceneStage({ who, side, far, children, corners, plain, light = "gym" }: { who: ReactNode; side?: ReactNode; far?: ReactNode; children: ReactNode; corners?: boolean; plain?: boolean; light?: Light }) {
  return (
    <section className={`scene lt-${light}${corners ? " corners" : ""}`}>
      <div className="wrap tk-in">
        <div className="tk-main">
          <header className={`tk-who${plain ? " plain" : ""}`}>{who}</header>
          {children}
        </div>
        <aside className="tk-far">{far}{side}</aside>
      </div>
    </section>
  );
}

/** A box beside the stage. */
export function SideBox({ title, hint, children, className }: { title: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`tk-box${className ? ` ${className}` : ""}`}>
      <h2>{title}{hint && <span>{hint}</span>}</h2>
      {children}
    </section>
  );
}

/** What a talk has moved so far: a number large, a sentence small. */
export function SoFar({ facts, title = "So far", none }: { facts: Fact[]; title?: string; none?: string }) {
  if (!facts.length && !none) return null;
  return (
    <SideBox title={title} className="tk-facts">
      {!facts.length && <p className="tk-none">{none}</p>}
      {facts.map((x, i) => {
        const big = /^[+−-]?\$?[\d.,]+[kM%]?$/.test(x.v);
        return (
          <div key={`${x.k}${i}`} className={`tk-fact${big ? "" : " words"}${x.tone ? ` ${x.tone}` : ""}`}>
            <span>{x.k}</span><b>{x.v}</b>
          </div>
        );
      })}
    </SideBox>
  );
}

/** Between you and somebody: a word, five marks, and what the last answer did to it. */
export function MoodBar({ label, word, v, cool, react }: { label: string; word: string; v: number; cool?: boolean; react?: { up: boolean; text: string } }) {
  const x = Math.max(3, Math.min(100, Math.round(v)));
  return (
    <div className={`tk-mood${cool ? " cool" : v >= 60 ? " good" : v < 38 ? " bad" : ""}`}>
      <p><span>{label}</span>{react && <em className={react.up ? "good" : "bad"}>{react.up ? "▲" : "▼"} {react.text}</em>}</p>
      <div className="tk-pips" role="img" aria-label={`${label}: ${word}`}>{[0, 1, 2, 3, 4].map((i) => <i key={i}><u style={{ width: `${Math.max(0, Math.min(100, (x - i * 20) * 5))}%` }} /></i>)}</div>
      <b>{word}</b>
    </div>
  );
}
