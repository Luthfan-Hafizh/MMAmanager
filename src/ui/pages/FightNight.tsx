import { useEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { clock, fmtDate } from "../../core/time";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import type { Bout, FightLogLine, Fighter, MMAEvent, RoundStat, World } from "../../model/types";
import { FIGHT_SHAPES, FightSim, GPOS_NAME, methodPhrase, methodText, roundShort, roundWords, type CornerCall, type CornerFocus, type FightOutcome, type LiveAdvice } from "../../engine/sim";
import { SUB_NAMES } from "../../data/techniques";
import { clamp } from "../../core/util";
import { applyShout, forOpponent, SHOUT_BY_ID, SHOUT_GROUPS, SHOUTS, type Shout, type ShoutGroup } from "../../engine/plan";
import { cardSection } from "../../world/calendar";
import { fullName, recordText } from "../../world/core";
import { billNo, seriesLine, storyLabel } from "../../world/stories";
import { fightNight, openFightNight, quickSim, resolvePlayerBout } from "../../sim/advance";
import { changed, save, toast, useWorld } from "../../state/store";
import { dropLive, keepLive, liveFight, tidyLive, underWay } from "../../state/live";
import { go, Link } from "../router";
import { Bar, Empty, FighterLink, Panel, Seg, TapeRow, Tile } from "../components";
import { BodyFig, Octagon } from "../octagon";
import { Band } from "../art";
import { PlanEditor } from "./NextFight";
import { stakeFor, stakeLabel } from "../../world/belts";
import { FightReport, StatTable } from "../report";
import { RangeLive } from "../range";
import { RANGE_NAMES } from "../../engine/range";
import { WinChart } from "../charts";
import { Walkout } from "../walkout";
import { screenEnd, screenMs, useFightSound, type Screen } from "../fightsound";
import { sting } from "../../state/sound";
import { boothCall } from "../../career/broadcast";
import { assists } from "../../career/difficulty";
import { twistCorner } from "../../career/twists";

/**
 * The watched fight's chance-to-win line, with the knockdowns marked. The time runs to the
 * end of the round being fought (or the one it ended in), so the line fills the width from
 * the first exchange; `narrow` draws it for a side column.
 */
/**
 * Under the commentary line on the live screen: the last few big moments, newest first, and the
 * chance to win so far as a strip (cut at the moment on screen, so it never runs ahead of the fight).
 */
function LiveMoments({ sim, log, t }: { sim: FightSim; log: FightSim["log"]; t: number }) {
  const big = log.slice(0, -1).filter((l) => l.big && l.kind !== "corner").slice(-3).reverse();
  const at = (sim.round - 1) * sim.roundSec + t;
  const series = sim.wp.filter(([s]) => s <= at + 0.5);
  const rounds = Math.max(1, Math.min(sim.rounds, sim.round));
  if (!big.length && series.length < 2) return null;
  return (
    <div className="bc-more">
      {big.length > 0 && (
        <ol className="bc-moments" aria-label="Big moments so far">
          {big.map((l, i) => (
            <li key={`${l.r}-${l.t}-${i}`} className={l.side !== undefined ? `s${l.side}` : undefined}>
              <span className="bc-m-t">R{l.r} {clock(l.t)}</span>
              <span className="bc-m-x">{l.text}</span>
            </li>
          ))}
        </ol>
      )}
      {series.length > 1 && (
        <div className="bc-wp" title="The chance to win so far: red above the line, blue below">
          <WinChart series={series} total={rounds * sim.roundSec} roundSec={sim.roundSec} names={[sim.s[0].name, sim.s[1].name]} height={34} width={420} bare />
        </div>
      )}
    </div>
  );
}

function FightWin({ sim, height, narrow }: { sim: FightSim; height?: number; narrow?: boolean }) {
  const marks = sim.log
    .filter((l) => l.kind === "kd" && l.side !== undefined)
    .map((l) => ({ at: (l.r - 1) * sim.roundSec + l.t, side: l.side as 0 | 1, label: `Knockdown: ${l.text}` }));
  const rounds = Math.max(1, Math.min(sim.rounds, sim.round));
  return <WinChart series={sim.wp} total={rounds * sim.roundSec} roundSec={sim.roundSec} names={[sim.s[0].name, sim.s[1].name]} marks={marks} height={height} width={narrow ? 320 : undefined} />;
}
import { roundSummary, totals } from "../../world/report";
import { cornerEye } from "../../career/staff";
import { WhyCard } from "../why";
import { GuideMark } from "../guide";
import { guideBout } from "../../career/guide";
import { LockerRoom } from "../fightweek";
import { officialsFor, surnameOf } from "../../world/officials";
import { weatherFor, weatherWords } from "../../career/weather";

/** The player's fights on a card. */
function mineOn(w: World, ev: MMAEvent): Bout[] {
  return ev.bouts.map((id) => w.bouts[id]).filter((b) => b && (w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl));
}

/** Tonight's card, once the player's fights on it are in the books. */
function doneTonight(w: World): MMAEvent | null {
  // A fighter who retired after tonight's farewell still has tonight's result to see.
  const retired = w.career.retiredAt === w.day && w.career.retiredFighter ? [w.career.retiredFighter] : [];
  for (const id of [...w.career.fighters, ...retired]) {
    const f = w.fighters[id];
    const last = f?.bouts[f.bouts.length - 1];
    const b = last ? w.bouts[last] : null;
    const ev = b ? w.events[b.ev] : null;
    if (b && ev && b.status === "done" && b.day === w.day && ev.status === "done") return ev;
  }
  return null;
}

/** How good the head coach's eye is: it decides how sharp the corner's calls are. */
function coachEye(w: World, b: Bout, mine: 0 | 1): number {
  // A stand-in corner, or a head coach out of sorts, sees less (career/twists.ts).
  // A head coach of your own reads it with his Tactics (career/staff.ts).
  return clamp(cornerEye(w, w.fighters[mine === 0 ? b.a : b.b]) * twistCorner(w, b, mine === 0 ? "a" : "b"), 0.1, 1);
}

export function FightNight() {
  const w = useWorld();
  const ev = fightNight(w);
  // A fight already under way (the page was left, or the browser reloaded) opens where it was.
  const [live, setLive] = useState<Bout | null>(() => (ev ? mineOn(w, ev).find((b) => underWay(w, b)) ?? null : null));
  useEffect(() => {
    tidyLive(w);
    if (ev) {
      openFightNight(w, ev);
      changed();
    }
  }, [ev?.id]);
  /** Into the books, once, and saved; the fight's tape goes only when the save is safe. */
  const commit = (b: Bout, out: FightOutcome) => {
    if (!resolvePlayerBout(w, b, out)) return;
    changed();
    void save().then((ok) => {
      if (ok) dropLive(w, b);
    });
  };
  if (live) {
    return (
      <div className="wrap page-body">
        <LiveFight w={w} b={live} onEnd={(out) => commit(live, out)} onDone={() => setLive(null)} />
      </div>
    );
  }
  if (!ev) {
    const today = doneTonight(w);
    if (today) return <InTheBooks w={w} ev={today} />;
    return (
      <>
        <Band eyebrow="Fight night" title="No fight tonight" sub="Fight nights open here on the day of the event." />
        <div className="wrap page-body" />
      </>
    );
  }
  const awaiting = ev.bouts.map((id) => w.bouts[id]).filter((b) => b.awaiting);
  const wx = weatherFor(w, ev);
  const sky = (_b: Bout) => (wx ? weatherWords(wx) : "");
  const simulate = (b: Bout) => {
    const mine: 0 | 1 = w.fighters[b.a].ctrl ? 0 : 1;
    let out: FightOutcome;
    if (underWay(w, b)) {
      // The fight that started goes on to the end. Nothing replaces it.
      const sim = liveFight(w, b);
      out = sim.over ? sim.outcome() : sim.playOut(mine, coachEye(w, b, mine), callModeNow() === "follow", w.career.mode === "fighter");
      keepLive(w, b);
    } else out = quickSim(w, b);
    commit(b, out);
    const mineSide = w.fighters[b.a].ctrl ? "a" : "b";
    sting(!out.winner ? "draw" : out.winner === mineSide ? (b.kind === "title" || b.kind === "vacant" || b.kind === "interim" ? "title" : "win") : "loss");
    toast(`${out.winner ? fullName(w.fighters[out.winner === "a" ? b.a : b.b]) + " wins" : out.method === "NC" ? "No contest" : "Draw"}: ${methodText(out.method, out.detail)}`, "info");
  };
  const done = ev.bouts.map((id) => w.bouts[id]).filter((b) => b.status === "done");
  return (
    <>
    <Band eyebrow={<><span className="tag red">Live</span><span>{fmtDate(ev.day, { dow: true })}</span></>} title={ev.name} sub={`${ev.venue}, ${ev.city}. The undercard is under way; your fight is waiting.`} />
    <div className="wrap page-body">
    <div className="grid">
      <div className="c6 stack">
        {awaiting.map((b) => {
          const a = w.fighters[b.a];
          const c = w.fighters[b.b];
          const going = underWay(w, b);
          const stake = stakeFor(w, b, a.ctrl ? a.id : c.id, true);
          return (
            <Panel key={b.id} title={b.farewell ? `${stake && stake !== "Title eliminator" ? `${stake} · ` : ""}Your farewell fight` : stake && stake !== "Title eliminator" ? stake : "Your fight"} className="accent">
              <div className="vs-card">
                <div><div className="who" style={{ ["--len" as string]: a.surname.length }}>{a.surname}</div><div className="small dim">{recordText(a)}</div></div>
                <div className="vs">VS</div>
                <div className="r2"><div className="who" style={{ ["--len" as string]: (c.surname + billNo(w, b)).length }}>{c.surname}{billNo(w, b)}</div><div className="small dim">{recordText(c)}</div></div>
              </div>
              {seriesLine(w, b) && <p className="small series-line"><b>{storyLabel(b, w)}.</b> {seriesLine(w, b)}</p>}
              {b.weighIn && (
                <p className="small dim" style={{ marginTop: 8 }}>
                  Weigh-in: {a.surname} {b.weighIn.a.toFixed(1)} lb{b.weighIn.missA ? " (missed)" : ""}, {c.surname} {b.weighIn.b.toFixed(1)} lb{b.weighIn.missB ? " (missed)" : ""}. {b.rounds} rounds of {Math.round(b.roundSec / 60)} minutes{PROMOTIONS[b.promo].tier === "amateur" ? " (amateur rules)" : ""}, {DIVISIONS[b.div].name.toLowerCase()}{b.catchweight ? `, catchweight ${b.catchweight} lb` : ""}.
                </p>
              )}
              {!going && <LockerRoom w={w} b={b} f={a.ctrl ? a : c} />}
              {sky(b) && <p className="small" style={{ marginTop: 8 }}><b>Open air:</b> {sky(b)}.</p>}
              <Walkout w={w} b={b} started={!!going} />
              {going && (
                <div className="sn-strip calm" style={{ marginTop: 10 }}>
                  <b>{going.over ? "Over" : "Under way"}</b>
                  <span className="sn-why">{going.over ? "The fight has ended: open it to see the result go in the books." : `Round ${going.round}, ${clock(Math.max(0, b.roundSec - going.t))} left. It picks up exactly where you left it.`}</span>
                </div>
              )}
              <div style={{ marginTop: 10 }}>
                <GuideMark at="fight">
                  <div className="row">
                    <button className="btn primary lg" onClick={() => setLive(b)}>{going ? "Back to the fight" : "Watch live"}</button>
                    <button className="btn" onClick={() => simulate(b)} title={going ? "Play out the rest of this fight at once, on instinct" : "Play the whole fight at once"}>
                      {going ? "Simulate the rest" : "Simulate"}
                    </button>
                  </div>
                </GuideMark>
              </div>
            </Panel>
          );
        })}
      </div>
      <div className="c6">
        <Panel title="Results so far" flush>
          {done.length === 0 && <Empty title="The prelims are about to start" />}
          {done.slice().reverse().map((b) => (
            <div className="list-row" key={b.id}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <FighterLink w={w} id={b.res?.winner === "b" ? b.b : b.a} /> <span className="dim small">{b.res?.winner ? "def." : b.res?.method === "NC" ? "no contest with" : "drew with"}</span> <FighterLink w={w} id={b.res?.winner === "b" ? b.a : b.b} />
                <div className="tiny dim">{b.res ? methodText(b.res.method, b.res.detail) : ""}{b.res && b.res.method !== "DEC" ? `, ${roundShort(b.res)} ${clock(b.res.time)}` : ""} · {cardSection(ev, b.order)}</div>
              </div>
            </div>
          ))}
        </Panel>
      </div>
    </div>
    </div>
    </>
  );
}

/** Tonight's card is over: the player's results, as they went in the books. */
function InTheBooks({ w, ev }: { w: World; ev: MMAEvent }) {
  const mine = mineOn(w, ev).filter((b) => b.status === "done" && b.res);
  return (
    <>
      <Band eyebrow="Fight night" title="In the books" sub={`${ev.name} is over. The results, the bonuses and the new rankings are in.`} />
      <div className="wrap page-body">
        <div className="stack">
          {mine.map((b) => {
            const r = b.res!;
            const win = r.winner ? w.fighters[r.winner === "a" ? b.a : b.b] : null;
            const lose = r.winner ? w.fighters[r.winner === "a" ? b.b : b.a] : null;
            const stop = r.method !== "DEC" && r.method !== "DRAW";
            return (
              <Panel key={b.id} title={b.farewell ? `${stakeLabel(b) && stakeLabel(b) !== "Title eliminator" ? `${stakeLabel(b)} · ` : ""}The farewell` : stakeLabel(b) && stakeLabel(b) !== "Title eliminator" ? stakeLabel(b)! : "Your fight"} className="gold">
                <div className="big" style={{ fontSize: 30 }}>{win ? `${fullName(win)} wins` : r.method === "NC" ? "No contest" : "Draw"}</div>
                <p className="muted" style={{ marginTop: 6 }}>
                  {methodText(r.method, r.detail)}
                  {stop ? `, ${roundWords(r)} at ${clock(r.time)}` : ""}
                  {lose ? `, over ${fullName(lose)}` : ""}
                  {r.cards && !stop ? ` (${r.cards.map(([x, y]) => `${x}-${y}`).join(", ")})` : ""}.
                </p>
                {b.farewell && w.fighters[b.farewell]?.status === "retired" && (
                  <p style={{ marginTop: 10 }}>The last fight: {fullName(w.fighters[b.farewell])} leaves the gloves in the middle of the cage and retires, {recordText(w.fighters[b.farewell])}.</p>
                )}
                {guideBout(w)?.id === b.id ? <GuideMark at="why"><WhyCard w={w} b={b} /></GuideMark> : <WhyCard w={w} b={b} />}
              </Panel>
            );
          })}
          <div className="row">
            <Link to={`/event/${ev.id}`} className="btn">See the results</Link>
            <button className="btn primary" onClick={() => go("/home")}>{mine.some((b) => b.farewell && w.fighters[b.farewell]?.status === "retired") ? "What's next" : "Back to work"}</button>
          </div>
        </div>
      </div>
    </>
  );
}

type Speed = "watch" | "quick" | "fast";
const SPEEDS: { v: Speed; label: string }[] = [
  { v: "watch", label: "Watch" },
  { v: "quick", label: "Quick" },
  { v: "fast", label: "Fast" },
];
const FINISH_FLAG: Record<string, string> = { KO: "Knockout", TKO: "TKO", SUB: "Submission", DQ: "Disqualification", NC: "No contest" };
const ZONES = ["Head", "Body", "Legs"] as const;

/** What happens to the corner's calls: you choose, the corner decides, or the fighter's instinct does. */
type CallMode = "ask" | "follow" | "instinct";
const CALL_MODES: { v: CallMode; label: string }[] = [
  { v: "ask", label: "Ask me" },
  { v: "follow", label: "Follow the corner" },
  { v: "instinct", label: "Instinct" },
];
function callModeNow(): CallMode {
  try {
    const m = localStorage.getItem("mma.cornerCalls");
    return m === "follow" || m === "instinct" ? m : "ask";
  } catch {
    return "ask";
  }
}
interface CallCard extends LiveAdvice {
  id: number;
  ttl: number;
  left: number;
  state: "open" | "done" | "missed" | "info";
  result?: string;
  good?: boolean;
}
/** How long a call stays up, urgent and normal, in milliseconds. */
const CALL_TTL: Record<Speed, [number, number]> = { watch: [7000, 11000], quick: [5000, 8000], fast: [2600, 3600] };

function LiveFight({ w, b, onEnd, onDone }: { w: World; b: Bout; onEnd: (o: FightOutcome) => void; onDone: () => void }) {
  const mine: 0 | 1 = w.fighters[b.a].ctrl ? 0 : 1;
  // The fight under way if there is one (left for another page, or rebuilt after a reload), else the first bell.
  const [sim] = useState(() => liveFight(w, b));
  /** Back to a fight that had started: it waits, paused, until you're ready. */
  const [resumed] = useState(() => sim.steps > 0 && !sim.over);
  const [, tick] = useReducer((x: number) => x + 1, 0);
  // Every exchange and input is kept as it happens, and once more on the way out.
  useEffect(() => keepLive(w, b));
  useEffect(() => () => keepLive(w, b), []);
  const [speed, setSpeed] = useState<Speed>(() => {
    try {
      const s = localStorage.getItem("mma.fightSpeed");
      return s === "quick" || s === "fast" ? s : "watch";
    } catch {
      return "watch";
    }
  });
  const [paused, setPaused] = useState(() => resumed && !sim.between);
  /** Skip to the bell: this round only. */
  const [skip, setSkip] = useState(false);
  const [focus, setFocus] = useState<CornerFocus>("recover");
  const [used, setUsed] = useState<string[]>([]);
  const [sideTab, setSideTab] = useState<"moves" | "stats" | "read">("moves");
  const pick = (s: Speed) => {
    setSpeed(s);
    try {
      localStorage.setItem("mma.fightSpeed", s);
    } catch {
      /* private mode */
    }
  };

  // ---------- the corner's calls during a round ----------
  const fighterMode = w.career.mode === "fighter";
  const coachQ = coachEye(w, b, mine);
  const [callMode, setCallMode] = useState<CallMode>(() => {
    try {
      return (localStorage.getItem("mma.cornerCalls") as CallMode) || "ask";
    } catch {
      return "ask";
    }
  });
  const pickMode = (m: CallMode) => {
    setCallMode(m);
    try {
      localStorage.setItem("mma.cornerCalls", m);
    } catch {
      /* private mode */
    }
  };
  const modeRef = useRef(callMode);
  modeRef.current = callMode;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const [cards, setCards] = useState<CallCard[]>([]);
  const cardsRef = useRef<CallCard[]>([]);
  const cardId = useRef(1);
  const setCardList = (list: CallCard[]) => {
    cardsRef.current = list;
    setCards(list);
  };
  /** Acting on a call: as the fighter you just do it; as the manager you shout it and hope it's heard. */
  const actOn = (adv: LiveAdvice, k: number, by: CornerCall["by"]): { ok: boolean; label: string } => ({ ok: sim.answer(mine, adv, k, by, fighterMode), label: adv.options[k].label });
  const addCard = (c: Omit<CallCard, "id">) => {
    const keep = cardsRef.current.filter((x) => x.state === "open" || x.left > 0);
    setCardList([{ ...c, id: cardId.current++ }, ...keep].slice(0, 3));
  };
  /** After each exchange: does the corner call something, and is a follow-up due? */
  const poll = (auto: boolean) => {
    const adv = sim.liveAdvice(mine, coachQ);
    if (adv) {
      const mode = modeRef.current;
      if (auto || mode !== "ask") {
        const k = mode === "follow" ? 0 : adv.instinct;
        const r = actOn(adv, k, mode === "follow" ? "corner" : "instinct");
        if (!auto) addCard({ ...adv, ttl: 2800, left: 2800, state: "done", result: `${mode === "follow" ? "Following the corner" : "On instinct"}: ${r.label}` });
      } else {
        const [u, n] = CALL_TTL[speedRef.current];
        const ttl = adv.urgent ? u : n;
        addCard({ ...adv, ttl, left: ttl, state: "open" });
      }
    }
    const fb = sim.cornerFeedback(mine);
    if (fb && !auto) addCard({ key: "fb", text: fb.text, options: [], urgent: false, round: sim.round, t: Math.round(sim.t), until: sim.t + 12, instinct: 0, ttl: 5200, left: 5200, state: "info", good: fb.good });
  };
  const letGo = (c: CallCard): CallCard => {
    const r = actOn(c, c.instinct, "instinct");
    return { ...c, state: "missed", left: 2800, ttl: 2800, result: `${fighterMode ? "Your instinct" : "Instinct"}: ${r.label}` };
  };
  const choose = (c: CallCard, k: number) => {
    if (c.state !== "open") return;
    const r = actOn(c, k, "you");
    const why = r.ok ? "" : fighterMode ? " · the legs weren't there" : " · not heard";
    setCardList(cardsRef.current.map((x) => (x.id === c.id ? { ...x, state: "done", left: 2800, ttl: 2800, result: `${fighterMode ? "You" : "You shout"}: ${r.label}${why}` } : x)));
    tick();
  };
  // The countdowns run with the fight: paused with it, gone when the round ends.
  useEffect(() => {
    if (paused) return;
    const iv = window.setInterval(() => {
      if (!cardsRef.current.length) return;
      if (sim.over || sim.between) {
        setCardList([]);
        return;
      }
      const next: CallCard[] = [];
      for (const c of cardsRef.current) {
        let x: CallCard = { ...c, left: c.left - 200 };
        if (c.state === "open" && (x.left <= 0 || sim.round !== c.round || sim.t > c.until)) x = letGo(c);
        else if (x.state !== "open" && x.left <= 0) continue;
        next.push(x);
      }
      setCardList(next);
    }, 200);
    return () => window.clearInterval(iv);
  }, [paused]);
  // Keys 1 to 3 answer the newest call; Escape lets instinct take it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      const open = cardsRef.current.find((c) => c.state === "open");
      if (!open) return;
      if (/^[1-3]$/.test(e.key) && open.options[Number(e.key) - 1]) {
        e.preventDefault();
        choose(open, Number(e.key) - 1);
      } else if (e.key === "Escape") {
        e.preventDefault();
        setCardList(cardsRef.current.map((c) => (c.id === open.id ? letGo(c) : c)));
        tick();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---------- the clock: it runs through each exchange while its line is on screen ----------
  const clockRef = useRef<{ from: number; to: number; at: number; dur: number; pausedAt?: number }>({ from: 0, to: 0, at: 0, dur: 0 });
  const clockTo = (from: number, to: number, dur: number) => {
    clockRef.current = { from, to, at: performance.now(), dur };
  };
  // ---------- the screen: a moment's lines shown one by one, each as its sounds start ----------
  /** The screen being shown line by line: the lines before `upTo` are up. Gone once it's done: every line up, the fight where it is now. */
  const [stage, setStage] = useState<{ from: number; upTo: number } | null>(null);
  const stageTimers = useRef<number[]>([]);
  const clearStage = () => {
    for (const id of stageTimers.current) window.clearTimeout(id);
    stageTimers.current = [];
  };
  useEffect(() => clearStage, []);
  /** The round over and the fight over as the page shows them: once the last line is up and read. */
  const betweenNow = sim.between && !stage;
  const overNow = sim.over && !stage;
  const [, frame] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    if (paused || sim.over || sim.between) return;
    const iv = window.setInterval(frame, 200);
    return () => window.clearInterval(iv);
  }, [paused, sim.over, sim.between]);
  const shownT = (() => {
    const c = clockRef.current;
    if (sim.over || sim.between || c.to !== sim.t || c.dur <= 0) return sim.t;
    const now = paused ? c.pausedAt ?? performance.now() : performance.now();
    return c.from + (c.to - c.from) * clamp((now - c.at) / c.dur, 0, 1);
  })();
  const sound = useFightSound(sim, mine, paused, shownT, b.kind === "title" || b.kind === "vacant" || b.kind === "interim", { between: betweenNow, over: overNow });
  /** A screen all at once (null: Fast, a skip), or line by line on its sounds' timing until `end` ms. */
  const present = (sc: Screen | null, end = 0) => {
    clearStage();
    if (!sc) {
      setStage(null);
      return;
    }
    const from = sc.from;
    const later = (ms: number, f: () => void) => stageTimers.current.push(window.setTimeout(f, ms));
    setStage({ from, upTo: from + sc.at.filter((ms) => ms <= 0).length });
    sc.at.forEach((ms, i) => {
      if (ms > 0) later(ms, () => setStage((s) => (s && s.from === from ? { from, upTo: Math.max(s.upTo, from + i + 1) } : s)));
    });
    later(Math.max(1, end), () => setStage((s) => (s && s.from === from ? null : s)));
  };
  const togglePause = () => {
    const c = clockRef.current;
    const now = performance.now();
    if (!paused) c.pausedAt = now;
    else if (c.dur > 0) {
      const frac = clamp(((c.pausedAt ?? now) - c.at) / c.dur, 0, 1);
      clockRef.current = { from: c.from + (c.to - c.from) * frac, to: c.to, at: now, dur: 300 };
    }
    setPaused((p) => !p);
  };

  // The broadcast: in Watch, every line stays up long enough to read.
  useEffect(() => {
    if (paused || sim.over || sim.between) return;
    let timer = 0;
    const run = () => {
      if (sim.over || sim.between) return;
      const start = sim.t;
      const n0 = sim.log.length;
      if (skip) {
        // To the bell, for this round only: the next round goes back to the chosen speed.
        let g = 0;
        while (!sim.over && !sim.between && g++ < 5000) {
          sim.step();
          poll(true);
        }
        clockTo(sim.t, sim.t, 0);
        present(null);
        sound.screen(n0, { fast: false, ms: 0 });
        setSkip(false);
        tick();
        return;
      }
      if (speed === "fast") {
        const target = sim.t + 4;
        let g = 0;
        while (!sim.over && !sim.between && sim.t < target && g++ < 400) sim.step();
        poll(false);
        // The action slows down for the big moments, so a knockdown doesn't fly past.
        const big = sim.log.slice(n0).some((l) => l.big);
        const delay = big ? 1500 : 110;
        clockTo(start, sim.t, big ? 400 : delay);
        present(null);
        sound.screen(n0, { fast: true, ms: delay });
        tick();
        timer = window.setTimeout(run, delay);
        return;
      }
      let g = 0;
      while (!sim.over && !sim.between && sim.log.length === n0 && g++ < 80) sim.step();
      poll(false);
      const fresh = sim.log.slice(n0);
      const delay = screenMs(speed, fresh);
      // The clock starts where the line happens and runs through the exchange while it's read.
      const first = fresh.find((l) => l.kind !== "round");
      clockTo(first ? Math.max(start, first.t) : start, sim.t, delay);
      // Each line as its sounds start; the last of a round or the fight stays up to be read, then the bell or the result.
      const sc = sound.screen(n0, { fast: false, ms: delay });
      const end = screenEnd(sc, delay, sim.over || sim.between, speed === "watch");
      present(sc, end);
      tick();
      timer = window.setTimeout(run, Math.max(delay, end));
    };
    timer = window.setTimeout(run, 300);
    return () => window.clearTimeout(timer);
  }, [speed, skip, paused, sim, sim.round, sim.between, sim.over]);

  const out = sim.over ? sim.outcome() : null;
  // The result goes in the books the moment the fight ends, whatever is clicked next.
  useEffect(() => {
    if (out) onEnd(out);
  }, [!!out]);
  const me = sim.s[mine];
  const opp = sim.s[1 - mine as 0 | 1];
  // What the page shows: the lines up so far, and the fight where the last of them left it.
  const shownN = stage ? Math.min(stage.upTo, sim.log.length) : sim.log.length;
  const shownLog = shownN === sim.log.length ? sim.log : sim.log.slice(0, shownN);
  const last = shownLog[shownLog.length - 1];
  const place = (stage && last && sim.whereAt(last)) || sim.whereNow();
  const posText =
    place.pos === "ground"
      ? `${sim.s[place.top].name} on top · ${GPOS_NAME[place.gpos]}`
      : place.pos === "clinch"
        ? `Clinch · ${sim.s[place.ctrl].name} in control${place.fence >= 0 ? " on the fence" : ""}`
        : place.fence >= 0
          ? `${sim.s[place.fence as 0 | 1].name} backed onto the fence`
          : [RANGE_NAMES.long, RANGE_NAMES.mid, RANGE_NAMES.inside][place.range];
  const move = (s: Shout) => {
    if (fighterMode) {
      if (!sim.act(mine, s)) toast("Too dazed to do it yet.", "bad");
    } else {
      const ok = sim.shout(mine, s);
      toast(ok ? "The message got through." : "Lost in the noise.", ok ? "good" : "bad");
    }
    tick();
  };
  const doing = Object.entries(me.shouts) as [ShoutGroup, Shout][];
  const edge0 = sim.roundEdge(0);
  const clearShout = (g: ShoutGroup) => {
    sim.clearShout(mine, g);
    tick();
  };
  const help = assists(w);
  const nextRound = () => {
    // Easy: the corner puts what it sees into the plan on its own.
    if (help.autoCorner && !fighterMode) {
      let plan = me.base;
      for (const n of sim.cornerNotes(mine)) if (n.shout && !used.includes(n.text)) plan = applyShout(plan, n.shout);
      if (plan !== me.base) sim.setPlan(mine, plan);
    }
    sim.corner(mine, focus);
    sim.nextRound();
    setUsed([]);
    tick();
  };
  const useNote = (sh: Shout, text: string) => {
    sim.setPlan(mine, applyShout(me.base, sh));
    setUsed((u) => [...u, text]);
    tick();
  };
  const roundLead = sim.cards.length ? sim.scoreDiff(me) : 0;
  const rounds = sim.s[0].rs.map((r, k) => [r, sim.s[1].rs[k]] as [RoundStat, RoundStat]);
  const fit = useBroadcastFit(!overNow);
  const rcards = sim.cards.map((r) => r.map(([x, y]) => `${x}-${y}`));
  const justEnded = betweenNow ? sim.round : 0;
  const notes = betweenNow && !overNow ? sim.cornerNotes(mine) : [];
  /** The result as the page shows it: once the last line is up. */
  const shownOut = overNow ? out : null;

  return (
    <div className="stack">
      {resumed && paused && !sim.over && !sim.between && (
        <div className="sn-strip calm fn-resume" role="status">
          <b>Paused</b>
          <span className="sn-why">The fight waited for you: round {sim.round}, {clock(Math.max(0, sim.roundSec - sim.t))} left.</span>
          <button className="btn sm primary" onClick={togglePause}>Resume the fight</button>
        </div>
      )}
      {fit.mini && !overNow && (
        <MiniBar sim={sim} t={shownT} rounds={rounds} onTop={() => fit.ref.current?.scrollIntoView({ behavior: "smooth", block: "start" })} />
      )}
      <section className="broadcast" aria-label="Live fight" ref={fit.ref}>
        <div className="scorebug" ref={fit.bugRef}>
          <FighterMeters sim={sim} i={0} />
          <div className="mid">
            <div className="rd">{sim.ot && sim.round > sim.scheduled ? "Extra round" : `Round ${sim.round} of ${sim.rounds}`}</div>
            <div className="clock">{clock(Math.max(0, sim.roundSec - shownT))}</div>
            <div className="clock-bar" aria-hidden="true"><i style={{ width: `${clamp(shownT / sim.roundSec, 0, 1) * 100}%` }} /></div>
            {sim.roundSec !== 300 && <div className="rd-fmt">{Math.round(sim.roundSec / 60)}-minute rounds{PROMOTIONS[b.promo].tier === "amateur" ? " · amateur rules" : ""}</div>}
            <div className="pos">
              {shownOut ? (shownOut.method === "DEC" || shownOut.method === "DRAW" ? "To the judges" : `Stopped · ${roundShort(shownOut)} ${clock(shownOut.time)}`) : betweenNow ? (sim.ot && sim.round === sim.scheduled ? "Level: an extra round" : `End of round ${sim.round}`) : posText}
              {!shownOut && !betweenNow && place.pos === "ground" && sim.pos === "ground" && groundDoing(sim) && <small>{groundDoing(sim)}</small>}
            </div>
            {!overNow && !betweenNow && (
              <div className="edge" title="Who is winning this round, as the corners see it">
                <div className="edge-bar"><i style={{ width: `${50 + edge0 * 50}%` }} /></div>
                <div className="edge-t">{Math.abs(edge0) < 0.15 ? "Round even" : `${sim.s[edge0 > 0 ? 0 : 1].name} winning the round`}</div>
                <div className="edge-t wp-t" title="The chance to win from here, from the line, the cards and the state of both fighters">Chance to win <b>{Math.round(sim.winNow() * 100)}–{100 - Math.round(sim.winNow() * 100)}</b></div>
              </div>
            )}
          </div>
          <FighterMeters sim={sim} i={1} />
        </div>
        <div className="bc-stage">
        <Octagon sim={sim} place={place} n={shownN} listen={sound.listen} label={shownOut ? (shownOut.method === "DEC" || shownOut.method === "DRAW" ? "To the judges" : "Stopped") : betweenNow ? `End of round ${sim.round}` : posText} />
        <div className="bc-mid">
        <div key={shownOut ? "out" : shownN} className={`bc-now${last?.side !== undefined ? ` s${last.side}` : ""}${last?.big ? " big" : ""}${shownOut ? " finish" : ""}`} aria-live="polite">
          {shownOut && <span className="bc-flag">{FINISH_FLAG[shownOut.method] ?? (shownOut.method === "DRAW" ? "Draw" : "Decision")}</span>}
          <span>
            {shownOut && !FINISH_FLAG[shownOut.method]
              ? `${shownOut.winner ? `${fullName(shownOut.winner === "a" ? w.fighters[b.a] : w.fighters[b.b])} wins` : "A draw"}: ${methodPhrase(shownOut.method, shownOut.detail)}${shownOut.cards ? ` (${shownOut.cards.map(([x, y]) => `${x}-${y}`).join(", ")})` : ""}.`
              : last ? last.text : "The referee brings them to the centre. Touch gloves…"}
          </span>
        </div>
        {!shownOut && <LiveMoments sim={sim} log={shownLog} t={shownT} />}
        </div>
        <BcStats sim={sim} rounds={rounds} />
        </div>
        <div className="bc-ctrl fn-ctrl">
          <div className="fn-ctrl-g" role="group" aria-label="Fight speed">
            <Seg value={speed} onChange={pick} options={SPEEDS} />
            {betweenNow && !overNow ? (
              // Between rounds the bell is the next step: start it from where the eye already is.
              <button className="btn sm primary" onClick={nextRound}>{sim.ot && sim.round === sim.scheduled ? "Start the extra round" : `Start round ${sim.round + 1}`}</button>
            ) : (
              <button className="btn sm" onClick={() => setSkip(true)} disabled={sim.over || sim.between || skip} title="Run this round to the bell. The next round goes back to your speed.">Skip to the bell</button>
            )}
            <button className={`btn sm${paused ? " primary" : ""}`} onClick={togglePause} disabled={sim.over || sim.between}>{paused ? "Resume" : "Pause"}</button>
          </div>
          <div className="fn-ctrl-g" role="group" aria-label="Corner calls">
            <span className="fn-ctrl-l">Corner calls</span>
            <Seg value={callMode} onChange={pickMode} options={CALL_MODES} />
          </div>
        </div>
      </section>

      {!overNow && !betweenNow && (
        <div className="fn-grid">
          <div className="fn-main">
            <PlayByPlay log={shownLog} live roundSec={sim.roundSec} />
          </div>
          <aside className="fn-side" aria-label="Your corner">
            <div className="fn-calls" aria-live="polite" aria-label="Corner calls">
              <div className="fn-calls-h">
                <span>{fighterMode ? "Your corner" : "Assistant coach"}</span>
                <span>{callMode === "ask" ? "Keys 1 to 3 answer" : callMode === "follow" ? "Following the corner" : "Fighting on instinct"}</span>
              </div>
              {cards.length ? (
                cards.map((c) => <CallView key={c.id} c={c} roundSec={sim.roundSec} fighterMode={fighterMode} onChoose={(k) => choose(c, k)} />)
              ) : (
                <div className="bc-calls-idle">
                  {callMode === "ask"
                    ? `Watching the fight. Calls appear here and the fight keeps going: pick one, or let ${fighterMode ? "your" : "the fighter's"} instinct decide.`
                    : callMode === "follow"
                      ? "Every call is acted on as it comes."
                      : `${fighterMode ? "You fight" : "The fighter fights"} on instinct; the calls still show in the play by play.`}
                </div>
              )}
              {doing.length > 0 && (
                <div className="bc-doing">
                  <span>Doing now</span>
                  {doing.map(([g, sh]) => (
                    <button key={g} className="chip" onClick={() => clearShout(g)} title="Stop doing this">{forOpponent(SHOUT_BY_ID[sh].label, opp.f.sex).replace(/!$/, "")} <b aria-hidden="true">×</b></button>
                  ))}
                </div>
              )}
            </div>
            <div className="panel fn-tabs">
              <div className="fn-tabbar">
                <Seg value={sideTab} onChange={setSideTab} options={[{ v: "moves", label: fighterMode ? "Your moves" : "Corner" }, { v: "stats", label: "Stats" }, { v: "read", label: "The read" }]} />
              </div>
              <div className="panel-b">
                {sideTab === "moves" && (
                  <>
                    <p className="tiny dim" style={{ marginBottom: 10 }}>
                      {fighterMode ? "Change what you do at any moment; the fight goes on. One from each group, for the rest of the round; click an active one to stop." : "One instruction from each group, for the rest of the round. Discipline decides whether it's heard."}
                    </p>
                    <div className="shout-groups">
                      {SHOUT_GROUPS.map((g) => (
                        <div className="shout-group" key={g.id}>
                          <div className="label">{g.label}</div>
                          <div className="row tight wrap">
                            {SHOUTS.filter((s) => s.group === g.id).map((s) => {
                              const on = me.shouts[g.id] === s.id;
                              return (
                                <button key={s.id} className={`btn sm${on ? " on" : ""}`} title={forOpponent(s.desc, opp.f.sex)} aria-pressed={on} onClick={() => (on ? clearShout(g.id) : move(s.id))}>{forOpponent(s.label, opp.f.sex)}</button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {sideTab === "stats" && (
                  <>
                    <FightWin sim={sim} height={110} narrow />
                    <LiveStats a={sim.s[0].f} b={sim.s[1].f} rounds={rounds} sim={sim} />
                  </>
                )}
                {sideTab === "read" && <ReadBody sim={sim} mine={mine} />}
              </div>
            </div>
          </aside>
        </div>
      )}

      {betweenNow && !overNow && (
        <div className="grid">
          <div className="c5 stack">
            <Panel title={`After round ${justEnded}`} className="gold">
              {rounds[justEnded - 1] && (() => {
                const [ra, rb] = rounds[justEnded - 1];
                const mineR = mine === 0 ? ra : rb;
                const oppR = mine === 0 ? rb : ra;
                return (
                  <div className="tiles corner-tiles">
                    <Tile k="Strikes landed" v={`${mineR.sigL}–${oppR.sigL}`} tone={mineR.sigL > oppR.sigL + 2 ? "good" : oppR.sigL > mineR.sigL + 2 ? "bad" : undefined} s="you – them, this round" />
                    <Tile k="Takedowns" v={`${mineR.tdL}–${oppR.tdL}`} tone={mineR.tdL > oppR.tdL ? "good" : oppR.tdL > mineR.tdL ? "bad" : undefined} s={mineR.kd || oppR.kd ? `knockdowns ${mineR.kd}–${oppR.kd}` : "this round"} />
                    <Tile k="The cards" v={roundLead > 0.5 ? "Ahead" : roundLead < -0.5 ? "Behind" : "Close"} tone={roundLead > 0.5 ? "good" : roundLead < -0.5 ? "bad" : "warn"} s="as the corner sees it" />
                    <Tile k="Gas tank" v={`${Math.round(me.sta)}%`} tone={me.sta < 35 ? "bad" : me.sta < 55 ? "warn" : undefined} s={`head ${Math.round(me.head)}% · body ${Math.round(me.body)}%`} />
                  </div>
                );
              })()}
              <p className="small" style={{ marginBottom: 10 }}>{roundSummary(sim.s[0].f, sim.s[1].f, rounds[justEnded - 1], rcards[justEnded - 1])}</p>
              <p>
                {roundLead > 0.5 ? "The corner thinks you're ahead on the cards." : roundLead < -0.5 ? "The corner thinks you're behind on the cards." : "It's close on the cards."} Gas tank {Math.round(me.sta)}%, head {Math.round(me.head)}%, body {Math.round(me.body)}%, legs {Math.round(me.legs)}%{me.cut ? `, cut level ${me.cut}` : ""}.
              </p>
              <FightWin sim={sim} height={96} narrow />
              <GuideMark at="corner" value={[focus, used.length, me.base]}>
              <div className="label" style={{ margin: "12px 0 6px" }}>What the corner sees</div>
              {!help.cornerTips && <p className="tiny dim" style={{ margin: "0 0 6px" }}>On this difficulty the corner tells you what it sees, not what to do: change the plan yourself.</p>}
              <ul className="corner-notes">
                {notes.map((n, i) => (
                  <li key={i}>
                    <span>{n.text}</span>
                    {n.shout && help.cornerTips && (used.includes(n.text) ? <span className="badge">In the plan</span> : help.autoCorner && !fighterMode ? <span className="badge">Goes in next round</span> : <button className="btn sm" onClick={() => useNote(n.shout!, n.text)}>Use it</button>)}
                  </li>
                ))}
              </ul>
              {me.cut >= 2 && (
                <div className="sn-strip" style={{ margin: "10px 0" }} role="status">
                  <b>The doctor is looking</b>
                  <span className="sn-why">{me.cut >= 3 ? "That cut is bad: the doctor could stop it right now, and another round of it likely will. Spend the minute on the cut." : "The cut is getting worse. The cutman needs the minute, or the doctor will be in next time."}</span>
                </div>
              )}
              {sim.canClaimFoul(mine) && (
                <div className="sn-strip" style={{ margin: "10px 0" }} role="status">
                  <b>Fouled</b>
                  <span className="sn-why">{sim.round < (sim.rounds >= 5 ? 3 : 2) ? "It was accidental, so the rules give a way out: say it's no good, and the fight is a no contest. Fight on, and the foul is still in the body." : "It was accidental, and past halfway: say it's no good, and it goes to the judges' cards as they stand, a technical decision."}</span>
                </div>
              )}
              <div className="small dim" style={{ margin: "12px 0 6px" }}>Use the minute for</div>
              <Seg value={focus} onChange={setFocus} options={[{ v: "recover", label: "Breathing" }, { v: "cut", label: "The cut" }, { v: "head", label: "Clear the head" }, { v: "tactics", label: "Tactics" }]} />
              </GuideMark>
              <div className="row" style={{ marginTop: 14 }}>
                <button className="btn primary lg" onClick={nextRound}>{sim.ot && sim.round === sim.scheduled ? "Start the extra round" : `Start round ${sim.round + 1}`}</button>
                {sim.canClaimFoul(mine) && (
                  <button className="btn" onClick={() => { const nc = sim.round < (sim.rounds >= 5 ? 3 : 2); if (window.confirm(nc ? "Tell the doctor it's no good? The fight ends as a no contest." : "Tell the doctor it's no good? The fight goes to the judges' cards: a technical decision.")) { sim.claimFoul(mine); tick(); } }} title="After an accidental foul a fighter who can't go on ends the fight: a no contest early, the cards after halfway">{sim.round < (sim.rounds >= 5 ? 3 : 2) ? "Can't go on: no contest" : "Can't go on: to the cards"}</button>
                )}
                {(me.head < 40 || me.cut >= 3 || roundLead <= -2) && (
                  <button className="btn danger" onClick={() => { if (window.confirm("Stop the fight? It goes in the books as a TKO loss (corner stoppage).")) { sim.towel(mine); tick(); } }} title="Stop the fight from the corner: a TKO loss, and a fighter who lives to fight again">Throw in the towel</button>
                )}
              </div>
            </Panel>
            <Panel title="The read" hint="Where each fighter is guarding. The guard follows what they get hit with.">
              <ReadBody sim={sim} mine={mine} />
            </Panel>
          </div>
          <div className="c7">
            <PlanEditor compact plan={me.base} me={me.f} onChange={(p) => { sim.setPlan(mine, p); tick(); }} />
          </div>
        </div>
      )}

      {out && overNow && (
        <>
        <section className={`result-hero${out.winner === null ? " even" : (out.winner === "a" ? 0 : 1) === mine ? " won" : " lost"}`} aria-label="Result">
          <div className="rh-top">
            <span className="rh-eyebrow">{out.winner === null ? (out.method === "NC" ? "No contest" : "Draw") : (out.winner === "a" ? 0 : 1) === mine ? "Victory" : "Defeat"}</span>
            {out.shape && <span className="rh-shape" title={FIGHT_SHAPES[out.shape].line}>{FIGHT_SHAPES[out.shape].name}</span>}
          </div>
          <div className="rh-name">
            {out.winner ? fullName(out.winner === "a" ? w.fighters[b.a] : w.fighters[b.b]) : out.method === "NC" ? "No contest" : "A draw"}
          </div>
          <div className="rh-how">
            {methodText(out.method, out.detail)}
            {out.method !== "DEC" && out.method !== "DRAW" && out.method !== "NC" ? <> · {out.round > sim.scheduled ? "Extra round" : `Round ${out.round}`}, {clock(out.time)}</> : null}
          </div>
          {(() => {
            const t = totals(rounds);
            const A = t[0];
            const B = t[1];
            return rounds.length > 0 && (
              <div className="tt rh-tape">
                <div className="tt-row head"><div className="v a"><b>{sim.s[0].name}</b></div><div className="k" /><div className="v b"><b>{sim.s[1].name}</b></div></div>
                <TapeRow label="Strikes landed" a={A.sigL} b={B.sigL} d={A.sigL - B.sigL} />
                <TapeRow label="Knockdowns" a={A.kd} b={B.kd} d={A.kd - B.kd} />
                <TapeRow label="Takedowns" a={`${A.tdL} of ${A.tdA}`} b={`${B.tdL} of ${B.tdA}`} d={A.tdL - B.tdL} />
                <TapeRow label="Control" a={clock(A.ctrl)} b={clock(B.ctrl)} d={A.ctrl - B.ctrl} />
              </div>
            );
          })()}
        </section>
        <Panel title="Result" className="gold">
          <p className="muted" style={{ marginTop: 0 }}>
            {methodText(out.method, out.detail)}
            {out.method !== "DEC" && out.method !== "DRAW" ? `, round ${out.round} at ${clock(out.time)} (${clock(Math.max(0, sim.roundSec - out.time))} left on the clock)` : ""}
            {out.cards ? `. ${out.method === "DEC" || out.method === "DRAW" ? "Judges" : "Cards at the stoppage"}: ${out.cards.map(([x, y]) => `${x}-${y}`).join(", ")}` : ""}.
          </p>
          {out.shape && <p className="small" style={{ marginTop: 8 }}><span className="label">{FIGHT_SHAPES[out.shape].name}</span> {FIGHT_SHAPES[out.shape].line}</p>}
          <p className="small" style={{ marginTop: 8 }}>{boothCall(w, b, { winner: out.winner, method: out.method, detail: out.detail, round: out.round, verdict: out.verdict })}</p>
          <FightWin sim={sim} height={100} />
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn primary lg" onClick={onDone}>Continue</button>
            <span className="small dim">The result is in the books.</span>
          </div>
        </Panel>
        </>
      )}

      {(betweenNow || overNow) && rounds.length > 0 && (
        <div className="panel"><div className="panel-b">
          <FightReport data={{ a: sim.s[0].f, b: sim.s[1].f, rounds, rcards, jt: sim.judgeLeanings(), jn: officialsFor(w, b)?.judges.map((j) => surnameOf(j.name)), log: out ? sim.log : undefined, winner: out?.winner, method: out?.method, detail: out?.detail, endRound: out?.round, endTime: out?.time, roundSec: sim.roundSec, ot: sim.ot && sim.round > sim.scheduled }} title={out ? "Fight report" : "The fight so far"} />
        </div></div>
      )}

      {(betweenNow || overNow) && <PlayByPlay log={sim.log} live={false} roundSec={sim.roundSec} />}
    </div>
  );
}

type FeedFilter = "all" | "key" | "corner";
const KEY_KINDS = new Set(["kd", "rock", "finish", "read", "sub", "td", "pass", "sweep", "cut", "state", "call", "foul"]);

/** The play by play, in order with the newest line at the bottom, timed on the scorebug's clock (time left in the round). */
function PlayByPlay({ log, live, roundSec }: { log: FightLogLine[]; live: boolean; roundSec: number }) {
  const [filter, setFilter] = useState<FeedFilter>("all");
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
  const keep = (l: FightLogLine) => l.kind !== "round" && (filter === "all" || (filter === "key" ? !!l.big || KEY_KINDS.has(l.kind ?? "") : l.kind === "call" || l.kind === "corner"));
  const byRound = new Map<number, FightLogLine[]>();
  for (const l of log) {
    if (!keep(l)) continue;
    const list = byRound.get(l.r) ?? [];
    list.push(l);
    byRound.set(l.r, list);
  }
  const order = [...byRound.entries()];
  return (
    <Panel title="Play by play" acts={<Seg value={filter} onChange={setFilter} options={[{ v: "all", label: "All" }, { v: "key", label: "Key moments" }, { v: "corner", label: "Corners" }]} />} flush>
      <div className="feed-wrap">
      <div className={`feed${live ? " live" : ""}`} ref={feedRef} onScroll={live ? onScroll : undefined}>
        {order.map(([r, lines]) => (
          <div key={r} className="feed-round">
            <div className="feed-r">Round {r}</div>
            {lines.map((l, i) => (
              <div key={i} className={`line${l.big ? " big" : ""}${l.side !== undefined ? ` s${l.side}` : ""}${l.kind === "finish" ? " finish" : ""}${l.kind === "read" ? " read" : ""}${l.kind === "corner" ? " corner" : ""}${l.kind === "call" ? " mine" : ""}${l.kind === "miss" ? " miss" : ""}`}>
                <span className="t">{clock(Math.max(0, roundSec - l.t))}</span>
                <span>{l.text}</span>
              </div>
            ))}
          </div>
        ))}
        {!order.length && <div className="empty">{log.length ? "Nothing like that yet." : "The referee brings them to the centre. Touch gloves…"}</div>}
      </div>
      {live && !follow && <button className="feed-jump" onClick={() => setFollow(true)}>Latest ↓</button>}
      </div>
    </Panel>
  );
}

/** The numbers while they fight: this round or the whole fight. */
function LiveStats({ a, b, rounds, sim }: { a: Fighter; b: Fighter; rounds: [RoundStat, RoundStat][]; sim: FightSim }) {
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

/** Where both fighters are guarding, and what that leaves open. */
function ReadBody({ sim, mine }: { sim: FightSim; mine: 0 | 1 }) {
  const me = sim.s[mine];
  const opp = sim.s[1 - mine as 0 | 1];
  const rows = (i: 0 | 1, who: string) => {
    const s = sim.s[i];
    const open = sim.openness(s);
    return (
      <div className="read-block">
        <div className="read-who">{who}</div>
        {ZONES.map((z, k) => (
          <div key={z} className="read-row">
            <span>{z}</span>
            <div className="bar thin"><i style={{ width: `${Math.round(s.read[k] * 100)}%` }} /></div>
            <b>{Math.round(s.read[k] * 100)}%</b>
            <em className={open[k] > 1.1 ? "open" : open[k] < 0.88 ? "shut" : ""}>{open[k] > 1.1 ? "Open" : open[k] < 0.88 ? "Covered" : ""}</em>
          </div>
        ))}
      </div>
    );
  };
  const open = sim.openness(opp);
  const best = [0, 1, 2].sort((x, y) => open[y] - open[x])[0];
  return (
    <>
      {rows((1 - mine) as 0 | 1, `${opp.name} is guarding`)}
      {rows(mine, `${me.name} is guarding`)}
      <p className="small" style={{ marginTop: 8 }}>
        {open[best] > 1.1 ? <>The <b>{ZONES[best].toLowerCase()}</b> {best === 2 ? "are" : "is"} open on {opp.name}. "Find the opening" goes there by itself.</> : `${opp.name}'s guard is balanced: mixing it up keeps it that way.`}
      </p>
    </>
  );
}

function FighterMeters({ sim, i }: { sim: FightSim; i: 0 | 1 }) {
  const s = sim.s[i];
  const m = (label: string, v: number, kind?: "red" | "gold" | "info" | "warn") => (
    <div className="meter">
      <div className="lbl"><span>{label}</span><span>{Math.round(v)}</span></div>
      <Bar v={v} kind={kind} />
    </div>
  );
  const kd = s.rs.reduce((a, r) => a + r.kd, 0);
  return (
    <div className={`side ${i === 0 ? "a" : "b"}`}>
      <div className={`nm${s.name.length > 15 ? " xlong" : s.name.length > 11 ? " long" : ""}`} title={fullName(s.f)}>{s.name}</div>
      <div className="rec">{recordText(s.f)} {s.stun > 0 && <span className="hurt">Hurt</span>}</div>
      <div className="meters">
        {m("Gas tank", s.sta, s.sta < 35 ? "red" : s.sta < 55 ? "warn" : undefined)}
        {m("Head", s.head, s.head < 40 ? "red" : s.head < 65 ? "warn" : "info")}
      </div>
      <div className="bodyrow">
      <BodyFig head={s.head} body={s.body} legs={s.legs} flip={i === 1} />
      <div className="bodymap">
        <span title="Body">Body {Math.round(s.body)}</span>
        <span title="Legs">Legs {Math.round(s.legs)}</span>
        {kd > 0 && <span>KD {kd}</span>}
        {s.ded.reduce((a, b) => a + b, 0) > 0 && <span className="pts-off" title="Points taken away by the referee">-{s.ded.reduce((a, b) => a + b, 0)} pt</span>}
        {s.cut > 0 && <span>Cut {s.cut}</span>}
      </div>
      </div>
    </div>
  );
}

/** One call from the corner: what they see, the choices, and the time to answer. */
function CallView({ c, roundSec, fighterMode, onChoose }: { c: CallCard; roundSec: number; fighterMode: boolean; onChoose: (k: number) => void }) {
  return (
    <div className={`call ${c.state}${c.urgent ? " urgent" : ""}${c.good === true ? " good" : c.good === false ? " bad" : ""}`}>
      <div className="call-h">
        <span>{c.state === "info" ? "Corner" : fighterMode ? "Your corner" : "Assistant coach"}</span>
        {c.urgent && c.state === "open" && <b>Now</b>}
        <span className="t">{clock(Math.max(0, roundSec - c.t))}</span>
      </div>
      <div className="call-text">{c.text}</div>
      {c.state === "open" ? (
        <div className="call-opts">
          {c.options.map((o, k) => (
            <button key={k} className={`btn sm${o.primary ? " primary" : ""}`} onClick={() => onChoose(k)}>
              <kbd>{k + 1}</kbd>
              {o.label}
            </button>
          ))}
        </div>
      ) : c.result ? (
        <div className="call-res">{c.result}</div>
      ) : null}
      {c.state === "open" && <div className="call-timer" aria-hidden="true"><i style={{ width: `${Math.max(0, (c.left / c.ttl) * 100)}%` }} /></div>}
    </div>
  );
}

/**
 * What's going on down there, under the position: the fighter on top riding, passing,
 * hitting or going for a submission, or the one underneath working up, after a sweep,
 * attacking off the back or tying up. Worded for the position: with the back taken
 * there's no guard to sweep or strike from, so it's turning in and fighting the hands,
 * and a pass that worked says where it got to.
 */
function groundDoing(sim: FightSim): string {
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
    sub: `going for ${/^[aeiou]/i.test(sub) ? "an" : "a"} ${sub}`,
    up: "working back up",
    sweep: on ? "after the sweep" : open ? "looking for the sweep" : at === "back" ? "looking to turn in" : "looking for the reversal",
    strike: open ? "striking off the back" : at === "back" ? "striking back" : "striking from underneath",
    tie: at === "back" ? "fighting the hands" : "tying up the arms",
  };
  return `${on ? "" : `${sim.s[g.i].name} `}${what[g.k]}`;
}

/**
 * The broadcast's height as a CSS variable, so the play by play and the side column take the rest
 * of the window and the whole fight fits on one screen; and whether the scorebug has scrolled out
 * of view, so a slim bar can stand in for it. On the first bell the page brings the broadcast up.
 */
function useBroadcastFit(live: boolean) {
  const ref = useRef<HTMLElement | null>(null);
  const bugRef = useRef<HTMLDivElement | null>(null);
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
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el || !live) return;
    // Up to the top of the window, under the bars, once: the fight then fits below it.
    const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--bar-h")) || 56;
    const top = el.getBoundingClientRect().top + window.scrollY - bar - 12;
    if (Math.abs(window.scrollY - top) > 40) window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, []);
  useEffect(() => {
    const bug = bugRef.current;
    if (!bug || !live) {
      setMini(false);
      return;
    }
    const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--bar-h")) || 56;
    // Once less than 40% of the scorebug shows, the slim bar takes over.
    const io = new IntersectionObserver(([e]) => setMini(e.intersectionRatio < 0.4), { rootMargin: `-${bar}px 0px 0px 0px`, threshold: [0, 0.2, 0.4, 0.6, 1] });
    io.observe(bug);
    return () => io.disconnect();
  }, [live]);
  return { ref, bugRef, mini };
}

/** The numbers that tell the fight, beside the call: strikes, takedowns, knockdowns, control, the whole fight so far and this round. */
function BcStats({ sim, rounds }: { sim: FightSim; rounds: [RoundStat, RoundStat][] }) {
  const t = totals(rounds);
  const r = rounds[rounds.length - 1];
  const row = (k: string, a: number, b: number, fa: string, fb: string, ra?: string, rb?: string) => (
    <div className="bcs-row" key={k}>
      <span className={`v a${a > b ? " on" : ""}`}>{fa}{ra !== undefined && <small>{ra}</small>}</span>
      <span className="k">{k}</span>
      <span className={`v b${b > a ? " on" : ""}`}>{fb}{rb !== undefined && <small>{rb}</small>}</span>
    </div>
  );
  const A = t[0];
  const B = t[1];
  return (
    <div className="bc-stats" aria-label="The fight in numbers">
      <div className="bcs-h">
        <span className="a">{sim.s[0].name}</span>
        <span>{rounds.length ? `Fight · R${rounds.length}` : "The numbers"}</span>
        <span className="b">{sim.s[1].name}</span>
      </div>
      {row("Strikes landed", A.sigL, B.sigL, String(A.sigL), String(B.sigL), r ? ` ${r[0].sigL}` : undefined, r ? ` ${r[1].sigL}` : undefined)}
      {row("Takedowns", A.tdL, B.tdL, `${A.tdL}/${A.tdA}`, `${B.tdL}/${B.tdA}`)}
      {row("Knockdowns", A.kd, B.kd, String(A.kd), String(B.kd))}
      {row("Control", A.ctrl, B.ctrl, clock(A.ctrl), clock(B.ctrl))}
      <div className="bcs-foot">Small figures: this round</div>
    </div>
  );
}

/** The scorebug in one slim line, pinned under the top bar while the big one is scrolled away. */
function MiniBar({ sim, t, rounds, onTop }: { sim: FightSim; t: number; rounds: [RoundStat, RoundStat][]; onTop: () => void }) {
  const tot = totals(rounds);
  const side = (i: 0 | 1) => {
    const x = sim.s[i];
    return (
      <div className={`mb-side ${i ? "b" : "a"}`}>
        <b>{x.name}</b>
        <span className="mb-m" title={`Gas tank ${Math.round(x.sta)}`}><i style={{ width: `${clamp(x.sta, 0, 100)}%` }} className={x.sta < 35 ? "bad" : x.sta < 55 ? "warn" : ""} /></span>
        <span className="mb-m head" title={`Head ${Math.round(x.head)}`}><i style={{ width: `${clamp(x.head, 0, 100)}%` }} className={x.head < 40 ? "bad" : x.head < 65 ? "warn" : ""} /></span>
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
