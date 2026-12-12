// "Why did it go that way?" (career/why.ts), checked as the roadmap asks (item 15): a cause
// planted in hundreds of fights is named on the card in most of them, and a fair fight
// doesn't blame it. One standard fighter (every attribute 12) against a copy of himself,
// three five-minute rounds at lightweight.
//   npm run check:why
import { FightSim, type FightOutcome } from "../src/engine/sim";
import type { Condition } from "../src/engine/sim";
import { Rng } from "../src/core/rng";
import { readWhy, type WhyLine } from "../src/career/why";
import { readIsRight } from "../src/career/coachread";
import { REF, make } from "./style-lab";

const N = 400;
let failures = 0;
const fail = (s: string) => {
  failures++;
  console.log(`  FAIL ${s}`);
};
const pct = (v: number) => `${Math.round(v * 100)}%`;

interface Tally {
  hit: number;
  of: number;
  lines: number;
}

/** n fights with side A as yours; `want` says whether a fight's card names the cause (null: the fight doesn't count). */
function run(A: ReturnType<typeof make>, B: ReturnType<typeof make>, condA: Partial<Condition>, seed: number, withPlan: boolean, want: (lines: WhyLine[], out: FightOutcome) => boolean | null): Tally {
  const rng = new Rng(seed);
  const t: Tally = { hit: 0, of: 0, lines: 0 };
  for (let k = 0; k < N; k++) {
    const sim = new FightSim({ a: A, b: B, condA, rounds: 3, roundSec: 300, div: "LW", seed: rng.int(1, 2 ** 31), tier: 5 });
    const out = sim.run();
    const lines = readWhy(out, { me: 0, plan: withPlan ? out.sides[0].base : undefined });
    const r = want(lines, out);
    if (r === null) continue;
    t.of++;
    t.lines += lines.length;
    if (r) t.hit++;
  }
  return t;
}

const t0 = Date.now();
const me = make("Mine", REF);
const him = make("His", REF);
const weak = make("Weak", REF, [70, 70, 70], { cardio: 3 });
const has = (k: WhyLine["k"], tone: WhyLine["tone"]) => (lines: WhyLine[]) => lines.some((l) => l.k === k && l.tone === tone);
const twoRounds = (f: (lines: WhyLine[]) => boolean) => (lines: WhyLine[], out: FightOutcome) => ((out.rounds?.length ?? 0) >= 2 ? f(lines) : null);

// A hard cut planted: the card names the cut.
const cut = run(me, him, { cut: 0.6 }, 9101, true, has("cut", "bad"));
// A weak gas tank planted: in fights that reach round 2, the card says whose tank went first.
const gas = run(weak, him, {}, 9102, true, twoRounds(has("gas", "bad")));
// The same fight with nothing planted: neither cause is named, or hardly ever.
const fairCut = run(me, him, {}, 9103, true, has("cut", "bad"));
const fairGas = run(me, him, {}, 9104, true, twoRounds(has("gas", "bad")));
// Every card with a plan carries the plan's line, and three to five lines.
const plan = run(me, him, {}, 9105, true, (lines) => lines.some((l) => l.k === "plan"));

console.log(`Why it went that way: a planted hard cut named in ${pct(cut.hit / cut.of)} of ${cut.of} fights (none planted: ${pct(fairCut.hit / fairCut.of)}); a planted weak gas tank in ${pct(gas.hit / gas.of)} of the ${gas.of} that reached round 2 (none planted: ${pct(fairGas.hit / fairGas.of)}); the plan's line on ${pct(plan.hit / plan.of)} of cards, ${(plan.lines / plan.of).toFixed(1)} lines a card (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
if (cut.hit / cut.of < 0.8) fail(`a planted hard cut named in only ${pct(cut.hit / cut.of)} of fights (want 80%)`);
if (gas.hit / gas.of < 0.6) fail(`a planted weak gas tank named in only ${pct(gas.hit / gas.of)} of fights (want 60%)`);
if (fairCut.hit / fairCut.of > 0.05) fail(`the cut blamed in ${pct(fairCut.hit / fairCut.of)} of fair fights (want under 5%)`);
if (fairGas.hit / fairGas.of > 0.35) fail(`the gas tank blamed in ${pct(fairGas.hit / fairGas.of)} of fair fights (want under 35%)`);
if (plan.hit / plan.of < 0.99) fail(`the plan's line missing on ${pct(1 - plan.hit / plan.of)} of cards`);
const avg = plan.lines / plan.of;
if (avg < 3 || avg > 5) fail(`${avg.toFixed(1)} lines a card (want three to five)`);
// The head coach's read (career/coachread.ts, roadmap item 43): over 1,000 reads, the share
// that are wrong matches the Tactics table, about 1 in 4 at 8 and 1 in 15 at 17.
const wrongShare = (tactics: number, misled = 0) => {
  let wrong = 0;
  for (let k = 0; k < 1000; k++) if (!readIsRight(`check:${tactics}:${k}:read`, tactics, misled)) wrong++;
  return wrong / 1000;
};
const w8 = wrongShare(8);
const w17 = wrongShare(17);
const w8misled = wrongShare(8, 0.12);
console.log(`The coach's read: wrong ${pct(w8)} of the time at Tactics 8 (want about 25%), ${pct(w17)} at 17 (about 7%), ${pct(w8misled)} at 8 under a report that names the wrong weak spot`);
if (Math.abs(w8 - 0.25) > 0.04) fail(`a coach at Tactics 8 misreads ${pct(w8)} of fights (want about 25%)`);
if (Math.abs(w17 - 0.067) > 0.025) fail(`a coach at Tactics 17 misreads ${pct(w17)} of fights (want about 7%)`);
if (w8misled <= w8) fail("a wrong scout's report doesn't mislead the coach");

if (failures) {
  console.log(`${failures} failure${failures === 1 ? "" : "s"}`);
  process.exit(1);
}
