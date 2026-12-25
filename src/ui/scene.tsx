// A conversation on the screen: who it's with on the left, what's said in the middle with the
// replies under it, what it has moved on the right. The Talk page, the press room and Today use
// these pieces, so a voice always looks like a voice.

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Fact } from "../model/types";
import type { SceneLine } from "../story/types";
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
}

/** A key pressed for the page itself: not while something is being typed, nor with a dialog open. */
export const forPage = (e: KeyboardEvent): boolean =>
  !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "") && !document.querySelector(".modal-back, .jump-back, .menu-sheet.open, .gd-note");

/**
 * What's said and what can be said back. `call`: who it's with, for the reader's voice. The lines
 * come one at a time; a click on them, or Space, brings the rest at once.
 */
export function Transcript({ id, lines, live, call, replies, onReply, foot, top, short }: { id: string; lines: SceneLine[]; live: boolean; call: string; replies: Choice[]; onReply: (c: Choice, i: number) => void; foot?: ReactNode; top?: ReactNode; /** Many short answers: side by side instead of one under the other. */ short?: boolean }) {
  const { n, more, all } = useSaid(id, lines, live);
  const end = useRef<HTMLDivElement>(null);
  // The last thing said by them stands out, with everything since your last words.
  const from = lines.slice(0, n).reduce((at, l, i) => (l.by === "you" ? i : at), -1);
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
      <div className="tk-log" aria-live="polite" onClick={more ? all : undefined}>
        {lines.slice(0, n).map((l, i) => (
          <Line key={i} l={l} call={call} old={i < from} />
        ))}
        {more && <p className="tk-dots" aria-hidden="true"><i /><i /><i /></p>}
      </div>
      {open && (
        <div className={`tk-replies${short ? " short" : ""}`} role="group" aria-label="Your answer">
          {replies.map((r, i) => (
            <button key={r.key} className="tk-reply" disabled={!!r.off} title={r.off} onClick={() => onReply(r, i)}>
              <kbd>{i + 1}</kbd>
              <span>{r.text}</span>
              {(r.off ?? r.hint) && <small>{r.off ?? r.hint}</small>}
            </button>
          ))}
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
    <p className={`tk-say${old ? " old" : ""}`}>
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

/** The stage of a conversation. `who`: the left column; `far`: the right one; `plain`: a left column without a person's octagon. */
export function SceneStage({ who, far, children, corners, plain }: { who: ReactNode; far?: ReactNode; children: ReactNode; corners?: boolean; plain?: boolean }) {
  return (
    <section className={`scene${corners ? " corners" : ""}`}>
      <div className="wrap tk-in">
        <aside className={`tk-who${plain ? " plain" : ""}`}>{who}</aside>
        {children}
        <aside className="tk-far">{far}</aside>
      </div>
    </section>
  );
}

/** What a talk has moved so far: a number large, a sentence small. */
export function SoFar({ facts, title = "So far", none }: { facts: Fact[]; title?: string; none?: string }) {
  if (!facts.length && !none) return null;
  return (
    <div className="tk-facts">
      <div className="label">{title}</div>
      {!facts.length && <p className="tk-none">{none}</p>}
      {facts.map((x, i) => {
        const big = /^[+−-]?\$?[\d.,]+[kM%]?$/.test(x.v);
        return (
          <div key={`${x.k}${i}`} className={`tk-fact${big ? "" : " words"}${x.tone ? ` ${x.tone}` : ""}`}>
            {big ? <><b>{x.v}</b><span>{x.k}</span></> : <><span>{x.k}</span><b>{x.v}</b></>}
          </div>
        );
      })}
    </div>
  );
}

/** Between you and somebody: a word and a bar. */
export function MoodBar({ label, word, v, cool }: { label: string; word: string; v: number; cool?: boolean }) {
  return (
    <div className="tk-mood">
      <div className="spread"><span>{label}</span><b>{word}</b></div>
      <div className={`tk-bar${cool ? " cool" : v >= 60 ? " good" : v < 38 ? " bad" : ""}`}><i style={{ width: `${Math.max(3, Math.min(100, Math.round(v)))}%` }} /></div>
    </div>
  );
}
