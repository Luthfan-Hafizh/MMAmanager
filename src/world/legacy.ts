// Legacy: what a career is worth when it is over. Belts and defences at the
// top count most, then wins over the best, finishes and time at the top of
// the pound-for-pound list. The Hall of Fame inducts a class every July, at
// International Fight Week.

import { isFinish } from "../engine/sim";
import { ymd, dayOf, nextDow, yearOf } from "../core/time";
import { clamp } from "../core/util";
import { PROMOTIONS, type PromoId, reignShort } from "../data/promotions";
import type { Bout, Fighter, LegacyWhy, Reign, World } from "../model/types";
import { addLegacy, addNews, fullName } from "./core";
import { notify } from "../career/inbox";
import { xtitles } from "../career/xsport";
import { DIVISIONS } from "../data/divisions";
import { slug } from "../core/util";
import { PFL_RECORDS, UFC_RECORDS, type RealRecord, type RecordKey } from "../data/realrecords";

const TIER_W: Record<string, number> = { amateur: 0.05, local: 0.15, regional: 0.3, tryout: 0.5, league: 0.6, major: 1 };
const TITLE_PTS: Record<string, [number, number]> = { major: [20, 7], league: [10, 3], regional: [3, 1], local: [1, 0.3], amateur: [0.5, 0], tryout: [0, 0] };

/**
 * UFC title history of champions on the roster before October 2026, as
 * [reigns, defences]. Approximate: the snapshot marks only current champions.
 */
export const KNOWN_TITLES: Record<string, [number, number]> = {
  "ufc-jon-jones": [3, 12], "ufc-valentina-shevchenko": [2, 8], "ufc-alexander-volkanovski": [2, 6], "ufc-islam-makhachev": [2, 4],
  "ufc-israel-adesanya": [2, 5], "ufc-kamaru-usman": [1, 5], "ufc-alex-pereira": [3, 3], "ufc-max-holloway": [1, 3],
  "ufc-alexandre-pantoja": [1, 4], "ufc-zhang-weili": [2, 4], "ufc-aljamain-sterling": [1, 3], "ufc-merab-dvalishvili": [1, 3],
  "ufc-charles-oliveira": [1, 1], "ufc-leon-edwards": [1, 2], "ufc-robert-whittaker": [1, 1], "ufc-ilia-topuria": [2, 1],
  "ufc-dricus-du-plessis": [1, 2], "ufc-sean-omalley": [1, 1], "ufc-rose-namajunas": [2, 1], "ufc-julianna-pena": [2, 0],
  "ufc-brandon-moreno": [2, 0], "ufc-deiveson-figueiredo": [2, 1], "ufc-tom-aspinall": [1, 1], "ufc-jiri-prochazka": [1, 0],
  "ufc-khamzat-chimaev": [1, 0], "ufc-belal-muhammad": [1, 0], "ufc-jack-della-maddalena": [1, 0], "ufc-magomed-ankalaev": [1, 0],
  "ufc-sean-strickland": [2, 0], "ufc-justin-gaethje": [1, 0], "ufc-petr-yan": [2, 0], "ufc-joshua-van": [1, 0],
  "ufc-kayla-harrison": [1, 0], "ufc-ciryl-gane": [1, 0], "ufc-carlos-ulberg": [1, 0],
};

/**
 * Points a fighter brings into the world (real careers before October 2026). With `regional`, the
 * count of belts won on the regional scene: a career there is worth what the same belts, defences
 * and wins earn in this world (legacyAfterFight), so fourteen KSW defences make a fine career and
 * not a UFC champion's.
 */
export function startingLegacy(f: Fighter, titleDefences: number, regional?: number): number {
  if (regional !== undefined) {
    const [belt, defence] = TITLE_PTS.regional;
    return Math.round((regional * belt + titleDefences * defence + (f.rec.w * 0.6 + (f.rec.koW + f.rec.subW) * 0.4) * TIER_W.regional) * 10) / 10;
  }
  const big = f.promo === "ufc" || f.tags?.includes("ufc-alum");
  return Math.round((f.reigns * (big ? 22 : 9) + titleDefences * (big ? 7 : 3) + f.rec.w * (big ? 0.6 : 0.3) + (f.rec.koW + f.rec.subW) * 0.2) * 10) / 10;
}

/** What each reason is called on the page, and what it counts. */
const WHY: Record<LegacyWhy, [string, string]> = {
  past: ["", "The real career before the world began: belts, defences and wins."],
  belts: ["Belts won", "Every belt won in a fight: a UFC belt counts most, then the other world leagues', then the regional ones."],
  defences: ["Title defences", "Every title defence won."],
  best: ["Wins over the best", "Wins over ranked fighters (most over a champion) and over former champions."],
  wins: ["Wins", "Every win, by the stage it came on."],
  finishes: ["Finishes", "A win by knockout or submission counts extra."],
  bonus: ["Fight-night bonuses", "A win that earned a performance or fight-of-the-night bonus."],
  p4p: ["Pound for pound", "Every month on the pound-for-pound list, most at number one."],
  double: ["Champion at two weights", "A belt won at a second weight."],
  bmf: ["The BMF title", "The BMF title won and defended."],
  gp: ["Grand Prix won", "A Grand Prix bracket won."],
  records: ["Records broken", "An all-time record broken."],
  goals: ["Career goals met", "Goals set for a chapter of the career, met."],
  nemesis: ["A nemesis beaten", "The one name that always had the answer, beaten at last."],
  xsport: ["Other sports", "Medals and wins in grappling, boxing and kickboxing."],
  earlier: ["Earlier, not itemised", "From before this save kept the reasons: time on the pound-for-pound list, records broken and the rest."],
};

export interface LegacyPart {
  why: LegacyWhy;
  label: string;
  hint: string;
  pts: number;
}

/**
 * Where a legacy comes from, the largest part first, in whole points that add up to the total
 * shown (the parts in a save are kept to the hundredth).
 */
export function legacyParts(w: World, f: Fighter): LegacyPart[] {
  const total = Math.round(f.legacy ?? 0);
  if (total <= 0) return [];
  const by = f.legacyBy ?? {};
  const have = (Object.keys(by) as LegacyWhy[]).filter((k) => (by[k] ?? 0) > 0);
  const sum = have.reduce((s, k) => s + by[k]!, 0);
  const label = (k: LegacyWhy) => (k === "past" ? `Career before ${yearOf(w.start)}` : WHY[k][0]);
  if (sum <= 0) return [{ why: "earlier", label: label("earlier"), hint: WHY.earlier[1], pts: total }];
  const rows = have.map((k) => {
    const x = (by[k]! / sum) * total;
    return { k, x, n: Math.floor(x) };
  });
  let left = total - rows.reduce((s, r) => s + r.n, 0);
  for (const r of [...rows].sort((a, b) => b.x - b.n - (a.x - a.n))) {
    if (left <= 0) break;
    r.n++;
    left--;
  }
  return rows
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((r) => ({ why: r.k, label: label(r.k), hint: WHY[r.k][1], pts: r.n }));
}

/**
 * An older save's legacy, by reason (format 15): worked out once from the record, by the rules the
 * points were earned by. `pastOf` is the real career before the world. What the record can't show
 * (time on the pound-for-pound list, records broken, other sports) is "earlier"; an estimate past
 * the total is scaled to it.
 */
export function estimateLegacy(w: World, pastOf: (f: Fighter) => number): void {
  const reignsOf = new Map<string, Reign[]>();
  for (const ps of Object.values(w.promos)) {
    for (const r of ps.reigns ?? []) {
      const list = reignsOf.get(r.fighter);
      if (list) list.push(r);
      else reignsOf.set(r.fighter, [r]);
    }
  }
  const bigTier = (p: PromoId) => PROMOTIONS[p]?.tier === "major" || PROMOTIONS[p]?.tier === "league";
  // A former champion on the day: a belt in the lists before it, or a real one before the world.
  const champBefore = (id: string, day: number) => {
    const o = w.fighters[id];
    if (!o) return false;
    const listed = (reignsOf.get(id) ?? []).filter((r) => !r.interim && bigTier(r.promo));
    return listed.some((r) => r.won < day) || o.reigns > listed.length;
  };
  const bmf = w.promos.ufc?.bmf;
  for (const f of Object.values(w.fighters)) {
    if (!f.legacy || f.legacyBy) continue;
    const by: Partial<Record<LegacyWhy, number>> = {};
    const add = (k: LegacyWhy, v: number) => {
      if (v > 0) by[k] = (by[k] ?? 0) + v;
    };
    const mine = (reignsOf.get(f.id) ?? []).filter((r) => !r.interim);
    const won: { promo: PromoId; div: Bout["div"]; day: number }[] = [];
    for (const id of f.bouts) {
      const b = w.bouts[id];
      if (!b || b.status !== "done" || !b.res) continue;
      const side = b.a === f.id ? "a" : "b";
      if (b.res.winner !== side) continue;
      const tier = PROMOTIONS[b.promo]?.tier;
      if (!tier) continue;
      const tw = TIER_W[tier];
      const big = tier === "major" || tier === "league";
      add("wins", 0.6 * tw);
      if (isFinish(b.res.method)) add("finishes", 0.4 * tw);
      const rankLoser = side === "a" ? b.rankB : b.rankA;
      if (big && rankLoser !== null && rankLoser !== undefined) add("best", rankLoser === 0 ? 5 : rankLoser <= 5 ? 3 : 2);
      if (big && champBefore(side === "a" ? b.b : b.a, b.day)) add("best", 3);
      const here = mine.filter((r) => r.promo === b.promo && r.div === b.div);
      if (here.some((r) => r.won === b.day)) {
        add("belts", TITLE_PTS[tier][0]);
        won.push({ promo: b.promo, div: b.div, day: b.day });
      } else if (b.kind === "title" && here.some((r) => r.won < b.day && (r.lost === undefined || r.lost >= b.day))) add("defences", TITLE_PTS[tier][1]);
      // The BMF title: won, or defended (held before the night). A bonus never counted before format 15.
      if (b.kind === "bmf") add("bmf", (bmf?.reigns ?? []).some((r) => r.fighter === f.id && r.won < b.day && (r.lost === undefined || r.lost >= b.day)) ? 1.5 : 3);
    }
    // A first belt at a weight, with one won at another before: a champion at two weights.
    for (const x of won) {
      const there = mine.filter((r) => r.promo === x.promo && r.won <= x.day);
      const first = !there.some((r) => r.div === x.div && r.won < x.day);
      if (first && new Set(there.map((r) => r.div)).size >= 2) {
        const t = PROMOTIONS[x.promo].tier;
        add("double", t === "major" ? 12 : t === "league" ? 6 : 2);
      }
    }
    add("gp", (w.gp ?? []).filter((t) => t.winner === f.id).length * 8);
    const fc = w.career.fc[f.id];
    add("goals", (fc?.chapters ?? []).filter((c) => c.ok).length * 2);
    if (fc?.nemesis?.beaten) add("nemesis", 3);
    add("past", pastOf(f));
    const keys = Object.keys(by) as LegacyWhy[];
    const est = keys.reduce((s, k) => s + by[k]!, 0);
    const total = f.legacy;
    const scale = est > total ? total / est : 1;
    const out: Partial<Record<LegacyWhy, number>> = {};
    for (const k of keys) {
      const v = Math.round(by[k]! * scale * 100) / 100;
      if (v > 0) out[k] = v;
    }
    if (total - est >= 0.05) out.earlier = Math.round((total - est) * 100) / 100;
    f.legacyBy = out;
  }
}

/** Called once a result is in. */
export function legacyAfterFight(w: World, b: Bout, winner: Fighter | null, loser: Fighter | null, rankLoser: number | null, titleWon: boolean, defended: boolean): void {
  if (!winner || !loser) return;
  const tier = PROMOTIONS[b.promo].tier;
  const tw = TIER_W[tier];
  const big = tier === "major" || tier === "league";
  const fin = !!b.res && isFinish(b.res.method);
  const rankPts = big && rankLoser !== null ? (rankLoser === 0 ? 5 : rankLoser <= 5 ? 3 : 2) : 0;
  const champPts = loser.reigns > 0 && big ? 3 : 0;
  // Summed in the order it always was, so the total rounds as it did.
  let pts = 0.6 * tw;
  if (fin) pts += 0.4 * tw;
  if (rankPts) pts += rankPts;
  if (champPts) pts += champPts;
  if (titleWon) pts += TITLE_PTS[tier][0];
  if (defended) pts += TITLE_PTS[tier][1];
  addLegacy(winner, {
    wins: 0.6 * tw,
    finishes: fin ? 0.4 * tw : 0,
    best: rankPts + champPts,
    belts: titleWon ? TITLE_PTS[tier][0] : 0,
    defences: defended ? TITLE_PTS[tier][1] : 0,
  }, pts);
  winner.bestStreak = Math.max(winner.bestStreak ?? 0, winner.streak);
}

/** What the next ones are worth to a fighter where they stand, the most first: the same points legacyAfterFight gives. */
export function legacyWorth(f: Fighter, champ: boolean): { k: string; pts: number }[] {
  if (!f.promo) return [];
  const tier = PROMOTIONS[f.promo].tier;
  const tw = TIER_W[tier];
  const [belt, defence] = TITLE_PTS[tier];
  const big = tier === "major" || tier === "league";
  const out = [
    ...(belt ? [{ k: champ ? "A belt at a second weight" : `The ${PROMOTIONS[f.promo].short} belt`, pts: belt }] : []),
    ...(defence ? [{ k: "A title defence", pts: defence }] : []),
    ...(big ? [{ k: "Beating a champion", pts: 5 }, { k: "Beating somebody in the top five", pts: 3 }, { k: "Beating anybody else ranked", pts: 2 }] : []),
    { k: "A win by finish", pts: tw },
    { k: "A win by decision", pts: 0.6 * tw },
    ...(big ? [{ k: "A month as pound-for-pound number one", pts: 1.2 }] : []),
  ];
  return out.sort((a, b) => b.pts - a.pts);
}

/** Monthly: time at the top of the pound-for-pound list. */
export function legacyMonthly(w: World): void {
  w.p4p.forEach((id, i) => {
    const f = w.fighters[id];
    if (!f) return;
    addLegacy(f, { p4p: i === 0 ? 1.2 : i < 5 ? 0.5 : 0.2 });
  });
  goatWatch(w);
}

/**
 * A new name at the top of the all-time list: the news says so, and when it's one of yours, the
 * call that the career is now the measure everyone else is held to. The first look at a save
 * from before this only notes who is there (and tells the player if it's theirs).
 */
export function goatWatch(w: World): void {
  const [top, next] = goatList(w, 2);
  if (!top || w.goat?.id === top.id) return;
  const first = !w.goat;
  const was = w.goat ? w.fighters[w.goat.id] : undefined;
  w.goat = { id: top.id, since: w.day };
  const lead = Math.round((top.legacy ?? 0) - (next?.legacy ?? 0));
  if (!first) addNews(w, { kind: "other", fighters: [top.id, ...(was ? [was.id] : [])], big: true, text: `${fullName(top)} passes ${was ? fullName(was) : "the field"} as the greatest of all time: ${Math.round(top.legacy ?? 0)} legacy points, ${lead} clear.` });
  if (!w.career.fc[top.id]) return;
  const c = hofCase(w, top);
  notify(w, {
    kind: "title",
    fighter: top.id,
    from: "The MMA world",
    subject: "You're the greatest of all time",
    body: `${was && !first ? `You've passed ${fullName(was)}. ` : ""}No fighter in this world has a career like it: first on the all-time list, ${lead} legacy points ahead of ${next ? fullName(next) : "anyone"}. ${c.citation} Every great who comes after is measured against this.`,
    facts: [
      { k: "All-time", v: "#1", tone: "good" },
      { k: "Legacy", v: `${Math.round(top.legacy ?? 0)}, ${lead} ahead of #2`, tone: "good" },
      ...(c.titles.length ? [{ k: "Titles", v: c.titles.join(", ") }] : []),
      ...(c.defenses ? [{ k: "Title defences", v: String(c.defenses) }] : []),
      { k: "Record", v: `${top.rec.w}-${top.rec.l}${top.rec.d ? `-${top.rec.d}` : ""}` },
    ],
  });
}

export function goatList(w: World, n = 30): Fighter[] {
  return Object.values(w.fighters)
    .filter((f) => (f.legacy ?? 0) > 0 && (f.promo === "ufc" || f.tags?.includes("ufc-alum") || f.reigns > 0))
    .sort((a, b) => (b.legacy ?? 0) - (a.legacy ?? 0))
    .slice(0, n);
}

export function goatRank(w: World, f: Fighter): number | null {
  const list = goatList(w, 100);
  const i = list.indexOf(f);
  return i >= 0 ? i + 1 : null;
}

/** The day the year's class goes in: the first Saturday of July, International Fight Week. */
function hallDay(year: number): number {
  return nextDow(dayOf(year, 6, 1), 5);
}

/** Daily: the Hall of Fame's class of the year, on its day in July. */
export function hofDaily(w: World): void {
  const t = ymd(w.day);
  if (t.m === 6 && w.day === hallDay(t.y)) induct(w);
}

function induct(w: World): void {
  const year = ymd(w.day).y;
  const done = new Set(w.hof.map((h) => h.fighter));
  const cands = Object.values(w.fighters)
    .filter((f) => f.status === "retired" && !done.has(f.id) && (f.retired ?? w.day) <= w.day - HOF_WAIT && (f.legacy ?? 0) >= HOF_LEGACY)
    .sort((a, b) => (b.legacy ?? 0) - (a.legacy ?? 0))
    .slice(0, 3);
  for (const f of cands) {
    w.hof.push({ fighter: f.id, year });
    addNews(w, { kind: "other", fighters: [f.id], big: true, text: `${fullName(f)} is inducted into the Hall of Fame at International Fight Week ${year}.` });
    // One of yours: the call from the Hall.
    if (w.career.fc[f.id]) {
      const c = hofCase(w, f);
      notify(w, {
        kind: "title",
        fighter: f.id,
        from: "Hall of Fame",
        subject: "You're a Hall of Famer",
        body: `International Fight Week ${year}: you go into the Hall of Fame, in the class of ${year}. ${c.citation}`,
        facts: [
          { k: "Record", v: `${f.rec.w}-${f.rec.l}${f.rec.d ? `-${f.rec.d}` : ""}` },
          { k: "Legacy", v: String(Math.round(f.legacy ?? 0)), tone: "good" },
          ...(c.titles.length ? [{ k: "Titles", v: c.titles.join(", ") }] : []),
        ],
      });
    }
  }
}

/** The legacy the Hall of Fame asks for, and the time out of the cage first. */
export const HOF_LEGACY = 45;
export const HOF_WAIT = 300;

export interface HofCase {
  titles: string[];
  defenses: number;
  /** The best names beaten, best first. */
  wins: { f: Fighter; how: string; year: number }[];
  finishes: number;
  /** "2027–2036" for a career fought wholly in this world; for one that began before it, only its end. */
  years: string;
  citation: string;
}

/** What a Hall of Fame plaque says: the belts, the best wins, the years. */
export function hofCase(w: World, f: Fighter): HofCase {
  const reigns = Object.values(w.promos).flatMap((p) => p.reigns.filter((r) => r.fighter === f.id && !r.interim));
  const byTitle = new Map<string, number>();
  for (const r of reigns) {
    const k = `${reignShort(r)} ${DIVISIONS[r.div]?.name.toLowerCase() ?? r.div}`;
    byTitle.set(k, (byTitle.get(k) ?? 0) + 1);
  }
  // Belts from before this world began (the real careers): the count the fighter came in with.
  const before = KNOWN_TITLES[f.id];
  const older = Math.max(0, (before?.[0] ?? f.reigns) - reigns.length);
  if (older > 0) {
    // The weight isn't known for those (Jones's were at light heavyweight): the promotion's title.
    const k = `${f.id.startsWith("ufc-") || f.tags?.includes("ufc-alum") ? "UFC" : f.id.startsWith("pfl-") ? "PFL" : "World"} title`;
    byTitle.set(k, (byTitle.get(k) ?? 0) + older);
  }
  const titles = [...byTitle].map(([k, n]) => (n > 1 ? `${k} (${n}×)` : k));
  const defenses = reigns.reduce((a, r) => a + r.defenses, 0) + (before?.[1] ?? 0);
  const wins: HofCase["wins"] = [];
  let first = Infinity;
  let here = 0;
  for (const id of f.bouts) {
    const b = w.bouts[id];
    if (!b?.res) continue;
    if (PROMOTIONS[b.promo].tier !== "amateur") {
      first = Math.min(first, b.day);
      here++;
    }
    const side = b.a === f.id ? "a" : "b";
    if (b.res.winner !== side) continue;
    const o = w.fighters[side === "a" ? b.b : b.a];
    if (!o || (o.legacy ?? 0) < 8) continue;
    wins.push({ f: o, how: b.res.method === "DEC" ? "decision" : b.res.method === "SUB" ? "submission" : b.res.method === "KO" || b.res.method === "TKO" ? "knockout" : b.res.method.toLowerCase(), year: ymd(b.day).y });
  }
  wins.sort((a, b) => (b.f.legacy ?? 0) - (a.f.legacy ?? 0));
  const seen = new Set<string>();
  const best = wins.filter((x) => (seen.has(x.f.id) ? false : (seen.add(x.f.id), true))).slice(0, 4);
  const out = f.status === "retired" ? f.retired : undefined;
  const whole = here > 0 && here >= f.rec.w + f.rec.l + f.rec.d;
  const years = whole
    ? `${ymd(first).y}–${out === undefined ? "today" : ymd(out).y}`
    : out === undefined || out === w.start // an older save put every real retirement on the world's first day
      ? ""
      : `${out < w.start ? "last fight" : "retired"} ${ymd(out).y}`;
  const finishes = f.rec.koW + f.rec.subW;
  const finishRate = f.rec.w ? finishes / f.rec.w : 0;
  const citation = [
    titles.length ? `${titles.length > 1 ? "Champion at more than one weight or stage" : `Champion: ${titles[0]}`}${defenses ? `, with ${defenses} successful defence${defenses === 1 ? "" : "s"}` : ""}.` : "Never held the big belt, and never needed it to be remembered.",
    best.length ? `Beat ${best.slice(0, 3).map((x) => fullName(x.f)).join(", ").replace(/, ([^,]*)$/, " and $1")}.` : "",
    finishRate >= 0.7 && f.rec.w >= 10 ? `Finished ${Math.round(finishRate * 100)}% of the wins.` : "",
    xtitles(f).length ? `Outside MMA: ${xtitles(f).slice(0, 3).join(", ")}.` : "",
  ].filter(Boolean).join(" ");
  return { titles, defenses, wins: best, finishes, years, citation };
}

/** Who is next: retired and waiting for July, and still fighting with a Hall of Fame career already. */
export function hofWatch(w: World): { waiting: Fighter[]; bound: Fighter[] } {
  const done = new Set(w.hof.map((h) => h.fighter));
  const all = Object.values(w.fighters).filter((f) => !done.has(f.id) && (f.legacy ?? 0) >= HOF_LEGACY);
  const by = (a: Fighter, b: Fighter) => (b.legacy ?? 0) - (a.legacy ?? 0);
  return {
    waiting: all.filter((f) => f.status === "retired").sort(by).slice(0, 8),
    bound: all.filter((f) => f.status === "active").sort(by).slice(0, 8),
  };
}

/** The July a retired fighter can first be inducted, from today on. */
export function hofEligibleYear(w: World, f: Fighter): number {
  const from = Math.max((f.retired ?? 0) + HOF_WAIT, w.day + 1);
  const y = ymd(from).y;
  return from <= hallDay(y) ? y : y + 1;
}

export type RecordScope = "all" | "world";

export interface RecordEntry {
  /** The fighter, when they are in the world; a legend of the real book is a name and a flag. */
  f?: Fighter;
  name: string;
  country: string;
  v: number;
  text: string;
  /** How much of it came before the world began (the real record book). */
  before?: number;
  /** For a fastest finish: the fight. */
  note?: string;
}

export interface RecordRow {
  key: RecordKey | "reigns";
  label: string;
  rows: RecordEntry[];
  /** Smaller is better (fastest finishes). */
  low?: boolean;
}

const RECORD_LABELS: [RecordKey, string, string][] = [
  ["wins", "Most wins", "wins"],
  ["finishes", "Most finishes", "finishes"],
  ["kos", "Most knockouts", "KO/TKO"],
  ["subs", "Most submissions", "submissions"],
  ["titleWins", "Most title-fight wins", "title-fight wins"],
  ["reign", "Most defences in one reign", "defences"],
  ["streak", "Longest win streak", "in a row"],
  ["bonuses", "Most bonuses", "bonuses"],
  ["fastest", "Fastest finishes", ""],
  ["fights", "Most fights", "fights"],
];

/** The real record book a promotion brings into the world. */
export function realBook(promo: PromoId | "all"): Partial<Record<RecordKey, RealRecord[]>> {
  return promo === "ufc" ? UFC_RECORDS : promo === "pfl" ? PFL_RECORDS : {};
}

const clockOf = (t: number) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;

/** Counts on one promotion's stage since the world began, fighter by fighter. */
function worldCounts(w: World, promo: PromoId) {
  const inc = (m: Map<string, number>, id: string, n = 1) => m.set(id, (m.get(id) ?? 0) + n);
  const c = {
    wins: new Map<string, number>(), finishes: new Map<string, number>(), kos: new Map<string, number>(), subs: new Map<string, number>(),
    titleWins: new Map<string, number>(), bonuses: new Map<string, number>(), fights: new Map<string, number>(),
  };
  const fastest: { id: string; secs: number; b: Bout }[] = [];
  const mine = new Map<string, Bout[]>();
  for (const b of Object.values(w.bouts)) {
    if (b.promo !== promo || b.status !== "done" || !b.res) continue;
    for (const id of [b.a, b.b]) {
      inc(c.fights, id);
      (mine.get(id) ?? mine.set(id, []).get(id)!).push(b);
    }
    for (const x of b.res.bonus ?? []) {
      if (x === "fotn") {
        inc(c.bonuses, b.a);
        inc(c.bonuses, b.b);
      } else if (x === "potn-a") inc(c.bonuses, b.a);
      else if (x === "potn-b") inc(c.bonuses, b.b);
    }
    const id = b.res.winner === "a" ? b.a : b.res.winner === "b" ? b.b : null;
    if (!id || b.res.method === "NC") continue;
    inc(c.wins, id);
    if (isFinish(b.res.method)) {
      inc(c.finishes, id);
      fastest.push({ id, secs: (b.res.round - 1) * b.roundSec + b.res.time, b });
    }
    if (b.res.method === "KO" || b.res.method === "TKO") inc(c.kos, id);
    if (b.res.method === "SUB") inc(c.subs, id);
    if (b.kind === "title" || b.kind === "vacant" || b.kind === "interim") inc(c.titleWins, id);
  }
  return { ...c, fastest, mine };
}

/** The longest run of wins in a list of bouts, starting from a run already going. */
function bestRun(id: string, list: Bout[], seed: number): number {
  let run = seed;
  let best = seed;
  for (const b of list.slice().sort((x, y) => x.day - y.day)) {
    if (b.res!.method === "NC") continue;
    const won = (b.res!.winner === "a" ? b.a : b.res!.winner === "b" ? b.b : null) === id;
    run = won ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/**
 * Every fighter's number for each record at one promotion, best first: the whole list, not
 * the top ten (the fighter page says where anyone stands). "all": the real record book before
 * the world with the world's fights on top; "world": only what happened since it began.
 */
export function recordLists(w: World, promo: PromoId, scope: RecordScope = "all"): RecordRow[] {
  const book = scope === "all" ? realBook(promo) : {};
  const c = worldCounts(w, promo);
  const before = ` before ${ymd(w.start).y}`;
  // A real name finds its fighter by the roster's ids.
  const find = (name: string): Fighter | undefined => w.fighters[`${promo}-${slug(name)}`];
  const entry = (f: Fighter | undefined, name: string, country: string, v: number, text: string, real = 0): RecordEntry => ({ f, name: f ? fullName(f) : name, country: f?.country ?? country, v, text, before: real > 0 ? real : undefined });
  const rows = (key: RecordKey, unit: string, world: Map<string, number>, extra?: (id: string) => number): RecordEntry[] => {
    const list: RecordEntry[] = [];
    const seen = new Set<string>();
    const top = book[key] ?? [];
    for (const r of top) {
      const f = find(r.name);
      if (f) seen.add(f.id);
      const v = r.v + (f ? world.get(f.id) ?? 0 : 0);
      list.push(entry(f, r.name, r.c, v, `${v} ${unit}`, r.v));
    }
    // Below the book's last place: a known real number is kept under it (the book would list it otherwise).
    const floor = top.length ? Math.min(...top.map((r) => r.v)) : Infinity;
    const ids = new Set([...world.keys(), ...(extra ? Object.keys(w.fighters) : [])]);
    for (const id of ids) {
      const f = w.fighters[id];
      if (!f || seen.has(id)) continue;
      const real = extra ? Math.min(extra(id), floor) : 0;
      const v = real + (world.get(id) ?? 0);
      if (v > 0) list.push(entry(f, "", "", v, `${v} ${unit}`, real));
    }
    return list.sort((a, b) => b.v - a.v);
  };
  const out: RecordRow[] = [];
  for (const [key, label, unit] of RECORD_LABELS) {
    if (key === "reign") {
      const best = new Map<string, number>();
      for (const r of w.promos[promo]?.reigns ?? []) {
        if (r.interim || !w.fighters[r.fighter]) continue;
        if (scope === "world" && r.won < w.start) continue;
        best.set(r.fighter, Math.max(best.get(r.fighter) ?? 0, r.defenses));
      }
      const list: RecordEntry[] = [];
      const seen = new Set<string>();
      for (const r of book.reign ?? []) {
        const f = find(r.name);
        if (f) seen.add(f.id);
        const v = Math.max(r.v, f ? best.get(f.id) ?? 0 : 0);
        list.push(entry(f, r.name, r.c, v, `${v} defence${v === 1 ? "" : "s"}`, v === r.v ? r.v : 0));
      }
      for (const [id, v] of best) if (!seen.has(id) && v > 0) list.push(entry(w.fighters[id], "", "", v, `${v} defence${v === 1 ? "" : "s"}`, scope === "all" && w.promos[promo].reigns.some((r) => r.fighter === id && r.won < w.start && r.defenses === v) ? v : 0));
      out.push({ key, label, rows: list.sort((a, b) => b.v - a.v) });
      continue;
    }
    if (key === "streak") {
      const list: RecordEntry[] = [];
      const seen = new Set<string>();
      for (const r of book.streak ?? []) {
        const f = find(r.name);
        if (f) seen.add(f.id);
        // A run still going when the book was printed goes on with the world's wins.
        const v = f ? Math.max(r.v, bestRun(f.id, c.mine.get(f.id) ?? [], r.live ? r.v : 0)) : r.v;
        list.push(entry(f, r.name, r.c, v, `${v} ${unit}`, v === r.v || r.live ? r.v : 0));
      }
      for (const [id, bs] of c.mine) {
        if (seen.has(id) || !w.fighters[id]) continue;
        const v = bestRun(id, bs, 0);
        if (v > 1) list.push(entry(w.fighters[id], "", "", v, `${v} ${unit}`));
      }
      out.push({ key, label, rows: list.sort((a, b) => b.v - a.v) });
      continue;
    }
    if (key === "fastest") {
      const list: RecordEntry[] = (book.fastest ?? []).map((r) => ({ ...entry(find(r.name), r.name, r.c, r.v, `${clockOf(r.v)}`, r.v), note: r.note }));
      for (const x of c.fastest) {
        const f = w.fighters[x.id];
        if (!f) continue;
        const opp = w.fighters[x.b.a === x.id ? x.b.b : x.b.a];
        list.push({ ...entry(f, "", "", x.secs, clockOf(x.secs)), note: `${x.b.res!.method === "SUB" ? "SUB" : "KO"} v ${opp?.surname ?? ""}` });
      }
      out.push({ key, label, low: true, rows: list.sort((a, b) => a.v - b.v) });
      continue;
    }
    out.push({ key, label, rows: rows(key, unit, c[key], key === "titleWins" && scope === "all" ? (id) => knownTitles(w, promo, id) : undefined) });
  }
  for (const r of out) for (const e of r.rows) if (e.before && e.before !== e.v && !r.low) e.text += ` · ${e.before}${before}`;
  return out;
}

/** The record book at one promotion (the top ten of each list), or over whole careers ("all"). */
export function records(w: World, promo: PromoId | "all" = "ufc", scope: RecordScope = "all"): RecordRow[] {
  if (promo !== "all") return recordLists(w, promo, scope).map((r) => ({ ...r, rows: r.rows.slice(0, 10) }));
  const all = Object.values(w.fighters);
  const top = (key: RecordKey | "reigns", k: (f: Fighter) => number, label: string, unit: string): RecordRow => ({
    key,
    label,
    rows: all.map((f) => ({ f, v: k(f) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 10).map(({ f, v }) => entry0(f, v, `${v} ${unit}`)),
  });
  return [
    top("wins", (f) => f.rec.w, "Most professional wins", "wins"),
    top("finishes", (f) => f.rec.koW + f.rec.subW, "Most finishes", "finishes"),
    top("kos", (f) => f.rec.koW, "Most knockouts", "KO/TKO"),
    top("subs", (f) => f.rec.subW, "Most submissions", "submissions"),
    top("streak", (f) => f.bestStreak ?? 0, "Longest win streaks", "in a row"),
    top("reigns", (f) => f.reigns, `Most title reigns (UFC and ${PROMOTIONS.pfl.short})`, "reigns"),
  ];
}

const entry0 = (f: Fighter, v: number, text: string): RecordEntry => ({ f, name: fullName(f), country: f.country, v, text });

const ORD = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
const STANDING_KEYS: RecordKey[] = ["wins", "finishes", "kos", "subs", "titleWins", "reign", "streak", "bonuses", "fights"];
const STANDING_WORD: Partial<Record<RecordKey, string>> = { wins: "wins", finishes: "finishes", kos: "knockouts", subs: "submissions", titleWins: "title-fight wins", reign: "defences in one reign", streak: "win streak", bonuses: "bonuses", fights: "fights" };

/** Where a fighter stands in the all-time book at their promotion: the top ten places they hold. */
export function recordStanding(w: World, f: Fighter, lists?: RecordRow[]): string[] {
  // A retired fighter stands in the book of the stage they last fought on.
  const last = f.bouts.map((id) => w.bouts[id]).filter((b) => b?.status === "done" && PROMOTIONS[b.promo].rankSize).pop();
  const promo = f.promo && PROMOTIONS[f.promo].rankSize ? f.promo : last?.promo ?? f.prior?.promo;
  if (!promo || !PROMOTIONS[promo].rankSize) return [];
  const short = PROMOTIONS[promo].short;
  const out: { i: number; text: string }[] = [];
  for (const r of lists ?? recordLists(w, promo)) {
    if (!STANDING_KEYS.includes(r.key as RecordKey)) continue;
    const i = r.rows.findIndex((x) => x.f === f);
    if (i < 0 || i >= 10) continue;
    const me = r.rows[i];
    const word = STANDING_WORD[r.key as RecordKey];
    // Ties share the place.
    const place = r.rows.findIndex((x) => x.v === me.v);
    if (place === 0) {
      const tied = r.rows.filter((x) => x.v === me.v).length > 1;
      out.push({ i: place, text: `${tied ? "Shares" : "Holds"} the ${short} record for ${word} (${me.v})` });
    } else {
      const ahead = r.rows[place - 1];
      const gap = ahead.v - me.v;
      out.push({ i: place, text: `${ORD(place + 1)} all-time in ${short} ${word}, ${gap} behind ${ahead.name}` });
    }
  }
  return out.sort((a, b) => a.i - b.i).map((x) => x.text);
}

/** Writes the book down as it stands, with no news: a new world, or a save from before the book. */
export function seedRecords(w: World): void {
  if (w.recordBook) return;
  for (const p of WATCHED) checkRecords(w, p, undefined, true);
}

/** The books kept for news: the promotions with a real book behind them. */
const WATCHED: PromoId[] = ["ufc", "pfl"];
const NEWS_KEYS: RecordKey[] = ["wins", "finishes", "kos", "subs", "titleWins", "reign", "streak", "bonuses", "fights", "fastest"];

type Broken = (f: Fighter, label: string, v: number, was: RecordEntry) => void;

/** One fighter's numbers for the book at one promotion, from their own fights and the real book: what recordLists has for them. */
function ownNumbers(w: World, promo: PromoId, f: Fighter): Record<RecordKey, number> {
  const book = realBook(promo);
  const mine: Bout[] = [];
  const n: Record<RecordKey, number> = { wins: 0, finishes: 0, kos: 0, subs: 0, titleWins: 0, reign: 0, streak: 0, bonuses: 0, fastest: Infinity, fights: 0 };
  for (const id of f.bouts) {
    const b = w.bouts[id];
    if (!b || b.promo !== promo || b.status !== "done" || !b.res) continue;
    mine.push(b);
    n.fights++;
    const side = b.a === f.id ? "a" : "b";
    for (const x of b.res.bonus ?? []) if (x === "fotn" || x === `potn-${side}`) n.bonuses++;
    if (b.res.winner !== side || b.res.method === "NC") continue;
    n.wins++;
    if (isFinish(b.res.method)) {
      n.finishes++;
      n.fastest = Math.min(n.fastest, (b.res.round - 1) * b.roundSec + b.res.time);
    }
    if (b.res.method === "KO" || b.res.method === "TKO") n.kos++;
    if (b.res.method === "SUB") n.subs++;
    if (b.kind === "title" || b.kind === "vacant" || b.kind === "interim") n.titleWins++;
  }
  const real = (key: RecordKey) => book[key]?.find((r) => w.fighters[`${promo}-${slug(r.name)}`] === f);
  for (const key of ["wins", "finishes", "kos", "subs", "titleWins", "bonuses", "fights"] as const) {
    const r = real(key);
    if (r) n[key] += r.v;
    else if (key === "titleWins" && book[key]?.length) n[key] += Math.min(knownTitles(w, promo, f.id), ...book[key]!.map((x) => x.v));
  }
  for (const r of w.promos[promo]?.reigns ?? []) if (r.fighter === f.id && !r.interim) n.reign = Math.max(n.reign, r.defenses);
  n.reign = Math.max(n.reign, real("reign")?.v ?? 0);
  const run = real("streak");
  n.streak = Math.max(run?.v ?? 0, bestRun(f.id, mine, run?.live ? run.v : 0));
  return n;
}

/** Title fights won before the world began, as the roster's title history has them: a belt won and each defence. */
const knownTitles = (w: World, promo: PromoId, id: string): number =>
  promo === "ufc" && w.fighters[id]?.joined <= w.start && KNOWN_TITLES[id] ? KNOWN_TITLES[id][0] + KNOWN_TITLES[id][1] : 0;

/** A record in somebody else's hands: the news, the legacy, and a word to the player when it's theirs. */
function recordFalls(w: World, promo: PromoId, key: RecordKey, f: Fighter, v: number, held: { who: string; v: number }, onBreak?: Broken): void {
  const low = key === "fastest";
  const before = w.fighters[held.who];
  const was: RecordEntry = { f: before, name: before ? fullName(before) : held.who, country: before?.country ?? "", v: held.v, text: "" };
  addLegacy(f, { records: 5 });
  const short = PROMOTIONS[promo].short;
  const what = low ? `the fastest finish in ${short} history (${clockOf(v)})` : `the ${short} record for ${STANDING_WORD[key] ?? key}: ${v}`;
  addNews(w, { kind: "other", promo, fighters: [f.id], big: true, text: `${fullName(f)} sets ${what}, passing ${was.name}${low ? ` (${clockOf(held.v)})` : ` (${held.v})`}.` });
  onBreak?.(f, what, v, was);
}

/**
 * After an event: a record broken makes the news once, earns its holder legacy and, for the
 * player's fighter, a note in the inbox. With the card's fights given, only the fighters who were
 * on it are looked at: nobody else's numbers moved. (Every fight of the promotion's history used to
 * be counted again after every card: a sixth of a late year's time.) The first look, and the one
 * after a result is overturned, count everything and write the book down quietly.
 */
export function checkRecords(w: World, promo: PromoId, onBreak?: Broken, quiet = false, card?: Bout[]): void {
  if (!WATCHED.includes(promo)) return;
  const book = (w.recordBook ??= {});
  const real = realBook(promo);
  const keys = NEWS_KEYS.filter((k) => real[k]);
  if (card && !quiet && keys.every((k) => book[`${promo}:${k}`])) {
    const on = [...new Set(card.flatMap((b) => [b.a, b.b]))].map((id) => w.fighters[id]).filter(Boolean).map((f) => ({ f, n: ownNumbers(w, promo, f) }));
    for (const key of keys) {
      const k = `${promo}:${key}`;
      const held = book[k];
      const better = (a: number, b: number) => (key === "fastest" ? a < b : a > b);
      // The holder's own number first (a tie leaves the record where it is), then anyone past it.
      let who = held.who;
      let v = on.find((x) => x.f.id === held.who)?.n[key] ?? held.v;
      if (!better(v, held.v)) v = held.v;
      let top: Fighter | null = null;
      for (const x of on) if (better(x.n[key], v)) [who, v, top] = [x.f.id, x.n[key], x.f];
      if (top && who !== held.who) recordFalls(w, promo, key, top, v, held, onBreak);
      if (who !== held.who || v !== held.v) book[k] = { who, v };
    }
    return;
  }
  for (const r of recordLists(w, promo)) {
    // Only a record with real history behind it is news: a book of a few seasons is not.
    if (!NEWS_KEYS.includes(r.key as RecordKey) || !real[r.key as RecordKey] || !r.rows.length) continue;
    const k = `${promo}:${r.key}`;
    const top = r.rows[0];
    const who = top.f?.id ?? top.name;
    const held = book[k];
    // A tie does not break a record, and the holder adding to it is no news.
    const beaten = held && held.who !== who && (r.low ? top.v < held.v : top.v > held.v);
    if (!quiet && held && beaten && top.f) recordFalls(w, promo, r.key as RecordKey, top.f, top.v, held, onBreak);
    if (!held || held.who !== who || held.v !== top.v) book[k] = { who, v: top.v };
  }
}

/** The case for number one on the all-time list: the citation, the lead over number two, and since when. */
export function goatCase(w: World): { f: Fighter; next?: Fighter; lead: number; since?: number; c: HofCase } | null {
  const [f, next] = goatList(w, 2);
  if (!f) return null;
  return { f, next, lead: Math.round((f.legacy ?? 0) - (next?.legacy ?? 0)), since: w.goat?.id === f.id ? w.goat.since : undefined, c: hofCase(w, f) };
}

export function legacyText(v: number): string {
  if (v >= 150) return "All-time great";
  if (v >= 90) return "Hall of Famer";
  if (v >= 50) return "Champion's résumé";
  if (v >= 20) return "Notable career";
  if (v >= 5) return "Building a name";
  return "Starting out";
}

export { clamp };
