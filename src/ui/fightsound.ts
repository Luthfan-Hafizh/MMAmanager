// Fight night's sound, read from the fight as it's shown. Every line is heard the way the engine
// wrote it (engine/sim.ts soundOf): its shots in the order thrown, each by what threw it and where
// it landed (a jab's crack, a body shot's thud, a leg kick's slap, a knee, an elbow, a shot on the
// mat muffled), the misses on the guard, the shin or into the air; then what they did (a
// knockdown's fall, the roar), a takedown's slam, a stuffed shot's sprawl, the tap. A screen of
// several lines is planned once (planScreen): each line shows as its sounds start, one after
// another, inside the time the screen is up, a knockdown after the punch that caused it; the
// octagon moves with the same plan (Fx). Around them: the bell and the referee at each round, the
// clapper with ten seconds left, the "ooh" when a submission is on, boos for a round with nothing
// in it, the crowd rising with the action and the result at the end, once the page shows it.
// Nothing plays for what happened before the page opened.

import { useEffect, useRef } from "react";
import type { FightSim, LineSound, ShotSound } from "../engine/sim";
import type { FightLogLine } from "../model/types";
import { applause, bell, boo, clapper, fall, guard, hit, ooh, pushAmbience, referee, roar, setCrowd, slam, sprawl, sting, tapOut, whoosh } from "../state/sound";

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** How the fight is shown: Fast squeezes the sounds together; `ms` is how long this screen stays up (0: no limit, every line at once). */
export interface SoundPace {
  fast: boolean;
  ms: number;
}

/** What the octagon does with a sound: who threw, who was hit, who went down (ui/octagon.tsx). */
export type Fx =
  | { k: "hit"; by: 0 | 1; p: number; w: ShotSound["w"]; g: boolean }
  | { k: "miss"; by: 0 | 1; how: NonNullable<ShotSound["miss"]> }
  | { k: "slam"; by: 0 | 1; lift: boolean }
  | { k: "sprawl"; by: 0 | 1 }
  | { k: "fall"; who: 0 | 1; ko: boolean }
  | { k: "rock"; who: 0 | 1 }
  | { k: "tap"; who: 0 | 1 };

/** A sound in one screen's plan: when, in seconds from now, and what it is ("hit:kick-leg", "fall", "roar"...). */
export interface Beat {
  at: number;
  what: string;
  play: (at: number) => void;
  /** What the octagon does as it's heard. */
  fx?: Fx;
  /** The line of the screen it belongs to (planScreen). */
  line?: number;
}

/** What the crowd keeps from screen to screen: how worked up it is, the last action, the finish heard. */
export interface Ear {
  energy: number;
  lastAct: number;
  finished: boolean;
}

/** A landed line the engine gave no sound to: one punch. */
const ONE_PUNCH: ShotSound = { w: "punch", z: "head", p: 0.55 };

/** One shot, `at` seconds from now: landed, by what threw it and where; or on the guard, the shin or into the air. */
function shotNow(s: ShotSound, at: number): void {
  if (!s.miss) hit(s.w, s.z, s.p * rand(0.9, 1.05), { ground: s.g, delay: at });
  else if (s.miss === "air") whoosh(at, s.w === "kick");
  else guard(s.miss, { ground: s.g, delay: at });
}

/**
 * One line's sounds, planned from `at`: its shots in the order thrown, then a body on the canvas,
 * then what a big shot did, then the crowd. Returns when the next line's sounds can start.
 */
export function planLine(l: FightLogLine, snd: LineSound | undefined, at: number, ear: Ear, plan: Beat[], flood: boolean, fast: boolean): number {
  // A line the engine gave no sound to: its kind says what it was.
  const body = snd ? snd.body : l.kind === "td" ? "td" : l.kind === "tdd" ? "sprawl" : undefined;
  const hurt = snd ? snd.hurt : l.kind === "kd" ? "kd" : l.kind === "rock" ? "rock" : undefined;
  const all = snd ? snd.shots ?? [] : l.kind === "land" ? [ONE_PUNCH] : [];
  // On a skip to the bell, no shots; at Fast, only the ones that land, three at most.
  const shots = flood ? [] : fast ? all.filter((s) => !s.miss).slice(0, 3) : all.slice(0, 6);
  // The line's side threw its shots and took the other down; a line told from the one who slipped a shot says who threw it.
  const side = l.side;
  const other = side === undefined ? undefined : ((1 - side) as 0 | 1);
  let t = at;
  let react = at;
  let landed = 0;
  for (const s of shots) {
    const by = s.by ?? side;
    const fx: Fx | undefined = by === undefined ? undefined : s.miss ? { k: "miss", by, how: s.miss } : { k: "hit", by, p: s.p, w: s.w, g: !!s.g };
    plan.push({ at: t, what: s.miss ? `miss:${s.miss}` : `hit:${s.w}-${s.z}${s.g ? "-mat" : ""}`, play: (x) => shotNow(s, x), fx });
    if (!s.miss) {
      landed++;
      react = t;
    }
    // A combination's rhythm; on the mat the shots come slower, raised and dropped.
    t += fast ? 0.09 : s.g ? rand(0.22, 0.3) : rand(0.14, 0.2);
  }
  if (landed) {
    ear.energy = Math.min(1, ear.energy + 0.06 * landed);
    ear.lastAct = l.t;
  }
  // A body on the canvas: the shot or the lift first, then the landing, as the octagon takes them down.
  if (body === "slam" || body === "td") {
    const lift = body === "slam";
    const down = t + (lift ? 0.3 : 0.2);
    plan.push({ at: down, what: lift ? "slam" : "td", play: (x) => slam(lift ? 1 : 0.55, x), fx: side === undefined ? undefined : { k: "slam", by: side, lift } });
    plan.push({ at: down + 0.08, what: lift ? "roar" : "ooh", play: (x) => (lift ? roar(0.55, x) : ooh(0.3, x)) });
    react = down;
    t = down + (lift ? 0.5 : 0.4);
    ear.energy = Math.min(1, ear.energy + (lift ? 0.35 : 0.25));
    ear.lastAct = l.t;
  } else if (body === "sprawl") {
    // Told by the one who stuffed it.
    if (!flood) plan.push({ at: t, what: "sprawl", play: (x) => sprawl(x), fx: side === undefined ? undefined : { k: "sprawl", by: side } });
    t += 0.3;
    ear.lastAct = l.t;
  } else if (body === "tap") {
    // Told by the one who caught it.
    plan.push({ at: t, what: "tap", play: (x) => tapOut(x), fx: other === undefined ? undefined : { k: "tap", who: other } });
    react = t + 0.35;
    t += 0.5;
  }
  // What a big shot did: the fall after the punch, the crowd as the body lands.
  if (hurt === "kd" || hurt === "ko") {
    // On a skip to the bell the shot itself wasn't heard: the big one is (a slam was heard already).
    if (flood && body !== "slam") {
      plan.push({ at: t, what: "hit:punch-head", play: (x) => hit("punch", "head", 1, { delay: x }), fx: side === undefined ? undefined : { k: "hit", by: side, p: 1, w: "punch", g: false } });
      t += 0.12;
    }
    // Slammed out cold: the slam was the fall, and the two land as one.
    const down = body === "slam" ? react + 0.02 : t + 0.12;
    plan.push({ at: down, what: "fall", play: (x) => fall(hurt === "ko" ? 1 : 0.8, x), fx: other === undefined ? undefined : { k: "fall", who: other, ko: hurt === "ko" } });
    if (hurt === "kd") plan.push({ at: down - 0.05, what: "roar", play: (x) => roar(0.9, x) });
    react = down;
    t = Math.max(t, down + 0.45);
    ear.energy = 1;
    ear.lastAct = l.t;
  } else if (hurt === "rock") {
    plan.push({ at: t, what: "roar", play: (x) => roar(0.6, x), fx: other === undefined ? undefined : { k: "rock", who: other } });
    react = t;
    t += 0.3;
    ear.energy = Math.max(ear.energy, 0.8);
    ear.lastAct = l.t;
  } else if (hurt === "stop") t += 0.1;
  // The crowd.
  switch (l.kind) {
    case "finish":
      if (!ear.finished) {
        ear.finished = true;
        plan.push({ at: react, what: "roar", play: (x) => roar(1, x) });
        ear.energy = 1;
      }
      break;
    case "sub":
      plan.push({ at: t, what: "ooh", play: (x) => ooh(0.8, x) });
      ear.energy = Math.min(1, ear.energy + 0.4);
      ear.lastAct = l.t;
      break;
    case "sweep":
    case "pass":
      if (!flood) plan.push({ at: t, what: "ooh", play: (x) => ooh(0.2, x) });
      ear.lastAct = l.t;
      break;
    case "foul":
      plan.push({ at: t, what: "boo", play: (x) => boo(0.35, x) });
      break;
    default:
      if (l.big && !flood && !hurt && !body) {
        plan.push({ at: react, what: "roar", play: (x) => roar(0.45, x) });
        ear.energy = Math.min(1, ear.energy + 0.3);
      }
  }
  // Nothing heard: the next line starts where this one would have.
  return t > at ? t + (fast ? 0.05 : 0.18) : at;
}

/** A line with nothing to hear still gets a moment on screen before the next one shows, in seconds. */
const SILENT_BEAT = 0.25;

/** One screen of the fight: the lines it adds to the log, when each shows and the sounds that go with them. */
export interface Screen {
  /** The screen's lines in the log: from `from` up to `to`. */
  from: number;
  to: number;
  /** When each line shows, in ms from the start of the screen. */
  at: number[];
  /** The sounds, fitted to the screen: `at` in seconds from its start. */
  beats: Beat[];
  /** When the last sound starts, in ms. */
  heard: number;
}

/**
 * The new lines of the log from `from`, planned as one screen: each line's sounds after the line
 * before's, the line shown as they start, all squeezed to fit the time the screen is up (to half at
 * the most). Fast, a skip to the bell and a screen with no limit show every line at once.
 */
export function planScreen(sim: FightSim, from: number, ear: Ear, pace: SoundPace): Screen {
  const lines = sim.log.slice(from);
  // A skip to the bell: only the big moments, never a burst of every shot.
  const flood = lines.length > 8;
  const together = pace.fast || flood || pace.ms <= 0;
  const beats: Beat[] = [];
  const starts: number[] = [];
  let at = 0;
  lines.forEach((l, i) => {
    starts.push(at);
    if (l.r !== sim.round && !sim.over) return;
    const n0 = beats.length;
    const next = planLine(l, sim.soundOf(l), at, ear, beats, flood, pace.fast);
    for (let j = n0; j < beats.length; j++) beats[j].line = i;
    at = next > at || together ? next : next + SILENT_BEAT;
  });
  // All of it inside the time the screen is up.
  const room = (pace.ms / 1000) * 0.85;
  const end = beats.reduce((m, b) => Math.max(m, b.at), 0);
  const span = Math.max(end, together ? 0 : starts[starts.length - 1] ?? 0);
  const k = room > 0 && span > room ? Math.max(0.5, room / span) : 1;
  for (const b of beats) b.at *= k;
  return { from, to: from + lines.length, at: starts.map((x) => (together ? 0 : Math.round(x * k * 1000))), beats, heard: Math.round(end * k * 1000) };
}

/** How long a screen of new lines stays up before the next, in ms: time to read them, more for a big moment. */
export function screenMs(speed: "watch" | "quick", lines: FightLogLine[]): number {
  const chars = lines.reduce((a, l) => a + l.text.length, 0);
  const big = lines.some((l) => l.big);
  return speed === "watch" ? Math.min(4400, 900 + chars * 26 + (big ? 1000 : 0)) : Math.min(1700, 320 + chars * 9 + (big ? 450 : 0));
}

/**
 * When a screen shown line by line is done, in ms: its last line up and its last sound started. The
 * last screen of a round or the fight stays up to be read, for the time the screen was given but
 * at least a moment after its last sound; then the bell, or the result.
 */
export function screenEnd(sc: Screen, ms: number, last: boolean, watch: boolean): number {
  const shown = sc.at.length ? sc.at[sc.at.length - 1] : 0;
  const heard = Math.max(shown, sc.heard);
  if (!last) return heard;
  const hold = watch ? 1300 : 650;
  return Math.max(heard + hold, Math.min(ms, shown + 2 * hold));
}

/** Fight night's sound as the page drives it. */
export interface FightSound {
  /** New lines from `from` in the log, as one screen: its sounds start now, and it says when each line shows. */
  screen(from: number, pace: SoundPace): Screen;
  /** Hear what each sound is as it plays (the octagon); returns the way to stop. */
  listen(fn: (e: Fx) => void): () => void;
}

/**
 * mine: the player's side; title: a belt on it; shownT: the clock as it's on screen; view: the
 * round over or the fight over as the page shows it, once the last line is up, and the result told.
 */
export function useFightSound(sim: FightSim, mine: 0 | 1, paused: boolean, shownT: number, title: boolean, view: { between: boolean; over: boolean; /** The result is out: a decision's once the cards are read. */ told: boolean }): FightSound {
  const st = useRef({
    seen: sim.log.length,
    started: sim.steps > 0,
    between: view.between,
    over: view.over,
    told: view.told,
    clapR: -1,
    booR: -1,
    lastAct: sim.t,
    energy: 0.3,
    at: performance.now(),
    finished: false,
    /** When the last sound planned starts (performance.now() time). */
    quiet: 0,
  });
  const ears = useRef(new Set<(e: Fx) => void>());
  const timers = useRef(new Set<number>());

  /** Every sound of a plan at its time, and what the octagon does with it at the same moment. */
  const play = (beats: Beat[]) => {
    for (const b of beats) {
      b.play(b.at);
      const fx = b.fx;
      if (!fx || !ears.current.size) continue;
      const id = window.setTimeout(() => {
        timers.current.delete(id);
        for (const fn of ears.current) fn(fx);
      }, b.at * 1000);
      timers.current.add(id);
    }
  };
  const api = useRef<FightSound | null>(null);
  const sound = (api.current ??= {
    screen(from, pace) {
      const s = st.current;
      const sc = planScreen(sim, from, s, pace);
      s.seen = Math.max(s.seen, sc.to);
      s.quiet = performance.now() + sc.heard;
      play(sc.beats);
      return sc;
    },
    listen(fn) {
      ears.current.add(fn);
      return () => {
        ears.current.delete(fn);
      };
    },
  });

  useEffect(() => {
    const pop = pushAmbience("arena", 0.35);
    const pending = timers.current;
    return () => {
      pop();
      for (const id of pending) window.clearTimeout(id);
      pending.clear();
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* no voice */
      }
    };
  }, []);

  useEffect(() => {
    const s = st.current;
    const now = performance.now();
    s.energy *= Math.exp(-(now - s.at) / 7000);
    s.at = now;

    // The first bell, and every round after.
    if ((!s.started && sim.steps > 0) || (s.between && !view.between && !view.over)) {
      s.started = true;
      referee(sim.round === 1 ? "Let's get it on!" : "Fight!");
      window.setTimeout(() => bell(1), 650);
      s.lastAct = sim.t;
      s.energy = Math.max(s.energy, 0.45);
    }

    // Lines the page didn't put on a screen of its own (a call answered, the towel): heard at once.
    if (sim.log.length > s.seen) {
      const from = s.seen;
      s.seen = sim.log.length;
      play(planScreen(sim, from, s, { fast: false, ms: 0 }).beats);
    }

    // Ten seconds left: the clapper.
    if (!view.between && !view.over && !paused && sim.roundSec - shownT <= 10 && sim.roundSec - shownT > 0 && s.clapR !== sim.round) {
      s.clapR = sim.round;
      clapper();
    }

    // Nothing happening for most of a minute on the feet: the boos.
    if (!view.between && !view.over && !paused && sim.pos !== "ground" && sim.t - s.lastAct > 55 && s.booR !== sim.round) {
      s.booR = sim.round;
      boo(0.45);
    }

    // The end of a round, once its last line is up.
    if (!s.between && view.between && !view.over) {
      bell(3);
      window.setTimeout(() => applause(3, 0.35 + 0.5 * s.energy), 400);
    }
    s.between = view.between;

    // The end of the fight: the bell when it went the distance, then the result, after the last line's
    // sounds, or as the winner's name is read out.
    const dec = view.over && ["DEC", "DRAW"].includes(sim.outcome().method);
    if (!s.over && view.over && dec) bell(3);
    if (!s.told && view.over && view.told) {
      const out = sim.outcome();
      const side = out.winner === "a" ? 0 : out.winner === "b" ? 1 : null;
      window.setTimeout(() => {
        sting(side === null ? "draw" : side === mine ? (title ? "title" : "win") : "loss");
        if (side !== null) {
          roar(side === mine ? 0.8 : 0.5);
          applause(4, 0.7);
        } else boo(0.3);
      }, dec ? 60 : Math.max(400, s.quiet - performance.now() + 1200));
      s.told = true;
    }
    s.over = view.over;

    // The crowd: up with the action, down when it's quiet, and between rounds a buzz.
    const late = !view.between && sim.roundSec - shownT < 30 ? 0.12 : 0;
    setCrowd(view.over ? 0.55 : paused ? 0.15 : view.between ? 0.3 : Math.min(1, 0.25 + 0.55 * s.energy + late));
  });

  return sound;
}
