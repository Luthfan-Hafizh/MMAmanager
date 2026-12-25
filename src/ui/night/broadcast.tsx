// The live fight as a broadcast: the two corners either side of the clock with the chance to win
// between them, the numbers, the corner's question in the middle of it all, and what's under it:
// the play by play and the reads. The fight itself is driven from live.tsx.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { clock } from "../../core/time";
import { clamp, plural, withA } from "../../core/util";
import { SUB_NAMES } from "../../data/techniques";
import type { FightSim, LiveAdvice } from "../../engine/sim";
import type { FightLogLine, Fighter, RoundStat } from "../../model/types";
import { fullName, recordText } from "../../world/core";
import { roundVerdict, totals } from "../../world/report";
import { WinChart } from "../charts";
import { Panel, Seg } from "../components";
import { BodyFig } from "../octagon";
import { RangeLive } from "../range";
import { StatTable } from "../report";
import { Oct } from "../scene";
import type { Voice } from "../voice";

export type Rounds = [RoundStat, RoundStat][];

// ---------- the scoreboard ----------

const tone = (v: number, bad: number, warn: number) => (v < bad ? "bad" : v < warn ? "warn" : "ok");

function Meter({ k, v, bad, warn, title }: { k: string; v: number; bad: number; warn: number; title?: string }) {
  return (
    <div className={`kb-m is-${tone(v, bad, warn)}`} title={title}>
      <span>{k}</span>
      <b>{Math.round(Math.min(100, v))}</b>
      <i aria-hidden="true"><i style={{ width: `${clamp(v, 0, 100)}%` }} /></i>
    </div>
  );
}

function Side({ sim, i, you }: { sim: FightSim; i: 0 | 1; you?: boolean }) {
  const s = sim.s[i];
  const kd = s.rs.reduce((a, r) => a + r.kd, 0);
  const off = s.ded.reduce((a, b) => a + b, 0);
  return (
    <div className={`kb-s ${i ? "b" : "a"}`}>
      <BodyFig head={s.head} body={s.body} legs={s.legs} flip={i === 1} />
      <div className="kb-c">
        <div className="kb-n" title={fullName(s.f)}>
          <b style={{ ["--em" as string]: s.name.length }}>{s.name}</b>
          <span>{recordText(s.f)}</span>
          {you && <em className="is-you">You</em>}
          {s.stun > 0 && <em className="hurt">Hurt</em>}
          {kd > 0 && <em>{plural(kd, "knockdown")}</em>}
          {s.cut > 0 && <em className={s.cut >= 2 ? "hurt" : undefined}>{s.cut >= 3 ? "Bad cut" : "Cut"}</em>}
          {off > 0 && <em className="hurt" title="Points taken away by the referee">−{off} pt</em>}
        </div>
        <div className="kb-ms">
          <Meter k="Gas" v={s.sta} bad={35} warn={55} title="What's left in the tank" />
          <Meter k="Head" v={s.head} bad={40} warn={65} />
          <Meter k="Body" v={s.body} bad={45} warn={70} />
          <Meter k="Legs" v={s.legs} bad={45} warn={70} />
        </div>
      </div>
    </div>
  );
}

/** The rounds as a row of marks: the ones fought in the colour of who took them, this one filling up. */
function RoundMarks({ sim, t, over }: { sim: FightSim; t: number; over: boolean }) {
  const n = Math.max(sim.rounds, sim.round);
  return (
    <div className="kb-rds" aria-hidden="true">
      {Array.from({ length: n }, (_, k) => {
        const cards = sim.cards[k]?.map(([x, y]) => `${x}-${y}`);
        const v = cards && roundVerdict(cards);
        const now = k + 1 === sim.round && !v;
        return <i key={k} className={v ? (v.a > v.b ? "a" : v.b > v.a ? "b" : "even") : undefined}>{now && <i style={{ width: `${clamp(over ? 1 : t / sim.roundSec, 0, 1) * 100}%` }} />}</i>;
      })}
    </div>
  );
}

export function Scoreboard({ sim, t, status, amateur, live, mine, bugRef }: { sim: FightSim; t: number; /** The corner you fight out of, if you are the one fighting. */ mine?: 0 | 1; /** What stands in for the round's own words: the end of it, the end of the fight. */ status?: string; amateur?: boolean; live: boolean; bugRef: (el: HTMLDivElement | null) => void }) {
  const p = Math.round(sim.winNow() * 100);
  const edge = sim.roundEdge(0);
  const extra = sim.ot && sim.round > sim.scheduled;
  return (
    <div className="kb-top" ref={bugRef}>
      <div className="kb-bug">
        <Side sim={sim} i={0} you={mine === 0} />
        <div className="kb-clock">
          <p>{extra ? "Extra round" : `Round ${sim.round} of ${sim.rounds}`}</p>
          <b>{clock(Math.max(0, sim.roundSec - t))}</b>
          <RoundMarks sim={sim} t={t} over={!live} />
          {sim.roundSec !== 300 && <p>{Math.round(sim.roundSec / 60)}-minute rounds{amateur ? ", amateur rules" : ""}</p>}
        </div>
        <Side sim={sim} i={1} you={mine === 1} />
      </div>
      <div className="kb-win" title="The chance to win from here, from the line, the cards and the state of both fighters">
        <b>{p}%</b>
        <div>
          <p><span>Chance to win</span>{" · "}{status ?? (Math.abs(edge) < 0.15 ? "Round even so far" : `${sim.s[edge > 0 ? 0 : 1].name} winning the round`)}</p>
          <i aria-hidden="true"><i style={{ width: `${p}%` }} /></i>
        </div>
        <b>{100 - p}%</b>
      </div>
    </div>
  );
}

/** The scoreboard in one slim line, pinned under the top bar while the big one is scrolled away. */
export function MiniBar({ sim, t, rounds, onTop }: { sim: FightSim; t: number; rounds: Rounds; onTop: () => void }) {
  const tot = totals(rounds);
  const side = (i: 0 | 1) => {
    const x = sim.s[i];
    return (
      <div className={`mb-side ${i ? "b" : "a"}`}>
        <b>{x.name}</b>
        <span className="mb-m" title={`Gas tank ${Math.round(x.sta)}`}><i style={{ width: `${clamp(x.sta, 0, 100)}%` }} className={tone(x.sta, 35, 55)} /></span>
        <span className="mb-m head" title={`Head ${Math.round(x.head)}`}><i style={{ width: `${clamp(x.head, 0, 100)}%` }} className={tone(x.head, 40, 65)} /></span>
        <span className="mb-n" title="Strikes landed, the whole fight">{tot[i].sigL}</span>
      </div>
    );
  };
  // On the body itself: a page that slides in has a transform, and a fixed bar inside it would ride along.
  return createPortal(
    <button type="button" className="fn-mini" onClick={onTop} aria-label="Back to the scoreboard">
      {side(0)}
      <span className="mb-mid">
        <small>{sim.between ? `End R${sim.round}` : `R${sim.round}`}</small>
        <b>{clock(Math.max(0, sim.roundSec - t))}</b>
      </span>
      {side(1)}
    </button>,
    document.body,
  );
}

/**
 * The broadcast's height as a CSS variable, so the play by play and the side column take the rest
 * of the window and the whole fight fits on one screen; and whether the scoreboard has scrolled out
 * of view, so a slim bar can stand in for it. On the first bell the page brings the broadcast up.
 */
export function useBroadcastFit(live: boolean) {
  const ref = useRef<HTMLElement | null>(null);
  const [bug, setBug] = useState<HTMLDivElement | null>(null);
  const [mini, setMini] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement.style;
    const set = () => root.setProperty("--bc-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.removeProperty("--bc-h");
    };
  }, [live]);
  const bar = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--stick-top")) || 56;
  useEffect(() => {
    const el = ref.current;
    if (!el || !live) return;
    // Up to the top of the window, under the bars, once: the fight then fits below it.
    const top = el.getBoundingClientRect().top + window.scrollY - bar();
    if (Math.abs(window.scrollY - top) > 40) window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, []);
  useEffect(() => {
    if (!bug || !live) {
      setMini(false);
      return;
    }
    // Once less than 40% of the scoreboard shows, the slim bar takes over.
    const io = new IntersectionObserver(([e]) => setMini(e.intersectionRatio < 0.4), { rootMargin: `-${bar()}px 0px 0px 0px`, threshold: [0, 0.2, 0.4, 0.6, 1] });
    io.observe(bug);
    return () => io.disconnect();
  }, [bug, live]);
  return { ref, bugRef: setBug, mini };
}

// ---------- the numbers ----------

/** The numbers that tell the fight, beside the call: the whole fight so far, and this round in small. */
export function Numbers({ sim, rounds }: { sim: FightSim; rounds: Rounds }) {
  const [A, B] = totals(rounds);
  const r = rounds[rounds.length - 1];
  const row = (k: string, a: number, b: number, fa: string, fb: string, ra?: number, rb?: number) => (
    <div className="kb-row" key={k}>
      <span className={a > b ? "on" : undefined}>{fa}{ra !== undefined && <small>{ra}</small>}</span>
      <span>{k}</span>
      <span className={b > a ? "on" : undefined}>{rb !== undefined && <small>{rb}</small>}{fb}</span>
    </div>
  );
  return (
    <div className="kb-nums" aria-label="The fight in numbers">
      <div className="kb-row h"><span>{sim.s[0].name}</span><span>The fight</span><span>{sim.s[1].name}</span></div>
      {row("Strikes landed", A.sigL, B.sigL, String(A.sigL), String(B.sigL), rounds.length > 1 ? r?.[0].sigL : undefined, rounds.length > 1 ? r?.[1].sigL : undefined)}
      {row("Takedowns", A.tdL, B.tdL, `${A.tdL} of ${A.tdA}`, `${B.tdL} of ${B.tdA}`)}
      {row("Knockdowns", A.kd, B.kd, String(A.kd), String(B.kd))}
      {row("Control", A.ctrl, B.ctrl, clock(A.ctrl), clock(B.ctrl))}
      {r && rounds.length > 1 && <p>In small: round {rounds.length}</p>}
    </div>
  );
}

/** The chance to win over the fight, with the knockdowns marked. */
export function FightWin({ sim, height }: { sim: FightSim; height?: number }) {
  const marks = sim.log
    .filter((l) => l.kind === "kd" && l.side !== undefined)
    .map((l) => ({ at: (l.r - 1) * sim.roundSec + l.t, side: l.side as 0 | 1, label: `Knockdown: ${l.text}` }));
  // The time runs to the end of the round being fought (or the one it ended in), so the line fills the width from the first exchange.
  const rounds = Math.max(1, Math.min(sim.rounds, sim.round));
  return <WinChart series={sim.wp} total={rounds * sim.roundSec} roundSec={sim.roundSec} names={[sim.s[0].name, sim.s[1].name]} marks={marks} height={height} />;
}

/**
 * Under the call: the last few big moments, newest first, and the chance to win so far as a strip
 * (cut at the moment on screen, so it never runs ahead of the fight).
 */
export function Moments({ sim, log, t }: { sim: FightSim; log: FightLogLine[]; t: number }) {
  const big = log.slice(0, -1).filter((l) => l.big && l.kind !== "corner").slice(-3).reverse();
  const at = (sim.round - 1) * sim.roundSec + t;
  const series = sim.wp.filter(([s]) => s <= at + 0.5);
  const rounds = Math.max(1, Math.min(sim.rounds, sim.round));
  return (
    <div className="kb-more">
      {big.length > 0 ? (
        <ol aria-label="Big moments so far">
          {big.map((l, i) => (
            <li key={`${l.r}-${l.t}-${i}`} className={l.side !== undefined ? `s${l.side}` : undefined}>
              <time>R{l.r} {clock(Math.max(0, sim.roundSec - l.t))}</time>
              <span>{l.text}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p>The big moments stay up here. When your corner calls something, the question comes here too.</p>
      )}
      {series.length > 1 && (
        <div className="kb-wp" title="The chance to win so far: red above the line, blue below">
          <WinChart series={series} total={rounds * sim.roundSec} roundSec={sim.roundSec} names={[sim.s[0].name, sim.s[1].name]} height={34} bare />
        </div>
      )}
    </div>
  );
}

// ---------- the corner's calls ----------

export interface CallCard extends LiveAdvice {
  id: number;
  ttl: number;
  left: number;
  state: "open" | "done" | "missed" | "info";
  result?: string;
  good?: boolean;
}

/** One call from the corner: who, what they see, the answers and the time there is for them. */
export function Call({ c, roundSec, v, onChoose }: { c: CallCard; roundSec: number; v: Voice; onChoose: (k: number) => void }) {
  const open = c.state === "open";
  return (
    <div className={`kb-call ${c.state}${c.urgent && open ? " urgent" : ""}${c.good === true ? " good" : c.good === false ? " bad" : ""}`}>
      <Oct initials={v.initials} color={v.color} size={open ? undefined : "sm"} />
      <div>
        <p className="kb-call-w"><b>{v.name}</b>{c.urgent && open && <em>Now</em>}<time>{clock(Math.max(0, roundSec - c.t))}</time></p>
        <p className="kb-call-t">{c.text}</p>
        {open ? (
          <div className="kb-call-o">
            {c.options.map((o, k) => (
              <button key={k} type="button" className={`btn sm${o.primary ? " primary" : ""}`} onClick={() => onChoose(k)}>
                <kbd>{k + 1}</kbd>
                {o.label}
              </button>
            ))}
          </div>
        ) : c.result ? (
          <p className="kb-call-r">{c.result}</p>
        ) : null}
      </div>
      {open && <i className="kb-call-b" aria-hidden="true"><i style={{ width: `${Math.max(0, (c.left / c.ttl) * 100)}%` }} /></i>}
    </div>
  );
}

// ---------- under the broadcast ----------

type FeedFilter = "all" | "key" | "corner";
const KEY_KINDS = new Set(["kd", "rock", "finish", "read", "sub", "td", "pass", "sweep", "cut", "state", "call", "foul"]);

/** The play by play, in order with the newest line at the bottom, timed on the fight's own clock (time left in the round). */
export function PlayByPlay({ log, live, roundSec }: { log: FightLogLine[]; live: boolean; roundSec: number }) {
  const [filter, setFilter] = useState<FeedFilter>(live ? "all" : "key");
  const feedRef = useRef<HTMLDivElement | null>(null);
  // Live, the feed follows the newest line unless the reader scrolls up.
  const [follow, setFollow] = useState(true);
  useEffect(() => {
    const el = feedRef.current;
    if (live && follow && el) el.scrollTop = el.scrollHeight;
  }, [log.length, live, follow, filter]);
  const onScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    if (near !== follow) setFollow(near);
  };
  const keep = (l: FightLogLine) => l.kind !== "round" && (filter === "all" || (filter === "key" ? !!l.big || (KEY_KINDS.has(l.kind ?? "") && !(l.kind === "read" && l.r === 1 && l.t <= 5)) : l.kind === "call" || l.kind === "corner"));
  const byRound = new Map<number, FightLogLine[]>();
  for (const l of log) {
    if (!keep(l)) continue;
    const list = byRound.get(l.r) ?? [];
    list.push(l);
    byRound.set(l.r, list);
  }
  const order = [...byRound.entries()];
  return (
    <Panel title="Play by play" className="pb" acts={<Seg value={filter} onChange={setFilter} options={[{ v: "all", label: "All" }, { v: "key", label: "Key moments" }, { v: "corner", label: "Corners" }]} />} flush>
      <div className="feed-wrap">
        <div className={`feed${live ? " live" : ""}`} ref={feedRef} onScroll={live ? onScroll : undefined}>
          {order.map(([r, lines]) => (
            <div key={r} className="feed-round">
              <div className="feed-r">Round {r}</div>
              {lines.map((l, i) => (
                <div key={i} className={`line${l.big ? " big" : ""}${l.side !== undefined ? ` s${l.side}` : ""}${l.kind === "finish" ? " finish" : ""}${l.kind === "read" ? " read" : ""}${l.kind === "corner" ? " corner" : ""}${l.kind === "call" ? " mine" : ""}${l.kind === "miss" ? " miss" : ""}`}>
                  <time>{clock(Math.max(0, roundSec - l.t))}</time>
                  <span>{l.text}</span>
                </div>
              ))}
            </div>
          ))}
          {!order.length && <div className="empty">{log.length ? "Nothing like that yet." : "The referee brings them to the centre. Touch gloves…"}</div>}
        </div>
        {live && !follow && <button className="feed-jump" data-floats onClick={() => setFollow(true)}>Latest ↓</button>}
      </div>
    </Panel>
  );
}

/** The numbers while they fight: this round or the whole fight. */
export function LiveStats({ a, b, rounds, sim }: { a: Fighter; b: Fighter; rounds: Rounds; sim: FightSim }) {
  const [scope, setScope] = useState<"round" | "fight">("round");
  if (!rounds.length) return <p className="small dim">The numbers start with the first exchange.</p>;
  const cur = scope === "round" ? rounds[rounds.length - 1] : totals(rounds);
  return (
    <div>
      <div className="fn-stats-h">
        <span className="a">{a.surname}</span>
        <Seg value={scope} onChange={setScope} options={[{ v: "round", label: `Round ${rounds.length}` }, { v: "fight", label: "Whole fight" }]} />
        <span className="b">{b.surname}</span>
      </div>
      <StatTable A={cur[0]} B={cur[1]} />
      <RangeLive sim={sim} round={scope === "round" ? rounds.length : undefined} a={cur[0]} b={cur[1]} />
    </div>
  );
}

const ZONES = ["Head", "Body", "Legs"] as const;

/** Where both fighters are guarding, and what that leaves open. */
export function ReadBody({ sim, mine }: { sim: FightSim; mine: 0 | 1 }) {
  const me = sim.s[mine];
  const opp = sim.s[1 - mine as 0 | 1];
  const rows = (i: 0 | 1, who: string): ReactNode => {
    const s = sim.s[i];
    const open = sim.openness(s);
    return (
      <div className="kb-read">
        <h4>{who}</h4>
        {ZONES.map((z, k) => (
          <div key={z}>
            <span>{z}</span>
            <i aria-hidden="true"><i style={{ width: `${Math.round(s.read[k] * 100)}%` }} /></i>
            <b>{Math.round(s.read[k] * 100)}%</b>
            <em className={open[k] > 1.1 ? "open" : open[k] < 0.88 ? "shut" : undefined}>{open[k] > 1.1 ? "Open" : open[k] < 0.88 ? "Covered" : ""}</em>
          </div>
        ))}
      </div>
    );
  };
  const open = sim.openness(opp);
  const best = [0, 1, 2].sort((x, y) => open[y] - open[x])[0];
  return (
    <>
      <p>
        {open[best] > 1.1 ? <>The <b>{ZONES[best].toLowerCase()}</b> {best === 2 ? "are" : "is"} open on {opp.name}. "Find the opening" goes there by itself.</> : `${opp.name}'s guard is balanced: mixing it up keeps it that way.`}
      </p>
      <div className="kb-reads">
        {rows((1 - mine) as 0 | 1, `${opp.name} is guarding`)}
        {rows(mine, `${me.name} is guarding`)}
      </div>
    </>
  );
}

// ---------- where it is ----------

/**
 * What's going on down there, under the position: the fighter on top riding, passing,
 * hitting or going for a submission, or the one underneath working up, after a sweep,
 * attacking off the back or tying up. Worded for the position: with the back taken
 * there's no guard to sweep or strike from, so it's turning in and fighting the hands,
 * and a pass that worked says where it got to.
 */
export function groundDoing(sim: FightSim): string {
  const g = sim.gAct;
  if (!g) return "";
  const on = g.i === sim.top;
  const at = sim.gpos;
  // Guard and half guard: on the back with the legs in play, where sweeps and strikes off the back live.
  const open = at === "guard" || at === "half";
  const sub = g.sub ? SUB_NAMES[g.sub] ?? g.sub : "submission";
  const what: Record<NonNullable<FightSim["gAct"]>["k"], string> = {
    ride: "riding",
    // The line above names the position, so a pass that worked only says how it got there.
    pass: g.from && g.from !== at ? (at === "back" ? "took the back" : at === "mount" ? "climbed to mount" : "passed the guard") : open ? "passing" : at === "side" ? "advancing" : "riding",
    gnp: "ground and pound",
    sub: `going for ${withA(sub)}`,
    up: "working back up",
    sweep: on ? "after the sweep" : open ? "looking for the sweep" : at === "back" ? "looking to turn in" : "looking for the reversal",
    strike: open ? "striking off the back" : at === "back" ? "striking back" : "striking from underneath",
    tie: at === "back" ? "fighting the hands" : "tying up the arms",
  };
  return `${on ? "" : `${sim.s[g.i].name} `}${what[g.k]}`;
}
