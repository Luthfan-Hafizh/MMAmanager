// Fight night's sound, read from the fight as it's shown: the bell and the referee at each round,
// the clapper with ten seconds left, the shots landing, a knockdown and the roar, a slam, the
// "ooh" when a submission is on, boos for a round with nothing in it, the crowd rising with the
// action and the result at the end. Nothing plays for what happened before the page opened.
// The shots follow the line on screen: a line about shots landing is heard, a kick as a kick, a
// miss as the air; a takedown or a scramble never comes with punches the screen didn't show.

import { useEffect, useRef } from "react";
import type { FightSim } from "../engine/sim";
import { applause, bell, boo, clapper, knockdown, ooh, pushAmbience, referee, roar, setCrowd, slam, sting, strike, whoosh } from "../state/sound";

const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** A line that shows shots landing, and one with a kick in it. */
const STRIKE_WORDS = /\b(jab|cross|hook|uppercut|punch|punches|shot|shots|right hand|left hand|combination|knee|elbow|kick|lands|landed|connects|cracks|clips|catches|rocks|pounds|ground and pound|strikes)\b/i;
const BLOCK_WORDS = /\b(blocked|blocks|on the gloves|on the arms|parries|parried|checks|checked|covers up)\b/i;
const MISS_WORDS = /\b(misses|missed|slips|nothing lands|whiffs)\b/i;
const KICK_WORDS = /\b(kick|kicks|teep|roundhouse|calf|leg kick|body kick|head kick)\b/i;

const landedOf = (sim: FightSim) => sim.s[0].rs.reduce((a, r) => a + r.sigL, 0) + sim.s[1].rs.reduce((a, r) => a + r.sigL, 0);

/** mine: the player's side; title: a belt on it; shownT: the clock as it's on screen. */
export function useFightSound(sim: FightSim, mine: 0 | 1, paused: boolean, shownT: number, title: boolean): void {
  const st = useRef({
    seen: sim.log.length,
    started: sim.steps > 0,
    between: sim.between,
    over: sim.over,
    landed: landedOf(sim),
    clapR: -1,
    booR: -1,
    lastAct: sim.t,
    energy: 0.3,
    at: performance.now(),
    finished: false,
  });

  useEffect(() => {
    const pop = pushAmbience("arena", 0.35);
    return () => {
      pop();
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
    if ((!s.started && sim.steps > 0) || (s.between && !sim.between && !sim.over)) {
      s.started = true;
      referee(sim.round === 1 ? "Let's get it on!" : "Fight!");
      window.setTimeout(() => bell(1), 650);
      s.lastAct = sim.t;
      s.energy = Math.max(s.energy, 0.45);
    }

    // What the commentary said since the last look.
    const fresh = sim.log.slice(s.seen);
    s.seen = sim.log.length;
    // A skip to the bell or a fast-forward: only the big moments, never a burst of every shot.
    const flood = fresh.length > 8;
    // The shots landed since the last look, heard only with a line that shows them.
    const landed = landedOf(sim);
    const d = landed - s.landed;
    s.landed = landed;
    const shown = fresh.filter((l) => l.r === sim.round || sim.over);
    const striking = shown.some((l) => l.kind === "land" || (!l.kind && STRIKE_WORDS.test(l.text)));
    if (d > 0 && striking && !flood && !sim.over) {
      const text = shown.map((l) => l.text).join(" ");
      const kick = KICK_WORDS.test(text);
      const ground = sim.pos === "ground";
      const n = Math.min(d, 4);
      for (let k = 0; k < n; k++) {
        // A combination: the shots in a row, the last the hardest; on the ground, short and muffled.
        const last = k === n - 1;
        strike(ground ? 0.2 + Math.random() * 0.2 : (last ? 0.5 : 0.3) + Math.random() * 0.25, kick && (last || Math.random() < 0.4) && !ground, k * (ground ? 0.2 : rand(0.14, 0.22)));
      }
      s.energy = Math.min(1, s.energy + 0.06 * d);
      s.lastAct = sim.t;
    }
    if (!flood && !sim.over && d <= 0) {
      // Thrown and not landed: on the gloves a soft tap, into the air a whoosh.
      const text = shown.map((l) => l.text).join(" ");
      if (BLOCK_WORDS.test(text)) for (let k = 0; k < 2; k++) strike(0.08 + Math.random() * 0.06, false, k * rand(0.15, 0.25));
      else if (shown.some((l) => l.kind === "miss") || MISS_WORDS.test(text)) {
        whoosh();
        if (/\bnothing lands\b/i.test(text)) whoosh(rand(0.2, 0.3));
      }
    }
    for (const l of fresh) {
      if (l.r !== sim.round && !sim.over) continue;
      switch (l.kind) {
        case "kd":
          knockdown();
          s.energy = 1;
          s.lastAct = l.t;
          break;
        case "rock":
          if (!flood) strike(0.95);
          roar(0.6);
          s.energy = Math.max(s.energy, 0.8);
          s.lastAct = l.t;
          break;
        case "finish":
          if (!s.finished) {
            s.finished = true;
            roar(1);
            s.energy = 1;
          }
          break;
        case "td":
          if (!flood) slam(0.6);
          ooh(0.3);
          s.energy = Math.min(1, s.energy + 0.25);
          s.lastAct = l.t;
          break;
        case "sub":
          ooh(0.8);
          s.energy = Math.min(1, s.energy + 0.4);
          s.lastAct = l.t;
          break;
        case "sweep":
        case "pass":
          if (!flood) ooh(0.2);
          s.lastAct = l.t;
          break;
        case "foul":
          boo(0.35);
          break;
        default:
          if (l.big && !flood) {
            roar(0.45);
            s.energy = Math.min(1, s.energy + 0.3);
          }
      }
    }

    // Ten seconds left: the clapper.
    if (!sim.between && !sim.over && !paused && sim.roundSec - shownT <= 10 && sim.roundSec - shownT > 0 && s.clapR !== sim.round) {
      s.clapR = sim.round;
      clapper();
    }

    // Nothing happening for most of a minute on the feet: the boos.
    if (!sim.between && !sim.over && !paused && sim.pos !== "ground" && sim.t - s.lastAct > 55 && s.booR !== sim.round) {
      s.booR = sim.round;
      boo(0.45);
    }

    // The end of a round.
    if (!s.between && sim.between && !sim.over) {
      bell(3);
      window.setTimeout(() => applause(3, 0.35 + 0.5 * s.energy), 400);
    }
    s.between = sim.between;

    // The end of the fight: the bell for a decision, then the result.
    if (!s.over && sim.over) {
      const out = sim.outcome();
      const dec = out.method === "DEC" || out.method === "DRAW";
      if (dec) bell(3);
      const side = out.winner === "a" ? 0 : out.winner === "b" ? 1 : null;
      window.setTimeout(() => {
        sting(side === null ? "draw" : side === mine ? (title ? "title" : "win") : "loss");
        if (side !== null) {
          roar(side === mine ? 0.8 : 0.5);
          applause(4, 0.7);
        } else boo(0.3);
      }, dec ? 1400 : 1800);
    }
    s.over = sim.over;

    // The crowd: up with the action, down when it's quiet, and between rounds a buzz.
    const late = !sim.between && sim.roundSec - shownT < 30 ? 0.12 : 0;
    setCrowd(sim.over ? 0.55 : paused ? 0.15 : sim.between ? 0.3 : Math.min(1, 0.25 + 0.55 * s.energy + late));
  });
}
