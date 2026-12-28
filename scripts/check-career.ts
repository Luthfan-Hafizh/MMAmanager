// A career's choices, each as the player meets it (the list of 19 December 2026):
//   - a standing order says yes and still brings the fight to be signed, with something to ask for;
//   - a champion sets the pace of the reign, and a call to save a card costs nothing on a no;
//   - the press never asks about an answer to its own question, and names aren't said twice;
//   - an amateur champion is the champion, and nobody is above the one who beat them pound for pound;
//   - a double champion isn't asked for "the second belt", and a change of weight isn't leaving;
//   - a champion of two weights who loses, gives up or is stripped of one belt fights where the other is;
//   - "Never" means no takedowns; a camp can change; a camp that begins is announced;
//   - a head injury in camp can ask for a later card, with a yes and a no;
//   - hurt and fighting anyway, the fight can be thought about again, and in fight week the doctors ask;
//   - an agency never pays a client's own fine, loan or gift; a fighter does;
//   - an agency reads about its client, not "you"; a client says when it's enough, and may give another year;
//   - hurt outside the gym (a crash, the neurologist's rest), or let go while hurt, with a fight booked: the fight is dealt with;
//   - every short frame pays for going up a weight, for a move or for one fight, and gets it back;
//     every tall one keeps its level; the first fight there is the one named;
//   - a trip abroad can start early, and a ranked fighter can headline at home;
//   - a fighter who leaves a promotion is off its lists the same day, an interim champion takes a belt
//     left behind, and no question is left open or answered with nothing;
//   - an invitation has a last day, and past it the answer is its own no;
//   - every weight has a show to fight at from anywhere, and made-up fighters have records a promotion signs;
//   - the bank: past the limit nothing more is bought, a letter offers the ways out, and the debt
//     ends in a plan or in court, never in a number without a floor.
//   npm run check:career

import rosterJson from "../public/data/roster.json";
import lineageJson from "../public/data/lineage.json";
import { createWorld, repair } from "../src/world/create";
import type { RosterFile } from "../src/world/real";
import type { Bout, Camp, Fighter, MediaSession, Message, MMAEvent, World } from "../src/model/types";
import { Rng } from "../src/core/rng";
import { DIVISIONS, neighbourDivisions, type DivisionId, DIVISION_IDS } from "../src/data/divisions";
import { PAST_TITLES } from "../src/data/pasttitles";
import { PROMOTIONS, type PromoId, promoWith } from "../src/data/promotions";
import { clockGap } from "../src/data/clock";
import { REGION_IDS } from "../src/data/countries";
import { DRAG, frameFit, payFrame, shortFor, TOO_SHORT } from "../src/data/body";
import { onNight } from "../src/career/shortnotice";
import { FightSim, readFight } from "../src/engine/sim";
import { advance, advanceDay, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { cwaDaily } from "../src/career/accountant";
import { answerBrand, brandDaily, brandMonthlyAll } from "../src/career/brand";
import { freemem } from "node:os";
import { inThreads, jobsFrom, reply, threadPart } from "./pool";
import { positiveTest } from "../src/world/testing";
import { specialResults } from "../src/world/specialcards";
import { bankMonthly, brokeUntil, cantChoose, cantPay, overdraft, PLAN_FEE, PLAN_MONTHS } from "../src/career/bank";
import { advanceFor, grindMonthly, nearHome, takeLoan } from "../src/career/grind";
import { habitFor, habitOf, setHabit, type HabitId } from "../src/career/habits";
import { answer, autoAnswer, closeInvitations } from "../src/career/actions";
import { campLine, campWarnings } from "../src/career/campline";
import { blocking, lastDay, notify } from "../src/career/inbox";
import { retirePlayer } from "../src/career/retire";
import { agencyTalk, cantRaise, clientEndDaily, clientEndMonthly, raiseEnd, wouldListen } from "../src/career/clientend";
import { aboutClient } from "../src/career/clientwords";
import { deadlineOf } from "../src/career/waiting";
import { askChoices, canAsk as canAskTerms } from "../src/career/snasks";
import { setOfferOrder, setTerms } from "../src/career/orders";
import { askReign, REIGN_PLANS, setReignPlan } from "../src/career/reign";
import { rapport } from "../src/career/promoter";
import { afterSession, comebackQuestions, quotable } from "../src/career/pressbook";
import { aiDoubleChampsMonthly, offerTwoBelts, secondBeltMonthly } from "../src/career/superfight";
import { changeCamp, prepParts, swapCost } from "../src/career/camp";
import { drillOver, mixOf, partnersOver, weeksToCome } from "../src/career/campmix";
import { answerInjury, lookAgain, playerInjured, postponeBout } from "../src/career/injury";
import { INJURY } from "../src/data/injuries";
import { aiWeightMonthly, askMove, canAsk, canMove, moveDivision, moveOutlook, settleClimbs, shiftWeight, weightAskDaily } from "../src/career/moves";
import { bestFly, chooseFly, FLY_DAYS, lagAfter, tripOf, tripPrep, type Trip } from "../src/career/trip";
import { askHome, canAskHome, homePlace, mayHeadline } from "../src/career/homenight";
import { amChampion, amPlace, amRankLabel, updateAmRanks } from "../src/world/amateur";
import { fullName, isChampion, nameLines, offeredFight, rankOf, signedFight, withRng, touchRoster } from "../src/world/core";
import { calloutTargets } from "../src/career/fightweek";
import { TALKS } from "../src/story/book";
import { ctxOf } from "../src/story/ctx";
import { aboutOf, bring, openScenes, teaser } from "../src/story/engine";
import { cancelBout, homeNightOf, makeBout, offerFight, readyFor, wantsOffer } from "../src/world/matchmaking";
import { p4pOf, tidyRankings, updateRankings } from "../src/world/rankings";
import { applyResult, fightInputFor, stripAtScale } from "../src/world/results";
import { refitReigns, reignOver, tidyBelts, vacate } from "../src/world/titles";
import { makeContractOffer, signContract, toFreeAgency } from "../src/career/offers";
import { walkMonthly, walkRange } from "../src/career/moves";
import { wonMainRoster } from "../src/career/onepath";
import { ovrOf } from "../src/model/attributes";
import { dayOf, fmtDate } from "../src/core/time";
import { beltCard, fridayContracts, oneCards, offeredOn } from "../src/world/oneseries";
import type { SeriesId } from "../src/data/series";
import { peopleOf } from "../src/story/people";
import { talksOf } from "../src/story/state";
import { reply as answerTalk, sit } from "../src/story/engine";
import { dropClient, pitch } from "../src/career/agency";

const roster = rosterJson as unknown as RosterFile;
let fails: string[] = [];
/** The parts: none needs another's result, so they run side by side (`--only word` for some, `--jobs=1` for one after another). */
const parts: { name: string; run: () => void }[] = [];
const part = (name: string, run: () => void) => parts.push({ name, run });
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

part("A small show: a purse that pays, tickets near home only, a beginner first, and the same answers from now on", () => {
  const start = (seed: number, country: string, div: string) =>
    createWorld(roster, { name: "Career", seed, mode: "fighter", difficulty: "normal", created: { first: "New", surname: "Comer", sex: "M", country, div, age: 21, height: 70, reach: 71, stance: "orthodox", art: "boxing", talent: "prospect", start: "debut" } } as never);
  // Whom a debutant is offered, in five places: a beginner, or somebody who has lost as often as won.
  const first: string[] = [];
  for (const [k, [country, div]] of [["US", "WW"], ["PL", "LHW"], ["JP", "FW"], ["BR", "LW"], ["AU", "MW"]].entries()) {
    const w = start(70 + k, country, div);
    const f = mine(w);
    until(w, () => w.career.fightOffers.some((o) => o.status === "open"), 60, "decline:camp");
    const o = w.career.fightOffers.find((x) => x.status === "open") ?? w.career.fightOffers[0];
    const x = o && w.fighters[o.opp];
    if (!x) { ok(`a debutant in ${country} is offered a fight`, false); continue; }
    const n = x.rec.w + x.rec.l + x.rec.d;
    first.push(`${x.rec.w}-${x.rec.l}`);
    ok(`a debutant's first opponent in ${country} is no veteran`, n <= 6 || x.rec.w <= (x.rec.l + 1) * 1.4 + 1, `${x.rec.w}-${x.rec.l}`);
    ok(`one win isn't a claim on the champion in ${country}`, !calloutTargets(w, { ...f, streak: 1 } as Fighter).some((y) => isChampion(w, y)));
  }
  const w = start(81, "US", "WW");
  const f = mine(w);
  until(w, () => !!signed(w), 90);
  const b = signed(w)!;
  const near = nearHome(w, f, w.events[b.ev].country);
  // The tickets are asked for once; from then on they answer themselves, and so does the rest.
  const asks = () => w.inbox.filter((m) => habitFor(m));
  for (let g = 0; g < 5 && !b.tix; g++) advanceDay(w);
  ok("tickets are asked for at home and nowhere else", !!b.tix === near, `${w.events[b.ev].city}, ${w.events[b.ev].country}`);
  const ways: [HabitId, string][] = [["tickets", "tix:skip"], ["media", "media:respect"], ["faceoff", "faceoff:respect"], ["mic", "callout:none"], ["press", "press:skip"]];
  clear(w);
  for (const [id, way] of ways) setHabit(w, id, way);
  const from = w.day;
  const wasFights = f.bouts.length;
  let stopped = 0;
  for (let g = 0; g < 320 && f.bouts.length < wasFights + 2; g++) {
    stopped += blocking(w).filter((m) => habitFor(m)).length;
    day(w);
  }
  advanceDay(w);
  const given = asks().filter((m) => m.day > from && m.habit);
  ok("two fights came with the answers given", f.bouts.length >= wasFights + 2 && given.length >= 6, `${f.bouts.length - wasFights} fights, ${given.length} answers`);
  ok("none of them held the calendar", stopped === 0, `${stopped} times`);
  ok("each says what was said", given.every((m) => !!m.done && !m.needs));
  // A win pays, even on a small card (the week's training and living are another matter).
  const purses = w.inbox.filter((m) => m.kind === "money" && m.ref && /purse/i.test(m.subject) && f.bouts.includes(m.ref) && w.bouts[m.ref]?.res?.winner === (w.bouts[m.ref].a === f.id ? "a" : "b"));
  ok("a win on a small card leaves money", purses.length > 0 && purses.every((m) => /^Purse: \$/.test(m.subject)), purses.map((m) => m.subject).join("; "));
  setHabit(w, "media", null);
  ok("asked again once it's taken off the list", habitOf(w, "media") === undefined && habitOf(w, "faceoff") === "faceoff:respect");
  // Before 6.0 one switch gave the team both; taking one back leaves the other.
  const o = make(12, "ufc-joshua-van");
  o.career.teamMedia = true;
  ok("the old switch still means the team, for both", habitOf(o, "media") === "team" && habitOf(o, "faceoff") === "team");
  setHabit(o, "faceoff", null);
  ok("and gives one back without the other", habitOf(o, "media") === "team" && habitOf(o, "faceoff") === undefined && !o.career.teamMedia);
  console.log(`Small shows: first opponents ${first.join(", ")}; ${given.length} answers given over two fights; ${purses.map((m) => m.subject).join(", ")}`);
});

part("A talk about a fight that falls through the same day is off the door at once", () => {
  const w = make(23, "ufc-arman-tsarukyan");
  const f = mine(w);
  until(w, () => { const b = signed(w); return !!b && b.day - w.day >= 29 && b.day - w.day <= 70 && !!w.career.fc[f.id].camp; }, 200);
  const b = signed(w);
  if (!ok("a fight to talk about", !!b)) return;
  // Everything that can be brought while it's on, each looked at once it's off.
  const talks = TALKS.filter((t) => t.theirs && !t.arc);
  let brought = 0;
  for (const t of talks) for (const p of peopleOf(w, f, true)) {
    if (p.who !== t.who) continue;
    const c = ctxOf(w, f, p, { id: "probe", talk: t.id, who: p.key, fighter: f.id, day: w.day, node: "start", log: [], replies: [], facts: [] } as never, false);
    if (t.when(c) > 0) { bring(w, f, p, t); brought++; }
  }
  ok("the coach has the camp to talk about", openScenes(w).some((s) => s.talk === "coach-camp"));
  cancelBout(w, b!, "The card is off");
  let broke = "";
  for (const s of openScenes(w)) try { teaser(w, s); aboutOf(w, s); } catch (e) { broke = `${s.talk}: ${(e as Error).message}`; }
  ok("what still waits can be read", !broke, broke);
  ok("the camp's talk is off the door", !openScenes(w).some((s) => s.talk === "coach-camp"));
  console.log(`A fight off: ${brought} talks brought, ${openScenes(w).length} still standing, all readable`);
});

part("Offers: the order says yes, the fight still comes to be signed, with one thing to ask for", () => {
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
        ok("an offer has the rounds and the card's name as they stand", of.rounds === bt.rounds && (of.shortNotice || (new RegExp(` (?:${bt.rounds}|${bt.rounds === 5 ? "Five" : "Three"}) rounds`).test(msg.body) && msg.body.includes(`at ${name} on`))), `${of.rounds} and ${bt.rounds}, ${name}: ${msg.body.slice(0, 200)}`);
      }
      day(x, "decline:camp");
    }
  }
  // With the question off, the day it is signed and the day the camp begins both stop Continue: one
  // stop when it's signed seven weeks out or closer, since the camp starts that day ("Camp starts"),
  // two when it's further out ("Fight signed", then "Fight camp starts" six weeks out). Offers the
  // order doesn't take (a belt, short notice) are turned down, so every stop is the order's.
  const q = make(12, "ufc-arman-tsarukyan");
  const g = mine(q);
  setOfferOrder(q, g, "all");
  setTerms(q, g, false);
  const stops: Message[] = [];
  for (let k = 0; k < 60 && stops.length < 2 && !stops[0]?.subject.startsWith("Camp starts"); k++) {
    for (const x of blocking(q)) answer(q, x.id, x.kind === "offer" ? "decline:camp" : x.actions?.[0]?.id ?? "ok");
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
  const both = stops.length === 2 ? stops[0].ref === stops[1].ref && stops[0].subject.startsWith("Fight signed") : stops.length === 1 && stops[0].subject.startsWith("Camp starts");
  ok("a fight an order signed stops Continue, and so does the start of the camp", both && stops.every((x) => x.kind === "camp") && stops[0].body.startsWith("Signed for you"), stops.map((x) => `${x.subject} (${x.body.slice(0, 40)}…)`).join(" / ") || "no stop");
  console.log(`Offers: "${m?.body.slice(0, 90)}..."; Continue stopped at ${stops.map((x) => `"${x.subject}"`).join(" and ")}`);
});

part("The champion's pace, and the calls to save a card", () => {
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
});

part("The press, and names", () => {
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
});

part("An amateur champion, and pound for pound", () => {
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

  // A win over a ranked fighter a weight up counts at home; a loss there costs half of one at home.
  const trip = (win: boolean) => {
    const q = make(17, "ufc-petr-yan");
    const ps = q.promos.ufc;
    const me = q.fighters[ps.ranks.BW![11]];
    const them = q.fighters[ps.ranks.FW![4]];
    const night = q.upcoming.map((id) => q.events[id]).find((e) => e.promo === "ufc")!;
    for (const x of [me, them]) x.booked = null;
    const bout = makeBout(q, night, me, them, "regular");
    bout.div = "FW";
    const res = quickSim(q, bout);
    res.winner = win ? "a" : "b";
    res.method = "DEC";
    q.day = night.day;
    const elo = me.elo;
    withRng(q, (rng) => applyResult(q, rng, bout, res));
    updateRankings(q, "ufc", ["BW"]);
    return { place: rankOf(q, me), change: me.elo - elo };
  };
  const won = trip(true);
  const lost = trip(false);
  ok("a win over the number five a weight up makes a top-eight fighter at home", won.place !== null && won.place <= 8, `#12 to #${won.place}`);
  ok("a loss a weight up costs less at home", lost.change < 0 && lost.change > -20, `${lost.change}`);
  console.log(`Standing: ${before} -> "${label}"; ${fullName(lo)} beat ${fullName(hi)}: #${now.indexOf(lo.id) + 1} and #${now.indexOf(hi.id) + 1} pound for pound`);
});

part("ONE: Friday Fights, the main roster's contract, and whose cards are whose", () => {
  const w = make(77);
  const f = mine(w);
  // At ONE on its Friday Fights deal, a newcomer's level.
  toFreeAgency(w, f);
  for (const k of Object.keys(f.attrs) as (keyof typeof f.attrs)[]) f.attrs[k] = 11;
  f.reigns = 0;
  f.pop = 8;
  const offer = withRng(w, (rng) => makeContractOffer(w, rng, f, "one"));
  ok("ONE offers a newcomer a deal for Friday Fights", !!offer?.friday, `overall ${ovrOf(f.attrs).toFixed(0)}`);
  if (!offer) return;
  withRng(w, (rng) => signContract(w, rng, offer.id));
  ok("the deal signed is the Friday Fights one", f.promo === "one" && !!f.contract?.friday);
  const next = (s: SeriesId) => w.upcoming.map((id) => w.events[id]).filter((e) => e.series === s);
  f.lastFight = null;
  f.booked = null;
  ok("Friday Fights are offered to them", next("friday").some((e) => offeredOn(w, f, e)));
  ok("the main roster's cards aren't", (["numbered", "fightnight", "samurai", "inner"] as const).every((s) => next(s).every((e) => !offeredOn(w, f, e))));
  // Three wins on the cards: the first two leave the deal as it is, the third brings the contract.
  const rivals = Object.values(w.fighters).filter((x) => x.promo === "one" && x.div === f.div && x.contract?.friday && x.id !== f.id);
  const cards = next("friday").slice(0, 3);
  const said: string[] = [];
  cards.forEach((ev, i) => {
    const b = makeBout(w, ev, f, rivals[i], "regular");
    const res = quickSim(w, b);
    res.winner = "a";
    res.method = "DEC";
    w.day = ev.day;
    withRng(w, (rng) => applyResult(w, rng, b, res));
    fridayContracts(w, ev, [b], (x) => x.res?.method !== "DEC", (x, won) => wonMainRoster(w, x, won, ev));
    said.push(f.contract?.friday ? "Friday Fights" : "main roster");
  });
  ok("two decisions aren't enough, the third win is", said.join(", ") === "Friday Fights, Friday Fights, main roster", said.join(", "));
  const c = f.contract!;
  ok("the contract is worth US$100,000 over four fights", c.left === 4 && (c.show + c.win) * 4 >= 100_000 && (c.show + c.win) * 4 < 200_000, `${c.left} fights, ${c.show} and ${c.win}`);
  ok("the player hears of it", w.inbox.some((m) => /main roster/i.test(m.subject) && m.fighter === f.id));
  ok("after it Friday Fights are over and Fight Nights begin", next("friday").every((e) => !offeredOn(w, f, e)) && next("fightnight").some((e) => offeredOn(w, f, e)));
  ok("no belt on Friday Fights", !beltCard({ promo: "one", kind: "standard", series: "friday" }) && beltCard({ promo: "one", kind: "standard", series: "inner" }));
  // ONE's own list, December 2026: the order and the halls (onefc.com/events).
  const list = oneCards(dayOf(2026, 11, 1), dayOf(2027, 5, 18));
  const at = (s: SeriesId, n: number) => list.find((x) => x.series === s && x.n === n);
  const day6 = (s: SeriesId, n: number) => (at(s, n) ? fmtDate(at(s, n)!.day) : "none");
  ok("ONE's calendar is ONE's own", day6("friday", 184) === "22 Jan 2027" && day6("friday", 204) === "18 Jun 2027" && day6("fightnight", 51) === "30 Jan 2027" && at("samurai", 10)?.city === "Kobe" && list.find((x) => x.series === "numbered")?.city === "Doha", `Friday Fights 184 on ${day6("friday", 184)}, 204 on ${day6("friday", 204)}, Fight Night 51 on ${day6("fightnight", 51)}`);
  ok("two calendars never clash", new Set(oneCards(dayOf(2027, 0, 1), dayOf(2034, 0, 1)).filter((x) => x.series !== "friday" && x.series !== "inner").map((x) => x.day)).size === oneCards(dayOf(2027, 0, 1), dayOf(2034, 0, 1)).filter((x) => x.series !== "friday" && x.series !== "inner").length);
  console.log(`ONE: signed for Friday Fights at $${offer.show}, three wins, then ${c.left} fights at $${c.show} and $${c.win}`);
});

part("Talks: what somebody came about is gone by the time you sit down", () => {
  const w = make(79);
  const f = mine(w);
  // The coach about the camp, on the day the fight falls through.
  ok("a camp to talk about", until(w, () => !!signed(w) && signed(w)!.day - w.day >= 28 && signed(w)!.day - w.day <= 75 && !!w.career.fc[f.id].camp, 200));
  const b = signed(w);
  const coach = peopleOf(w, f, true).find((p) => p.who === "coach");
  if (!b || !coach) return void ok("a coach to talk to", false);
  const scene = (id: string) => ({ id, talk: "coach-camp", who: coach.key, fighter: f.id, day: w.day, node: "start", log: [], replies: [], facts: [], until: w.day + 5 });
  const open = talksOf(w).open;
  open.push(scene("t-1") as never);
  const there = sit(w, "t-1");
  ok("with the fight on, there's a conversation", !!there?.replies.length);
  talksOf(w).open.push(scene("t-2") as never);
  cancelBout(w, b, "fell through");
  ok("without it, there's nothing to sit down for", sit(w, "t-2") === null && !talksOf(w).open.some((s) => s.id === "t-2"));
  let s: ReturnType<typeof answerTalk> = there;
  for (let k = 0; k < 12 && s && !s.done; k++) s = answerTalk(w, "t-1", s.replies[0].i);
  ok("the one already under way still ends", !!s?.done);
});

part("Heavyweights: the player's own weight, light or heavy, and what it changes", () => {
  const w = make(78, "ufc-ciryl-gane");
  const f = mine(w);
  const fc = w.career.fc[f.id];
  const [lo, hi] = walkRange("HW");
  ok("a heavyweight can aim for anything in the class", lo === 206 && hi >= 270 && hi <= 290, `${lo} to ${hi}`);
  const was = { walk: f.walk, speed: f.attrs.speed, strength: f.attrs.strength, ovr: ovrOf(f.attrs) };
  fc.walkTarget = Math.round(f.walk - 14);
  for (let k = 0; k < 8; k++) walkMonthly(w);
  ok("lighter is quicker and less strong", f.walk <= was.walk - 13 && f.attrs.speed > was.speed + 0.4 && f.attrs.strength < was.strength - 0.5, `${was.walk} to ${f.walk}, speed ${was.speed} to ${f.attrs.speed.toFixed(1)}, strength ${was.strength} to ${f.attrs.strength.toFixed(1)}`);
  ok("and about as good", Math.abs(ovrOf(f.attrs) - was.ovr) < 1.2, `${was.ovr.toFixed(1)} to ${ovrOf(f.attrs).toFixed(1)}`);
  fc.walkTarget = Math.round(was.walk);
  for (let k = 0; k < 20; k++) walkMonthly(w);
  ok("back at the old weight, back as before", Math.abs(f.walk - was.walk) < 1 && Math.abs(f.attrs.speed - was.speed) < 0.1 && Math.abs(f.attrs.strength - was.strength) < 0.1, `${f.walk}, speed ${f.attrs.speed.toFixed(2)}, strength ${f.attrs.strength.toFixed(2)}`);
});

part("Belts: the real two-weight champions, the second belt, and a reign that ended with a move", () => {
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
});

part("A champion of two weights: whatever happens to one belt, the other is where they fight", () => {
  const both = (ctrl: boolean, clause = false) => {
    const w = make(18, "ufc-petr-yan");
    free(w);
    const ps = w.promos.ufc;
    const f = ctrl ? mine(w) : Object.values(w.fighters).find((x) => x.promo === "ufc" && x.div === "BW" && !x.ctrl && !x.booked && x.status === "active" && ps.champs.BW !== x.id)!;
    for (const [d, ago] of [["BW", 400], ["FW", 60]] as const) {
      for (const r of ps.reigns) if (r.div === d && r.lost === undefined) Object.assign(r, { lost: w.day - ago, ended: "lost" });
      ps.champs[d] = f.id;
      ps.interim[d] = null;
      ps.contender[d] = null;
      ps.reigns.push({ fighter: f.id, promo: "ufc", div: d, won: w.day - ago, defenses: d === "BW" ? 3 : 0, how: "won" });
    }
    if (clause && f.contract) f.contract.rematch = true;
    f.booked = null;
    updateRankings(w, "ufc", ["BW", "FW"]);
    return { w, f, ps };
  };
  /** A title fight at one of the weights, won or lost; over the limit on the scale when told so. */
  const fight = (w: World, f: Fighter, d: DivisionId, win: boolean, heavy = false) => {
    const ps = w.promos.ufc;
    const ev = w.upcoming.map((id) => w.events[id]).find((e) => e.promo === "ufc")!;
    const opp = (ps.ranks[d] ?? []).map((id) => w.fighters[id]).find((x) => x && !x.ctrl && x.id !== f.id && x.status === "active")!;
    for (const x of [f, opp]) x.booked = null;
    const b = makeBout(w, ev, f, opp, "title", { div: d });
    const out = quickSim(w, b);
    out.winner = win ? "a" : "b";
    out.method = "DEC";
    out.detail = "unanimous decision";
    w.day = ev.day;
    if (heavy) {
      b.weighIn = { a: DIVISIONS[d].limit + 4, b: DIVISIONS[d].limit, missA: true };
      stripAtScale(w, b, f);
    }
    withRng(w, (rng) => applyResult(w, rng, b, out));
    return { b, opp };
  };
  /** One belt, at the weight the fighter is at now, ranked nowhere, and nobody's contender at the old one. */
  const settled = (w: World, f: Fighter, at: DivisionId) => {
    const ps = w.promos.ufc;
    const held = (Object.keys(ps.champs) as DivisionId[]).filter((d) => ps.champs[d] === f.id);
    const open = ps.reigns.filter((r) => r.fighter === f.id && r.lost === undefined);
    return f.div === at && held.join() === at && open.length === 1 && open[0].div === at && rankOf(w, f) === 0 && !Object.values(ps.ranks).some((l) => l?.includes(f.id)) && (Object.keys(ps.contender) as DivisionId[]).every((d) => ps.contender[d] !== f.id);
  };
  const why = (w: World, f: Fighter) => `${fullName(f)} at ${f.div}, belts ${(Object.keys(w.promos.ufc.champs) as DivisionId[]).filter((d) => w.promos.ufc.champs[d] === f.id).join("+") || "none"}, contender at ${(Object.keys(w.promos.ufc.contender) as DivisionId[]).filter((d) => w.promos.ufc.contender[d] === f.id).join("+") || "none"}`;

  for (const ctrl of [false, true]) {
    const who = ctrl ? "your" : "the world's";
    let { w, f } = both(ctrl);
    const { opp } = fight(w, f, "BW", false);
    ok(`${who} champion of two weights, beaten at home, fights where the other belt is`, settled(w, f, "FW") && w.promos.ufc.champs.BW === opp.id, why(w, f));
    ({ w, f } = both(ctrl));
    fight(w, f, "FW", false);
    ok(`${who} champion of two weights, beaten at the other, stays home`, settled(w, f, "BW"), why(w, f));
    ({ w, f } = both(ctrl));
    fight(w, f, "BW", true);
    ok(`${who} champion of two weights keeps both with a win`, f.div === "BW" && w.promos.ufc.champs.BW === f.id && w.promos.ufc.champs.FW === f.id, why(w, f));
    ({ w, f } = both(ctrl));
    fight(w, f, "BW", true, true);
    ok(`${who} champion of two weights, stripped on the scale, fights where the other belt is`, settled(w, f, "FW"), why(w, f));
  }

  // The player's: the question closes by itself, a rematch isn't promised, and the message says where the fights are.
  let { w, f } = both(true, true);
  offerTwoBelts(w, f, { id: "x" } as Bout);
  ok("two belts: the promotion asks which", w.inbox.some((m) => m.data?.kind === "twobelts" && m.needs && !m.done));
  fight(w, f, "BW", false);
  const told = w.inbox.find((m) => /^Still the/.test(m.subject));
  ok("one lost, the question is closed", !w.inbox.some((m) => m.data?.kind === "twobelts" && m.needs));
  ok("and the player is told where the fights are now", !!told && /featherweight/.test(told.body) && /145/.test(told.body), told?.body);
  const report = w.inbox.find((m) => /^Lost the title/.test(m.subject));
  ok("no rematch is promised at a weight left for the other belt", !!report && !/rematch|contenders/i.test(report.body) && /still the featherweight champion/.test(report.body), report?.body);

  // The Training page: a move to the other belt's weight keeps that belt, asks nobody and closes the question.
  ({ w, f } = both(true));
  offerTwoBelts(w, f, { id: "x" } as Bout);
  const look = moveOutlook(w, f, "FW");
  f.walk = 160;
  const said = moveDivision(w, f, "FW");
  ok("a move to the other belt's weight keeps that belt", settled(w, f, "FW") && !w.promos.ufc.champs.BW && /keeps? the featherweight belt/.test(said) && !w.inbox.some((m) => m.data?.kind === "twobelts" && m.needs), `${why(w, f)}: ${said}`);
  ok("and the page says so beforehand", /belt is kept/.test(look.ranks) && /defence/.test(look.first), JSON.stringify(look));
  // Every answer to the question.
  for (const keep of ["BW", "FW"] as const) {
    ({ w, f } = both(true));
    offerTwoBelts(w, f, { id: "x" } as Bout);
    answer(w, w.inbox.find((m) => m.data?.kind === "twobelts")!.id, `belts:keep:${keep}`);
    ok(`"keep the ${keep} belt" keeps that one`, settled(w, f, keep), why(w, f));
  }
  // Out for months with both: vacating is said of both, and there's no belt left to choose.
  ({ w, f } = both(true));
  offerTwoBelts(w, f, { id: "x" } as Bout);
  const both2 = withRng(w, (rng) => answerInjury(w, rng, f, "vacate", `belt:ufc:${f.div}`));
  ok("hurt, a champion of two weights vacates both, and is told so", /bantamweight and featherweight titles are vacant/.test(both2) && !w.promos.ufc.champs.BW && !w.promos.ufc.champs.FW && !w.inbox.some((m) => m.data?.kind === "twobelts" && m.needs), both2);
  // The world's: after some months the older belt goes.
  ({ w, f } = both(false));
  w.day += 100;
  aiDoubleChampsMonthly(w);
  ok("the world's champion of two weights settles for the newer belt", settled(w, f, "FW"), why(w, f));

  // Older saves: beaten at home and left at the old weight with the other belt; and a belt kept at a weight left long ago.
  ({ w, f } = both(false));
  const heir = w.fighters[w.promos.ufc.ranks.BW![0]];
  Object.assign(w.promos.ufc.reigns.find((r) => r.fighter === f.id && r.div === "BW" && r.lost === undefined)!, { lost: w.day - 5, ended: "lost" });
  w.promos.ufc.champs.BW = heir.id;
  w.promos.ufc.reigns.push({ fighter: heir.id, promo: "ufc", div: "BW", won: w.day - 5, defenses: 0, how: "won" });
  tidyBelts(w);
  ok("an older save's champion goes to the belt that was left", settled(w, f, "FW"), why(w, f));
  ({ w, f } = both(false));
  w.promos.ufc.champs.BW = heir.id;
  w.promos.ufc.reigns = w.promos.ufc.reigns.filter((r) => !(r.fighter === f.id && r.div === "BW"));
  tidyBelts(w);
  ok("an older save's belt at a weight left long ago is given up", f.div === "BW" && w.promos.ufc.champs.FW !== f.id, why(w, f));
  console.log(`Two belts: ${told?.subject}; "${said.slice(0, 90)}"`);
});

part("Hurt outside the gym with a fight booked: nobody walks to the cage with a broken hand unasked", () => {
  const booked = (seed: number, days: number) => {
    const w = make(seed);
    until(w, () => !!signed(w), 200);
    until(w, () => (signed(w)?.day ?? 0) - w.day <= days, 200);
    const f = mine(w);
    f.injury = null;
    return { w, f, b: signed(w)! };
  };
  const { w, f, b } = booked(20, 30);
  w.career.money = 5e6;
  const m = notify(w, { kind: "life", fighter: f.id, from: "A dealer", subject: "The car", body: "Yours?", needs: true, actions: [{ id: "tempt:car:yes", label: "Buy it" }], data: { price: 1000 } });
  let text = "";
  for (let k = 0; k < 300 && !/crashed/.test(text); k++) text = answerBrand(w, new Rng(k), m, "tempt:car:yes");
  const asked = w.inbox.find((x) => x.kind === "injury" && x.ref === b.id && x.needs && !x.done);
  ok("a crash with a fight a month away asks what becomes of the fight", /crashed/.test(text) && !!f.injury && !!asked && asked.actions!.some((a) => a.id === "pull-out"), `${text}; ${asked?.subject}`);

  const r = booked(21, 40);
  const n = notify(r.w, { kind: "injury", fighter: r.f.id, from: "Neurologist", subject: "The brain scan", body: "Rest.", actions: [{ id: "brain:rest", label: "Rest" }, { id: "brain:on", label: "Carry on" }] });
  const said = answer(r.w, n.id, "brain:rest");
  ok("four months' rest takes the booked fight off", !r.f.booked && (r.b.status !== "booked" || (r.b.a !== r.f.id && r.b.b !== r.f.id)) && /is off/.test(said), said);

  const d = booked(22, 20);
  d.f.injury = { name: "Broken hand", area: "hand", until: d.b.day + 20, severity: 2, from: "training", start: d.w.day };
  dropClient(d.w, d.f);
  ok("let go while hurt, the fight goes on without them", !d.f.booked && (d.b.status !== "booked" || (d.b.a !== d.f.id && d.b.b !== d.f.id)));
  console.log(`Hurt outside the gym: "${asked?.subject}"; "${said.slice(0, 120)}"`);
});

part("Who pays: in an agency career a client's own fine, loan and gift are the client's", () => {
  const told: string[] = [];
  for (const mode of ["manager", "fighter"] as const) {
    const w = createWorld(roster, { name: "Career", seed: 23, mode, difficulty: "normal", ...(mode === "fighter" ? { takeover: "ufc-joshua-van" } : {}) } as never);
    const agency = mode === "manager";
    if (agency) {
      const free = Object.values(w.fighters).filter((x) => x.promo === "ufc" && x.status === "active" && !x.ctrl && !x.booked).sort((a, b) => a.pop - b.pop).slice(0, 30);
      for (let k = 0; k < 600 && !w.career.fighters.length; k++) pitch(w, new Rng(k), free[k % free.length], 10);
      ok("an agency signs its first client", w.career.fighters.length > 0);
    }
    until(w, () => w.career.fighters.some((id) => { const b = w.bouts[w.fighters[id]?.booked ?? ""]; return !!b && !b.pending && w.day - w.start > 60; }), 300);
    const f = w.fighters[w.career.fighters.find((id) => w.bouts[w.fighters[id]?.booked ?? ""]) ?? w.career.fighters[0]];
    w.career.money = 500_000;
    f.contract = { ...(f.contract ?? { promo: f.promo ?? "ufc", fights: 4, left: 3, win: 800_000, start: w.day, end: w.day + 700 }), show: 800_000 } as never;
    const paid = (run: () => void): number => { const was = w.career.money; run(); return Math.round(was - w.career.money); };
    // The charity night's share, a quarter of the show money.
    const b = w.bouts[f.booked!];
    const ev = w.events[b.ev];
    const say = (m: { id: string; actions?: { id: string; label: string }[] } | undefined, id: string) => (m ? answer(w, m.id, m.actions!.find((a) => a.id.startsWith(id))!.id) : "");
    const wasStatus = { s: b.status, r: b.res, sp: ev.special };
    b.status = "done";
    b.res = { winner: b.a === f.id ? "a" : "b", method: "DEC", round: 3, time: 300, detail: "" } as never;
    ev.special = "charity";
    specialResults(w, ev);
    const ask = w.inbox.find((m) => m.ref === `charity:${ev.id}:${f.id}`);
    let said = "";
    const gift = paid(() => { said = say(ask, "charity:give"); });
    ok(agency ? "a client's gift is the client's" : "a gift comes out of the bank", !!ask && /given/.test(said) && (agency ? gift === 0 : gift === 200_000), `${gift}, ${said}`);
    b.status = wasStatus.s;
    b.res = wasStatus.r;
    ev.special = wasStatus.sp;
    // A friend's business, and what comes of the loan a year on.
    const fc = w.career.fc[f.id];
    let loan = undefined as { id: string; needs?: boolean; actions?: { id: string; label: string }[]; facts?: { k: string; v: string }[] } | undefined;
    const booked = f.booked;
    f.booked = undefined as never;
    for (let k = 0; k < 900 && !loan; k++) {
      fc.temptDay = -9999;
      fc.tempted = ["party", "car", "boss"];
      (fc as { surprise?: number }).surprise = undefined;
      if (fc.life) (fc.life as { last?: number }).last = undefined as never;
      brandMonthlyAll(w, new Rng(k));
      loan = w.inbox.find((m) => m.fighter === f.id && m.needs && !m.done && m.actions?.some((a) => a.id.startsWith("tempt:loan")));
    }
    const lent = loan ? paid(() => say(loan, "tempt:loan:half")) : -1;
    ok(agency ? "a client's loan is the client's money" : "a loan comes out of the bank", !!loan && (agency ? lent === 0 && !!loan.facts?.some((x) => x.k === "Whose money") : lent > 0), `${lent}`);
    if (fc.loan) {
      fc.loan = { ...fc.loan, back: true, due: w.day };
      brandDaily(w, new Rng(1));
      const back = w.career.ledger.filter((e) => e.what === "A loan paid back").reduce((n, e) => n + e.amount, 0);
      ok(agency ? "and so is what's paid back" : "and is paid back into it", !fc.loan && (agency ? back === 0 : back === lent), `${back}`);
    }
    f.booked = booked;
    // A failed drug test.
    const fine = paid(() => positiveTest(w, new Rng(2), f, "a supplement nobody had checked"));
    const note = w.inbox.find((m) => m.subject === "Failed drug test" && m.fighter === f.id);
    ok(agency ? "a client's fine is the client's" : "a fine comes out of the bank", (agency ? fine === 0 && /own to pay/.test(note?.body ?? "") : fine === 240_000) && /\$240,000/.test(note?.body ?? ""), `${fine}: ${note?.body}`);
    told.push(`${mode}: gift ${gift}, loan ${lent}, fine ${fine}`);
  }
  console.log(`Who pays: ${told.join("; ")}`);
});

part("An agency reads about its client, and a client's career ends too", () => {
  // The words: what's said to the fighter, as the manager reads it.
  const he = { first: "Petar", surname: "Petrovic", sex: "M" } as Fighter;
  const she = { first: "Lea", surname: "Martin", sex: "F" } as Fighter;
  const told: [string, Fighter, string][] = [
    ["Do you want to fight Volkov? You haven't lost in a year.", he, "Does Petar want to fight Volkov? Petar hasn't lost in a year."],
    ["If you fight, you risk your knee; if you postpone, your camp starts again.", he, "If Petar fights, he risks his knee; if he postpones, his camp starts again."],
    ["You're out of it, and you'd still be 5 weeks from fit.", she, "Lea is out of it, and she would still be 5 weeks from fit."],
    ["\"You're next,\" says Volkov. You don't answer him.", he, "\"You're next,\" says Volkov. Petar doesn't answer him."],
    ["You and Volkov are rivals now. You both want it.", he, "Petar and Volkov are rivals now. They both want it."],
    ["The microphone is yours, Martin", she, "The microphone is Lea's"],
    ["$14k gross; your commission is $2,100.", he, "$14k gross; your commission is $2,100."],
    ["It comes with a thank-you on the purse, on the first card that fits you both.", he, "It comes with a thank-you on the purse, on the first card that fits them both."],
  ];
  for (const [from, f, to] of told) ok("a client's text for the manager", aboutClient(from, f) === to, `"${aboutClient(from, f)}", not "${to}"`);

  // An agency with three clients: one old and beaten, one in the best years, one a champion's age with a belt behind.
  const w = createWorld(roster, { name: "Career", seed: 29, mode: "manager", difficulty: "normal" } as never);
  const free = Object.values(w.fighters).filter((x) => x.status === "active" && !x.ctrl && !x.booked && !x.amateur && x.promo && x.pop < 25).sort((a, b) => a.pop - b.pop).slice(0, 60);
  for (let k = 0; k < 900 && w.career.fighters.length < 3; k++) pitch(w, new Rng(k), free[k % free.length], 10);
  ok("an agency signs three clients", w.career.fighters.length >= 3, `${w.career.fighters.length}`);
  const [old, young, third] = w.career.fighters.map((id) => w.fighters[id]);
  const owner = w.career.retiredFighter;
  const years = (f: Fighter, n: number, streak: number) => { f.birth = w.day - Math.round(n * 365.25); f.streak = streak; f.booked = undefined as never; f.injury = undefined as never; };
  years(old, 40, -3);
  years(young, 26, 3);
  young.dmg = 20;
  years(third, 41, -2);
  w.day += 40;
  const asked = (f: Fighter) => w.inbox.find((m) => m.fighter === f.id && m.needs && !m.done && m.actions?.some((a) => a.id.startsWith("end:")));
  // Nobody with the best years ahead hears about it or raises it.
  ok("a young client isn't ready to hear it", !wouldListen(w, young) && /isn't ready/.test(cantRaise(w, young) ?? "") && !raiseEnd(w, young).msg);
  for (let k = 0; k < 400 && !asked(old); k++) clientEndMonthly(w, new Rng(k));
  ok("a client past the best years comes to say it's enough", !!asked(old) && !asked(young), `${asked(old)?.subject}`);
  ok("and it waits for an answer", blocking(w).some((m) => m.id === asked(old)?.id));
  // Backed: the career ends, the agency goes on and its owner is still its owner.
  const rep = w.career.agency!.rep;
  const said = asked(old) ? answer(w, asked(old)!.id, "end:back") : "";
  ok("a decision backed ends the career", old.status === "retired" && /has retired/.test(said) && !w.career.fighters.includes(old.id) && !old.ctrl && !old.promo, said);
  ok("the agency goes on with its owner", w.career.retiredFighter === owner && w.career.retiredAt === undefined && w.career.fighters.includes(young.id) && w.career.agency!.rep > rep);
  ok("the news tells it", w.news.some((n) => n.kind === "retire" && n.fighters?.includes(old.id)));
  // One last fight: a year at most, and gone the morning after it.
  const talk = raiseEnd(w, third);
  const last = talk.msg ? answer(w, talk.msg, "end:last") : talk.text;
  ok("one last fight is agreed", w.career.fc[third.id]?.ending?.last === w.day && !!last, last);
  clientEndDaily(w);
  ok("nothing ends before it", third.status === "active");
  w.day += 60;
  third.booked = undefined as never;
  third.lastFight = w.day - 1;
  clientEndDaily(w);
  ok("the last fight was the last", third.status === "retired" && !w.career.fighters.includes(third.id));
  // Another year: kept to the day, and asked for once.
  years(young, 36, -2);
  w.career.fc[young.id].morale = 80;
  let agreed = 0;
  let refused = 0;
  for (let k = 0; k < 40 && !(agreed && refused); k++) {
    const x = structuredClone(w) as World;
    withRng(x, (rng) => { for (let i = 0; i < k; i++) rng.next(); });
    const f = x.fighters[young.id];
    for (let i = 0; i < 400 && !x.inbox.some((m) => m.fighter === f.id && m.needs && !m.done && m.subject.includes("had enough")); i++) clientEndMonthly(x, new Rng(i));
    const m = x.inbox.find((q) => q.fighter === f.id && q.needs && !q.done && q.subject.includes("had enough"));
    if (!m) break;
    answer(x, m.id, "end:stay");
    if (f.status === "retired") { refused++; continue; }
    agreed++;
    if (agreed > 1) continue;
    for (let i = 0; i < 60; i++) clientEndMonthly(x, new Rng(i));
    ok("another year is left in peace", !x.inbox.some((q) => q.needs && !q.done && q.fighter === f.id && q.subject.includes("had enough")) && !!cantRaise(x, f));
    x.day += 335;
    f.booked = undefined as never;
    clientEndMonthly(x, new Rng(1));
    const back = x.inbox.find((q) => q.needs && !q.done && q.fighter === f.id && q.subject.includes("had enough"));
    ok("after it, there's no second year to ask for", !!back && !back.actions!.some((a) => a.id === "end:stay"), back?.actions?.map((a) => a.id).join(", "));
  }
  ok("asked for another year, some agree and some don't", agreed > 0 && refused > 0, `${agreed} agreed, ${refused} didn't`);
  // The coach's word points where an agency can go, and speaks about the client.
  const words = agencyTalk(w, young, "two knockout losses in the last three fights");
  ok("the coach's word is for the agency", !/\byou/i.test(words) && /page, in the Story tab, under "The end"/.test(words), words);
  console.log(`A client's end: backed, one last fight, another year (${agreed} agreed, ${refused} didn't)`);
});

part("Never means never", () => {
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
});

part("The camp: changes, injuries", () => {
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
    ok("the doctor's question says when it heals and which card is next", m.actions.some((a) => a.id === "camp-on") && m.actions.some((a) => a.id === "pull-out") && /\d% chance of .+, \d/.test(m.actions.find((a) => a.id === "camp-later")!.hint ?? "") && !!m.facts?.length, m.actions.map((a) => `${a.label}: ${a.hint}`).join(" / "));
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
});

part("Hurt and fighting anyway: the question comes again", () => {
  // One that can be fought with, and won't be healed by the night.
  const kinds = Object.values(INJURY).filter((d) => d.fightable !== undefined);
  let told = "";
  for (let seed = 23; seed < 31 && !told; seed++) {
    const w = make(seed, "ufc-brandon-royval");
    const f = mine(w);
    until(w, () => !!signed(w) && signed(w)!.day - w.day <= 30, 260);
    const b = signed(w);
    if (!b) continue;
    const asks = () => w.inbox.find((m) => m.kind === "injury" && m.ref === b.id && m.needs && !m.done);
    for (let s = 1; s < 400 && !(f.injury && f.injury.until - b.day > 3 && f.injury.until - b.day <= 14); s++) {
      const had = asks();
      if (had) w.inbox.splice(w.inbox.indexOf(had), 1);
      f.injury = null;
      playerInjured(w, new Rng(s), f, kinds[s % kinds.length], "training");
      if (b.status !== "booked") break;
    }
    const first = asks();
    if (b.status !== "booked" || !first) continue;
    ok("hurt past the night, the fight is asked about", first.actions!.some((a) => a.id === "fight-hurt"), first.subject);
    answer(w, first.id, "fight-hurt");
    ok("the camp page's doctor offers to think again", campWarnings(w, f, b, campLine(w, f, b)!).some((x) => x.fix?.act === "hurt"));
    w.day += 1;
    const again = lookAgain(w, new Rng(1), f);
    ok("asked again, it's the same choice as it stands today", !!again && again.id !== first.id && !!again.needs && again.actions!.some((a) => a.id === "pull-out"), again?.subject ?? "nothing");
    ok("and only one question at a time", lookAgain(w, new Rng(1), f) === again);
    answer(w, again!.id, "fight-hurt");
    // Nobody asks until fight week, and then the doctors do; the opponent may be gone before that.
    let asked = 0;
    for (let i = 0; i < 60 && b.status === "booked" && w.day < b.day - 4 && !asked; i++) {
      advanceDay(w);
      if (asks()) asked = b.day - w.day;
      else autoAnswer(w);
    }
    if (b.status !== "booked") {
      ok("no question is left open about a fight that's off", !asks(), asks()?.subject);
      continue;
    }
    ok("in fight week the doctors ask it themselves", asked === 5, `${asked} days out; hurt to ${f.injury?.until}, the night ${b.day}`);
    if (asks()) answer(w, asks()!.id, "fight-hurt");
    // A second injury on top of the first.
    playerInjured(w, new Rng(3), f, kinds[0], "training");
    const q = asks();
    ok("a second injury on top asks again, or ends it", !!q || !signed(w), b.status);
    if (q) answer(w, q.id, "pull-out");
    ok("pulling out takes the fight off, and every question about it", !signed(w) && !asks(), `${b.status}, ${asks()?.subject}`);
    told = `Hurt and fighting: "${first.subject}", then "${again?.subject}", and in fight week ${asked} days out`;
  }
  ok("a world where the fight stands until fight week", !!told);
  console.log(told);
});

part("Weight: the frame, and the first fight there", () => {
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
});

part("The trip", () => {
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
    ok("four weeks out the coach asks when to fly", !!q && q.actions!.length >= 2 && q.actions!.every((a) => !!a.hint), `${q?.subject}: ${q?.actions?.map((a) => `${a.label}: ${a.hint}`).join(" / ")}`);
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
});

part("A fight on offer is no fight booked yet", () => {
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
});

part("A main event at home", () => {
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
      ok("the doctor's question says a later card isn't at home", /not at home/.test(q.actions.find((a) => a.id === "camp-later")!.hint ?? ""), q.actions.map((a) => a.hint).join(" / "));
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
});

part("Leaving: the lists, the belts and the questions", () => {
  // A ranked free agent is on nobody's list the same day, and nobody is promised a title there.
  const w = make(31, Object.values(make(31).fighters).find((x) => x.promo === "ufc" && x.real && (rankOf(make(31), x) ?? 0) >= 4)?.id ?? "ufc-paddy-pimblett");
  const f = mine(w);
  const d = f.div;
  const was = w.promos.ufc.ranks[d]?.includes(f.id);
  w.promos.ufc.contender[d] = f.id;
  toFreeAgency(w, f);
  ok("a free agent leaves the rankings the same day", !!was && !Object.values(w.promos.ufc.ranks).some((l) => l?.includes(f.id)) && w.promos.ufc.contender[d] !== f.id);

  // A champion who leaves with an interim champion waiting: the belt passes on, above the list.
  const u = make(32);
  const c = mine(u);
  const ps = u.promos.ufc;
  ps.champs[c.div] = c.id;
  ps.ranks[c.div] = ps.ranks[c.div]!.filter((id) => id !== c.id);
  const next = u.fighters[ps.ranks[c.div]![0]];
  ps.interim[c.div] = next.id;
  ps.reigns.push({ fighter: next.id, promo: "ufc", div: c.div, won: u.day - 60, defenses: 0, how: "won", interim: true });
  const before = next.reigns;
  toFreeAgency(u, c);
  ok("the interim champion takes a belt left behind", ps.champs[c.div] === next.id && !ps.interim[c.div] && next.reigns === before + 1);
  ok("and stands above the numbered list", !ps.ranks[c.div]!.includes(next.id));
  ok("the interim reign is closed", !ps.reigns.some((r) => r.fighter === next.id && r.interim && r.lost === undefined) && ps.reigns.some((r) => r.fighter === next.id && !r.interim && r.lost === undefined));

  // The player's own interim champion hears of it.
  const v = make(33);
  const me = mine(v);
  const vs = v.promos.ufc;
  const champ = v.fighters[vs.ranks[me.div]!.find((id) => id !== me.id)!];
  vs.champs[me.div] = champ.id;
  vs.interim[me.div] = me.id;
  vs.reigns.push({ fighter: me.id, promo: "ufc", div: me.div, won: v.day - 30, defenses: 0, how: "won", interim: true });
  vacate(v, champ, "injury");
  ok("the player's interim champion is told of the promotion", vs.champs[me.div] === me.id && v.inbox.some((m) => m.subject === "Undisputed champion" && m.fighter === me.id));

  // Lists from an older save are put right when it opens.
  vs.ranks[me.div] = [me.id, f.id, ...vs.ranks[me.div]!];
  v.fighters[f.id].promo = null;
  tidyRankings(v);
  ok("an older save's lists hold only contenders who are there", !vs.ranks[me.div]!.includes(me.id) && !vs.ranks[me.div]!.includes(f.id));

  // A question about something that is over gets an answer in words, and a client who leaves takes the questions along.
  const m = notify(v, { kind: "result", fighter: me.id, from: "Cageside", subject: "The microphone is yours", body: "", needs: true, actions: [{ id: "callout:nobody", label: "Call out nobody" }] });
  const said = answer(v, m.id, "callout:nobody");
  ok("an answer is never silent", said.length > 20 && m.done === said && /moment has passed/.test(said), said);
  const q = notify(v, { kind: "life", fighter: me.id, from: "Team", subject: "A question", body: "", needs: true, actions: [{ id: "life:yes", label: "Yes" }] });
  dropClient(v, me);
  ok("a client who leaves leaves no question open", !q.needs && q.done === "No longer your client");

  // The player's own fighter retires: off the lists the same day too, and the belts stay.
  const z = make(34);
  for (const rank of [0, 4]) {
    const y = make(34, Object.values(z.fighters).find((x) => x.promo === "ufc" && x.real && !x.booked && !offeredFight(z, x) && rankOf(z, x) === rank)!.id);
    const old = mine(y);
    const lists = () => Object.values(y.promos.ufc.ranks).some((l) => l?.includes(old.id)) || Object.values(y.promos.ufc.champs).includes(old.id) || Object.values(y.promos.ufc.contender).includes(old.id);
    const listed = lists();
    retirePlayer(y, old);
    ok(`a ${rank ? "contender" : "champion"} who retires is off the lists the same day`, listed && old.status === "retired" && !old.promo && !old.contract && !lists());
  }
});

part("Invitations: a last day each, and after it the answer is their own no", () => {
  const w = make(35);
  const f = mine(w);
  const mics = () => w.inbox.filter((m) => m.actions?.some((a) => a.id === "callout:none"));
  until(w, () => mics().length > 0, 420);
  const mic = mics()[0];
  ok("the microphone says until when it's open", !!mic && lastDay(mic) === mic.day + 7 && deadlineOf(w, mic) === lastDay(mic));
  if (mic) {
    while (w.day <= lastDay(mic)!) day(w);
    ok("and stays open until then", !mic.done || w.day > mic.day + 7);
    day(w);
    ok("then it's put away with its own no", /^No answer in time\./.test(mic.done ?? "") && lastDay(mic) === undefined, mic.done);
  }
  for (let k = 0; k < 120; k++) day(w);
  const stale = w.inbox.filter((m) => !m.done && !m.needs && m.actions?.length && !m.actions[0].id.startsWith("mate:") && w.day - m.day > 61);
  ok("nothing stays open for months", !stale.length, stale.map((m) => `${m.subject}, ${w.day - m.day} days`).join("; "));

  // A month abroad doesn't fit any more once a fight is made.
  until(w, () => { const b = signed(w); return !!b && b.day - w.day > 10 && b.day - w.day < 70; }, 420);
  const b = signed(w);
  const away = notify(w, { kind: "training", fighter: f.id, from: "Head coach", subject: "A month abroad?", body: "", actions: [{ id: "trip:thai", label: "Thailand" }, { id: "trip:no", label: "Stay home" }] });
  const had = w.career.money;
  const said = answer(w, away.id, "trip:thai");
  ok("a month abroad gives way to a fight made since", !!b && !w.career.fc[f.id].trip && w.career.money === had && said.includes("too close"), said);

  // Gym mates on one ladder: that question stands while it's theirs, and goes when it isn't.
  const mate = Object.values(w.fighters).find((x) => x.status === "active" && x.id !== f.id && x.div === f.div && x.promo === f.promo)!;
  const home = mate.gym;
  mate.gym = f.gym;
  const q = notify(w, { kind: "life", fighter: f.id, from: "The team", subject: "Two of ours, one ladder", body: "", data: { mate: mate.id }, actions: [{ id: "mate:fight", label: "We'd fight" }, { id: "mate:refuse", label: "Never" }] });
  q.day -= 200;
  closeInvitations(w);
  const stood = !q.done;
  mate.gym = home === f.gym ? "" : home;
  closeInvitations(w);
  ok("the question about a gym mate lasts as long as they share the gym", stood && !!q.done && /don't share/.test(q.done), q.done);
});

part("The weights a show runs, and the records of the fighters in it", () => {
  // Wherever a fighter is from, and at any weight, a show of every stage has fights for them.
  const bad: string[] = [];
  for (const r of REGION_IDS) for (const d of DIVISION_IDS) for (const t of ["amateur", "local", "regional"] as const) {
    const p = promoWith(r, t, d);
    if (!p?.divisions.includes(d)) bad.push(`${r} ${t} ${d}`);
  }
  ok("every weight has a show to fight at, wherever a fighter is from", !bad.length, bad.slice(0, 6).join(", "));

  // An older save with a fighter signed where the weight isn't run: free to find a show that does.
  const base = make(41);
  const w = make(41, Object.values(base.fighters).find((x) => x.promo === "ufc" && x.real && x.div === "WBW" && !signedFight(base, x) && rankOf(base, x) === null)?.id);
  const f = mine(w);
  const wrong = (Object.values(PROMOTIONS).find((p) => p.tier === "regional" && !p.divisions.includes(f.div)) ?? PROMOTIONS.ufc).id;
  f.promo = wrong;
  f.contract = { ...f.contract!, promo: wrong };
  touchRoster(w, f);
  repair(w);
  ok("a fighter signed where the weight isn't run is let go when the save opens", f.div === "WBW" && wrong !== "ufc" && f.promo === null && f.contract === null && w.inbox.some((m) => m.subject === "Free agent" && m.fighter === f.id));

  // The made-up fighters' records: winners, as the real rosters are, and champions more than anyone.
  let losing = 0;
  let total = 0;
  const weak: string[] = [];
  for (const [id, ps] of Object.entries(w.promos) as [PromoId, (typeof w.promos)[PromoId]][]) {
    const p = PROMOTIONS[id];
    if (!["local", "regional", "league"].includes(p.tier)) continue;
    for (const x of Object.values(w.fighters)) {
      if (x.promo !== id || x.real || x.status !== "active") continue;
      const n = x.rec.w + x.rec.l;
      if (n < 4) continue;
      total++;
      if (x.rec.w < n * (p.tier === "local" ? 0.35 : 0.5)) losing++;
    }
    for (const c of Object.values(ps.champs)) {
      const x = c ? w.fighters[c] : null;
      if (x && !x.real && (x.rec.w < 6 || x.rec.l > Math.ceil(x.rec.w / 3))) weak.push(`${id} ${x.rec.w}-${x.rec.l}`);
    }
  }
  ok("a promotion signs fighters who win", total > 300 && losing === 0, `${losing} of ${total}`);
  ok("and its champions have won the most", !weak.length, weak.slice(0, 6).join(", "));
});

part("The bank", () => {
  const b = make(21, "ufc-paddy-pimblett");
  const f = mine(b);
  const c = b.career;
  c.money = 2000;
  ok("money in the account pays for itself", cantPay(b, 1500) === null);
  ok("the overdraft has a limit", overdraft(b) > 0 && overdraft(b) <= 250000 && cantPay(b, 2000 + overdraft(b) + 1) !== null, `${overdraft(b)}`);
  c.money = -overdraft(b) - 12000;
  const ask = notify(b, { kind: "life", fighter: f.id, from: "A friend", subject: "Help with the rent?", body: "", needs: true, actions: [{ id: "life:yes", label: "Send $3,000" }, { id: "life:no", label: "Not now" }] });
  const was = c.money;
  ok("a choice too dear is refused, with the reason", /\$3,000/.test(cantChoose(b, ask, ask.actions![0]) ?? "") && cantChoose(b, ask, ask.actions![1]) === null);
  answer(b, ask.id, "life:yes");
  ok("and the question stays open", !!ask.needs && !ask.done && c.money === was);
  bankMonthly(b);
  const letter = b.inbox.find((m) => m.ref === "bank" && m.needs && !m.done);
  ok("the bank writes, with ways out", !!letter && (letter.actions?.length ?? 0) >= 2 && letter.actions!.some((a) => a.id === "bank:later"));
  if (letter) answer(b, letter.id, "bank:later");
  ok("leaving it is an answer", !!letter && !!letter.done);
  bankMonthly(b);
  for (const m of b.inbox) if (m.ref === "bank" && m.needs && !m.done) answer(b, m.id, "bank:later");
  bankMonthly(b);
  ok("after three months the bank makes a plan", !!c.debt?.plan && c.money === 0 && overdraft(b) === 0, `${c.money}, ${JSON.stringify(c.debt)}`);
  c.money = -8000;
  for (let k = 0; k < 3; k++) bankMonthly(b);
  ok("a plan that fails ends in court", brokeUntil(b) !== null && c.money === 0 && !c.debt);
  ok("and nobody lends for a while", takeLoan(b, 5000).startsWith("Nobody lends") && !c.debt && advanceFor(b, f) === null);
  ok("an agency takes no advance on a client's purse", (() => { c.mode = "manager"; const a = advanceFor(b, f); c.mode = "fighter"; return a === null; })());
  // Agreed early, the plan costs less, and it can be paid off.
  const p = make(22, "ufc-paddy-pimblett");
  p.career.money = -overdraft(p) - 5000;
  const owed = -p.career.money;
  bankMonthly(p);
  const l = p.inbox.find((m) => m.ref === "bank" && m.needs && !m.done)!;
  answer(p, l.id, "bank:plan");
  ok("a plan agreed in time", !!p.career.debt?.plan && p.career.money === 0 && Math.abs(p.career.debt.left - Math.round(owed * (1 + PLAN_FEE))) <= 1, JSON.stringify(p.career.debt));
  const left = p.career.debt?.left ?? 0;
  p.career.money = 1e6;
  for (let k = 0; k < PLAN_MONTHS; k++) grindMonthly(p);
  ok("and it's paid off in two years", left > 0 && !p.career.debt && Math.round(1e6 - p.career.money) === left, `${left}, ${p.career.money}`);
});

interface PartResult { name: string; fails: string[]; lines: string[]; secs: number }

const mineToDo = threadPart<number>();
if (mineToDo !== null) {
  // One part, in a thread of its own: what it prints goes back with the result.
  const x = parts[mineToDo];
  const said: string[] = [];
  const log = console.log;
  console.log = (...a: unknown[]) => void said.push(a.join(" "));
  const t = Date.now();
  try {
    x.run();
  } catch (e) {
    fails.push(`${x.name}: it broke: ${(e as Error).stack?.split("\n").slice(0, 3).join(" ") ?? e}`);
  }
  console.log = log;
  reply<PartResult>({ name: x.name, fails, lines: said, secs: (Date.now() - t) / 1000 });
} else {
  const args = process.argv.slice(2);
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1].toLowerCase() : "";
  const todo = parts.map((x, i) => (x.name.toLowerCase().includes(only) ? i : -1)).filter((i) => i >= 0);
  // A world takes about 400 MB: as many at once as there's room for.
  const room = Math.max(1, Math.floor((freemem() / 2 ** 30 - 1) / 0.5));
  const jobs = args.some((a) => a.startsWith("--jobs=")) ? jobsFrom(args) : Math.min(5, room, jobsFrom(args));
  const results = await inThreads<number, PartResult>(todo, jobs);
  for (const r of results) for (const l of r.lines) console.log(l);
  fails = results.flatMap((r) => r.fails);
  const secs = Math.round((Date.now() - t0) / 1000);
  if (args.includes("--times")) for (const r of [...results].sort((a, b) => b.secs - a.secs)) console.log(`  ${r.secs.toFixed(1)} s  ${r.name}`);
  if (fails.length) {
    console.log(`\n${fails.length} failed:`);
    for (const x of fails) console.log(`  FAIL ${x}`);
    process.exit(1);
  }
  console.log(`\nA career's choices hold (${todo.length} parts, ${jobs} at a time, ${secs} s).`);
}
