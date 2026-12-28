// The bar on top: the page's name with a pin beside it, the next nine days with a dot for what's on
// each, the bank, and Continue, which says what it goes to. While the days pass the strip follows them.

import { useMemo, useRef } from "react";
import type { World } from "../../model/types";
import { fmtDate, DOW, MONTHS, ymd } from "../../core/time";
import { money, plural } from "../../core/util";
import { agenda, nextStop, type AgendaItem, type Topic } from "../../career/agenda";
import { guideNow } from "../../career/guide";
import { blocking } from "../../career/inbox";
import { decisions, deadlineOf, deadlineText } from "../../career/waiting";
import { guard } from "../../core/faults";
import { fightNight } from "../../sim/advance";
import { underWay } from "../../state/live";
import { togglePin, usePins } from "../../state/pins";
import { getState, skipAhead, toast, usePassing, useStore } from "../../state/store";
import { Boundary } from "../fault";
import { headGuide } from "../guide";
import { continueOn } from "../continue";
import { Icons } from "../icons";
import { noFighter } from "../nobody";
import { go, Link } from "../router";
import { TopicDot } from "../topics";

/** How many days the strip shows; a narrower window leaves the last ones out (css/frame.css). */
const STRIP = 9;

/** A dot a topic, three at most; one that's only good to know is faint. */
const dots = (list: AgendaItem[]): { topic: Topic; faint: boolean }[] => {
  const at = new Map<Topic, boolean>();
  for (const x of list) at.set(x.topic, (at.get(x.topic) ?? true) && !!x.small);
  return [...at].map(([topic, faint]) => ({ topic, faint })).sort((a, b) => Number(a.faint) - Number(b.faint)).slice(0, 3);
};

/** The days ahead, today first: a dot for each topic that has something on, and what it is under the pointer. */
export function DayStrip({ w }: { w: World }) {
  const v = useStore((s) => s.version);
  const passing = usePassing();
  const list = useMemo(() => guard(w, "the days ahead", () => agenda(w, w.day, STRIP)) ?? [], [w, passing ? 0 : v]);
  // While the days pass the strip stands still and the light moves along it.
  const kept = useRef({ day: w.day, list });
  if (!passing) kept.current = { day: w.day, list };
  const { day: first, list: items } = kept.current;
  const now = passing ? passing.day : w.day;
  return (
    <ol className={`ds${passing ? " going" : ""}`} aria-label="The days ahead">
      {Array.from({ length: STRIP }, (_, i) => {
        const d = first + i;
        const t = ymd(d);
        const on = items.filter((x) => x.day === d);
        const big = on.some((x) => x.big);
        return (
          <li key={d} className={[d === now ? "now" : "", d < now ? "gone" : "", big ? "night" : "", i > 6 ? "far" : i > 4 ? "mid" : ""].filter(Boolean).join(" ") || undefined}>
            <Link to={`/calendar?day=${d}`} aria-label={`${fmtDate(d, { dow: true })}: ${on.length ? on.map((x) => x.title).join(", ") : "nothing"}`}>
              <span>{i ? DOW[t.dow][0] : DOW[t.dow]}</span>
              <b>{i && t.d !== 1 ? t.d : `${t.d} ${MONTHS[t.m]}`}</b>
              <u>{big ? <TopicDot topic="fight" /> : dots(on).map((x) => <TopicDot key={x.topic} {...x} />)}</u>
            </Link>
            {on.length > 0 && (
              <div className="ds-tip">
                <b>{fmtDate(d, { dow: true, year: false })}</b>
                <ul>{on.slice(0, 6).map((x, k) => <li key={k}><TopicDot topic={x.topic} /><span>{x.title}{x.line && <small>{x.line}</small>}</span></li>)}</ul>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** The one bright button: on with the days, or to what has to come first (a fight night, a decision). */
export function ContinueButton() {
  const w = getState().world!;
  const busy = useStore((s) => s.busy);
  const passing = usePassing();
  const onClick = () => void continueOn();
  if (busy && passing && !passing.skip) {
    return <button className="go going" disabled><span><b>{fmtDate(passing.day, { dow: true, year: false })}</b><small>{passing.day > passing.from ? `${plural(passing.day - passing.from, "day")} on` : "The days go on"}</small></span></button>;
  }
  const decide = decisions(w);
  const fn = fightNight(w);
  // A fight left mid-way waits on the fight-night screen, paused.
  const waiting = fn ? fn.bouts.map((id) => w.bouts[id]).some((b) => (w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl) && underWay(w, b)) : false;
  if (fn)
    return (
      <button className="go fight" onClick={onClick} title={waiting ? "Back to your fight" : fn.name}>
        <span><b>{waiting ? "Back to the fight" : "Fight night"}</b><small>{waiting ? "It waits where you left it" : fn.city}</small></span>
        <Icons.glove />
      </button>
    );
  if (decide.length) {
    const by = deadlineOf(w, decide[0]);
    return (
      <button className="go decide" onClick={onClick} title={["Waiting for your answer:", ...decide.map((m) => `· ${m.subject}`)].join("\n")}>
        <span><b>Answer</b><small>{decide.length > 1 ? `${decide.length} are waiting` : by !== undefined ? `${deadlineText(w, by)}`.replace(/^./, (c) => c.toUpperCase()) : "Before the days go on"}</small></span>
        <i aria-label={`${decide.length} waiting`}>{decide.length}</i>
      </button>
    );
  }
  // The guided first camp waits for the days to pass: this is the button it's about.
  const g = guideNow(w);
  const next = guard(w, "what comes next", () => nextStop(w));
  return (
    <button className={`go${g && !g.to ? " gd-go" : ""}`} data-snd="continue" onClick={onClick} disabled={!!busy} title="Continue to the next event (Ctrl+Space)">
      <span><b>Continue</b><small>{next ? (next.known ? `To ${next.title}, ${fmtDate(next.day, { year: false })}` : `A week, to ${fmtDate(next.day, { year: false })}`) : "On with the days"}</small></span>
      <Icons.arrow />
    </button>
  );
}

/** Skip ahead: two weeks, a month, three months, or to the next fight week, with a summary at the end. */
export function SkipMenu() {
  const w = getState().world!;
  const busy = useStore((s) => s.busy);
  const ref = useRef<HTMLDetailsElement>(null);
  if (fightNight(w) || blocking(w).length) return null;
  const alone = noFighter(w);
  const run = async (days: number, untilFight = false) => {
    if (ref.current) ref.current.open = false;
    // A guide step done on a page comes first: the skip stops before it would pass it.
    const g = guideNow(w);
    if (g?.to) {
      headGuide(g);
      go(g.to);
      toast(`First, step ${g.n} of the guide: ${g.title.replace(/^The /, "the ")}. Skip the guide to skip past it.`, "info");
      return;
    }
    const r = await skipAhead(days, untilFight);
    if (!r) return;
    const next = guideNow(w);
    if (r.stop?.kind === "fight") go("/fightnight");
    else if ((r.stop?.kind === "decision" || r.stop?.kind === "message") && r.stop.ref) go(`/inbox/${r.stop.ref}`);
    else if (next?.to) {
      headGuide(next);
      go(next.to);
    } else if (r.summary) go(`/away/${r.summary}`);
  };
  return (
    <details className="skip-menu" ref={ref}>
      <summary aria-disabled={!!busy} title="Skip ahead, with a summary of what happened"><Icons.skip /><span>Skip</span></summary>
      <div className="skip-pop">
        {!alone && <button onClick={() => void run(120, true)}>To fight week</button>}
        <button onClick={() => void run(14)}>Two weeks</button>
        <button onClick={() => void run(30)}>A month</button>
        <button onClick={() => void run(91)}>Three months</button>
        <p className="small dim">Stops early for {alone ? "a decision" : "a fight night, a decision or a fight camp starting"}.</p>
      </div>
    </details>
  );
}

/** The bar. `pin`: the page as a pin keeps it, where it can be pinned. */
export function TopBar({ w, title, pin, onJump }: { w: World; title: string; pin?: { to: string; label: string }; onJump: () => void }) {
  const t = ymd(w.day);
  const week = Math.floor((w.day - w.start) / 7) + 1;
  const pins = usePins();
  const kept = !!pin && pins.some((x) => x.to === pin.to);
  return (
    <header className="bar-top">
      <div className="bar-here">
        <b className={`cap${title.length > 34 ? " l2" : title.length > 21 ? " l1" : ""}`} title={title}>{title}</b>
        <small><span className="bar-full">{fmtDate(w.day, { dow: true })}</span><span className="bar-short">{DOW[t.dow]} {t.d} {MONTHS[t.m]}</span> · week {week}</small>
      </div>
      {pin && <button className={`bar-pin${kept ? " on" : ""}`} onClick={() => { if (!togglePin(pin)) toast("The menu holds six pins. Take one off first.", "info"); }} aria-pressed={kept} aria-label={kept ? "Unpin this page" : "Pin this page to the menu"} title={kept ? "Unpin this page" : "Pin this page to the menu"}><Icons.pin /></button>}
      <button className="bar-find" onClick={onJump} aria-label="Search for a page or a fighter" title="Search for a page, an option or a fighter (Ctrl+K)"><Icons.search /></button>
      <Boundary quiet where="the days ahead"><DayStrip w={w} /></Boundary>
      <Link to="/finances" className={`bar-bank${w.career.money < 0 ? " low" : ""}`}><b>{money(w.career.money)}</b><small>in the bank</small></Link>
      <div className="bar-go">
        <Boundary quiet where="the Skip menu"><SkipMenu /></Boundary>
        <Boundary quiet where="the Continue button"><ContinueButton /></Boundary>
      </div>
    </header>
  );
}
