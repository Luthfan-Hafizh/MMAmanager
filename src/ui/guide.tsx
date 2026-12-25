// The guided first camp on the pages (career/guide.ts): a ring round the one control the step is
// about and the coach's line beside it. Everything else on the page is as it always is.

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { World } from "../model/types";
import { endGuide, guideCoach, guideDone, guideEndText, guideNow, guideOk, guideSays, markOn, type GuideMark as Mark, type GuideNow } from "../career/guide";
import { changed, toast, useWorld } from "../state/store";
import { continueOn } from "./continue";
import { go } from "./router";

/** The control a "Show me" leads to: its page scrolls to it, once. A message opens at its own top. */
let heading: Mark | null = null;
const IN_MAIL = new Set<Mark>(["offer", "media", "scale", "purse"]);

/** The next page opened is the step's: it scrolls to the control. */
export function headGuide(now: GuideNow): void {
  heading = now.mark && !IN_MAIL.has(now.mark) ? now.mark : null;
}

/** To the page the step is done on, at its control. */
export function showGuide(now: GuideNow | null): void {
  if (!now?.to) return;
  headGuide(now);
  go(now.to);
}

export function skipGuide(w: World): void {
  endGuide(w, "skipped");
  toast("The guided start is off. Guide, in the bar, answers everything it would have said.", "info");
  changed();
}

const ofAll = (now: GuideNow) => (
  <span className="gd-n" aria-label={`Step ${now.n} of ${now.of}`}><b>{now.n}</b>/{now.of}</span>
);

/**
 * A control the guide can point at. While its step is the one under way it wears the ring, with the
 * coach's line over it; once that's done the line leads on to the next step, until the page is left.
 * `value` is what the control sets: changing it is doing the step.
 */
export function GuideMark({ at, value, children, className }: { at: Mark; value?: unknown; children: ReactNode; className?: string }) {
  const w = useWorld();
  const now = guideNow(w);
  const on = markOn(w, at);
  const box = useRef<HTMLDivElement>(null);
  const [had, setHad] = useState(on);
  const key = value === undefined ? "" : JSON.stringify(value);
  const first = useRef(key);
  useEffect(() => {
    if (on) setHad(true);
    if (!on || heading !== at) return;
    heading = null;
    // After the page's own jump to the top.
    const t = window.setTimeout(() => box.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 60);
    return () => window.clearTimeout(t);
  }, [on, at]);
  useEffect(() => {
    if (on && first.current !== key) {
      guideDone(w, at);
      changed();
    }
    first.current = key;
  }, [key, on]);
  if (!on && !(had && now)) return <>{children}</>;
  return (
    <div className={`gd${on ? " on" : ""}${className ? ` ${className}` : ""}`} data-guide={at} ref={box}>
      {on ? <GuideNote w={w} at={at} now={now!} /> : at !== "corner" && <GuideNext w={w} now={now!} />}
      <div className="gd-ring">{children}</div>
    </div>
  );
}

/** The coach's line on a control, with the button for leaving it as it is. */
function GuideNote({ w, at, now }: { w: World; at: Mark; now: GuideNow }) {
  const ok = guideOk(w, at);
  const press = () => {
    guideDone(w, at);
    if (w.career.guide?.over === "done") toast(guideEndText(w), "good");
    changed();
    if (ok?.to) {
      const next = guideNow(w);
      if (next?.mark && !IN_MAIL.has(next.mark)) heading = next.mark;
      go(ok.to);
    }
  };
  return (
    <div className="gd-note" role="note" aria-label={`${w.career.guide?.kind === "agency" ? "Guided first weeks" : w.career.guide?.kind === "owner" ? "Guided first card" : "Guided first camp"}: ${now.title}`}>
      {ofAll(now)}
      <p><b>{guideCoach(w)}</b> {guideSays(w, at)}</p>
      <span className="gd-acts">
        {ok && <button className="btn sm gd-ok" onClick={press}>{ok.label}</button>}
        <button className="gd-skip" onClick={() => skipGuide(w)}>Skip the guide</button>
      </span>
    </div>
  );
}

/** The step just done on this page: where the next one is. */
function GuideNext({ w, now }: { w: World; now: GuideNow }) {
  return (
    <div className="gd-note next" role="status">
      {ofAll(now)}
      <p><b>Next: {now.title.replace(/^The /, "the ")}.</b> {now.to ? "" : now.say}</p>
      <span className="gd-acts">
        {now.to ? <button className="btn sm gd-ok" onClick={() => showGuide(now)}>Show me</button> : <button className="btn sm gd-ok" onClick={() => void continueOn()}>Continue</button>}
        <button className="gd-skip" onClick={() => skipGuide(w)}>Skip the guide</button>
      </span>
    </div>
  );
}
