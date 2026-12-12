// How real UFC judges score, read from the events' Wikipedia pages (CC BY-SA 4.0) as cached by
// scripts/build-events.mjs, no new requests: every decision and draw on a UFC event page that
// lists its three scorecards. Prints how often the judges disagree, the cards themselves, and
// how often a round goes 10-8: the numbers the fight engine's judging is tuned to.
//   node scripts/measure-cards.mjs [from=2018]
import { readdirSync, readFileSync } from "node:fs";

const CACHE = "node_modules/.cache/wiki";
const FROM = Number(process.argv[2] ?? 2018);
const pages = new Map();
for (const f of readdirSync(CACHE)) {
  let j;
  try {
    j = JSON.parse(readFileSync(`${CACHE}/${f}`, "utf8"));
  } catch {
    continue;
  }
  for (const p of j?.query?.pages ?? []) {
    const t = p?.revisions?.[0]?.slots?.main?.content;
    if (t && /^UFC/.test(p.title) && /MMAevent bout/i.test(t)) pages.set(p.title, t);
  }
}
const yearOf = (t) => Number((/\|\s*date\s*=[^\n]*?(20\d\d)/i.exec(t) ?? [])[1] ?? 0);
const add = (o, k) => (o[k] = (o[k] ?? 0) + 1);
const total = (o) => Object.values(o).reduce((a, v) => a + v, 0);
const show = (o, n = 14) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${((100 * v) / Math.max(1, total(o))).toFixed(1)}%`).join(", ");
const three = {};
const five = {};
const cards3 = {};
const cards5 = {};
let events = 0;
let fights = 0;
// The rounds a judge gave 10-8: a card's loser is at most 9 a round, so every point below that is
// one more (a point taken away counts too: about one decision in a hundred has one).
let rounds = 0;
let tens = 0;
let apart = 0;
for (const [, text] of pages) {
  if (yearOf(text) < FROM) continue;
  events++;
  fights += (text.match(/MMAevent bout/gi) ?? []).length;
  for (const m of text.matchAll(/\b(Decision|Draw)\s*\((unanimous|split|majority)[^)]*\)[^|\n]{0,40}?\(((?:\s*\d\d\s*[–-]\s*\d\d\s*,?){3})\)/gi)) {
    const s = [...m[3].matchAll(/(\d\d)\s*[–-]\s*(\d\d)/g)].map((x) => [Number(x[1]), Number(x[2])]);
    if (s.length !== 3) continue;
    const isFive = Math.max(...s.flat()) > 31;
    const verdict = m[1].toLowerCase() === "draw" ? "draw" : m[2].toLowerCase();
    add(isFive ? five : three, verdict);
    const n = isFive ? 5 : 3;
    for (const [x, y] of s) {
      add(isFive ? cards5 : cards3, `${Math.max(x, y)}-${Math.min(x, y)}`);
      rounds += n;
      // Ten a round to the winner, nine to the loser: 19 points a round, less one for every 10-8.
      tens += Math.max(0, 19 * n - (x + y));
    }
    if (new Set(s.map(([x, y]) => `${x}-${y}`)).size > 1) apart++;
  }
}
const n3 = total(three);
const n5 = total(five);
console.log(`${events} UFC events from ${FROM}, ${fights} fights; ${n3 + n5} decisions and draws with their three scorecards`);
console.log(`  three rounds (${n3}): ${show(three)}`);
console.log(`  five rounds (${n5}): ${show(five)}`);
console.log(`  a judge's card over three rounds: ${show(cards3)}`);
console.log(`  a judge's card over five rounds: ${show(cards5)}`);
console.log(`  rounds a judge scored 10-8 (or with a point taken): ${((100 * tens) / Math.max(1, rounds)).toFixed(1)}% of ${rounds}; the three cards weren't the same in ${((100 * apart) / Math.max(1, n3 + n5)).toFixed(1)}%`);
