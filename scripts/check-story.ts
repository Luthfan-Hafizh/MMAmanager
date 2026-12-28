// Every conversation, played to its end whichever way it's answered. Careers of each kind are played
// (the answers to the ordinary messages are the first ones), and whenever a talk could come up in one
// of them, all of its branches are walked: every reply, every node behind it. The stories run as they
// do in the game, a chapter at a time, one way taken for good and the others only tried. It holds the
// talks to these:
//   - every reply leads somewhere, every talk ends, and nothing breaks on the way;
//   - every line reads (scripts/text-rules.ts), and none is longer than a breath;
//   - a real person is never given words: a real client or rival is told about, not quoted;
//   - money only moves when the reply, or what was just said, names the sum;
//   - the effects are small: this is a career in a cage, and a chat doesn't win it;
//   - what an answer says it will do (story/look.ts) is what it does, and saying so changes nothing;
//   - an answer that can go two ways has a place to go for both.
// Some talks wait for a bad spell: a tired body, an empty bank, a friend gone cold, fights turned down. A
// few times in each career the world is bent that way for a moment and put back, and the chapters the
// stories didn't get to by themselves are walked too. At the end: what was never reached, in any career. The other exchanges (a contract argued at a table, an
// argument in public, the sit-down with a future client, the gym door, the press room) are played beside
// them, in scripts/exchanges.ts.
//
//   npm run check:story [-- --quick] [--jobs=N] [--only=debut,agency,table] [--read=coach-loss] [--texts=file]

import { readFileSync, writeFileSync } from "node:fs";
import { Rng } from "../src/core/rng";
import { fmtDate } from "../src/core/time";
import { money } from "../src/core/util";
import type { Fighter, World } from "../src/model/types";
import type { DivisionId } from "../src/data/divisions";
import { createWorld, starterClients, type NewGameOptions } from "../src/world/create";
import { fullName, signedFight } from "../src/world/core";
import { advanceDay, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { autoAnswer } from "../src/career/actions";
import { hireManager } from "../src/career/offers";
import { hirePerson } from "../src/career/staff";
import { marketOf } from "../src/career/people";
import { addHeat } from "../src/career/rivals";
import { runScenario, SCENARIOS } from "../src/world/scenarios";
import { ARCS, TALKS } from "../src/story/book";
import { arcWho, begin, bring, reply as answerScene, sceneById, sit, talkers, teaser, aboutOf } from "../src/story/engine";
import { peopleOf, personOf } from "../src/story/people";
import { ctxOf } from "../src/story/ctx";
import { effectsOf, lookAhead } from "../src/story/look";
import { arcOf, stateOf, talksOf } from "../src/story/state";
import { standingLine } from "../src/story/standing";
import type { Node, Person, Scene, Talk } from "../src/story/types";
import { exchange, EXCHANGES, type ExchangeKind } from "./exchanges";
import { faultsIn } from "./text-rules";
import { inThreads, jobsFrom, reply, threadPart } from "./pool";

interface Part { kind: string; seed: number; days: number; read?: string }
interface Out { kind: string; faults: [string, string][]; seen: string[]; walks: Record<string, number>; paths: number; texts: string[]; ends: string[]; read: string[]; note: string }

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const made = (x: object) => ({ first: "Rio", surname: "Tester", sex: "M", country: "US", div: "LW", age: 23, height: 70, reach: 72, stance: "orthodox", art: "boxing", talent: "phenom", start: "debut", ...x });
/** What was said at the gym door (career/door.ts), for the talks that come back to it years later. */
const door = (far: "average" | "prospect" | "phenom", said: string) => ({ door: { said, far } });
/** The careers: who, and how long. */
const KINDS: Record<string, { o: Partial<NewGameOptions> & { created?: unknown; takeover?: string }; days: number; ready?: (w: World) => void }> = {
  debut: { o: { created: made(door("phenom", "I'm going to be the champion of the world.")) as never }, days: 900 },
  amateur: { o: { created: made({ first: "Ana", sex: "F", country: "BR", div: "WSW", age: 20, height: 64, reach: 64, art: "bjj", start: "amateur", talent: "prospect" }) as never }, days: 700 },
  regional: { o: { created: made({ country: "ID", div: "WW", age: 27, height: 72, reach: 74, art: "muaythai", start: "regional", ...door("average", "I don't know. But I'll be here every morning.") }) as never }, days: 1100, ready: team },
  veteran: { o: { created: made({ country: "GB-ENG", div: "FW", age: 31, height: 69, reach: 70, art: "wrestling", start: "regional", talent: "average" }) as never }, days: 900, ready: team },
  star: { o: { created: made({ country: "JP", div: "FLY", age: 25, height: 66, reach: 68, art: "karate", start: "regional", ...door("prospect", "As far as the good ones go, if I'm taught right.") }) as never }, days: 800, ready: (w) => { team(w); lift(w, 7.5); } },
  real: { o: { takeover: "champ:ufc:FW" }, days: 600, ready: team },
  agency: { o: { mode: "manager" }, days: 900 },
};

/** A manager and a few people of their own. */
function team(w: World): void {
  const f = w.fighters[w.career.fighters[0]];
  w.career.money += 90_000;
  hireManager(w, f, 60);
  const pool = marketOf(w);
  for (const role of ["striking", "sc", "nutrition", "pr", "scout"]) {
    const p = pool.find((x) => x.role === role);
    if (p) hirePerson(w, f, p);
  }
}
/** Far better than the level they start at: a title comes quickly. */
function lift(w: World, d: number): void {
  const f = w.fighters[w.career.fighters[0]];
  for (const k of Object.keys(f.attrs) as (keyof typeof f.attrs)[]) f.attrs[k] = Math.min(19, f.attrs[k] + d);
}

const part = threadPart<Part>();
if (part) reply((EXCHANGES as readonly string[]).includes(part.kind) ? across(part) : play(part));
else {
  const quick = process.argv.includes("--quick");
  const only = arg("only")?.split(",");
  const read = arg("read");
  const parts: Part[] = Object.keys(KINDS).filter((k) => !only || only.includes(k)).flatMap((kind, i) => (quick ? [0] : [0, 1]).map((s) => ({ kind, seed: 40 + i + s * 100, days: Math.round(KINDS[kind].days * (quick ? 0.6 : 1)), read })));
  parts.push(...EXCHANGES.filter((k) => !only || only.includes(k)).map((kind, i) => ({ kind, seed: 70 + i, days: quick ? 12 : 40 })));
  const t0 = Date.now();
  const all = await inThreads<Part, Out>(parts, jobsFrom(process.argv));
  for (const x of all) console.log(x.note);
  if (read) console.log(`\n${all.flatMap((x) => x.read).slice(0, Number(arg("show") ?? 12)).join("\n\n")}`);
  const seen = new Set(all.flatMap((x) => x.seen));
  const walks: Record<string, number> = {};
  for (const x of all) for (const [k, n] of Object.entries(x.walks)) walks[k] = (walks[k] ?? 0) + n;
  const texts = [...new Set(all.flatMap((x) => x.texts))];
  if (arg("texts")) writeFileSync(arg("texts")!, texts.join("\n"));
  for (const t of TALKS) for (const [id, n] of Object.entries(t.nodes)) if (Array.isArray(n.replies)) for (const x of n.replies) if (x.risk && !t.nodes[x.risk.go]) all[0].faults.push(["a bad way that leads nowhere", `${t.id}/${id}: ${x.risk.go}`]);
  const never = TALKS.filter((t) => !walks[t.id]).map((t) => t.id);
  const missed: string[] = [];
  for (const t of TALKS) if (walks[t.id]) for (const [id, n] of Object.entries(t.nodes)) {
    if (!seen.has(`${t.id}/${id}`)) missed.push(`${t.id}/${id}`);
    else if (Array.isArray(n.replies)) n.replies.forEach((_, i) => { if (!seen.has(`${t.id}/${id}/${i}`)) missed.push(`${t.id}/${id}#${i + 1}`); });
  }
  const ends = new Map<string, number>();
  for (const e of all.flatMap((x) => x.ends)) ends.set(e, (ends.get(e) ?? 0) + 1);
  console.log(`\n${TALKS.length} talks and chapters, ${ARCS.length} stories; ${Object.values(walks).reduce((a, b) => a + b, 0)} played through in ${all.reduce((a, x) => a + x.paths, 0)} ways, ${texts.length} different lines, in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  console.log(`How the stories ended: ${[...ends].sort().map(([k, n]) => `${k} ${n}`).join(", ") || "none did"}`);
  if (never.length) console.log(`Never came up: ${never.join(", ")}`);
  if (missed.length) console.log(`Never reached: ${missed.join(", ")}`);
  const faults = new Map<string, Set<string>>();
  for (const x of all) for (const [k, e] of x.faults) (faults.get(k) ?? faults.set(k, new Set()).get(k)!).add(e);
  for (const [k, e] of faults) {
    console.log(`\nMISS ${k}: ${e.size}`);
    for (const x of [...e].slice(0, process.argv.includes("--all") ? 200 : 8)) console.log(`     ${x.slice(0, 330)}`);
  }
  console.log(faults.size ? `\n${faults.size} kinds of fault.` : "\nok   every conversation reads, ends and does what it says");
  process.exit(faults.size ? 1 : 0);
}

function start(kind: string, seed: number): World {
  const roster = JSON.parse(readFileSync("public/data/roster.json", "utf8"));
  const k = KINDS[kind];
  const base = { name: "Story", seed, mode: "fighter", difficulty: "normal", ...k.o } as NewGameOptions;
  if (base.takeover?.includes(":")) {
    const [, p, d] = base.takeover.split(":");
    const probe = createWorld(roster, { name: "x", seed: 1, mode: "manager", difficulty: "normal" } as never);
    base.takeover = probe.promos[p as "ufc"].champs[d as DivisionId] ?? undefined;
  }
  if (base.mode === "manager") {
    const probe = createWorld(roster, { ...base } as never);
    const list = starterClients(probe, 40);
    base.clients = [...list.filter((f) => !f.real).slice(0, 4), ...list.filter((f) => f.real).slice(0, 2)].map((f) => f.id);
    base.agency = "The Story Agency";
    base.managerName = "Sam Teller";
  }
  const w = createWorld(roster, base);
  k.ready?.(w);
  return w;
}

/** One of the exchanges that aren't in the book of talks: `days` is how many times each is played. */
function across(o: Part): Out {
  const t0 = Date.now();
  const x = exchange(o.kind as ExchangeKind, o.seed, o.days, start, () => JSON.parse(readFileSync("public/data/roster.json", "utf8")) as never);
  return { kind: o.kind, faults: x.faults, seen: [], walks: {}, paths: x.ways, texts: x.texts, ends: [], read: [], note: `${x.notes.join("\n")} (${((Date.now() - t0) / 1000).toFixed(0)} s)` };
}

function play(o: Part): Out {
  const t0 = Date.now();
  const out: Out = { kind: o.kind, faults: [], seen: [], walks: {}, paths: 0, texts: [], ends: [], read: [], note: "" };
  const r = new Rng(`story:${o.kind}:${o.seed}`);
  const seen = new Set<string>();
  const texts = new Set<string>();
  const w = start(o.kind, o.seed);
  const first = w.day;
  let where = "";
  let bent = "";
  const fault = (rule: string, ex: string) => {
    if (out.faults.length < 400) out.faults.push([rule, `[${o.kind}] ${where}${bent}: ${ex}`]);
  };
  const text = (t: string | undefined, from: string) => {
    if (t === undefined) return;
    if (texts.has(t)) return;
    texts.add(t);
    if (!t.trim()) fault("an empty line", from);
    for (const [rule, at] of faultsIn(t, from)) fault(rule, `${from}: ${at}`);
    if (t.length > 330) fault("a line too long to say", `${from} (${t.length}): ${t}`);
  };

  let looks = 0;
  /** One way through a talk: the answers given, or as many as it takes. Returns how many replies stood at the last stop. */
  const walk = (x: World, f: Fighter, p: Person, talk: Talk, way: number[], keepIt: boolean): number[] | null => {
    const s: Scene | null = talk.theirs || talk.arc ? sit(x, bring(x, f, p, talk).id) : begin(x, f, p.key, talk.id);
    if (!s) {
      fault("a talk that won't start", talk.id);
      return null;
    }
    let at = "start";
    let said = 0;
    const read = () => {
      for (const l of s.log.slice(said)) {
        text(l.text, `${talk.id}/${at}`);
        const person = p.fighter ?? (p.key.includes(":") ? x.fighters[p.key.split(":")[1]] : undefined);
        if (l.by === "them" && person?.real) fault("a real person is quoted", `${talk.id}/${at} (${fullName(person)}): ${l.text}`);
        if (l.by === "them" && f.real && p.who === "family") fault("a family made up for a real fighter", `${talk.id}/${at}: ${l.text}`);
      }
      said = s.log.length;
    };
    const visit = (id: string) => {
      seen.add(`${talk.id}/${id}`);
      const n: Node | undefined = talk.nodes[id];
      if (n && !s.done && !s.replies.length) fault("a stop with nothing to say", `${talk.id}/${id}`);
      if (n && Array.isArray(n.replies) && n.replies.length && s.done && s.node === id && !s.replies.length) fault("replies written and none on offer", `${talk.id}/${id}`);
    };
    read();
    visit("start");
    const choices: number[] = [];
    for (let g = 0; !s.done; g++) {
      if (g > 14) {
        fault("a talk that goes round in circles", talk.id);
        break;
      }
      for (const q of s.replies) {
        text(q.text, `${talk.id}/${at} reply`);
        text(q.hint, `${talk.id}/${at} hint`);
      }
      if (new Set(s.replies.map((q) => q.text)).size < s.replies.length) fault("the same reply twice", `${talk.id}/${at}: ${s.replies.map((q) => q.text).join(" | ")}`);
      if (!keepIt && g >= way.length) {
        choices.push(...s.replies.map((q) => q.i));
        // Left standing: the caller tries each of these from the start.
        if (choices.length) return choices;
      }
      const q = keepIt ? r.pick(s.replies) : s.replies.find((z) => z.i === way[g]);
      if (!q) {
        fault("a reply that comes and goes", `${talk.id}/${at}: ${way.join(">")}`);
        return null;
      }
      seen.add(`${talk.id}/${at}/${q.i}`);
      const was = x.career.money;
      const heard = s.log.slice(-4).map((l) => l.text).join(" ");
      const go = q.go;
      if (go !== "end" && !talk.nodes[go]) fault("a reply that leads nowhere", `${talk.id}/${at} -> ${go}: ${q.text}`);
      // One answer in nine is looked at first: what it promises has to be what it does.
      const peek = !q.risk && looks++ % 9 === 0;
      const before = peek ? s.facts.map((z) => ({ ...z })) : [];
      const keep = () => JSON.stringify([x.career.talks, x.career.money, x.career.fc[f.id], f.attrs, f.morale, f.fatigue, f.pop, p.fighter?.morale, x.news.length, x.inbox.length]);
      const still = peek ? keep() : "";
      const fx = peek ? lookAhead(x, s.id, q.i) : [];
      if (peek && still !== keep()) fault("looking at an answer changed something", `${talk.id}/${at}: ${q.text}`);
      answerScene(x, s.id, q.i);
      if (peek) {
        const did = effectsOf(before, s.facts).slice(0, 5);
        const said2 = fx.filter((z) => !["Training", "Focus"].includes(z.k) || did.some((y) => y.k === z.k));
        if (JSON.stringify(did) !== JSON.stringify(said2)) fault("an answer that does something else than it says", `${talk.id}/${at}: ${q.text}: said ${JSON.stringify(said2)}, did ${JSON.stringify(did)}`);
      }
      // The bad way of one that can go two ways.
      const to = q.risk && s.node !== go ? s.node : go;
      if (q.risk && to !== go) seen.add(`${talk.id}/${at}/${q.i}/bad`);
      if (to !== "end" && talk.nodes[to]) {
        at = to;
        read();
        visit(to);
      } else read();
      const paid = Math.round(was - x.career.money);
      if (paid > 0) {
        const sum = money(paid);
        const told = `${q.text} ${q.hint ?? ""} ${heard} ${aboutOf(x, s)}`;
        if (!told.includes(sum)) fault("money gone without a word", `${talk.id}/${at}: ${sum} after "${q.text}" (${q.hint ?? "no hint"})`);
      }
    }
    for (const x2 of s.facts) {
      text(`${x2.k}: ${x2.v}`, `${talk.id} so far`);
      const v = Number(x2.v.replace("−", "-").replace(/[^-\d.]/g, ""));
      if (/^[+−]/.test(x2.v) && !/\$/.test(x2.v)) {
        const most = /trust|matchmaker|name$|name /i.test(x2.k) ? 24 : /Morale|morale/.test(x2.k) ? 12 : /Popularity/.test(x2.k) ? 3 : /Fatigue/.test(x2.k) ? 16 : /Heat/.test(x2.k) ? 30 : /drilled/.test(x2.k) ? 8 : /Legacy/.test(x2.k) ? 12 : 30;
        if (Math.abs(v) > most) fault("an effect too big for a talk", `${talk.id}: ${x2.k} ${x2.v}`);
      }
      if (w.career.mode === "manager" && /^(Morale|Your )/.test(x2.k)) fault("an agency told about itself", `${talk.id}: ${x2.k} ${x2.v}`);
    }
    for (const m of (x.career.talks?.people[`${f.id}/${p.key}`]?.mem ?? []).slice(0, 2)) text(m.text, `${talk.id} remembers`);
    if (s.sum) text(s.sum, `${talk.id} sum`);
    if (o.read === talk.id && !keepIt) out.read.push([`--- ${talk.id} (${o.kind}, ${fmtDate(x.day)}, ${p.name}, ${p.role})`, ...s.log.map((l) => (l.by === "you" ? `      YOU: ${l.text}` : l.by === "scene" ? `  (${l.text})` : `  ${l.by === "other" ? l.who : p.call}: ${l.text}`)), `      ${s.facts.map((z) => `${z.k} ${z.v}`).join(" · ")}`].join("\n"));
    return [];
  };

  /** A talk every way it can go, each from the same moment; then, sometimes, one of them for good. */
  const explore = (f0: Fighter, p0: Person, talk: Talk, forGood: boolean) => {
    where = `${fmtDate(w.day)} ${fullName(f0)}`;
    out.walks[talk.id] = (out.walks[talk.id] ?? 0) + 1;
    // A knee that goes in a camp can take a fight off its card: only there the whole world is kept. Elsewhere
    // a talk reaches the career, the people in it, the inbox and the news, and may bring somebody new.
    const heavy = /^knee/.test(talk.id);
    const near = heavy ? [] : [...new Set([f0.id, p0.fighter?.id, ...w.career.fighters].filter((id): id is string => !!id && !!w.fighters[id]))];
    const snap = heavy ? null : { career: structuredClone(w.career), people: near.map((id) => structuredClone(w.fighters[id])), known: Object.keys(w.fighters).length, inbox: structuredClone(w.inbox.slice(0, 40)), rest: w.inbox.slice(40), news: w.news.slice(), rng: w.rng, ids: { ...w.ids } };
    const back = () => {
      if (!snap) return;
      w.career = structuredClone(snap.career);
      for (const x of snap.people) w.fighters[x.id] = structuredClone(x);
      const ids = Object.keys(w.fighters);
      for (const id of ids.slice(snap.known)) delete w.fighters[id];
      w.inbox = [...structuredClone(snap.inbox), ...snap.rest];
      w.news = snap.news.slice();
      w.rng = snap.rng;
      w.ids = { ...snap.ids };
    };
    const todo: number[][] = [[]];
    let ways = 0;
    while (todo.length && ways < 90) {
      const way = todo.pop()!;
      const x = heavy ? structuredClone(w) : w;
      const f = x.fighters[f0.id];
      const p = personOf(x, f, p0.key);
      if (!p) {
        fault("somebody who isn't there", `${talk.id}: ${p0.key}`);
        break;
      }
      try {
        const next = walk(x, f, p, talk, way, false);
        if (next?.length) for (const i of next) todo.push([...way, i]);
        else ways++;
      } catch (e) {
        fault("a talk breaks", `${talk.id} ${way.join(">")}: ${String((e as Error).stack ?? e).split("\n").slice(0, 4).join(" < ")}`);
        ways++;
      }
      back();
    }
    out.paths += ways;
    if (!forGood) return;
    const f = w.fighters[f0.id];
    const p = personOf(w, f, p0.key);
    if (p) walk(w, f, p, talk, [], true);
  };

  /** Everything that could be said today. */
  const today = (most: number) => {
    for (const f of [...talkers(w)]) {
      for (const p of peopleOf(w, f, true)) {
        text(p.role, "a person's role");
        text(p.note || undefined, `${p.key} note`);
        text(standingLine(w, f, p) || undefined, `${p.key} standing`);
        const probe = { id: `p${w.day}`, talk: "", who: p.key, fighter: f.id, day: w.day, node: "start", log: [], replies: [], facts: [] } as Scene;
        for (const talk of TALKS) {
          if (talk.arc || talk.who !== p.who || (out.walks[talk.id] ?? 0) >= most) continue;
          const c = ctxOf(w, w.fighters[f.id], p, probe, false);
          if (talk.when(c) <= 0 || (talk.once && talksOf(w).seen[`${f.id}/${talk.id}`] !== undefined)) continue;
          const s = { ...probe, talk: talk.id };
          text(aboutOf(w, s), `${talk.id} about`);
          if (!talk.cast) text(teaser(w, s) || undefined, `${talk.id} first line`);
          explore(w.fighters[f.id], p, talk, r.chance(0.35));
          if (!w.career.fc[f.id]) return;
        }
      }
    }
  };

  /** The world as it stands, to put back: the career, one fighter, the inbox and the news. */
  const held = (id: string) => {
    const career = structuredClone(w.career), f = structuredClone(w.fighters[id]), inbox = structuredClone(w.inbox.slice(0, 40)), rest = w.inbox.slice(40), news = w.news.slice(), rng = w.rng, ids = { ...w.ids };
    return () => {
      w.career = career;
      w.fighters[id] = f;
      w.inbox = [...inbox, ...rest];
      w.news = news;
      w.rng = rng;
      w.ids = ids;
    };
  };
  /** What a career may never bring by itself, one at a time. */
  const BENDS: Record<string, (f: Fighter) => void> = {
    tired: (f) => { f.fatigue = 74; },
    broke: () => { w.career.money = 1200; },
    overdrawn: () => { w.career.money = -900; },
    flush: () => { w.career.money = 2_500_000; },
    cold: (f) => {
      for (const p of peopleOf(w, f, true)) stateOf(w, f, p.key).mood = 18;
      for (const p of Object.values(w.career.fc[f.id].staff ?? {})) if (p) p.trust = 18;
    },
    "turned down": (f) => {
      const of = { fighter: f.id, promo: f.promo!, opp: Object.keys(w.fighters)[0], ev: w.upcoming[0], day: w.day + 30, div: f.div, rounds: 3, kind: "regular", show: 9000, win: 9000, shortNotice: false, made: w.day - 20, expires: w.day - 10, status: "declined" } as const;
      for (const id of ["bend-1", "bend-2", "bend-3"]) w.career.fightOffers.push({ ...of, id } as never);
    },
    "no short notice": (f) => { w.career.fc[f.id].shortNotice = false; f.fatigue = 20; },
    "said fine": (f) => {
      stateOf(w, f, "coach").mem.unshift({ day: w.day - 4, text: "You said you were fine.", tag: "fine" });
      f.injury = { name: "Knee sprain", area: "leg", until: w.day + 30, severity: 2, from: "training", start: w.day - 1 };
    },
    heat: (f) => {
      const b = signedFight(w, f);
      const other = b ? (b.a === f.id ? b.b : b.a) : null;
      if (other) addHeat(w, f, w.fighters[other], 64, "Said something about the family");
    },
  };
  const bend = (only?: string) => {
    const f0 = talkers(w)[0];
    if (!f0) return;
    for (const [name, make] of Object.entries(BENDS)) {
      if (only && name !== only) continue;
      const back = held(f0.id);
      make(w.fighters[f0.id]);
      bent = ` (${name})`;
      today(2);
      bent = "";
      back();
    }
    if (only) return;
    // The chapters a story hasn't come to: from its first page, with nothing remembered and with a lot of it.
    for (const talk of TALKS) {
      if (!talk.arc || (out.walks[talk.id] ?? 0) >= 2) continue;
      const arc = ARCS.find((a) => a.id === talk.arc!.id);
      if (!arc || arc.mode !== w.career.mode || (f0.real && w.career.mode === "fighter" && !out.walks[TALKS.find((x) => x.arc?.id === arc.id)!.id])) continue;
      for (const d of [{}, { wise: 6, asked: 3, hold: 3, fair: 3, taught: true, came: true, told: true, kind: true, luck: true }]) {
        const back = held(f0.id);
        const f = w.fighters[f0.id];
        const t = talksOf(w);
        // Who and what the first chapter settles: the kid's name, the colour of the car.
        const zero = TALKS.find((x) => x.arc?.id === arc.id && x.arc.step === 0)!;
        const p0 = zero.cast ? personOf(w, f, arcWho(w, f, zero)) : null;
        const s0 = { id: "cast", talk: zero.id, who: p0?.key ?? "", fighter: f.id, day: w.day, node: "start", log: [], replies: [], facts: [], d: {} } as unknown as Scene;
        if (p0) zero.cast!(ctxOf(w, f, p0, s0, false));
        t.arcs = [...t.arcs.filter((a) => !(a.fighter === f.id && a.id === arc.id)), { id: arc.id, fighter: f.id, step: talk.arc.step, start: w.day - 60, next: w.day, d: { ...s0.d, ...d }, log: [] } as never];
        const p = personOf(w, f, arcWho(w, f, talk));
        const c = p && ctxOf(w, f, p, { id: "probe", talk: talk.id, who: p.key, fighter: f.id, day: w.day, node: "start", log: [], replies: [], facts: [], d: { arc: arc.id } } as Scene, false);
        if (p && c && talk.when(c) > 0) {
          bent = " (a chapter on its own)";
          explore(f, p, talk, false);
          bent = "";
        }
        back();
      }
    }
  };

  /** The stories: as many at once as will start, a chapter whenever its moment comes. */
  const stories = () => {
    // (Walking a talk puts the career back from a copy: everybody is looked up again each time.)
    for (const id of talkers(w).map((x) => x.id)) {
      const f = w.fighters[id];
      const t = talksOf(w);
      if (!f || !w.career.fc[id]) continue;
      for (const a of ARCS) {
        if (a.mode !== w.career.mode || arcOf(w, f, a.id)) continue;
        const talk = TALKS.find((x) => x.arc?.id === a.id && x.arc.step === 0);
        const p = talk ? personOf(w, f, arcWho(w, f, talk)) : null;
        if (!talk || !p) continue;
        const c = ctxOf(w, f, p, { id: "probe", talk: talk.id, who: p.key, fighter: f.id, day: w.day, node: "start", log: [], replies: [], facts: [], d: { arc: a.id } } as Scene, false);
        if (a.start(c) * talk.when(c) > 0 && r.chance(0.2)) t.arcs.push({ id: a.id, fighter: f.id, step: 0, start: w.day, next: w.day, d: {}, log: [] });
      }
      for (const arcId of t.arcs.filter((x) => x.fighter === id).map((x) => x.id)) {
        const f = w.fighters[id];
        const a = arcOf(w, f, arcId);
        if (!a || a.end || w.day < a.next) continue;
        const talk = TALKS.find((x) => x.arc?.id === a.id && x.arc.step === a.step);
        if (!talk) {
          a.end = "over";
          continue;
        }
        const p = personOf(w, f, arcWho(w, f, talk));
        if (!p) continue;
        const c = ctxOf(w, f, p, { id: "probe", talk: talk.id, who: p.key, fighter: f.id, day: w.day, node: "start", log: [], replies: [], facts: [], d: { arc: a.id } } as Scene, false);
        if (talk.when(c) <= 0) {
          if (w.day - a.next === 200) fault("a chapter whose moment doesn't come", `${talk.id}, 200 days after ${fmtDate(a.next)}`);
          continue;
        }
        const step = a.step;
        explore(f, p, talk, true);
        const now = arcOf(w, w.fighters[f.id], a.id) ?? a;
        if (!now.end && now.step === step) fault("a chapter that doesn't move the story on", `${talk.id}`);
        // The waits are long; the check's patience isn't.
        if (!now.end) now.next = Math.min(now.next, w.day + 25);
        else {
          out.ends.push(`${a.id}:${now.end}`);
          for (const l of now.log) text(l.text, `${a.id} log`);
        }
        if (!w.career.fc[f.id]) break;
      }
    }
  };

  for (let g = 0; w.day < first + o.days && g < 5000; g++) {
    autoAnswer(w);
    let fought = false;
    for (let ev = fightNight(w), n = 0; ev && n < 8; ev = fightNight(w), n++) {
      for (const b of openFightNight(w, ev)) resolvePlayerBout(w, b, quickSim(w, b));
      fought = true;
    }
    if (o.kind === "regional" && r.chance(1 / 120)) runScenario(w, r.pick(SCENARIOS).id);
    advanceDay(w);
    if (!talkers(w).length) break;
    const f = talkers(w)[0];
    const near = signedFight(w, f);
    if (fought || g % 12 === 5 || (near && [42, 28, 20, 13, 9, 5, 3].includes(near.day - w.day))) today(fought ? 6 : 4);
    if (g % 2 === 0) stories();
    if (g % 90 === 40) bend();
    else if (fought) bend("flush");
  }
  void sceneById;
  out.seen = [...seen];
  out.texts = [...texts];
  out.note = `${o.kind.padEnd(9)} ${((w.day - first) / 365).toFixed(1)} years, ${Object.keys(out.walks).length} talks came up, ${out.paths} ways walked, ${((Date.now() - t0) / 1000).toFixed(0)} s`;
  return out;
}
