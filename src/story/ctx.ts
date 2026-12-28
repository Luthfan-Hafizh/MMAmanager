// What a conversation can read and what it can do. The effects are small on purpose, and each writes
// its line under "So far", with its number: nothing a talk does is hidden.

import type { Bout, Fact, Fighter, World } from "../model/types";
import { hashString, Rng } from "../core/rng";
import { clamp, money } from "../core/util";
import { PROMOTIONS, the } from "../data/promotions";
import { addLegacy, addNews, ageOf, firstName, isChampion, lastBout, rankOf, signedFight } from "../world/core";
import { trustOf, moraleShift, trustShift } from "../career/trust";
import { adjustRapport, adjustTies, rapport, ties } from "../career/promoter";
import { addHeat, addPop, heatOf, stageMul } from "../career/rivals";
import { ledger } from "../career/money";
import { cantPay } from "../career/bank";
import { sharpOf } from "../career/intel";
import type { Ctx, LastFight, Memo, Person, Scene } from "./types";
import { arcOf, talksOf } from "./state";
import { keep, levelOf, moodOf } from "./people";

/** The last fight as people bring it up. */
function lastFight(w: World, f: Fighter): LastFight | undefined {
  const b: Bout | undefined = lastBout(w, f);
  if (!b?.res) return undefined;
  const side = b.a === f.id ? "a" : "b";
  const opp = w.fighters[side === "a" ? b.b : b.a];
  if (!opp) return undefined;
  const m = b.res.method;
  return {
    b,
    opp,
    won: b.res.winner === side,
    lost: b.res.winner !== null && b.res.winner !== side,
    ago: w.day - b.day,
    how: m === "KO" || m === "TKO" ? "KO" : m === "SUB" ? "SUB" : m === "DEC" ? "DEC" : "OTHER",
    round: b.res.round,
    belt: b.kind === "title" || b.kind === "interim" || b.kind === "vacant",
    close: b.res.verdict === "split" || b.res.verdict === "majority",
  };
}

const sign = (d: number, digits = 0) => `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(digits)}`;

/** A line under "So far": the same thing twice adds up. */
function bump(s: Scene, k: string, d: number, digits = 0, goodUp = true): void {
  const list = s.facts;
  // (Only a number adds up: "The matchmaker: no offers before 30 July" is something else.)
  const at = list.findIndex((x) => x.k === k && /^[+−]\d/.test(x.v));
  const was = at >= 0 ? Number(list[at].v.replace("−", "-").replace(/[^-\d.]/g, "")) || 0 : 0;
  const v = was + d;
  const min = digits ? 0.05 : 0.5;
  if (Math.abs(v) < min) {
    if (at >= 0) list.splice(at, 1);
    return;
  }
  const fact: Fact = { k, v: sign(v, digits), tone: v > 0 === goodUp ? "good" : "bad" };
  if (at >= 0) list[at] = fact;
  else list.push(fact);
}

/**
 * The context of a scene as things stand now. `live`: an answer is being given, so the effects work;
 * otherwise they do nothing (looking at what could be said changes nothing in the world).
 */
/** How many of the ways used lately are kept. */
const SAID = 220;
/** A scene's place in the order they were made. */
const noOf = (s: Scene): number => (/^t[0-9a-z]+$/.test(s.id) ? parseInt(s.id.slice(1), 36) : Infinity);

/**
 * One of the ways to say it, and not one of the last ones used: the way a person who has said something
 * before says it again. The same one each time this scene is read (only scenes before it count).
 */
function another<T>(w: World, s: Scene, rng: Rng, list: T[], live: boolean): T {
  const no = noOf(s);
  const key = (x: T) => hashString(`${s.talk}:${typeof x === "string" ? x : JSON.stringify(x)}`);
  const said = w.career.talks?.said ?? [];
  const at = list.map((x) => {
    const k = key(x);
    let last = -1;
    said.forEach(([h, n], i) => { if (h === k && n < no) last = i; });
    return last;
  });
  const fresh = list.filter((_, i) => at[i] < 0);
  // Everything has been said: the one longest ago comes round again.
  const oldest = Math.min(...at);
  const x = rng.pick(fresh.length ? fresh : list.filter((_, i) => at[i] === oldest));
  if (live && Number.isFinite(no) && list.length > 1) {
    const t = talksOf(w);
    t.said = [...(t.said ?? []).filter(([h, n]) => !(h === key(x) && n === no)), [key(x), no] as [number, number]].slice(-SAID);
  }
  return x;
}

export function ctxOf(w: World, f: Fighter, p: Person, s: Scene, live: boolean): Ctx {
  const fc = w.career.fc[f.id];
  const st = live ? keep(w, f, p) : { mem: p.mem, mood: p.mood, last: p.last };
  const rng = new Rng(`${w.seed}:${s.id}:${s.node}:${s.log.length}`);
  const b = signedFight(w, f) ?? (typeof s.d?.bout === "string" ? w.bouts[s.d.bout] : undefined);
  const opp = b ? w.fighters[b.a === f.id ? b.b : b.a] : undefined;
  const agency = w.career.mode === "manager";
  const promo = p.key.startsWith("matchmaker:") ? (p.key.slice(11) as keyof typeof PROMOTIONS) : f.promo;
  const arcId = s.d?.arc as string | undefined;
  const does = (run: () => void) => {
    if (live) run();
  };
  const moodShift = (d: number) => {
    const before = moodOf(p, st);
    st.mood = clamp(before + d, 0, 100);
    p.mood = Math.round(st.mood);
    return st.mood - before;
  };
  const c: Ctx = {
    w,
    f,
    fc,
    s,
    p,
    st,
    agency,
    real: !!f.real,
    first: firstName(f),
    promo: promo ? the(promo) : "the promotion",
    bout: b,
    opp,
    days: b ? b.day - w.day : 999,
    last: lastFight(w, f),
    run: f.streak,
    rank: rankOf(w, f),
    champ: isChampion(w, f),
    age: ageOf(w, f),
    level: levelOf(f),
    injured: !!f.injury && f.injury.until > w.day,
    arc: arcId ? arcOf(w, f, arcId) : undefined,
    rng,
    one: (list) => another(w, s, rng, list, live),
    mem: (tag) => st.mem.find((m) => m.tag === tag),
    get: (k) => s.d?.[k] ?? (arcId ? arcOf(w, f, arcId)?.d[k] : undefined),
    set: (k, v) => void (s.d = { ...s.d, [k]: v }),

    trust: (d, why) =>
      does(() => {
        const own = p.who === "coach" ? fc.staff?.head : p.who === "staff" ? fc.staff?.[p.key.slice(6) as "head"] : undefined;
        let moved = 0;
        if (own) {
          moved = trustShift(w, own, d, why);
          p.mood = Math.round(trustOf(own));
        } else if (p.who === "matchmaker" && promo) {
          const read = () => (agency ? ties(w, promo) : rapport(w, f.id, promo));
          const before = read();
          if (agency) adjustTies(w, promo, d);
          else adjustRapport(w, f, promo, d, why);
          moved = read() - before;
          p.mood = Math.round(read());
        } else if (p.who === "rival") {
          // Between rivals it's the heat that moves.
          const o = p.fighter;
          if (o) c.heat(o, -d, why);
          return;
        } else moved = moodShift(d);
        bump(s, p.who === "matchmaker" ? "The matchmaker" : p.who === "family" ? p.call : `${p.call}'s trust`, moved);
      }),
    morale: (d, why) =>
      does(() => {
        const before = f.morale;
        moraleShift(w, f, d, why);
        bump(s, agency ? `${firstName(f)}'s morale` : "Morale", f.morale - before);
      }),
    pop: (d) => does(() => bump(s, "Popularity", addPop(f, d * stageMul(f)), 1)),
    heat: (o, d, note) =>
      does(() => {
        const before = heatOf(w, f.id, o.id);
        const after = addHeat(w, f, o, d, note);
        // Heat isn't good or bad: it sells, and it burns.
        const k = `Heat with ${o.surname}`;
        bump(s, k, after - before);
        const x = s.facts.find((q) => q.k === k);
        if (x) x.tone = undefined;
      }),
    tired: (d) =>
      does(() => {
        const before = f.fatigue;
        f.fatigue = clamp(f.fatigue + d, 0, 100);
        bump(s, "Fatigue", f.fatigue - before, 0, false);
      }),
    sharp: (d) =>
      does(() => {
        const camp = fc.camp;
        if (!camp) return;
        const before = sharpOf(camp);
        camp.sharp = clamp(before + d, 0, 1);
        bump(s, "The plan, drilled", (camp.sharp - before) * 100);
      }),
    pay: (amount, what, cat = "other") =>
      does(() => {
        if (!amount) return;
        ledger(w, { amount, what, cat, fighter: f.id });
        s.facts.push({ k: "Bank", v: money(amount, { sign: true }), tone: amount > 0 ? "good" : "bad" });
      }),
    afford: (amount) => !cantPay(w, amount),
    grow: (k, d, label) =>
      does(() => {
        const before = f.attrs[k];
        f.attrs[k] = clamp(before + d, 1, 20);
        bump(s, label, f.attrs[k] - before, 1);
      }),
    legacy: (d) =>
      does(() => {
        addLegacy(f, { goals: d }, d);
        bump(s, "Legacy", d);
      }),
    remember: (text, tag, mood) =>
      does(() => {
        const m: Memo = { day: w.day, text, ...(tag ? { tag } : {}), ...(mood ? { s: mood } : {}) };
        st.mem = [m, ...st.mem.filter((x) => !tag || x.tag !== tag)].slice(0, 12);
        p.mem = st.mem;
      }),
    forget: (tag) => does(() => void (st.mem = st.mem.filter((x) => x.tag !== tag))),
    vow: (kind, days, text, d) =>
      does(() => {
        const t = talksOf(w);
        t.vows = [{ id: `${kind}-${w.day}`, kind, who: p.key, fighter: f.id, text, day: w.day, due: w.day + days, state: "open" as const, ...(d ? { d } : {}) }, ...t.vows.filter((v) => !(v.kind === kind && v.fighter === f.id && v.state === "open"))].slice(0, 24);
        s.facts.push({ k: "You said you would", v: text });
      }),
    fact: (k, v, tone) => does(() => void s.facts.push({ k, v, ...(tone ? { tone } : {}) })),
    news: (text) => does(() => addNews(w, { kind: "other", promo: f.promo ?? undefined, fighters: [f.id], text })),
    tell: (title, text) =>
      does(() => {
        fc.story = [{ day: w.day, title, pick: "", text }, ...(fc.story ?? [])].slice(0, 200);
      }),
    on: (days, line) =>
      does(() => {
        const a = c.arc;
        if (!a) return;
        a.step += 1;
        a.next = w.day + days;
        a.log.push({ day: w.day, text: line });
        // What the scene knows, the story line knows.
        for (const [k, v] of Object.entries(s.d ?? {})) if (k !== "arc" && k !== "title") a.d[k] = v;
      }),
    end: (how, line) =>
      does(() => {
        const a = c.arc;
        if (!a) return;
        a.end = how;
        a.day = w.day;
        a.log.push({ day: w.day, text: line });
        for (const [k, v] of Object.entries(s.d ?? {})) if (k !== "arc" && k !== "title") a.d[k] = v;
        fc.story = [{ day: w.day, title: String(s.d?.title ?? "A story ends"), pick: "", text: line }, ...(fc.story ?? [])].slice(0, 200);
      }),
  };
  return c;
}
