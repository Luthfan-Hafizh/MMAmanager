// Your fight, watched as it happens: the exchanges at the speed you pick, each line with its sounds,
// the corner's calls while it goes on and the minute between the rounds. How it looks is broadcast.tsx,
// corner.tsx and after.tsx; what drives it is here.

import { useEffect, useReducer, useRef, useState } from "react";
import { noteFault } from "../../core/faults";
import { clock } from "../../core/time";
import { clamp } from "../../core/util";
import { PROMOTIONS } from "../../data/promotions";
import { GPOS_NAME, type CornerCall, type CornerFocus, type FightOutcome, type LiveAdvice } from "../../engine/sim";
import { applyShout, forOpponent, SHOUT_GROUPS, SHOUTS, type Shout, type ShoutGroup } from "../../engine/plan";
import { RANGE_NAMES } from "../../engine/range";
import type { Bout, RoundStat, World } from "../../model/types";
import { assists } from "../../career/difficulty";
import { cornerEye } from "../../career/staff";
import { twistCorner } from "../../career/twists";
import { quickSim } from "../../sim/advance";
import { keepLive, liveFight } from "../../state/live";
import { toast } from "../../state/store";
import { Panel, Seg } from "../components";
import { screenEnd, screenMs, useFightSound, type Screen } from "../fightsound";
import { Octagon } from "../octagon";
import { voiceOf } from "../voice";
import { AfterBell } from "./after";
import { Call, FightWin, groundDoing, LiveStats, MiniBar, Moments, Numbers, PlayByPlay, ReadBody, Scoreboard, useBroadcastFit, type CallCard } from "./broadcast";
import { Stool, StoolMore } from "./corner";
import { Icons } from "../icons";
import { go } from "../router";
import { SoundToggle } from "../Sound";
import { FullButton } from "../frame/side";
import { isBeltFight, stakeFor } from "../../world/belts";
import { DIVISIONS } from "../../data/divisions";
import { goodNow } from "./good";

type Speed = "watch" | "quick" | "fast";
const SPEEDS: { v: Speed; label: string }[] = [
  { v: "watch", label: "Watch" },
  { v: "quick", label: "Quick" },
  { v: "fast", label: "Fast" },
];

/** What happens to the corner's calls: you choose, the corner decides, or the fighter's instinct does. */
type CallMode = "ask" | "follow" | "instinct";
const CALL_MODES: { v: CallMode; label: string }[] = [
  { v: "ask", label: "Ask me" },
  { v: "follow", label: "Follow the corner" },
  { v: "instinct", label: "Instinct" },
];
export function callModeNow(): CallMode {
  try {
    const m = localStorage.getItem("mma.cornerCalls");
    return m === "follow" || m === "instinct" ? m : "ask";
  } catch {
    return "ask";
  }
}
/** How long a call stays up, urgent and normal, in milliseconds. */
const CALL_TTL: Record<Speed, [number, number]> = { watch: [7000, 11000], quick: [5000, 8000], fast: [2600, 3600] };

/** How good the head coach's eye is: it decides how sharp the corner's calls are. */
export function coachEye(w: World, b: Bout, mine: 0 | 1): number {
  // A stand-in corner, or a head coach out of sorts, sees less (career/twists.ts).
  // A head coach of your own reads it with his Tactics (career/staff.ts).
  return clamp(cornerEye(w, w.fighters[mine === 0 ? b.a : b.b]) * twistCorner(w, b, mine === 0 ? "a" : "b"), 0.1, 1);
}

/** While a fight is on, the game's menu and bar leave the room: the whole window is the broadcast. */
function useTheatre(): void {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.live = "";
    return () => {
      delete root.dataset.live;
    };
  }, []);
}

/** The line over the broadcast: the way out (the fight waits), and what this is. */
function Cageside({ w, b }: { w: World; b: Bout }) {
  const ev = w.events[b.ev];
  const mine = w.fighters[b.a].ctrl ? b.a : b.b;
  return (
    <header className="kb-head">
      <button type="button" className="btn sm" onClick={() => go("/home")} title="The fight waits where you leave it"><Icons.arrow /> Leave<span className="sm-hide">, it waits for you</span></button>
      <p><b>{ev?.name}</b> {[isBeltFight(b) ? stakeFor(w, b, mine, true) : DIVISIONS[b.div].name, ev?.venue, ev?.city].filter(Boolean).join(" · ")}</p>
      <span><SoundToggle settingsHref="#/settings" /><FullButton /></span>
    </header>
  );
}

export function LiveFight({ w, b, onEnd, onDone }: { w: World; b: Bout; onEnd: (o: FightOutcome) => void; onDone: () => void }) {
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
  /** After a decision: the judges' cards have been read out. */
  const [heard, setHeard] = useState(false);
  const [focus, setFocus] = useState<CornerFocus>("recover");
  const [used, setUsed] = useState<string[]>([]);
  const [sideTab, setSideTab] = useState<"stats" | "read">("stats");
  const [group, setGroup] = useState<ShoutGroup>("pace");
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
  const out = sim.over ? sim.outcome() : null;
  const sound = useFightSound(sim, mine, paused, shownT, b.kind === "title" || b.kind === "vacant" || b.kind === "interim", { between: betweenNow, over: overNow, told: heard || !["DEC", "DRAW"].includes(out?.method ?? "") });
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
    // The fight breaking on screen doesn't leave you in front of a clock that stands still: the result is worked out at once.
    const run = () => {
      try {
        onward();
      } catch (e) {
        noteFault(w, "a watched fight", e);
        toast("The fight couldn't be shown any further: the result was worked out at once.", "bad");
        onEnd(quickSim(w, b));
        onDone();
      }
    };
    const onward = () => {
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
  const rounds = sim.s[0].rs.map((r, k) => [r, sim.s[1].rs[k]] as [RoundStat, RoundStat]);
  const fit = useBroadcastFit(!overNow);
  const good = betweenNow || overNow ? [] : goodNow(sim, mine);
  useTheatre();
  const rcards = sim.cards.map((r) => r.map(([x, y]) => `${x}-${y}`));

  const coach = fighterMode ? voiceOf(w, "Head coach") : { name: "The corner", initials: "CO", color: "var(--p-coach)" };
  // The question that waits first; without one, what became of the last two.
  const asked = cards.filter((c) => c.state === "open");
  const calls = asked.length ? asked.slice(0, 1) : cards.slice(0, 2);
  const bell = sim.ot && sim.round === sim.scheduled ? "Start the extra round" : `Start round ${sim.round + 1}`;

  // The last line is up and read: the result has the page to itself.
  if (overNow && out) return <AfterBell w={w} b={b} sim={sim} out={out} rounds={rounds} onTold={() => setHeard(true)} onDone={onDone} />;

  return (
    <>
      <Cageside w={w} b={b} />
      {fit.mini && <MiniBar sim={sim} t={shownT} rounds={rounds} onTop={() => fit.ref.current?.scrollIntoView({ behavior: "smooth", block: "start" })} />}
      <section className="band kb" aria-label="Live fight" ref={fit.ref}>
        <div className="wrap">
          {resumed && paused && !sim.over && !sim.between && (
            <div className="kb-back" role="status">
              <p><b>The fight waited for you.</b> Round {sim.round}, {clock(Math.max(0, sim.roundSec - sim.t))} left.</p>
              <button className="btn sm primary" onClick={togglePause}>Resume the fight</button>
            </div>
          )}
          <Scoreboard
            sim={sim}
            t={shownT}
            live={!betweenNow}
            amateur={PROMOTIONS[b.promo].tier === "amateur"}
            mine={fighterMode ? mine : undefined}
            status={betweenNow ? (sim.ot && sim.round === sim.scheduled ? "Level: an extra round" : `End of round ${sim.round}`) : undefined}
            bugRef={fit.bugRef}
          />
          {betweenNow ? (
            <Stool sim={sim} mine={mine} rounds={rounds} coach={coach} fighterMode={fighterMode} help={help} used={used} onUse={useNote} focus={focus} setFocus={setFocus} bell={bell} onBell={nextRound} onChange={tick} />
          ) : (
            <div className="kb-stage">
              <Octagon sim={sim} marks={[w.fighters[b.a].surname, w.fighters[b.b].surname]} place={place} n={shownN} listen={sound.listen} label={posText}>
                {place.pos === "ground" && sim.pos === "ground" ? groundDoing(sim) : ""}
              </Octagon>
              <div className="kb-mid">
                <div key={shownN} className={`kb-now${last?.side !== undefined ? ` s${last.side}` : ""}${last?.big ? " big" : ""}`} aria-live="polite">
                  {last ? last.text : "The referee brings them to the centre. Touch gloves…"}
                </div>
                <div className="kb-slot" aria-live="polite" aria-label="Corner calls">
                  {calls.length ? calls.map((c) => <Call key={c.id} c={c} roundSec={sim.roundSec} v={coach} onChoose={(k) => choose(c, k)} />) : <Moments sim={sim} log={shownLog} t={shownT} />}
                </div>
              </div>
              <Numbers sim={sim} rounds={rounds} />
            </div>
          )}
          <div className="kb-ctrl">
            <div role="group" aria-label="Fight speed">
              <Seg value={speed} onChange={pick} options={SPEEDS} />
              {!betweenNow && <button className="btn sm" onClick={() => setSkip(true)} disabled={sim.over || sim.between || skip} title="Run this round to the bell. The next round goes back to your speed.">Skip to the bell</button>}
              {!betweenNow && <button className={`btn sm${paused ? " primary" : ""}`} onClick={togglePause} disabled={sim.over || sim.between}>{paused ? "Resume" : "Pause"}</button>}
            </div>
            <div role="group" aria-label="Corner calls">
              <span>{callMode === "ask" ? "The corner's calls, keys 1 to 3" : "The corner's calls"}</span>
              <Seg value={callMode} onChange={pickMode} options={CALL_MODES} />
            </div>
          </div>
          {!betweenNow && (
            <div className="kb-moves" aria-label={fighterMode ? "Your moves" : "From the corner"}>
              {/* A phone opens one group at a time, so the moves stay under the fight instead of a screen below it. */}
              <div className="kb-groups" role="tablist" aria-label="Moves">
                {SHOUT_GROUPS.map((g) => <button key={g.id} type="button" role="tab" aria-selected={group === g.id} className={group === g.id ? "on" : undefined} onClick={() => setGroup(g.id)}>{g.label}{me.shouts[g.id] && <i aria-label="one chosen" />}</button>)}
              </div>
              {SHOUT_GROUPS.map((g) => (
                <div key={g.id} role="group" aria-label={g.label} className={group === g.id ? "open" : undefined}>
                  <span>{g.label}</span>
                  <div>
                    {SHOUTS.filter((x) => x.group === g.id).map((x) => {
                      const on = me.shouts[g.id] === x.id;
                      return (
                        <button key={x.id} type="button" className={on ? "on" : good.includes(x.id) ? "good" : undefined} title={forOpponent(x.desc, opp.f.sex)} aria-pressed={on} onClick={() => (on ? clearShout(g.id) : move(x.id))}>{forOpponent(x.label, opp.f.sex)}</button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <p>{fighterMode ? "What you do for the rest of the round: one from each column, at any moment; the bright ones suit it now. Press it again to stop." : "Shouted from the corner, for the rest of the round: one from each column; the bright ones suit it now. Discipline decides whether it's heard. Press it again to take it back."}</p>
            </div>
          )}
        </div>
      </section>

      <div className="wrap page-body kb-under">
        {betweenNow ? (
          <StoolMore w={w} b={b} sim={sim} mine={mine} rounds={rounds} rcards={rcards} onChange={tick} />
        ) : (
          <div className="kb-cols">
            <PlayByPlay log={shownLog} live roundSec={sim.roundSec} />
            <Panel title={sideTab === "stats" ? "The numbers" : "The read"} hint={sideTab === "read" ? "Where each of you is guarding: the guard follows what gets hit" : undefined} acts={<Seg value={sideTab} onChange={setSideTab} options={[{ v: "stats", label: "Numbers" }, { v: "read", label: "The read" }]} />}>
              {sideTab === "stats" ? (
                <>
                  <FightWin sim={sim} height={104} />
                  <LiveStats a={sim.s[0].f} b={sim.s[1].f} rounds={rounds} sim={sim} />
                </>
              ) : (
                <ReadBody sim={sim} mine={mine} />
              )}
            </Panel>
          </div>
        )}
      </div>
    </>
  );
}
