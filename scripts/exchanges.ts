// The conversations that aren't in the book of talks (src/story/book.ts): a contract argued at a table,
// an argument in public, the sit-down with somebody you want to sign, the talk at the gym door and the
// press room. check-story.ts plays them many times over, each time another way, and holds them to the
// same things as the talks:
//   - there's always something to say until it's over, and it's over in the end;
//   - every line, every answer and every hint reads, and no answer stands there twice;
//   - a real person is told about, never quoted;
//   - what it moves stays small, and nothing comes out as a number nobody can read.

import { Rng } from "../src/core/rng";
import { ART_IDS } from "../src/data/styles";
import { PROMOTIONS, type PromoId } from "../src/data/promotions";
import type { Bout, ContractOffer, Fighter, MediaKind, World } from "../src/model/types";
import type { SceneLine } from "../src/story/types";
import { fullName, signedFight } from "../src/world/core";
import { createWorld } from "../src/world/create";
import { prospectWatch } from "../src/world/amateur";
import { advanceDay, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { autoAnswer } from "../src/career/actions";
import { answerDoor, doorCard, doorLeft, doorMoves, openDoor, tellHome, tellName, type Door } from "../src/career/door";
import { answerFeud, callNames, feudMoves, feudOf, feudOpen, openers, startFeud } from "../src/career/feud";
import { answerQuestion, finishSession, sessionComplete, startSession } from "../src/career/media";
import { makeContractOffer } from "../src/career/offers";
import { cantSit, openSitting, lastSitting, freshSitting, sitChance, sitDown, sitMoves } from "../src/career/signing";
import { askTerms, movesNow, play, saidSoFar, type Step } from "../src/career/table";
import type { CallTone } from "../src/career/social";
import { faultsIn } from "./text-rules";

export interface Exchanged {
  faults: [string, string][];
  texts: string[];
  ways: number;
  notes: string[];
}

export const EXCHANGES = ["table", "feud", "sitting", "door", "press"] as const;
export type ExchangeKind = (typeof EXCHANGES)[number];

/** The career as it stands, and a way back to it. */
function keep(w: World, ids: string[]): () => void {
  const near = [...new Set(ids)].filter((id) => w.fighters[id]);
  const s = { career: structuredClone(w.career), people: near.map((id) => structuredClone(w.fighters[id])), known: Object.keys(w.fighters).length, inbox: structuredClone(w.inbox.slice(0, 30)), rest: w.inbox.slice(30), news: w.news.slice(), rng: w.rng, ids: { ...w.ids } };
  return () => {
    w.career = structuredClone(s.career);
    for (const x of s.people) w.fighters[x.id] = structuredClone(x);
    for (const id of Object.keys(w.fighters).slice(s.known)) delete w.fighters[id];
    w.inbox = [...structuredClone(s.inbox), ...s.rest];
    w.news = s.news.slice();
    w.rng = s.rng;
    w.ids = { ...s.ids };
  };
}

/** Lives a career on until its fighter has a signed fight. */
function untilFight(w: World, days: number): { f: Fighter; b: Bout } | null {
  for (let i = 0; i < days; i++) {
    const f = w.fighters[w.career.fighters[0]];
    if (!f || !w.career.fc[f.id]) return null;
    const b = signedFight(w, f);
    if (b && b.day - w.day > 3) return { f, b };
    autoAnswer(w);
    for (let ev = fightNight(w), n = 0; ev && n < 8; ev = fightNight(w), n++) for (const x of openFightNight(w, ev)) resolvePlayerBout(w, x, quickSim(w, x));
    advanceDay(w);
  }
  return null;
}

export function exchange(kind: ExchangeKind, seed: number, n: number, start: (kind: string, seed: number) => World, roster: () => never): Exchanged {
  const out: Exchanged = { faults: [], texts: [], ways: 0, notes: [] };
  const r = new Rng(`exchange:${kind}:${seed}`);
  const seen = new Set<string>();
  let where: string = kind;
  const fault = (rule: string, ex: string) => {
    if (out.faults.length < 300) out.faults.push([rule, `[${kind}] ${where}: ${ex}`]);
  };
  const text = (t: string | undefined, from: string) => {
    if (t === undefined || seen.has(t)) return;
    seen.add(t);
    if (!t.trim()) fault("an empty line", from);
    for (const [rule, at] of faultsIn(t, from)) fault(rule, `${from}: ${at}`);
    if (t.length > 330) fault("a line too long to say", `${from} (${t.length}): ${t}`);
  };
  const lines = (log: SceneLine[], from: string, real?: Fighter) => {
    for (const l of log) {
      text(l.text, `${from}, ${l.by}`);
      if (real?.real && (l.by === "them" || (l.by === "other" && l.who === real.surname))) fault("a real person is quoted", `${from} (${fullName(real)}): ${l.text}`);
    }
  };
  const answers = (list: { text: string; hint?: string; off?: string }[], from: string) => {
    for (const m of list) {
      text(m.text, `${from} answer`);
      text(m.hint, `${from} hint`);
      text(m.off, `${from} off`);
    }
    const all = list.map((m) => m.text);
    if (new Set(all).size < all.length) fault("the same answer twice", `${from}: ${all.join(" | ")}`);
    if (!list.some((m) => !m.off)) fault("nothing left to say", from);
  };

  if (kind === "table") {
    const gains: Record<string, { up: number; n: number; gone: number }> = {};
    const count = (way: string, from: number, o: ContractOffer) => {
      const g = (gains[way] ??= { up: 0, n: 0, gone: 0 });
      g.n++;
      if (o.status !== "open") g.gone++;
      else g.up += o.show / from - 1;
    };
    for (const [who, i] of (["regional", "star", "real", "agency"] as const).map((x, j) => [x, j] as const)) {
      const w = start(who, seed + i);
      const people = w.career.fighters.slice(0, who === "agency" ? 5 : 1).map((id) => w.fighters[id]);
      for (const f of people) {
        const list = (["ufc", "pfl", "one", "lfa", f.promo] as (PromoId | null | undefined)[]).filter((p): p is PromoId => !!p && !!PROMOTIONS[p] && PROMOTIONS[p].tier !== "amateur" && PROMOTIONS[p].divisions.includes(f.div));
        for (const promo of [...new Set(list)].slice(0, 4)) {
          const o0 = makeContractOffer(w, r, f, promo, r.chance(0.5) ? { renewal: promo === f.promo } : { approach: promo !== f.promo });
          if (!o0) continue;
          where = `${fullName(f)} at ${PROMOTIONS[promo].short}`;
          const id = o0.id;
          const back = keep(w, [f.id]);
          const now = () => w.career.contractOffers.find((x) => x.id === id)!;
          const from = { show: o0.show, limit: o0.limit };
          lines(saidSoFar(w, o0), "the offer");
          const look = (o: ContractOffer) => {
            for (const s of ["top", "money", "terms", "case"] as Step[]) answers(movesNow(w, o, s), `the ${s} step`);
            if (!Number.isFinite(o.show) || o.show <= 0 || !Number.isFinite(o.win)) fault("a purse that isn't one", `${o.show}/${o.win}`);
            // (A purse is rounded to a hundred, or a thousand: a hair over is no more than they'd pay.)
            if (o.show > from.limit * 1.36) fault("more than they'd ever pay", `${o.show} against ${from.limit}`);
            if (o.limit > from.limit * 1.3) fault("a ceiling talked through the roof", `${o.limit} against ${from.limit}`);
          };
          look(o0);
          for (let k = 0; k < n; k++) {
            for (let g = 0; g < 26 && now().status === "open"; g++) {
              const o = now();
              const was = o.table?.log.length ?? 0;
              if (r.chance(0.08)) askTerms(w, r, o, { show: Math.round((o.show * (1 + r.next() * 0.6)) / 100) * 100, win: o.win ? Math.round((o.show * (1 + r.next() * 0.6)) / 100) * 100 : 0, fights: r.int(1, 8), rematch: r.chance(0.2) });
              else {
                const m = movesNow(w, o, r.pick(["top", "money", "terms", "case"] as Step[])).filter((x) => !x.off && !x.go && !["sign", "write"].includes(x.key));
                if (!m.length) continue;
                play(w, r, o, r.pick(m).key);
              }
              const log = now().table?.log ?? [];
              if (log.length <= was) fault("said, and nobody heard it", `after ${log[log.length - 1]?.text ?? "nothing"}`);
              lines(log.slice(was), "the table");
              if (now().status === "open") look(now());
            }
            out.ways++;
            back();
          }
          // What the usual ways to play it bring.
          const tried = (way: string, keys: ((o: ContractOffer) => string | undefined)[]) => {
            for (let k = 0; k < 12; k++) {
              for (const pick of keys) {
                const o = now();
                if (o.status !== "open") break;
                const key = pick(o);
                if (key) play(w, r, o, key);
              }
              count(way, from.show, now());
              back();
            }
          };
          const reason = (o: ContractOffer) => movesNow(w, o, "case").find((m) => !m.off && m.key.startsWith("why:"))?.key;
          const ask = (o: ContractOffer) => movesNow(w, o, "money").find((m) => m.key === "ask:b" || m.key === "ask:a")?.key;
          tried("three reasons, then a number", [reason, reason, reason, ask]);
          tried("standing up", [() => "stand"]);
          tried("the manager's go", [(o) => (movesNow(w, o, "top").some((m) => m.key === "manager" && !m.off) ? "manager" : undefined)]);
          w.career.contractOffers = w.career.contractOffers.filter((x) => x.id !== id);
        }
      }
    }
    out.notes.push(`the table: ${out.ways} talks. ${Object.entries(gains).map(([k, g]) => `${k}: ${((100 * g.up) / Math.max(1, g.n - g.gone)).toFixed(1)}% more${g.gone ? `, over ${Math.round((100 * g.gone) / g.n)}% of the time` : ""}`).join("; ")}`);
    for (const [k, g] of Object.entries(gains)) if (g.up / Math.max(1, g.n - g.gone) > 0.3) fault("a way to play it that pays too much", `${k}: ${((100 * g.up) / (g.n - g.gone)).toFixed(0)}%`);
  }

  if (kind === "feud") {
    let heat = 0;
    let fans = 0;
    let rounds = 0;
    for (const [who, i] of (["star", "real", "regional", "agency"] as const).map((x, j) => [x, j] as const)) {
      const w = start(who, seed + i);
      for (const f of w.career.fighters.slice(0, 2).map((id) => w.fighters[id])) {
        const names = callNames(w, f).slice(0, 4);
        for (const { t } of names) {
          where = `${fullName(f)} and ${fullName(t)}`;
          const back = keep(w, [f.id, t.id]);
          answers(openers(w, f, t), "the first line");
          for (let k = 0; k < n; k++) {
            const x = startFeud(w, r, f0(w, f), f0(w, t), r.pick(["respect", "callout", "trash"] as CallTone[]));
            if (!x) fault("an argument that won't start", fullName(t));
            else {
              let g = 0;
              for (; feudOpen(w, feudOf(w, f0(w, f))); g++) {
                if (g > 9) {
                  fault("an argument without an end", `${g} answers`);
                  break;
                }
                const m = feudMoves(w, f0(w, f));
                answers(m, "an answer in public");
                const was = x.log.length;
                answerFeud(w, r, f0(w, f), r.pick(m).key);
                if (x.log.length <= was) fault("said, and nobody heard it", x.log[was - 1]?.text ?? "");
              }
              lines(x.log, "in public", t);
              rounds += g;
              heat += x.got.heat;
              fans += x.got.fans;
              // Pushed every time, a whole evening of it takes two strangers to real heat, and no further.
              if (Math.abs(x.got.heat) > 55) fault("an evening that does too much", `${x.got.heat} heat`);
              out.ways++;
            }
            back();
          }
        }
      }
    }
    out.notes.push(`in public: ${out.ways} arguments, ${(rounds / Math.max(1, out.ways)).toFixed(1)} answers each; ${(heat / Math.max(1, out.ways)).toFixed(1)} heat and ${Math.round(fans / Math.max(1, out.ways)).toLocaleString("en-GB")} followers on average`);
  }

  if (kind === "sitting") {
    const w = start("agency", seed);
    // Room for more clients: a full agency sits down with nobody.
    w.career.agency!.staff = 5;
    const all = prospectWatch(w, 400).map((x) => x.f);
    const who = [...all.filter((f) => f.real && !cantSit(w, f)).slice(0, 5), ...all.filter((f) => !f.real && !cantSit(w, f)).slice(0, 9)];
    const lifts: number[] = [];
    let yes = 0;
    let signed = 0;
    for (const f of who) {
      where = `a meeting with ${fullName(f)}`;
      const back = keep(w, [f.id]);
      const first = freshSitting(w, f);
      lines(first.log, "the first words", f);
      const before = sitChance(w, f, first).p;
      for (let k = 0; k < n; k++) {
        const x = f0(w, f);
        for (let g = 0; ; g++) {
          const s = openSitting(w, x) ?? (g === 0 ? freshSitting(w, x) : undefined);
          if (!s || s.end) break;
          if (g > 14) {
            fault("a meeting without an end", `${g} answers`);
            break;
          }
          const m = sitMoves(w, x, s);
          answers(m, s.at < s.asks.length ? `the question of ${s.asks[s.at]}` : "the papers");
          for (const y of sitChance(w, x, s).why) text(y.text, "a reason");
          const papers = s.at >= s.asks.length;
          const key = papers && r.chance(0.5) ? "sign" : r.pick(m.filter((y) => !y.off && (y.key !== "skip" || r.chance(0.15)))).key;
          if (papers && key === "sign") signed++;
          sitDown(w, r, x, key);
        }
        const s = lastSitting(w, x);
        if (!s?.end) fault("a meeting that ended without an ending", String(s?.at));
        else {
          lines(s.log, "the meeting", f);
          lifts.push(s.lift);
          if (s.end === "yes") yes++;
          if (Math.abs(s.lift) > 0.2001) fault("a meeting that does too much", String(s.lift));
        }
        out.ways++;
        back();
      }
      if (before < 0.01 || before > 0.96) fault("a chance that isn't one", String(before));
    }
    lifts.sort((a, b) => a - b);
    out.notes.push(`sit-downs: ${out.ways} with ${who.length} people; the talk moved the chance by ${lifts[Math.floor(lifts.length * 0.05)]?.toFixed(2)} to ${lifts[Math.floor(lifts.length * 0.95)]?.toFixed(2)}, and ${Math.round((100 * yes) / Math.max(1, signed))}% of the papers put down were signed`);
  }

  if (kind === "door") {
    const arts = new Set<string>();
    const made: Door[] = [];
    const lands = ["US", "ID", "BR", "GB", "GE", "NG", "JP", "RU", "MX", "PL", "AU", "FR", "KR", "ZA"];
    const N = n * 8;
    for (let k = 0; k < N; k++) {
      let d = openDoor(seed * 1000 + k);
      where = `door ${seed * 1000 + k}`;
      const want = ART_IDS[k % ART_IDS.length];
      for (let g = 0; d.step !== "end"; g++) {
        if (g > 14) {
          fault("a talk without an end", d.step);
          break;
        }
        const was = d;
        if (d.step === "name") d = tellName(d, r.pick(["Rio", "Ana", "Joe", "Mina"]), r.pick(["Santoso", "Okafor", "Kowalska", "Lee"]), r.chance(0.35) ? "F" : "M");
        else if (d.step === "home") d = tellHome(d, r.pick(lands), r.chance(0.5) ? r.pick(["Surabaya", "Leeds", "Natal"]) : "");
        else {
          const m = doorMoves(d);
          answers(m, `the question of ${d.step}`);
          const key = d.step === "before" ? m.find((x) => x.key === want)?.key : r.pick(m).key;
          if (key === undefined) {
            fault("a background nobody can tell", want);
            break;
          }
          if (d.step === "before") arts.add(key);
          d = answerDoor(d, key);
        }
        if (d === was) fault("an answer nobody heard", was.step);
        if (d.log.length <= was.log.length) fault("said, and nobody heard it", was.step);
        text(doorLeft(d) || undefined, "questions left");
      }
      lines(d.log, "at the door");
      for (const x of doorCard(d)) text(`${x.k}: ${x.v}`, "the card");
      const c = d.cf;
      if (!(c.height >= 56 && c.height <= 86 && c.reach >= 56 && c.reach <= 92 && c.age >= 15 && c.age <= 40)) fault("a body nobody has", `${c.height}" ${c.reach}" ${c.age}`);
      if (c.age < 18 && c.start !== "amateur") fault("a professional under 18", String(c.start));
      if (!c.door?.said) fault("an answer the coach should keep, and didn't", d.step);
      made.push(d);
      out.ways++;
    }
    const missing = ART_IDS.filter((a) => !arts.has(a));
    if (N >= ART_IDS.length && missing.length) fault("a background nobody can tell", missing.join(", "));
    // Four of them begin a career: the coach remembers, and the fighter is who walked in.
    for (const d of made.slice(0, 4)) {
      const w = createWorld(roster(), { name: "Door", seed, mode: "fighter", difficulty: "normal", created: d.cf } as never);
      const f = w.fighters[w.career.fighters[0]];
      const door = f && w.career.fc[f.id]?.door;
      where = `the career of ${f ? fullName(f) : "nobody"}`;
      if (!f || f.div !== d.cf.div || f.surname !== d.cf.surname || f.base !== d.cf.art) fault("somebody else walked in", JSON.stringify([f?.surname, f?.div, f?.base]));
      else if (door?.said !== d.cf.door?.said) fault("the coach forgot what was said", `${door?.said} / ${d.cf.door?.said}`);
    }
    out.notes.push(`the gym door: ${out.ways} people walked in, from all ${arts.size} backgrounds; four of them began a career`);
  }

  if (kind === "press") {
    const by: Record<string, { n: number; q: number; pop: number; heat: number; room: number }> = {};
    for (const [who, i] of (["star", "regional", "real"] as const).map((x, j) => [x, j] as const)) {
      const w = start(who, seed + i);
      const at = untilFight(w, 200);
      if (!at) {
        out.notes.push(`${who}: no fight came in 200 days`);
        continue;
      }
      const { f, b } = at;
      const opp = b.a === f.id ? b.b : b.a;
      const hold = (kinds: MediaKind[]) => {
        const back = keep(w, [f.id, opp]);
        for (const k of kinds) for (let g = 0; g < n; g++) {
          where = `${k}, ${fullName(f)}`;
          const s = startSession(w, r, f0(w, f), b, k);
          for (let i2 = 0; !sessionComplete(s); i2++) {
            if (i2 > 18) {
              fault("a room that never empties", `${s.questions.length} questions`);
              break;
            }
            const qi = s.questions.findIndex((q) => q.picked === undefined);
            const q = s.questions[qi];
            text(q.q, `${k} question`);
            answers(q.answers.map((a) => ({ text: a.text })), `${k} question`);
            text(answerQuestion(w, s, qi, r.int(0, q.answers.length - 1)) || undefined, `${k} reply`);
          }
          text(finishSession(w, s) || undefined, `${k} summary`);
          for (const h of s.heads ?? []) text(h.text, `${k} headline`);
          for (const l of s.oppLines) text(l, `${k}, the other corner`);
          const v = (by[k] ??= { n: 0, q: 0, pop: 0, heat: 0, room: 0 });
          v.n++;
          v.q += s.questions.length;
          v.pop += s.pop;
          v.heat += s.heat;
          v.room += s.room ?? 50;
          if (![s.pop, s.heat, s.prep, s.fine, s.room ?? 50].every(Number.isFinite)) fault("a number nobody can read", JSON.stringify([s.pop, s.heat, s.prep, s.fine, s.room]));
          if (Math.abs(s.pop) > 8) fault("a press day that does too much", `${s.pop.toFixed(1)} popularity`);
          out.ways++;
          back();
        }
      };
      hold(["presser", "mediaday"]);
      while (w.day < b.day) {
        autoAnswer(w);
        const ev = fightNight(w);
        if (ev) break;
        advanceDay(w);
      }
      for (let ev = fightNight(w), g = 0; ev && g < 8; ev = fightNight(w), g++) for (const x of openFightNight(w, ev)) resolvePlayerBout(w, x, quickSim(w, x));
      if (b.res && w.career.fc[f.id]) hold(["postfight"]);
    }
    out.notes.push(`the press: ${Object.entries(by).map(([k, v]) => `${k} ${v.n} times, ${(v.q / v.n).toFixed(1)} questions, ${(v.pop / v.n).toFixed(1)} popularity, ${(v.heat / v.n).toFixed(0)} heat, the room at ${Math.round(v.room / v.n)}`).join("; ")}`);
  }

  out.texts = [...seen];
  return out;
}

/** The same fighter after the career has been put back: a restore brings copies. */
const f0 = (w: World, f: Fighter): Fighter => w.fighters[f.id];
