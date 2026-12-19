// A career's choices, each as the player meets it (the list of 19 December 2026):
//   - a standing order says yes and still brings the fight to be signed, with something to ask for;
//   - a champion sets the pace of the reign, and a call to save a card costs nothing on a no;
//   - the press never asks about an answer to its own question, and names aren't said twice;
//   - an amateur champion is the champion, and nobody is above the one who beat them pound for pound;
//   - a double champion isn't asked for "the second belt", and a change of weight isn't leaving;
//   - "Never" means no takedowns; a camp can change; a camp that begins is announced;
//   - a head injury in camp can ask for a later card, with a yes and a no;
//   - every short frame pays for going up a weight, for a move or for one fight, and gets it back;
//     every tall one keeps its level; the first fight there is the one named;
//   - a trip abroad can start early, and a ranked fighter can headline at home.
//   npm run check:career

import rosterJson from "../public/data/roster.json";
import lineageJson from "../public/data/lineage.json";
import { createWorld } from "../src/world/create";
import type { RosterFile } from "../src/world/real";
import type { Bout, Camp, MediaSession, Message, MMAEvent, World } from "../src/model/types";
import { Rng } from "../src/core/rng";
import { DIVISIONS, neighbourDivisions, type DivisionId } from "../src/data/divisions";
import { PAST_TITLES } from "../src/data/pasttitles";
import { PROMOTIONS, type PromoId } from "../src/data/promotions";
import { clockGap } from "../src/data/clock";
import { DRAG, frameFit, payFrame, shortFor, TOO_SHORT } from "../src/data/body";
import { onNight } from "../src/career/shortnotice";
import { FightSim, readFight } from "../src/engine/sim";
import { advance, advanceDay, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { cwaDaily } from "../src/career/accountant";
import { answer } from "../src/career/actions";
import { blocking } from "../src/career/inbox";
import { askChoices, canAsk as canAskTerms } from "../src/career/snasks";
import { setOfferOrder, setTerms } from "../src/career/orders";
import { askReign, REIGN_PLANS, setReignPlan } from "../src/career/reign";
import { rapport } from "../src/career/promoter";
import { afterSession, comebackQuestions, quotable } from "../src/career/pressbook";
import { secondBeltMonthly } from "../src/career/superfight";
import { changeCamp, prepParts, swapCost } from "../src/career/camp";
import { drillOver, mixOf, partnersOver, weeksToCome } from "../src/career/campmix";
import { playerInjured, postponeBout } from "../src/career/injury";
import { INJURY } from "../src/data/injuries";
import { aiWeightMonthly, askMove, canAsk, canMove, moveDivision, moveOutlook, settleClimbs, shiftWeight, weightAskDaily } from "../src/career/moves";
import { bestFly, chooseFly, FLY_DAYS, lagAfter, tripOf, tripPrep, type Trip } from "../src/career/trip";
import { askHome, canAskHome, homePlace, mayHeadline } from "../src/career/homenight";
import { amChampion, amPlace, amRankLabel, updateAmRanks } from "../src/world/amateur";
import { fullName, nameLines, offeredFight, rankOf, signedFight, withRng } from "../src/world/core";
import { homeNightOf, makeBout, offerFight, readyFor, wantsOffer } from "../src/world/matchmaking";
import { p4pOf } from "../src/world/rankings";
import { applyResult, fightInputFor } from "../src/world/results";
import { refitReigns, reignOver } from "../src/world/titles";

const roster = rosterJson as unknown as RosterFile;
const fails: string[] = [];
const ok = (what: string, yes: boolean, more = "") => {
  if (!yes) fails.push(`${what}${more ? ` (${more})` : ""}`);
  return yes;
};
const make = (seed: number, takeover = "ufc-joshua-van"): World => createWorld(roster, { name: "Career", seed, mode: "fighter", difficulty: "normal", takeover } as never);
const mine = (w: World) => w.fighters[w.career.fighters[0]];
const t0 = Date.now();

/** Answer everything that waits: offers as told, the rest with the first choice. */
function clear(w: World, offers: "accept" | "decline:camp" = "accept"): void {
  for (let g = 0; g < 40; g++) {
    const m = blocking(w)[0];
    if (!m) return;
    // Asked about the reign, the plan stays as it is.
    const plan = m.actions?.find((a) => a.id === `reign:${w.career.fc[m.fighter ?? ""]?.reign ?? ""}`)?.id;
    answer(w, m.id, m.kind === "offer" ? offers : plan ?? m.actions?.[0]?.id ?? "ok");
    if (m.needs && !m.done) {
      m.needs = false;
      m.done = "seen";
    }
  }
}

/** A day, with the fight of the night if there is one; the player's fighter wins unless told otherwise. */
function day(w: World, offers: "accept" | "decline:camp" = "accept", win: boolean | null = true): void {
  clear(w, offers);
  const ev = fightNight(w);
  if (ev)
    for (const b of openFightNight(w, ev)) {
      const out = quickSim(w, b);
      if (win !== null) out.winner = !!w.fighters[b.a].ctrl === win ? "a" : "b";
      resolvePlayerBout(w, b, out);
    }
  const f = mine(w);
  f.injury = null;
  if (f.contract) {
    f.contract.left = Math.max(f.contract.left, 4);
    f.contract.end = w.day + 900;
  }
  advanceDay(w);
}

function until(w: World, want: () => boolean, max: number, offers: "accept" | "decline:camp" = "accept"): boolean {
  for (let k = 0; k < max; k++) {
    if (want()) return true;
    day(w, offers);
  }
  return want();
}

const signed = (w: World): Bout | null => {
  const f = mine(w);
  const b = f.booked ? w.bouts[f.booked] : undefined;
  return b && b.status === "booked" && !b.pending ? b : null;
};

/** No fight on, none on the table. */
function free(w: World): void {
  const f = mine(w);
  until(w, () => !f.booked && !w.career.fightOffers.some((o) => o.fighter === f.id && o.status === "open"), 260, "decline:camp");
  f.injury = null;
  f.fatigue = 0;
  (f as { susp?: number }).susp = 0;
}

// ---- Offers: the order says yes, the fight still comes to be signed, with one thing to ask for ----
{
  const w = make(11, "ufc-arman-tsarukyan");
  const f = mine(w);
  setOfferOrder(w, f, "all");
  const open = () => w.career.fightOffers.find((o) => o.fighter === f.id && o.status === "open" && o.yes === "all");
  let found = false;
  for (let k = 0; k < 200 && !found; k++) {
    for (const m of blocking(w)) if (m.kind !== "offer") answer(w, m.id, m.actions?.[0]?.id ?? "ok");
    found = !!open();
    if (!found) {
      if (blocking(w).some((m) => m.kind === "offer")) {
        // Not one the order takes (short notice, a belt): out of the way.
        answer(w, blocking(w).find((m) => m.kind === "offer")!.id, "decline:camp");
        continue;
      }
      const ev = fightNight(w);
      if (ev) for (const b of openFightNight(w, ev)) resolvePlayerBout(w, b, quickSim(w, b));
      advanceDay(w);
    }
  }
  const o = open();
  const m = o && w.inbox.find((x) => x.ref === o.id && x.kind === "offer" && !x.done);
  if (ok("an order of every fight leaves the offer to be signed", !!o && !!m && !!m.needs)) {
    ok("the offer says the answer is yes and can still ask for something", /the answer is yes/.test(m!.body) && m!.actions!.some((a) => a.label === "Sign it as it is") && canAskTerms(w, o!) && askChoices(w, o!).length >= 2);
    const show = o!.show;
    const asked = askChoices(w, o!).find((c) => c.id === "money");
    if (asked) {
      answer(w, m!.id, "ask:money");
      ok("asking for more money never lowers it", o!.show >= show && o!.asked === "money");
    }
    const id = w.inbox.find((x) => x.ref === o!.id && x.kind === "offer" && !x.done)?.id;
    if (id) answer(w, id, "accept");
    ok("signed after the question", !!signed(w));
  }
  // Every offer, as the card stands: the rounds it would have, under the name the night has.
  for (let s = 0; s < 4; s++) {
    const x = make(30 + s, ["ufc-arman-tsarukyan", "ufc-ilia-topuria", "ufc-paddy-pimblett", "ufc-jean-silva"][s]);
    let seen = 0;
    for (let k = 0; k < 150 && seen < 2; k++) {
      const of = x.career.fightOffers.find((y) => y.status === "open");
      const bt = of && Object.values(x.bouts).find((y) => y.pending === of.id);
      const msg = of && x.inbox.find((y) => y.ref === of.id && y.kind === "offer");
      if (of && bt && msg) {
        seen++;
        const name = x.events[of.ev].name;
        ok("an offer has the rounds and the card's name as they stand", of.rounds === bt.rounds && (of.shortNotice || (msg.body.includes(` ${bt.rounds} rounds`) && msg.body.includes(`at ${name} on`))), `${of.rounds} and ${bt.rounds}, ${name}: ${msg.body.slice(0, 200)}`);
      }
      day(x, "decline:camp");
    }
  }
  // With the question off, the day it is signed and the day the camp begins both stop Continue.
  const q = make(12, "ufc-arman-tsarukyan");
  const g = mine(q);
  setOfferOrder(q, g, "all");
  setTerms(q, g, false);
  const stops: Message[] = [];
  for (let k = 0; k < 60 && stops.length < 2; k++) {
    for (const x of blocking(q)) answer(q, x.id, x.kind === "offer" ? "accept" : x.actions?.[0]?.id ?? "ok");
    const ev = fightNight(q);
    if (ev) {
      for (const b of openFightNight(q, ev)) resolvePlayerBout(q, b, quickSim(q, b));
      continue;
    }
    const r = advance(q, 7);
    const x = r.stop?.ref ? q.inbox.find((y) => y.id === r.stop!.ref) : undefined;
    if (x?.stop) stops.push(x);
    if (x) x.read = true;
  }
  ok("a fight an order signed stops Continue, and so does the start of the camp", stops.length === 2 && stops.every((x) => x.kind === "camp"), stops.map((x) => x.subject).join(" / "));
  console.log(`Offers: "${m?.body.slice(0, 90)}..."; Continue stopped at ${stops.map((x) => `"${x.subject}"`).join(" and ")}`);
}

// ---- The champion's pace, and the calls to save a card ----
{
  const w = make(13, "ufc-joshua-van");
  const f = mine(w);
  askReign(w, f);
  const q = w.inbox.find((m) => m.actions?.some((a) => a.id.startsWith("reign:")));
  ok("a champion is asked how active to be, four ways", REIGN_PLANS.length === 4 && (q?.actions?.length ?? 0) === 4, q?.actions?.map((a) => a.label).join(" / "));
  setReignPlan(w, f, "max");
  const from = w.day;
  let title = 0;
  for (let k = 0; k < 400; k++) {
    clear(w);
    const ev = fightNight(w);
    if (ev)
      for (const b of openFightNight(w, ev)) {
        const out = quickSim(w, b);
        out.winner = w.fighters[b.a].ctrl ? "a" : "b";
        if (b.kind === "title") title++;
        resolvePlayerBout(w, b, out);
      }
    f.injury = null;
    f.fatigue = Math.min(f.fatigue, 40);
    if (f.contract) f.contract.left = Math.max(f.contract.left, 4);
    advanceDay(w);
  }
  const year = (title * 365) / (w.day - from);
  ok("a non-stop champion defends about four times a year or more", year >= 3.6, `${year.toFixed(1)} a year`);
  // A favour asked: a no costs nothing.
  free(w);
  const ps = w.promos.ufc;
  if (ps.champs[f.div] === f.id) {
    const ev = w.upcoming.map((id) => w.events[id]).find((e) => e.promo === "ufc" && e.kind === "numbered" && e.day > w.day + 10 && e.status !== "done");
    const opp = ev && (ps.ranks[f.div] ?? []).map((id) => w.fighters[id]).find((x) => x && !x.booked && !x.ctrl);
    if (ev && opp) {
      const before = rapport(w, f.id, "ufc");
      const goals = w.career.fc[f.id].goals.length;
      const o = withRng(w, (rng) => offerFight(w, rng, ev, f, opp, "title", true, undefined, { notice: 20, rescue: "The main event is off" }));
      const m = o && w.inbox.find((x) => x.ref === o.id);
      if (m) answer(w, m.id, "decline:camp");
      ok("a no to saving a card costs a champion nothing", !!m && ps.champs[f.div] === f.id && rapport(w, f.id, "ufc") >= before - 0.01 && w.career.fc[f.id].goals.length === goals, `${before} -> ${rapport(w, f.id, "ufc")}`);
    }
  }
  console.log(`The reign: ${q?.actions?.map((a) => a.label).join(" / ")}; non-stop gives ${year.toFixed(1)} title fights a year`);
}

// ---- The press, and names ----
{
  const w = make(14);
  const f = mine(w);
  for (const bad of ["Every word. Write it down again.", "I'd say it louder.", "Tonight I prove it.", "He's never felt power like mine."]) ok(`"${bad}" isn't an answer to bring back`, !quotable(bad));
  ok("a claim about the belt is", quotable("I'm the best in this division, and nobody is close."));
  const opp = w.fighters[w.promos.ufc.ranks[f.div]!.find((id) => id !== f.id)!];
  const ev = w.upcoming.map((id) => w.events[id]).find((e) => e.promo === "ufc" && e.day > w.day + 20)!;
  const b = makeBout(w, ev, f, opp, "regular");
  const session = { id: "s", kind: "media", fighter: f.id, bout: b.id, opp: opp.id, day: w.day, oppLines: [], done: true, questions: [
    { who: "A", outlet: "X", q: "Still?", back: true, picked: 0, answers: [{ tone: "confident", text: "I'm the best in this division." }] },
    { who: "B", outlet: "Y", q: "How far?", picked: 0, answers: [{ tone: "confident", text: "Every word. Write it down again." }] },
    { who: "C", outlet: "Z", q: "The belt?", picked: 0, answers: [{ tone: "confident", text: "Nobody in this division beats me." }] },
  ] } as unknown as MediaSession;
  w.career.fc[f.id].press = [];
  afterSession(w, session);
  const kept = w.career.fc[f.id].press ?? [];
  ok("only a lasting claim is remembered, never an answer about an answer", kept.length === 1 && kept[0].who === "C", JSON.stringify(kept.map((x) => x.a)));
  if (kept[0]) kept[0].day = w.day - 90;
  const back = comebackQuestions(w, f, opp, b);
  ok("three months on, the old answer isn't \"when I was younger\"", back.length >= 1 && back.every((x) => !/younger|learned a lot/.test(x.answers.map((a) => a.text).join(" "))));
  // The small line has the first name, the big one the surname: the first name isn't in both (Jon Jones aside).
  const twice = Object.values(w.fighters).filter((x) => {
    const { first, last } = nameLines(x);
    return !!first && first !== x.surname && last !== x.surname;
  });
  ok("no name is written twice at the top of a page", twice.length === 0, twice.slice(0, 4).map(fullName).join(", "));
  console.log(`The press: kept ${kept.length} of 3 answers; asked again: "${back[0]?.q.slice(0, 110)}"`);
}

// ---- An amateur champion, and pound for pound ----
{
  const w = createWorld(roster, { name: "Career", seed: 15, mode: "fighter", difficulty: "normal", created: { first: "Am", surname: "Champ", sex: "M", country: "PL", div: "BW", age: 20, height: 68, reach: 69, stance: "orthodox", art: "wrestling", talent: "prospect", start: "amateur" } } as never);
  const f = mine(w);
  const promo = f.promo!;
  f.am = { ...f.am, w: 4, l: 0, d: 0 } as never;
  f.lastFight = w.day - 40;
  updateAmRanks(w);
  const before = amRankLabel(w, f);
  w.promos[promo].champs[f.div] = f.id;
  const label = amRankLabel(w, f);
  updateAmRanks(w);
  const list = w.amRanks![promo]![f.div]!;
  ok("an amateur champion is the champion, never a number", amChampion(w, f) && !!label && /champion$/.test(label) && !/#/.test(amRankLabel(w, f)!) && amPlace(w, promo, f.div, f.id) === "C" && list[0] === f.id && amPlace(w, promo, f.div, list[1]) === "1", `${before} -> ${label}`);

  // Every circuit's first champions have a record to show for it.
  const poor: string[] = [];
  for (const [id, ps] of Object.entries(w.promos)) if (PROMOTIONS[id as PromoId].tier === "amateur") for (const c of Object.values(ps.champs)) {
    const x = c ? w.fighters[c] : undefined;
    if (x && x.id !== f.id && x.am.w <= x.am.l) poor.push(`${fullName(x)} ${x.am.w}-${x.am.l}`);
  }
  ok("an amateur champion has won more than was lost", poor.length === 0, poor.slice(0, 5).join(", "));

  const p = make(16, "ufc-petr-yan");
  const top = p4pOf(p, "ufc", 15).map((id) => p.fighters[id]).filter((x) => x.sex === "M");
  // A champion high up loses to a champion below them: the order turns round.
  const champs = top.filter((x) => p.promos.ufc.champs[x.div] === x.id);
  const [hi, lo] = [champs[0], champs[champs.length - 1]];
  const ev = p.upcoming.map((id) => p.events[id]).find((e) => e.promo === "ufc")!;
  for (const x of [hi, lo]) x.booked = null;
  const b = makeBout(p, ev, lo, hi, "regular");
  const out = quickSim(p, b);
  out.winner = "a";
  out.method = "DEC";
  p.day = ev.day;
  withRng(p, (rng) => applyResult(p, rng, b, out));
  const now = p4pOf(p, "ufc", 15);
  ok("nobody stands above the champion who beat them, pound for pound", now.indexOf(lo.id) >= 0 && (now.indexOf(hi.id) < 0 || now.indexOf(lo.id) < now.indexOf(hi.id)), `${fullName(lo)} #${now.indexOf(lo.id) + 1}, ${fullName(hi)} #${now.indexOf(hi.id) + 1}`);
  console.log(`Standing: ${before} -> "${label}"; ${fullName(lo)} beat ${fullName(hi)}: #${now.indexOf(lo.id) + 1} and #${now.indexOf(hi.id) + 1} pound for pound`);
}

// ---- Belts: the real two-weight champions, the second belt, and a reign that ended with a move ----
{
  // The list in the game against the real title history.
  const L = lineageJson as unknown as Record<string, Record<string, { id?: string; i?: number; w: string; u?: string }[]>> & { start: string };
  const start = (lineageJson as { start: string }).start;
  const ids = new Set(((roster as unknown as { fighters: { id: string; p?: string }[] }).fighters).map((x) => x.id));
  let compared = 0;
  for (const promo of Object.keys(PAST_TITLES) as PromoId[]) {
    const real: Record<string, Set<string>> = {};
    for (const [d, list] of Object.entries(L[promo] ?? {})) {
      if (!Array.isArray(list)) continue;
      for (const r of list) if (r.id && !r.i && ids.has(r.id) && r.u && r.u <= start) (real[r.id] ??= new Set()).add(d);
    }
    for (const [id, ds] of Object.entries(PAST_TITLES[promo]!)) {
      compared++;
      const want = [...(real[id] ?? [])].sort().join();
      ok(`${id}'s real titles at ${promo}`, [...ds].sort().join() === want, `${ds.join()} against ${want || "none"}`);
    }
    for (const id of Object.keys(real)) ok(`${id} was a ${promo} champion and isn't on the list`, !!PAST_TITLES[promo]![id]);
  }

  // Champion at two weights already: never "the second belt".
  const asks = (id: string, d: DivisionId, defences: number) => {
    const w = make(17, id);
    const f = mine(w);
    free(w);
    const ps = w.promos.ufc;
    for (const r of ps.reigns) if (r.div === d && r.lost === undefined && !r.interim) Object.assign(r, { lost: w.day - 1, ended: "lost" });
    if (f.div !== d) shiftWeight(w, f, d);
    ps.champs[d] = f.id;
    ps.reigns.push({ fighter: f.id, promo: "ufc", div: d, won: w.day - 900, defenses: defences, how: "won" } as never);
    f.pop = 90;
    f.streak = 8;
    let n = 0;
    const rng = new Rng(5);
    for (let k = 0; k < 40; k++) {
      w.career.fc[f.id].sbAsk = undefined;
      const had = w.inbox.length;
      secondBeltMonthly(w, rng);
      for (const m of w.inbox.slice(0, w.inbox.length - had)) if (m.data?.kind === "secondbelt") {
        if (m.subject === "Go for the second belt?") n++;
        m.needs = false;
        m.done = "no";
      }
    }
    return n;
  };
  const dbl = asks("ufc-ilia-topuria", "LW", 3);
  const one = asks("ufc-merab-dvalishvili", "BW", 4);
  ok("a double champion is never asked for the second belt", dbl === 0, `${dbl} times`);
  ok("a champion at one weight still is", one > 0);

  // A champion goes up: the reign ended with the move, not with the promotion.
  const w = make(18, "ufc-petr-yan");
  const f = mine(w);
  free(w);
  const from = f.div;
  if (w.promos.ufc.champs[from] !== f.id) w.promos.ufc.champs[from] = f.id;
  moveDivision(w, f, "FW");
  const r = [...w.promos.ufc.reigns].reverse().find((x) => x.fighter === f.id && x.div === from)!;
  const text = reignOver(r.ended, from, r.to);
  ok("a belt given up to change weight reads as a move", r.ended === "weight" && r.to === "FW" && text === "Moved up to featherweight", text);
  // The same reign from an older save.
  r.ended = "moved";
  delete r.to;
  refitReigns(w);
  ok("an older save's reign is put right", (r.ended as string) === "weight" && (r.to as string | undefined) === "FW", `${r.ended}`);
  console.log(`Belts: ${compared} real champions' weights as in the title history; the second belt asked ${dbl} times of a double champion, ${one} of a single one; "${text}"`);
}

// ---- Never means never ----
{
  const w = make(19);
  const pool = Object.values(w.promos.ufc.ranks).flat().map((id) => w.fighters[id!]).filter(Boolean);
  const rng = new Rng(77);
  const tally: string[] = [];
  for (const mode of ["simulated", "watched", "skipped on instinct", "skipped, following the corner"]) {
    let tries = 0;
    for (let k = 0; k < 160; k++) {
      const a = pool[rng.int(0, pool.length - 1)];
      const mates = pool.filter((x) => x.div === a.div && x.id !== a.id);
      const b = mates[rng.int(0, mates.length - 1)];
      const me = (k % 2) as 0 | 1;
      const base = { a: me ? b : a, b: me ? a : b, rounds: 3, roundSec: 300, div: a.div, seed: rng.int(1, 2 ** 31), tier: 5 };
      const sides = readFight(base as never) as unknown as { plan: { takedowns: number } }[];
      const plan = { ...sides[me].plan, takedowns: 0 };
      const sim = new FightSim({ ...base, [me ? "planB" : "planA"]: plan, own: me ? [false, true] : [true, false], aiCorner: mode === "simulated" ? [true, true] : me ? [true, false] : [false, true] } as never);
      const out = (mode.startsWith("skipped") ? sim.playOut(me, 0.6, mode.includes("corner"), true) : sim.run()) as unknown as { stats: { tdA: number }[] };
      tries += out.stats[me].tdA;
    }
    ok(`no takedowns with the plan on Never, ${mode}`, tries === 0, `${tries} in 160 fights`);
    tally.push(`${mode} ${tries}`);
  }
  // And a fight made in the game carries the player's word.
  const f = mine(w);
  until(w, () => !!signed(w) && !!w.career.fc[f.id].camp, 260);
  const b = signed(w)!;
  const camp = w.career.fc[f.id].camp!;
  (camp.plan as { takedowns: number }).takedowns = 0;
  const input = withRng(w, (r) => fightInputFor(w, b, r, 1, false)) as unknown as { own?: boolean[] };
  ok("the player's own plan is marked as the player's in a real fight", !!input.own?.[b.a === f.id ? 0 : 1]);
  console.log(`Takedowns on Never, 160 fights each: ${tally.join(", ")}`);
}

// ---- The camp: changes, injuries ----
{
  const w = make(11, "ufc-arman-tsarukyan");
  const f = mine(w);
  until(w, () => {
    const b = signed(w);
    return !!b && !!w.career.fc[f.id].camp?.paid && b.day - w.day >= 50;
  }, 400);
  const b = signed(w)!;
  const camp = w.career.fc[f.id].camp!;
  const start = weeksToCome(w.day, b.day);
  const asSet = partnersOver(camp, start);
  for (let k = 0; k < 21; k++) day(w);
  const left = weeksToCome(w.day, b.day);
  ok("a camp left alone is worth what it was on the first day", Math.abs(partnersOver(camp, left) - asSet) < 1e-6, `${asSet} -> ${partnersOver(camp, left)}`);
  const older = { ...structuredClone(camp), mix: undefined };
  ok("a camp under way in an older save is worth what it was", (older.log?.length ?? 0) > 0 && Math.abs(partnersOver(older, left) - asSet) < 1e-6, `${asSet} -> ${partnersOver(older, left)}`);
  w.career.money = Math.max(w.career.money, 500000);
  const had = w.career.money;
  const parts = prepParts(w, f, b).partners;
  const up = (camp.sparring < 2 ? 2 : 1) as Camp["sparring"];
  const cost = swapCost(w, f, b, camp, { k: "sparring", v: up });
  changeCamp(w, f, b, camp, { k: "sparring", v: up });
  const after = prepParts(w, f, b).partners;
  ok("better sparring partners can be brought in during the camp, for the difference", camp.sparring === up && w.career.money === had - cost && (up === 2 ? cost > 0 && after > parts : true), `${cost}, ${parts} -> ${after}`);
  const drill = { k: "drill" as const, v: "grapple" as const };
  changeCamp(w, f, b, camp, drill);
  const share = drillOver(camp, left)?.share ?? 0;
  ok("partners who copy the opponent count for the weeks they're there", camp.drill === "grapple" && share > 0 && share <= 1 && (mixOf(camp).n === 0 || share < 1 || (mixOf(camp).drill.grapple ?? 0) > 0), `${share}`);
  changeCamp(w, f, b, camp, { k: "cut", v: "early" });
  changeCamp(w, f, b, camp, { k: "nutrition", v: 2 });
  ok("the cut and its support can change too", camp.cut === "early" && camp.nutrition === 2);

  // A concussion that heals before the fight and eats the camp: ask for a later card, with a yes and a no.
  let yes = 0;
  let no = 0;
  let said = "";
  for (let s = 0; s < 60 && (!yes || !no); s++) {
    const x = structuredClone(w);
    const g = mine(x);
    const bt = x.bouts[g.booked!];
    while (bt.day - x.day > 35) day(x);
    if (bt.status !== "booked") continue;
    // A fight down the card moves less easily than a main event.
    const ev = x.events[bt.ev];
    if (s % 2) {
      ev.bouts = [...ev.bouts.filter((id) => id !== bt.id), bt.id];
      bt.order = 99;
      bt.headline = undefined;
      bt.kind = "regular";
    }
    g.injury = null;
    playerInjured(x, new Rng(900 + s), g, INJURY.concussion, "training");
    const m = x.inbox.find((y) => y.kind === "injury" && !y.done && y.ref === bt.id);
    if (!m?.actions?.some((a) => a.id === "camp-later")) continue;
    ok("the doctor's question says when it heals and which card is next", m.actions.some((a) => a.id === "camp-on") && m.actions.some((a) => a.id === "pull-out") && !!m.facts?.some((y) => y.k === "If you ask" && /Chance of a yes/.test(y.v)));
    const was = bt.day;
    // Each copy of the world rolls its own dice.
    x.rng = new Rng(`later-${s}`).s;
    const text = answer(x, m.id, "camp-later");
    if (bt.status === "booked" && bt.day > was) {
      yes++;
      if (!said) said = text;
    } else if (bt.status === "booked" && bt.day === was) {
      no++;
      ok("after a no the fight stands, and the choice is still there", !!blocking(x).find((y) => y.kind === "injury" && y.ref === bt.id && y.actions?.some((a) => a.id === "camp-on") && !y.actions.some((a) => a.id === "camp-later")));
    } else ok("asking for a later card never loses the fight", false, text);
  }
  ok("a later card can be a yes and a no", yes > 0 && no > 0, `${yes} yes, ${no} no`);
  console.log(`The camp: sparring changed for $${cost} (${parts.toFixed(3)} -> ${after.toFixed(3)}), copying partners ${Math.round(share * 100)}% of it; a concussion: "${said.slice(0, 120)}"`);
}

// ---- Weight: the frame, and the first fight there ----
{
  const w = make(20, "ufc-ilia-topuria");
  const f = mine(w);
  free(w);
  const speed = f.attrs.speed;
  shiftWeight(w, f, "WW");
  const there = f.attrs.speed;
  settleClimbs(w);
  const twice = f.attrs.speed;
  shiftWeight(w, f, "LW");
  const back = f.attrs.speed;
  ok("a short frame loses speed going up, once, and gets it back coming down", speed - there >= 2 && twice === there && speed - back <= 0.5, `${speed.toFixed(1)} -> ${there.toFixed(1)} -> ${twice.toFixed(1)} -> ${back.toFixed(1)}`);
  // Not one name but everybody: each division's champion and ranked fighters, sent up a weight and back.
  {
    const x = make(20, "ufc-joshua-van");
    const off: string[] = [];
    let tallOnes = 0;
    let shortOnes = 0;
    for (const d of PROMOTIONS.ufc.divisions) {
      const up = neighbourDivisions(d).up;
      if (!up) continue;
      for (const id of [x.promos.ufc.champs[d], ...(x.promos.ufc.ranks[d] ?? []).slice()]) {
        const g = id ? x.fighters[id] : undefined;
        if (!g || g.home || g.div !== d) continue;
        const was = { ...g.attrs };
        const pot = g.hid.pot;
        const fits = frameFit(g, up);
        const one = onNight(g, { div: up });
        const late = onNight(g, { div: up, shortNotice: true, sub: g.id });
        shiftWeight(x, g, up);
        const slower = was.speed - g.attrs.speed;
        const weaker = was.takedowns - g.attrs.takedowns;
        const label = `${fullName(g)} ${d}-${up}, fit ${fits.toFixed(2)}: speed ${(-slower).toFixed(1)}, takedowns ${(-weaker).toFixed(1)}`;
        if (fits > -0.3) {
          tallOnes++;
          if (slower > 0 || weaker > 0 || one !== g || g.hid.pot !== pot) off.push(`${label}, and the frame fits`);
        } else if (fits < TOO_SHORT) {
          shortOnes++;
          if (slower < 1.4 || weaker < 1.2) off.push(`${label}, too little for a frame that short`);
          if (g.hid.pot >= pot) off.push(`${label}: it could simply be trained away`);
          if (Math.abs(one.attrs.speed - (was.speed - DRAG * shortFor(g, up))) > 0.02 || one.attrs.strength >= was.strength) off.push(`${label}: one fight up there costs something else`);
          if (late.attrs.speed !== was.speed || late.attrs.strength >= was.strength) off.push(`${label}: called in late, there was no time to put weight on`);
        }
        if (onNight(g, { div: up }) !== g) off.push(`${label}: pays again on the night`);
        shiftWeight(x, g, d);
        if (Math.abs(was.takedowns - g.attrs.takedowns) > 0.02 || Math.abs(pot - g.hid.pot) > 0.25) off.push(`${label}: not given back on the way down (takedowns ${(g.attrs.takedowns - was.takedowns).toFixed(2)}, ceiling ${(g.hid.pot - pot).toFixed(2)})`);
      }
    }
    // A save from before the rule: whoever went up short for it starts paying the day it's opened, once.
    const old = Object.values(x.fighters).find((g) => g.promo === "ufc" && g.status === "active" && !g.ctrl && !g.home && g.div === "LW" && frameFit(g, "WW") < TOO_SHORT)!;
    shiftWeight(x, old, "WW");
    const paid = { ...old.attrs };
    for (const [drag, small] of [[old.drag!, old.small!], [0, old.small!]]) {
      payFrame(old.attrs, -drag, -small);
      if (drag) old.drag = undefined;
      old.small = undefined;
      settleClimbs(x);
      settleClimbs(x);
      if (Math.abs(old.attrs.speed - paid.speed) > 0.02 || Math.abs(old.attrs.strength - paid.strength) > 0.02) off.push(`${fullName(old)} in an older save: speed ${old.attrs.speed.toFixed(1)} and strength ${old.attrs.strength.toFixed(1)} where ${paid.speed.toFixed(1)} and ${paid.strength.toFixed(1)} are right`);
    }
    ok("a tall frame goes up for nothing and every short one pays, and gets it back", off.length === 0 && tallOnes >= 30 && shortOnes >= 20, `${tallOnes} tall, ${shortOnes} short; ${off.slice(0, 6).join("; ")}`);
    console.log(`Every champion and ranked fighter up a weight: ${tallOnes} tall enough keep their level, ${shortOnes} too short lose speed, strength and wrestling`);
  }
  // A frame that fits pays nothing.
  const tall = Object.values(w.fighters).find((x) => x.promo === "ufc" && x.status === "active" && x.div === "LW" && !x.booked && frameFit(x, "WW") > 0.3)!;
  const s0 = tall.attrs.speed;
  shiftWeight(w, tall, "WW");
  ok("a frame that fits keeps its speed", tall.attrs.speed >= s0, `${fullName(tall)} ${s0.toFixed(1)} -> ${tall.attrs.speed.toFixed(1)}`);
  // The world's fighters don't go where the frame can't.
  const short = new Set(Object.values(w.fighters).filter((x) => x.status === "active" && !x.ctrl && neighbourDivisions(x.div).up && frameFit(x, neighbourDivisions(x.div).up!) < TOO_SHORT).map((x) => `${x.id}:${x.div}`));
  const rng = new Rng(8);
  const at = new Map(Object.values(w.fighters).map((x) => [x.id, x.div]));
  for (let k = 0; k < 12; k++) aiWeightMonthly(w, rng);
  const wrong = Object.values(w.fighters).filter((x) => !x.ctrl && at.get(x.id) !== x.div && short.has(`${x.id}:${at.get(x.id)}`) && DIVISIONS[x.div].order > DIVISIONS[at.get(x.id)!].order);
  ok("nobody is sent up to a division their frame is too short for", wrong.length === 0, wrong.map(fullName).join(", "));

  // The matchmaker names the fight; taking it makes that one.
  const named: string[] = [];
  for (const id of ["ufc-jean-silva", "ufc-sean-omalley", "ufc-bilal-hasan"]) {
    const m = make(21, id);
    const g = mine(m);
    free(m);
    const to = neighbourDivisions(g.div).up!;
    ok("the panel says who the first fight would be", moveOutlook(m, g, to).first.length > 4);
    if (!canAsk(m, g, to).ok) continue;
    askMove(m, g, to);
    let q: Message | undefined;
    for (let k = 0; k < 8 && !q; k++) {
      q = m.inbox.find((x) => x.kind === "contract" && !!x.data?.to && !!x.needs && !x.done);
      if (!q) {
        clear(m, "decline:camp");
        advanceDay(m);
      }
    }
    const take = q?.actions?.find((a) => a.id === "weight:take");
    if (!q || !take || !q.data?.first) continue;
    const opp = m.fighters[String(q.data.first)];
    ok("the answer names the first opponent", q.body.includes(opp.surname) || !!q.facts?.some((x) => x.v.includes(opp.surname)));
    answer(m, q.id, take.id);
    const o = m.career.fightOffers.find((x) => x.status === "open" && x.fighter === g.id);
    ok("the fight offered after the move is the one named", !!o && o.opp === opp.id && g.div === to, `${fullName(opp)}, offered ${o ? fullName(m.fighters[o.opp]) : "nobody"}`);
    named.push(`${g.surname} to ${to}: ${fullName(opp)}`);
  }
  ok("a named first fight came up", named.length > 0);
  console.log(`Weight: speed ${speed.toFixed(1)} -> ${there.toFixed(1)} up, ${back.toFixed(1)} back down; first fights named and made: ${named.join("; ")}`);
}

// ---- The trip ----
{
  const at = (s: string) => ({ city: s.split(", ")[0], country: s.split(", ")[1] });
  const gap = (a: string, b: string) => clockGap(at(a), at(b));
  ok("Las Vegas to Abu Dhabi is half a day", Math.abs(gap("Las Vegas, US", "Abu Dhabi, AE")) === 12);
  ok("Dublin to New York is five hours west, and back five east", gap("Dublin, IE", "New York, US") === -5 && gap("New York, US", "Dublin, IE") === 5);
  ok("London to Paris is an hour", gap("London, GB-ENG", "Paris, FR") === 1);
  ok("Los Angeles to Sydney crosses the date line the short way", Math.abs(gap("Los Angeles, US", "Sydney, AU")) === 6);
  const t = (a: string, b: string, high = 0): Trip => ({ from: at(a), to: at(b), abroad: true, hours: gap(a, b), high });
  ok("a short trip needs no early flight", bestFly(t("London, GB-ENG", "Paris, FR")) === "week" && tripPrep(t("London, GB-ENG", "Paris, FR"), FLY_DAYS.week) === 0);
  ok("half a world away, going early is worth it", bestFly(t("Las Vegas, US", "Abu Dhabi, AE")) !== "week" && tripPrep(t("Las Vegas, US", "Abu Dhabi, AE"), 5) < -0.15);
  ok("thin air asks for three weeks", bestFly(t("Houston, US", "Mexico City, MX", 2240)) === "three");
  ok("east is slower than west", lagAfter(8, 4) > lagAfter(-8, 4));

  // A fight across the world: the question, the plane, the bill, and a better night.
  const w = make(22, "ufc-alexander-volkanovski");
  const f = mine(w);
  until(w, () => {
    const b = signed(w);
    const tr = b && tripOf(w, f, b);
    return !!b && !!tr && bestFly(tr) !== "week" && b.day - w.day > 29;
  }, 900);
  const b = signed(w);
  const tr = b && tripOf(w, f, b);
  if (ok("a fight that needs the trip came up", !!b && !!tr)) {
    let q: Message | undefined;
    while (b!.day - w.day > 22 && !q && b!.status === "booked") {
      for (const m of blocking(w)) if (m.actions?.some((a) => a.id === "fly:week")) q = m;
      if (!q) day(w);
    }
    const camp = w.career.fc[f.id].camp!;
    ok("four weeks out the coach asks when to fly", !!q && q.actions!.length >= 2 && !!q.facts?.some((x) => x.k === "Fight week"), q?.subject);
    const week = prepParts(w, f, b!).trip;
    const money = w.career.money;
    if (q) answer(w, q.id, "fly:ten");
    const ten = prepParts(w, f, b!).trip;
    ok("going early leaves the fighter in better shape", camp.fly === "ten" && ten > week, `${week} -> ${ten}`);
    ok("nothing is paid before the plane", w.career.money === money);
    // The fight put back to a later card after the plane: a new trip, not weeks in the wrong city.
    const there = structuredClone(w);
    while (there.bouts[b!.id].day - there.day > 9 && there.bouts[b!.id].status === "booked") day(there);
    let moved = false;
    for (let s = 0; s < 20 && !moved; s++) {
      const x = structuredClone(there);
      const bx = x.bouts[b!.id];
      postponeBout(x, new Rng(s), bx, mine(x));
      if (bx.status !== "booked" || bx.day <= b!.day) continue;
      moved = true;
      const cx = x.career.fc[f.id].camp;
      ok("a fight that moves plans its trip again", there.career.fc[f.id].camp!.flew !== undefined && (!cx || cx.bout !== bx.id || (cx.flew === undefined && cx.fly === undefined && !cx.flyAsked)), `${bx.day - b!.day} days later, ${JSON.stringify({ fly: cx?.fly, flew: cx?.flew })}`);
    }
    ok("a fight moved after the plane came up", moved);
    while (b!.day - w.day > 8 && b!.status === "booked") day(w);
    const paid = w.career.ledger.filter((x) => x.cat === "travel" && /early/.test(x.what));
    ok("the team flies ten days out and pays that day", camp.flew === b!.day - FLY_DAYS.ten && paid.length === 1 && paid[0].amount < 0, `${camp.flew} for ${b!.day}, ${paid.length} bills`);
    ok("too late to change once there", /already/.test(chooseFly(w, f, b!, "week")));
    console.log(`The trip: ${tr!.from.city} to ${tr!.to.city}, ${tr!.hours} hours${tr!.high ? ` and ${tr!.high} m up` : ""}: ${week} in fight week, ${ten} ten days early for $${-paid[0]?.amount}`);
  }
}

// ---- A fight on offer is no fight booked yet ----
{
  const w = make(22, "ufc-ilia-topuria");
  const f = mine(w);
  const open = () => w.career.fightOffers.find((o) => o.fighter === f.id && o.status === "open");
  const tax = (b: Bout) => w.inbox.some((m) => m.ref === b.id && /30% held back/.test(m.subject));
  const got = until(w, () => {
    const e = open() ? w.events[open()!.ev] : undefined;
    return !!e && e.country === "US" && e.day - w.day >= 46;
  }, 500, "decline:camp");
  if (ok("a fight on a US card is offered seven weeks out", got)) {
    const b = w.bouts[f.booked!];
    cwaDaily(w);
    ok("the accountant says nothing about tax on a fight that's only offered", b.cwa === undefined && !tax(b));
    ok("an offer reads as an offer", !signedFight(w, f) && offeredFight(w, f)?.id === b.id && /offer on the table/.test(canMove(w, f, "WW").why), canMove(w, f, "WW").why);
    // A move asked about before the call came: its answer waits for the player's.
    w.career.fc[f.id].weightAsk = { to: "WW", day: w.day - 2, due: w.day };
    weightAskDaily(w);
    ok("the answer about a move waits while an offer is open", w.career.fc[f.id].weightAsk?.outcome === undefined && !w.inbox.some((m) => m.subject === "About the move"));
    w.career.fc[f.id].weightAsk = undefined;
    const m = w.inbox.find((x) => x.kind === "offer" && x.ref === open()!.id && !x.done)!;
    answer(w, m.id, "accept");
    ok("a yes books it", signedFight(w, f)?.id === b.id);
    cwaDaily(w);
    ok("and then the accountant asks", tax(b));
  }
  // Asked about another weight, nothing new comes at this one until the answer.
  const y = make(7, "ufc-ilia-topuria");
  const g = mine(y);
  clear(y, "decline:camp");
  const cards = () => y.upcoming.map((id) => y.events[id]).filter((e) => e.promo === "ufc" && e.status === "planned");
  const before = cards().filter((e) => wantsOffer(y, g, e)).length;
  const said = askMove(y, g, "WW");
  ok("no fight is offered at the old weight while the promotion thinks about the move", before > 0 && /the answer comes by/.test(said) && cards().every((e) => !wantsOffer(y, g, e)), `${before} cards before; ${said}`);
  until(y, () => y.career.fc[g.id].weightAsk?.outcome !== undefined, 6, "decline:camp");
  ok("and the answer comes when it was promised", y.career.fc[g.id].weightAsk?.outcome !== undefined && !y.inbox.some((x) => /can't happen now/.test(x.body)));
}

// ---- A main event at home ----
{
  const w = make(9, "ufc-tatsuro-taira");
  const f = mine(w);
  ok("a ranked fighter can ask for a card at home", mayHeadline(w, f) && canAskHome(w, f).ok && homePlace(f, "ufc")!.country === "JP");
  f.pop = 75;
  f.streak = 3;
  askHome(w, f);
  ok("one question at a time", !canAskHome(w, f).ok);
  until(w, () => w.career.fc[f.id].homeNight?.outcome !== undefined, 8, "decline:camp");
  const night = homeNightOf(w, f);
  if (ok("a ranked name on a run gets the yes", !!night && night.home === f.id && night.country === "JP")) {
    const ev: MMAEvent = night!;
    // Nothing else in the ten weeks before it, and no special card takes it over.
    const near = w.upcoming.map((id) => w.events[id]).filter((e) => e.promo === "ufc" && e.id !== ev.id && e.day < ev.day && ev.day - e.day < 70);
    f.booked = null;
    ok("no other fight is made in the ten weeks before it", near.length > 0 && near.every((e) => !readyFor(w, f, e)));
    // The night is the point of it: nobody asks for the same fight on a later card.
    const open = () => w.career.fightOffers.find((o) => o.fighter === f.id && o.ev === ev.id && o.home && o.status === "open");
    until(w, () => !!open(), 200);
    const asks = open() ? askChoices(w, open()!) : [];
    ok("the main event at home has its asks, and a later card isn't one of them", asks.length > 0 && !asks.some((a) => a.id === "later"), asks.map((a) => a.id).join(" "));
    until(w, () => signed(w)?.ev === ev.id, 200);
    const b = signed(w);
    ok("the fight at home is the main event, five rounds", b?.ev === ev.id && !!b.headline && b.rounds === 5 && ev.bouts[0] === b.id && ev.country === "JP", `${b ? `${ev.name}, ${b.rounds} rounds, place ${ev.bouts.indexOf(b.id) + 1}` : "no fight"}`);
    console.log(`At home: ${ev.name}, ${ev.venue}, ${ev.city}, ${b ? `${fullName(w.fighters[b.a])} vs. ${fullName(w.fighters[b.b])}` : "nobody"}`);
    // Hurt in that camp and moved to a later card: the night at home is over, said once, and the fight takes its place on the new card.
    let moved = false;
    for (let s = 0; b && s < 40 && !moved; s++) {
      const x = structuredClone(w);
      const g = mine(x);
      const bt = x.bouts[b.id];
      while (bt.day - x.day > 38 && bt.status === "booked") day(x);
      if (bt.status !== "booked" || bt.ev !== ev.id) continue;
      playerInjured(x, new Rng(40 + s), g, INJURY.concussion, "training");
      const q = x.inbox.find((y) => y.kind === "injury" && !y.done && y.ref === bt.id);
      if (!q?.actions?.some((a) => a.id === "camp-later")) continue;
      ok("the doctor's question says a later card isn't at home", !!q.facts?.some((y) => y.k === "If you ask" && /not at home/.test(y.v)));
      x.rng = new Rng(`home-${s}`).s;
      answer(x, q.id, "camp-later");
      if (bt.ev === ev.id || bt.status !== "booked") continue;
      moved = true;
      const card = x.events[bt.ev];
      const first = x.bouts[card.bouts[0]];
      const heal = g.injury!;
      const told = x.inbox.length;
      ok("postponed, the night at home is over and can be asked for again", x.career.fc[g.id].homeNight?.outcome === "off" && !x.events[ev.id].home && !homeNightOf(x, g) && /isn't at home any more: the new date is in/.test(x.inbox.find((y) => /^Postponed/.test(y.subject))?.body ?? ""), x.inbox.find((y) => /^Postponed/.test(y.subject))?.body);
      ok("the fight doesn't go over a title fight on its new card", !bt.headline && (first.id === bt.id ? bt.rounds === 5 : bt.rounds === 3) && !card.bouts.some((id) => x.bouts[id].kind === "title" && x.bouts[id].order > bt.order), `${card.name}, place ${bt.order + 1}, ${bt.rounds} rounds`);
      for (let k = 0; k < 5; k++) {
        g.injury = heal;
        clear(x);
        advanceDay(x);
      }
      ok("and nothing more is said about it", !x.inbox.slice(0, Math.max(0, x.inbox.length - told)).some((y) => /^The night in /.test(y.subject)));
      console.log(`Postponed from home: ${ev.name} to ${card.name} in ${card.city}, place ${bt.order + 1} on the card, ${bt.rounds} rounds`);
    }
    ok("a main event at home can be postponed", moved);
    // Out of it altogether: said the next day, once, in words that fit a card already made.
    if (b) {
      const x = structuredClone(w);
      const g = mine(x);
      const bt = x.bouts[b.id];
      while (bt.day - x.day > 38 && bt.status === "booked") day(x);
      playerInjured(x, new Rng(40), g, INJURY.concussion, "training");
      const q = x.inbox.find((y) => y.kind === "injury" && !y.done && y.ref === bt.id);
      const hurt = g.injury!;
      if (q) answer(x, q.id, "pull-out");
      for (let k = 0; k < 4; k++) {
        g.injury = { ...hurt, until: Math.max(hurt.until, bt.day) };
        clear(x);
        advanceDay(x);
      }
      const told = x.inbox.filter((y) => /^Yokohama goes on without you|^The night in Yokohama/.test(y.subject));
      ok("out of the main event at home, the night goes on and says so once", !!q && told.length === 1 && /with another main event/.test(told[0].body) && x.career.fc[g.id].homeNight?.outcome === "off" && !x.events[ev.id].home, told.map((y) => `${y.subject}: ${y.body}`).join(" | "));
    }
  }
  // A belt won on the way makes it a numbered card.
  const c = make(9, "ufc-paddy-pimblett");
  const g = mine(c);
  g.pop = 80;
  g.streak = 3;
  askHome(c, g);
  until(c, () => c.career.fc[g.id].homeNight?.outcome !== undefined, 8, "decline:camp");
  const small = homeNightOf(c, g);
  if (small && small.kind !== "numbered") {
    free(c);
    if (homeNightOf(c, g)?.status === "planned") {
      c.promos.ufc.champs[g.div] = g.id;
      c.promos.ufc.ranks[g.div] = c.promos.ufc.ranks[g.div]!.filter((id) => id !== g.id);
      day(c, "decline:camp");
      day(c, "decline:camp");
      const big = homeNightOf(c, g);
      ok("with a belt, the night at home moves to a numbered card there", !!big && big.kind === "numbered" && big.country === homePlace(g, "ufc")!.country && small.home === undefined, big ? `${big.name}, ${big.city}` : "none");
    }
  }
  // An unranked fighter is told why not.
  const u = make(9, Object.values(w.fighters).find((x) => x.promo === "ufc" && x.real && x.status === "active" && rankOf(w, x) === null && !x.booked)!.id);
  ok("an unranked fighter can't ask yet", !canAskHome(u, mine(u)).ok && PROMOTIONS.ufc.rankSize > 0);
}

const secs = Math.round((Date.now() - t0) / 1000);
if (fails.length) {
  console.log(`\n${fails.length} failed:`);
  for (const x of fails) console.log(`  FAIL ${x}`);
  process.exit(1);
}
console.log(`\nA career's choices hold (${secs} s).`);
