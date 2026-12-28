// Render every page to HTML in Node, for a fighter career and a manager career,
// to catch crashes without a browser.
//   npm run check:ui
import { renderToString } from "react-dom/server";
import { readdirSync, readFileSync } from "node:fs";
import rosterJson from "../public/data/roster.json";
import { createWorld, starterClients, addControlled, type CreatedFighter } from "../src/world/create";
import { INNATE } from "../src/world/shape";
import { ATTRS as ALL_ATTRS, ovrOf as ovrAll } from "../src/model/attributes";
import { startDayOf, type RosterFile } from "../src/world/real";
import { setWorld } from "../src/state/store";
import { advance, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { answer, autoAnswer } from "../src/career/actions";
import { notify } from "../src/career/inbox";
import { comebackLegend } from "../src/career/twists";
import { lastBout } from "../src/world/core";
import type { World } from "../src/model/types";
import { Home } from "../src/ui/pages/Home";
import { Calendar } from "../src/ui/pages/Calendar";
import { Inbox } from "../src/ui/pages/Inbox";
import { FighterPage } from "../src/ui/pages/FighterPage";
import { fadeStart, growthMonths, yearlyDecline } from "../src/world/development";
import { CREATE_PARTS, CreateForm } from "../src/ui/start/create";
import { FACTS } from "../src/ui/start/dayone";
import { answerDoor, doorCard, doorMoves, openDoor, tellHome, tellName } from "../src/career/door";
import { finishCreated } from "../src/career/made";
import { COUNTRY_LIST } from "../src/data/countries";
import { ART_IDS } from "../src/data/styles";
import { Training } from "../src/ui/pages/Training";
import { NextFight } from "../src/ui/pages/NextFight";
import { Contracts } from "../src/ui/pages/Contracts";
import { Finances } from "../src/ui/pages/Finances";
import { Events } from "../src/ui/pages/Events";
import { EventPage } from "../src/ui/pages/Event";
import { Rankings } from "../src/ui/pages/Rankings";
import { News } from "../src/ui/pages/News";
import { Fighters } from "../src/ui/pages/Fighters";
import { Promotions, PromotionPage } from "../src/ui/pages/Promotions";
import { Settings } from "../src/ui/pages/Settings";
import { Agency } from "../src/ui/pages/Agency";
import { Scouting } from "../src/ui/pages/Scouting";
import { FightNight } from "../src/ui/pages/FightNight";
import { Legacy } from "../src/ui/pages/Legacy";
import { Help } from "../src/ui/pages/Help";
import { ESSENTIALS, HELP, helpLine, searchHelp } from "../src/ui/help/book";
import { helpNow } from "../src/ui/help/now";
import { Compare } from "../src/ui/pages/Compare";
import { Editor } from "../src/ui/pages/Editor";
import { applyEdit, editOf, loadPack, packOf, undoEdit } from "../src/world/editor";
import { AWARD_NAME, yearEndAwards } from "../src/world/awards";
import { records } from "../src/world/legacy";
import { LEADER_MIN, statLeaders } from "../src/world/statleaders";
import { fightersCsv, rankingsCsv, resultsCsv, statsCsv } from "../src/world/export";
import { scoutReport } from "../src/world/scouting";
import { booksYear } from "../src/world/odds";
import { arcOf, movers, rankArc, staysOf } from "../src/world/arc";
import { placeNames } from "../src/ui/rankchart";
import REAL_STANCES from "../src/data/stances.json";
import { dayOf, fmtDate, yearOf, ymd } from "../src/core/time";
import REAL_CARDS from "../src/data/real-cards.json";
import { Titles } from "../src/ui/pages/Titles";
import lineageJson from "../public/data/lineage.json";
import { primeLineage, type Lineage } from "../src/state/lineage";
import historyJson from "../public/data/history.json";
import { farewellPast, rowsOf, type RawHistory } from "../src/state/history";
import { askFarewell, callOffFarewell, farewellBout, farewellCase, farewellOf } from "../src/career/farewell";
import { farewellPay } from "../src/career/money";
import { acceptFight } from "../src/career/offers";
import { readyFor } from "../src/world/matchmaking";
import { markDone } from "../src/world/calendar";
import { BoutPreview } from "../src/ui/world/bouts";
import { FightReport, reportOf } from "../src/ui/report";
import { FightSim, methodPhrase, methodText, simulate } from "../src/engine/sim";
import { dropLive, forgetLiveFights, keepLive, liveFight, tidyLive } from "../src/state/live";
import { retirePlayer } from "../src/career/retire";
import { becomeManager } from "../src/career/retire";
import { careerInterest, declineFight, expireOffers, hireManager, makeContractOffer, rejectContract, signContract, startSignedDeals, trialDeals } from "../src/career/offers";
import { perFight, waitingForTitle } from "../src/career/standing";
import { release } from "../src/world/market";
import { tryoutInvites } from "../src/career/tryout";
import { moveDivision, trainingPartners } from "../src/career/moves";
import { gymMembers, touch, touchRoster } from "../src/world/core";
import { rankIn } from "../src/world/core";
import { buildCard } from "../src/world/matchmaking";
import type { ContractOffer, MMAEvent } from "../src/model/types";
import { cancelBout, offerFight, withdraw } from "../src/world/matchmaking";
import { recordText, withRng } from "../src/world/core";
import { neighbourDivisions } from "../src/data/divisions";
import { adviseFight, ask, QUESTIONS } from "../src/career/advisor";
import { playerInjured } from "../src/career/injury";
import { INJURY, makeInjury } from "../src/data/injuries";
import { Media } from "../src/ui/pages/Media";
import { PressRoom } from "../src/ui/pages/Press";
import { Team } from "../src/ui/pages/Team";
import { tapesOf, watchReel, watchTape } from "../src/career/intel";
import { callOut, calloutChoices, talkableFights, talkFight } from "../src/career/social";
import { heatOf } from "../src/career/rivals";
import { answerQuestion, finishSession, preQuestions, sessionComplete, startSession } from "../src/career/media";
import { rankThen } from "../src/ui/world/bouts";
import { PROMOTIONS, PROMO_IDS, rankSizeOf, type PromoId } from "../src/data/promotions";
import type { DivisionId } from "../src/data/divisions";
import { Amateur } from "../src/ui/pages/Amateur";
import { asksFor, pitchesOf, pitchTargets, readPitch, sendAuction, sendPitch } from "../src/career/pitching";
import { makePromise, monthlyPromises } from "../src/career/promises";
import { hireRole, rolesCost } from "../src/career/agency";
import { ties } from "../src/career/promoter";
import { visibleNeeds } from "../src/world/needs";
import { answerChamp, champsDaily, medalTable } from "../src/world/championships";
import { champPlans, FIELD_LEAD } from "../src/world/champdates";
import { ensureSchedule } from "../src/world/calendar";
import { migrate, SAVE_VERSION } from "../src/world/create";
import { fightsInPromo, rosterOf } from "../src/world/core";
import type { Bout } from "../src/model/types";
import { scaleDay } from "../src/career/weighin";
import { forceLife, LIFE_IDS } from "../src/career/life";
import { followWeekly } from "../src/career/eventstory";
import { forceTwist, TWIST_IDS } from "../src/career/twists";
import { boutLimit } from "../src/career/shortnotice";
import { makeBout } from "../src/world/matchmaking";
import { askChoices, canAsk } from "../src/career/snasks";
import { bmfPairing } from "../src/world/belts";
import { Rng } from "../src/core/rng";
import { aiScale, applyResult, fightInputFor, signTo } from "../src/world/results";
import { weighInPlayer } from "../src/career/camp";
import { neckWork, templatePlan, trainingWeek } from "../src/career/training";
import { eliminatorWon, eloUpdate, justDethroned, nameContenders, updateRankings } from "../src/world/rankings";
import { rankOf } from "../src/world/core";
import { repair } from "../src/world/create";
import { declineChoices, rapport, rapportLabel } from "../src/career/promoter";
import { DeclinePicker } from "../src/ui/decline";
import { FIGHT_STYLES, KIND_GROUPS, STYLE_KINDS } from "../src/data/fightstyles";
import { fightStyle } from "../src/world/fightstyle";
import { SCENARIOS } from "../src/world/scenarios";
import { callSuperfight, canCallSuperfight, superfightOpp, superfightTarget } from "../src/career/superfight";
import { addNews, fullName } from "../src/world/core";
import { stakeLabel } from "../src/world/belts";
import { amMeetings, amRankPlan, updateAmRanks } from "../src/world/amateur";
import { amRecordText } from "../src/world/core";
import type { Fighter } from "../src/model/types";

const g = globalThis as unknown as Record<string, unknown>;
g.window = { location: { hash: "" }, history: { state: null, pushState() {}, replaceState() {} }, addEventListener() {}, removeEventListener() {} };
g.localStorage = { getItem: () => null, setItem() {} };
// React's own word on layout effects drawn without a browser: hundreds of them, and none says anything about a page.
const complain = console.error;
console.error = (...a: unknown[]) => { if (!String(a[0]).includes("useLayoutEffect does nothing on the server")) complain(...a); };
g.document = { documentElement: { dataset: {} }, querySelector: () => null, querySelectorAll: () => [], title: "" };

const roster = rosterJson as unknown as RosterFile;
let failures = 0;

function play(w: World, days: number) {
  let guard = 0;
  const end = w.day + days;
  while (w.day < end && guard++ < 1000) {
    const r = advance(w, 7);
    if (r.stop?.kind === "decision") autoAnswer(w);
    const ev = fightNight(w);
    if (ev) for (const b of openFightNight(w, ev)) resolvePlayerBout(w, b, quickSim(w, b));
  }
}

function check(name: string, el: JSX.Element) {
  try {
    const html = renderToString(el);
    if (html.length < 50) throw new Error("rendered almost nothing");
  } catch (e) {
    failures++;
    console.log(`  FAIL ${name}: ${(e as Error).message}`);
  }
}

/**
 * A world moved on by hand: the cards in the days skipped never happen, so their fights are
 * called off and their fighters are free (a new world's first cards are booked from the
 * real calendar).
 */
function skipDays(w: World, days: number): void {
  w.day += days;
  for (const id of [...w.upcoming]) {
    const ev = w.events[id];
    if (ev.day >= w.day) continue;
    for (const bid of ev.bouts) {
      const b = w.bouts[bid];
      if (b.status === "booked") cancelBout(w, b, "skipped in the check");
    }
    markDone(w, ev);
  }
}

/** A page as it stands at its own address (its tabs live there), without React's marks. */
const pageAt = (hash: string, el: JSX.Element): string => {
  const loc = (g.window as { location: { hash: string } }).location;
  loc.hash = `#${hash}`;
  const html = renderToString(el).replace(/<!-- -->/g, "").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
  loc.hash = "";
  return html;
};

function pages(w: World, label: string) {
  setWorld(w);
  const me = w.career.fighters[0];
  const ev = Object.values(w.events).find((e) => e.status === "done" && e.promo === "ufc") ?? Object.values(w.events)[0];
  const next = w.upcoming.map((id) => w.events[id]).find((e) => e.status === "booked") ?? w.events[w.upcoming[0]];
  console.log(`${label}: day ${w.day}, ${w.career.fighters.length} controlled`);
  check("Home", <Home />);
  check("Inbox", <Inbox />);
  check("Calendar", <Calendar />);
  check("Fighter", <FighterPage id={me} />);
  for (const t of ["fights", "stats", "techniques"]) check(`Fighter ${t}`, <FighterPage id={me} tab={t} />);
  check("Fighter (real)", <FighterPage id="ufc-ilia-topuria" />);
  check("Training", <Training />);
  check("Next fight", <NextFight />);
  check("Contracts", <Contracts />);
  check("Finances", <Finances />);
  check("Events", <Events />);
  check("Event done", <EventPage id={ev.id} />);
  check("Event next", <EventPage id={next.id} />);
  check("Rankings", <Rankings promo="ufc" div="LW" />);
  check("Rankings P4P", <Rankings promo="ufc" div="p4p" />);
  check("Rankings LFA", <Rankings promo="lfa" />);
  check("News", <News />);
  check("Fighters", <Fighters />);
  check("Promotions", <Promotions />);
  check("Promotion", <PromotionPage id="ufc" />);
  check("Settings", <Settings />);
  check("Fight night", <FightNight />);
  check("Legacy", <Legacy />);
  check("Legacy awards", <Legacy tab="awards" />);
  check("Legacy amateur honours", <Legacy tab="amateur" />);
  check("Legacy stats leaders", <Legacy tab="stats" promo="ufc" />);
  check("Legacy stats leaders, everyone", <Legacy tab="stats" promo="all" />);
  check("Amateur rankings", <Amateur tab="rankings" />);
  check("Amateur championships", <Amateur tab="championships" />);
  check("Amateur medals", <Amateur tab="medals" />);
  check("Guide", <Help />);
  if (!helpNow(w).length) { failures++; console.log("  FAIL the guide has nothing for where the career is"); }
  check("Compare", <Compare a={me} b="ufc-ilia-topuria" />);
  check("Compare, one picked", <Compare a={me} />);
  check("Title history", <Titles promo="ufc" div="LW" />);
  check("Title history BMF", <Titles promo="ufc" div="bmf" />);
  check("Title history PFL", <Titles promo="pfl" />);
  check("Media", <Media />);
  // Fight reports: a finished bout's round by round (packed numbers), and a full report with the log.
  const doneBout = Object.values(w.bouts).find((b) => b.status === "done" && b.res?.rx && w.fighters[b.a] && w.fighters[b.b]);
  if (doneBout) {
    check("Bout report (packed rounds)", <BoutPreview w={w} b={doneBout} />);
    const data = reportOf(w, doneBout);
    if (!data || data.rounds.length !== (doneBout.res?.rx?.length ?? 0)) {
      failures++;
      console.log("  FAIL bout report: the packed rounds did not unpack");
    }
  }
  const [x, y] = Object.values(w.fighters).filter((f) => f.status === "active" && f.promo === "ufc").slice(0, 2);
  if (x && y) {
    const out = simulate({ a: x, b: y, rounds: 3, roundSec: 300, div: x.div, seed: 99, log: true });
    const rounds = out.rounds ?? [];
    check("Fight report with key moments", <FightReport data={{ a: x, b: y, rounds, rcards: out.rcards, log: out.log, winner: out.winner, method: out.method, detail: out.detail, endRound: out.round, endTime: out.time }} />);
    if (!rounds.length || rounds[0][0].hd === undefined) {
      failures++;
      console.log("  FAIL fight report: no end-of-round condition recorded");
    }
    // About five lines a minute of fighting (an early finish has fewer to say).
    const mins = ((out.round - 1) * 300 + out.time) / 60;
    if ((out.log?.length ?? 0) < 5 * mins) {
      failures++;
      console.log(`  FAIL play by play: only ${out.log?.length} lines in ${mins.toFixed(1)} minutes`);
    }
    // Live corner calls: the corner calls during the rounds, your answers are logged and reported.
    const live = new FightSim({ a: x, b: y, rounds: 3, roundSec: 300, div: x.div, seed: 7, log: true, aiCorner: [false, true] });
    let calls = 0;
    let follow = 0;
    let g = 0;
    while (!live.over && g++ < 20000) {
      if (live.between) {
        live.nextRound();
        continue;
      }
      live.step();
      const adv = live.liveAdvice(0, 0.7);
      if (adv) {
        calls++;
        live.act(0, adv.options[0].shout, { key: adv.key, text: adv.text, label: adv.options[0].label, by: "you" });
      }
      if (live.cornerFeedback(0)) follow++;
    }
    const lo = live.outcome();
    const mine = lo.log?.filter((l) => l.kind === "call").length ?? 0;
    // A fight stopped early has time for fewer calls: about one every three minutes fought.
    const secs = (lo.round - 1) * 300 + lo.time;
    const want = secs >= 540 ? 3 : secs >= 240 ? 2 : 1;
    if (calls < want || !mine || live.calls.filter((c) => c.i === 0).length !== calls || !live.calls.some((c) => c.i === 1)) {
      failures++;
      console.log(`  FAIL live calls: ${calls} calls, ${mine} logged, ${live.calls.length} recorded, ${follow} follow-ups (${x.surname} ${x.div} vs ${y.surname} ${y.div}: ${lo.method} R${lo.round} ${lo.time}s)`);
    }
    check("Fight report with your calls", <FightReport data={{ a: x, b: y, rounds: lo.rounds ?? [], rcards: lo.rcards, log: lo.log, winner: lo.winner, method: lo.method, detail: lo.detail, endRound: lo.round, endTime: lo.time }} />);
  }
  if (w.career.mode === "manager") {
    check("Agency", <Agency />);
    check("Scouting", <Scouting />);
  }
}

// An old save: inborn attributes as low as the skills (a chin near 5). Loading lifts them, the overall kept.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const ow = createWorld(roster, { name: "UI", seed: 79, mode: "fighter", difficulty: "normal", created: { first: "Old", surname: "Save", sex: "M", country: "US", div: "LW", age: 20, height: 70, reach: 72, stance: "orthodox", art: "boxing", talent: "prospect", start: "amateur" } });
  const om = Object.values(ow.fighters).find((x) => x.ctrl)!;
  const sk = ALL_ATTRS.filter((k) => !INNATE.includes(k));
  const mean = sk.reduce((t, k) => t + om.attrs[k], 0) / sk.length;
  for (const k of INNATE) om.attrs[k] = Math.round(mean * 10) / 10;
  const chin0 = om.attrs.chin, ovr0 = ovrAll(om.attrs);
  ow.v = 10;
  migrate(ow, null);
  if (om.attrs.chin < chin0 + 2) fail(`an old save's low chin was not lifted (${chin0} to ${om.attrs.chin})`);
  if (Math.abs(ovrAll(om.attrs) - ovr0) > 0.5) fail("lifting an old save's inborn attributes moved the overall");
  if (!ow.inbox.some((m) => m.subject.startsWith("What you were born with"))) fail("no message about the lifted inborn attributes");
  console.log(`Old save: chin ${chin0} to ${om.attrs.chin}, overall ${ovr0.toFixed(1)} to ${ovrAll(om.attrs).toFixed(1)}`);
}
const fw = createWorld(roster, { name: "UI", seed: 77, mode: "fighter", difficulty: "normal", created: { first: "Ui", surname: "Check", sex: "F", country: "BR", div: "WFLY", age: 22, height: 66, reach: 67, stance: "southpaw", art: "bjj", talent: "prospect", start: "amateur" } });
pages(fw, "Fighter career, day 0");
play(fw, 240);
pages(fw, "Fighter career, after 240 days");

const tw = createWorld(roster, { name: "UI", seed: 78, mode: "fighter", difficulty: "normal", takeover: "ufc-ilia-topuria" });
play(tw, 200);
pages(tw, "Real fighter career");

// Retire the real fighter, look at the after-career screen, then open an agency.
const top = tw.fighters[tw.career.fighters[0]];
if (top.booked) top.booked = null;
retirePlayer(tw, top);
pages(tw, "Retired fighter");
becomeManager(tw, "Topuria Management");
pages(tw, "Retired fighter turned manager");

// A short-notice call and a contract offer, with a manager to advise.
{
  const sw = createWorld(roster, { name: "UI", seed: 80, mode: "fighter", difficulty: "normal", takeover: "ufc-bilal-hasan" });
  const me = sw.fighters[sw.career.fighters[0]];
  hireManager(sw, me, 80);
  const divs = [me.div, neighbourDivisions(me.div).up].filter(Boolean);
  const open = () => sw.career.fightOffers.find((o) => o.status === "open" && o.shortNotice);
  // Let the cards fill up (turning down the regular offers so the phone can ring), then pull someone out.
  for (let week = 0; week < 20 && !open(); week++) {
    for (const m of sw.inbox) if (m.needs && !m.done) answer(sw, m.id, m.kind === "offer" ? "decline" : m.actions?.[0]?.id ?? "ok");
    advance(sw, 7);
    if (me.booked) continue;
    for (const id of sw.upcoming) {
      if (open()) break;
      const ev = sw.events[id];
      const days = ev.day - sw.day;
      if (ev.promo !== "ufc" || days < 2 || days > 21) continue;
      for (const bid of [...ev.bouts]) {
        const b = sw.bouts[bid];
        if (b.status !== "booked" || b.pending || !divs.includes(b.div) || b.a === me.id || b.b === me.id) continue;
        withRng(sw, (rng) => withdraw(sw, rng, b, b.a, "illness"));
        if (open()) break;
      }
    }
  }
  const offer = open();
  if (!offer) {
    failures++;
    console.log("  FAIL no short-notice call came in the check world");
  } else {
    const a = adviseFight(sw, me, offer);
    console.log(`Short-notice call: ${offer.notice} days, ${offer.limit ? `${offer.limit} lb catchweight` : offer.div}, advice "${a.label}": ${a.headline}`);
  }
  withRng(sw, (rng) => makeContractOffer(sw, rng, me, "ufc", { renewal: true }));
  setWorld(sw);
  const msg = sw.inbox.find((m) => m.kind === "offer" && m.needs);
  const cmsg = sw.inbox.find((m) => m.kind === "contract" && m.needs);
  console.log("Short notice and a contract offer, with a manager");
  check("Home (offer)", <Home />);
  if (msg) check("Inbox (short-notice call)", <Inbox id={msg.id} />);
  if (cmsg) check("Inbox (contract)", <Inbox id={cmsg.id} />);
  check("Contracts (offer, manager)", <Contracts />);
  for (const q of QUESTIONS) if (!ask(sw, me, q.id).a) { failures++; console.log(`  FAIL no answer to "${q.q}"`); }
}

// Injuries: a champion's torn ACL (keep the belt, an interim title is made), and a camp injury (postpone).
{
  const cw = createWorld(roster, { name: "UI", seed: 81, mode: "fighter", difficulty: "normal", takeover: "ufc-joshua-van" });
  const champ = cw.fighters[cw.career.fighters[0]];
  const div = champ.div;
  withRng(cw, (rng) => playerInjured(cw, rng, champ, INJURY.acl, "training"));
  const belt = cw.inbox.find((m) => m.kind === "injury" && m.needs && m.actions?.some((a) => a.id === "hold"));
  if (!belt) {
    failures++;
    console.log("  FAIL no keep-or-vacate decision for an injured champion");
  }
  setWorld(cw);
  console.log(`Injured champion: ${champ.injury?.name}, fight-ready in ${Math.round(((champ.injury?.until ?? 0) - cw.day) / 30.4)} months`);
  check("Home (injured champion)", <Home />);
  check("Training (injured)", <Training />);
  if (belt) {
    check("Inbox (belt decision)", <Inbox id={belt.id} />);
    answer(cw, belt.id, "hold");
    if (!cw.career.fc[champ.id].hold) { failures++; console.log("  FAIL keeping the belt did not register"); }
  }
  play(cw, 200);
  const interim = Object.values(cw.bouts).some((b) => b.promo === "ufc" && b.div === div && b.kind === "interim");
  console.log(`  interim ${div} title booked while the champion is out: ${interim ? "yes" : "no"}`);
  if (!interim) { failures++; console.log("  FAIL no interim title while the champion holds the belt injured"); }
  if (cw.promos.ufc.champs[div] !== champ.id && cw.promos.ufc.champs[div] !== null && !cw.promos.ufc.interim[div]) console.log("  (the belt changed hands)");
}
{
  const iw = createWorld(roster, { name: "UI", seed: 82, mode: "fighter", difficulty: "normal", takeover: "ufc-bilal-hasan" });
  const me = iw.fighters[iw.career.fighters[0]];
  for (let k = 0; k < 30 && !(me.booked && !iw.bouts[me.booked].pending); k++) {
    advance(iw, 7);
    for (const m of iw.inbox) if (m.needs && !m.done) answer(iw, m.id, m.kind === "offer" ? "accept" : m.actions?.[0]?.id ?? "ok");
  }
  const b = me.booked ? iw.bouts[me.booked] : undefined;
  if (!b) {
    failures++;
    console.log("  FAIL the camp-injury fighter never got booked");
  } else {
    // Close to fight night, so it can't heal in time.
    for (let k = 0; k < 80 && b.day - iw.day > 24 && b.status === "booked"; k++) {
      advance(iw, 1);
      for (const m of iw.inbox) if (m.needs && !m.done) answer(iw, m.id, m.actions?.[0]?.id ?? "ok");
    }
    const before = b.ev;
    withRng(iw, (rng) => playerInjured(iw, rng, me, INJURY.hand, "training"));
    const msg = iw.inbox.find((m) => m.kind === "injury" && m.needs && m.ref === b.id);
    setWorld(iw);
    if (msg) {
      check("Inbox (hurt in camp)", <Inbox id={msg.id} />);
      const acts = msg.actions?.map((a) => a.id).join("/");
      // Out past the fight: postpone or pull out. Healed in time after weeks lost: carry on, or ask for a later card.
      const has = (id: string) => !!msg.actions?.some((a) => a.id === id);
      const t = answer(iw, msg.id, has("postpone") ? "postpone" : has("camp-later") ? "camp-later" : "pull-out");
      console.log(`Hurt in camp (${me.injury?.name}, ${Math.round((me.injury!.until - b.day) / 7)} weeks past fight night, options ${acts}): ${t}${b.ev !== before ? " (moved)" : ""}`);
    } else console.log(`Hurt in camp: ${me.injury?.name}, no choice needed (${me.booked === b.id ? "heals in time" : "out of the fight"})`);
    check("Home (hurt in camp)", <Home />);
    check("Next fight (after the injury)", <NextFight />);
  }
}

// The real lineages before the world (public/data/lineage.json, scripts/build-lineage.mjs):
// the title history lists them under this world's reigns and names who each champion beat;
// a real former champion's page has their belts; the reigns the world begins with start
// where the champions lists say (Gaethje beating Topuria, Gane's promotion). And the gyms
// (src/data/teams.json): no real fighter at a real gym no source puts them in, Nemkov at
// FedorTeam, and no head coach named who isn't on record.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  primeLineage(lineageJson as unknown as Lineage);
  const lw = createWorld(roster, { name: "UI", seed: 91, mode: "fighter", difficulty: "normal", takeover: "ufc-alex-pereira" });
  setWorld(lw);
  const clean = (el: JSX.Element) => renderToString(el).replace(/<!-- -->/g, "").replace(/&#x27;/g, "'");
  const mw = clean(<Titles promo="ufc" div="MW" />);
  const light = clean(<Titles promo="ufc" div="LW" />);
  const pflHw = clean(<Titles promo="pfl" div="HW" />);
  const pereira = clean(<FighterPage id="ufc-alex-pereira" tab="legacy" />);
  const gane = lw.promos.ufc.reigns.find((r) => r.fighter === "ufc-ciryl-gane");
  const eblen = lw.promos.pfl.reigns.find((r) => r.fighter === "pfl-johnny-eblen");
  const home = new Map(roster.fighters.map((f) => [f.id, f.g]));
  const misplaced = Object.values(lw.fighters).filter((f) => f.real && lw.gyms[f.gym]?.real && home.get(f.id) !== f.gym).length;
  const sourceCoach = Object.values(lw.gyms).filter((g) => g.real && g.headCoach && !roster.gyms.some((x) => x.id === g.id && x.hc === g.headCoach)).length;
  const nemkov = lw.gyms[lw.fighters["pfl-vadim-nemkov"]?.gym ?? ""]?.name;
  if (!mw.includes("Before this world") || !mw.includes("Georges St-Pierre") || !mw.includes("Show all, back to 2001")) fail("the middleweight history doesn't show the real lineage back to 2001");
  else if (!light.includes("Beat Ilia Topuria") || !light.includes("Won the vacant title vs Charles Oliveira")) fail("the lightweight history doesn't name who Gaethje and Topuria beat");
  else if (!pflHw.includes("Season champions")) fail("the PFL heavyweight history has no season champions");
  else if ((pereira.match(/before this world/g) ?? []).length !== 3) fail("Alex Pereira's page doesn't list his three real reigns");
  else if (gane?.how !== "promoted" || !eblen?.interim) fail("Gane's reign doesn't begin with his promotion, or Eblen's interim reign is missing");
  else if (misplaced) fail(`${misplaced} real fighters are at real gyms no source puts them in`);
  else if (sourceCoach) fail(`${sourceCoach} real gyms name a head coach who isn't on record`);
  else if (nemkov !== "FedorTeam") fail(`Vadim Nemkov trains at ${nemkov}, not FedorTeam`);
  else console.log(`Lineage: the real reigns under this world's (middleweight back to 2001), Gaethje "Beat Ilia Topuria", PFL season champions, Pereira's three real belts; Gane promoted, Eblen interim. Gyms: no real fighter at a real gym no source names, Nemkov at ${nemkov}, ${Object.values(lw.gyms).filter((g) => g.real && g.headCoach).length} head coaches named`);
}

// Farewell fights (career/farewell.ts). A legend asks and the promotion says yes; a long
// career short of every bar hears no and waits six months. The farewell goes high on a big
// card at half as much again against an opponent picked from the choices, and the fighter
// retires after it. A champion's farewell is a title defence on a numbered card; a fight
// already signed can be made the farewell; called off, the usual purse comes back.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const lin = lineageJson as unknown as Lineage;
  const hist = (historyJson as unknown as { f: Record<string, RawHistory> }).f;
  const career = (id: string, seed: number) => {
    const fw = createWorld(roster, { name: "UI", seed, mode: "fighter", difficulty: "normal", takeover: id });
    // The real-card fight offered at the start is turned down: these cases begin unbooked.
    for (const o of fw.career.fightOffers.filter((x) => x.status === "open")) declineFight(fw, o.id, true);
    const me = fw.fighters[fw.career.fighters[0]];
    return { fw, me, past: farewellPast(hist[id] ? rowsOf(hist[id]) : null, lin, id, me.promo!) };
  };
  const picks = (fw: World, msg?: string) => fw.inbox.find((x) => x.id === msg)?.actions?.filter((a) => a.id.startsWith("farewell:") && a.id !== "farewell:later" && a.id !== "farewell:this") ?? [];
  const notes: string[] = [];
  // Robert Whittaker, a former champion: the yes, a pick, the fight, the end.
  {
    const { fw, me, past } = career("ufc-robert-whittaker", 97);
    const c = farewellCase(fw, me, past);
    const r = askFarewell(fw, me, past);
    const opts = picks(fw, r.msg);
    if (!c?.ok || !c.bars[0].met) fail(`Robert Whittaker, a former champion, was refused a farewell (${c?.why})`);
    else if (opts.length < 2) fail(`Whittaker's yes offered ${opts.length} opponents`);
    else {
      setWorld(fw);
      check("Inbox (farewell choice)", <Inbox id={r.msg} />);
      answer(fw, r.msg!, opts[0].id);
      const b = farewellBout(fw, me);
      const ev = b ? fw.events[b.ev] : undefined;
      const o = fw.career.fightOffers.find((x) => x.fighter === me.id && x.status === "accepted" && x.ev === b?.ev);
      if (!b || !ev || !o) fail("picking an opponent booked no farewell fight");
      else {
        const side = b.a === me.id ? "a" : "b";
        const opp = fw.fighters[side === "a" ? b.b : b.a];
        const card = renderToString(<EventPage id={ev.id} />);
        if (b.order > 1) fail(`the farewell is fight ${b.order + 1} on ${ev.name}, not a main or co-main event`);
        else if (b.purses?.[side]?.show !== farewellPay(o.show)) fail(`the farewell pays ${b.purses?.[side]?.show}, not half as much again as ${o.show}`);
        else if (!card.includes("Farewell")) fail("the event page doesn't bill the farewell");
        check("Fighter (farewell booked)", <FighterPage id={me.id} />);
        check("Home (farewell booked)", <Home />);
        check("Next fight (farewell)", <NextFight />);
        let guard = 0;
        let books = "";
        while (me.status === "active" && guard++ < 60) {
          const res = advance(fw, 7);
          if (res.stop?.kind === "decision") autoAnswer(fw);
          const night = fightNight(fw);
          if (night) {
            for (const x of openFightNight(fw, night)) resolvePlayerBout(fw, x, quickSim(fw, x));
            books = renderToString(<FightNight />);
          }
        }
        // The fight he retired after: his last.
        const last = fw.bouts[me.bouts[me.bouts.length - 1]];
        if (me.status !== "retired" || fw.career.retiredFighter !== me.id) fail("Whittaker didn't retire after the farewell");
        else if (!last?.farewell || last.status !== "done") fail("the fight Whittaker retired after isn't the farewell");
        else if (!fw.news.some((n) => n.text.includes("leaves the gloves in the cage"))) fail("no news of the farewell");
        else if (!/The last fight: .*leaves the gloves in the middle of the cage/.test(books)) fail("fight night's results don't show the farewell");
        else notes.push(`Whittaker yes (${c.bars.filter((x) => x.met).map((x) => x.k.toLowerCase()).join(", ")}), ${opts.length} choices (${opts.map((a) => a.label.replace("Fight ", "")).join(", ")}), ${ev.name} ${b.order === 0 ? "main event" : "co-main"} vs ${opp.surname}, retired ${recordText(me)}`);
        check("Home (after the farewell)", <Home />);
      }
    }
  }
  // Cory Sandhagen, twice a title challenger: the yes; the farewell called off.
  {
    const { fw, me, past } = career("ufc-cory-sandhagen", 97);
    const c = farewellCase(fw, me, past);
    const r = askFarewell(fw, me, past);
    const opts = picks(fw, r.msg);
    if (!c?.ok || !c.bars[1].met) fail(`Cory Sandhagen, twice a title challenger, was refused (${c?.why})`);
    else if (!opts.length) fail("Sandhagen's yes offered no opponent");
    else {
      answer(fw, r.msg!, opts[0].id);
      const b = farewellBout(fw, me);
      const side = b?.a === me.id ? "a" : "b";
      const st = farewellOf(fw, me);
      const usual = st?.was?.show;
      callOffFarewell(fw, me);
      const again = askFarewell(fw, me, past);
      if (!b) fail("Sandhagen's pick booked no farewell");
      else if (b.farewell || b.status !== "booked") fail("calling the farewell off didn't leave a normal fight");
      else if (b.purses?.[side]?.show !== usual) fail("calling the farewell off kept the farewell purse");
      else if (!farewellOf(fw, me)?.called || again.msg) fail("after calling it off, the promotion billed another farewell at once");
      else notes.push(`Sandhagen yes (title challenger), booked and called off (the usual ${usual} back, no new farewell for six months)`);
    }
  }
  // Jim Miller, 40 fights on UFC cards: a fight signed first, made the farewell.
  {
    const { fw, me, past } = career("ufc-jim-miller", 98);
    const ev = fw.upcoming.map((id) => fw.events[id]).find((e) => e.promo === "ufc" && e.day - fw.day > 50 && readyFor(fw, me, e));
    const o = ev ? withRng(fw, (rng) => offerFight(fw, rng, ev, me)) : null;
    if (o) acceptFight(fw, o.id);
    const b = me.booked ? fw.bouts[me.booked] : undefined;
    const side = b?.a === me.id ? "a" : "b";
    const before = b?.purses?.[side]?.show ?? 0;
    const r = askFarewell(fw, me, past);
    const m = fw.inbox.find((x) => x.id === r.msg);
    const make = !!m?.actions?.some((a) => a.id === "farewell:this");
    if (m && make) answer(fw, m.id, "farewell:this");
    if (!b || !o) fail("no fight could be signed for Jim Miller");
    else if (!farewellCase(fw, me, past)?.bars[2].met) fail("Jim Miller isn't a fan favourite with 40 fights on UFC cards");
    else if (!make) fail("a legend already booked wasn't offered to make that fight the farewell");
    else if (b.farewell !== me.id || b.purses?.[side]?.show !== farewellPay(before)) fail("the signed fight wasn't billed as the farewell at half as much again");
    else notes.push(`Jim Miller yes (fan favourite), the signed fight with ${fw.fighters[side === "a" ? b.b : b.a].surname} made the farewell (${before} to ${b.purses?.[side]?.show})`);
  }
  // Justin Gaethje, the champion: a last title defence, on a numbered card.
  {
    const { fw, me, past } = career("ufc-justin-gaethje", 99);
    const r = askFarewell(fw, me, past);
    const opts = picks(fw, r.msg);
    if (opts.length) answer(fw, r.msg!, opts[0].id);
    const b = farewellBout(fw, me);
    const ev = b ? fw.events[b.ev] : undefined;
    if (!b || b.kind !== "title" || ev?.kind !== "numbered") fail(`the champion's farewell isn't a title defence on a numbered card (${b?.kind ?? "no fight"}, ${ev?.name ?? "no card"})`);
    else notes.push(`Gaethje (champion) a last defence against ${fw.fighters[b.a === me.id ? b.b : b.a].surname} at ${ev.name}`);
  }
  // Neil Magny, a long career short of every bar: no, and no again for six months.
  {
    const { fw, me, past } = career("ufc-neil-magny", 100);
    const c = farewellCase(fw, me, past);
    const n0 = fw.inbox.length;
    askFarewell(fw, me, past);
    const again = askFarewell(fw, me, past);
    const st = farewellOf(fw, me);
    setWorld(fw);
    check("Fighter (farewell refused)", <FighterPage id={me.id} />);
    if (!c || c.ok) fail(`Neil Magny (${c?.bars.map((x) => x.v).join("; ")}) was given a farewell`);
    else if (!st || st.ok || st.until !== fw.day + 180) fail("the no wasn't kept for six months");
    else if (fw.inbox.length !== n0 + 1 || again.msg) fail("asking again within the six months got another answer");
    else notes.push(`Neil Magny no (${c.bars[2].v})`);
  }
  console.log(`Farewell fights: ${notes.join("; ")}`);
}

// Real stances (scripts/build-stance.mjs): a new world gives every real fighter with a known
// stance that stance, and loading an older career puts it right.
{
  const sw = createWorld(roster, { name: "UI", seed: 61, mode: "fighter", difficulty: "normal", takeover: "ufc-joshua-van" });
  const known = Object.entries(REAL_STANCES as Record<string, string>).filter(([id]) => sw.fighters[id]);
  const word = (s: string) => (s === "s" ? "southpaw" : s === "w" ? "switch" : "orthodox");
  const wrong = known.filter(([id, s]) => sw.fighters[id].stance !== word(s));
  // An older career: the stances drawn at random, then a load.
  for (const [id] of known) sw.fighters[id].stance = "orthodox";
  repair(sw);
  const after = known.filter(([id, s]) => sw.fighters[id].stance !== word(s));
  const lefties = known.filter(([, s]) => s === "s").length;
  if (wrong.length || after.length || known.length < 150) { failures++; console.log(`  FAIL stances: ${wrong.length} wrong in a new world, ${after.length} after a load, ${known.length} known`); }
  else console.log(`Stances: ${known.length} real stances (${lefties} southpaws) in a new world and put right on load; Makhachev ${sw.fighters["ufc-islam-makhachev"]?.stance}`);
}

// A world that has played a whole year (2027), for the year-end awards below.
let yearDone: World | null = null;

// A champion out too long: an interim belt, then stripped, the interim champion promoted.
{
  const xw = createWorld(roster, { name: "UI", seed: 83, mode: "fighter", difficulty: "normal", takeover: "ufc-joshua-van" });
  for (const o of xw.career.fightOffers.filter((x) => x.status === "open")) declineFight(xw, o.id, true);
  const champ = xw.fighters[xw.career.fighters[0]];
  const div = champ.div;
  // Out a while already: the real last fight may be weeks before the world began.
  champ.lastFight = xw.day - 150;
  withRng(xw, (rng) => playerInjured(xw, rng, champ, INJURY["leg-break"], "training"));
  // A long one: back within two months of the deadline, the belts are put on the line together instead.
  champ.injury!.until = xw.day + 520;
  const belt = xw.inbox.find((m) => m.kind === "injury" && m.needs && m.actions?.some((a) => a.id === "hold"));
  if (belt) answer(xw, belt.id, "hold");
  play(xw, 460);
  yearDone = xw;
  const ps = xw.promos.ufc;
  const stripped = ps.reigns.some((r) => r.fighter === champ.id && r.ended === "stripped");
  const promoted = ps.reigns.some((r) => r.div === div && r.how === "promoted");
  const warned = xw.inbox.some((m) => m.subject === "The belt is at risk");
  console.log(`Champion out ${Math.round(((champ.injury?.until ?? xw.day) - xw.start) / 30.4)} months: warned ${warned}, stripped ${stripped}, interim promoted ${promoted}, champion now ${ps.champs[div] ? xw.fighters[ps.champs[div]!].surname : "vacant"}`);
  if (!stripped) { failures++; console.log("  FAIL a champion out well over a year was not stripped"); }
  setWorld(xw);
  check("Title history (stripped)", <Titles promo="ufc" div={div} />);
  check("Fighter (stripped champion)", <FighterPage id={champ.id} tab="fights" />);
}

// Stats leaders (world/statleaders.ts) and the CSV files (world/export.ts), from the world that
// played a year: every list in order, rates only for fighters past the minimum, nobody off the
// roster; every CSV row as wide as its header, one row per fighter and per finished fight.
if (yearDone) {
  const yw: World = yearDone;
  setWorld(yw);
  const inWorld = statLeaders(yw, { promo: "ufc", div: "all", scope: "world" });
  const official = statLeaders(yw, { promo: "ufc", div: "all", scope: "official" });
  const bad: string[] = [];
  const rates = new Set(["slpm", "acc", "sapm", "def", "td15", "tdAcc", "tdDef"]);
  for (const l of inWorld) {
    const low = l.id === "sapm";
    for (let i = 1; i < l.rows.length; i++) if (low ? l.rows[i].v < l.rows[i - 1].v : l.rows[i].v > l.rows[i - 1].v) bad.push(`${l.label} out of order`);
    if (rates.has(l.id) && l.rows.some((r) => r.f.stats.fights < LEADER_MIN.fights)) bad.push(`${l.label} names a fighter under the minimum`);
    if (l.rows.some((r) => r.f.promo !== "ufc" || r.f.status !== "active")) bad.push(`${l.label} names someone off the UFC roster`);
  }
  if (inWorld.length < 10 || official.length < 6) bad.push(`only ${inWorld.length} lists in this world and ${official.length} official`);
  const parse = (csv: string): string[][] => {
    const out: string[][] = [];
    let row: string[] = [];
    let cur = "";
    let q = false;
    for (let i = 0; i < csv.length; i++) {
      const c = csv[i];
      if (q) {
        if (c === '"' && csv[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cur); cur = ""; }
      else if (c === "\n") { row.push(cur); out.push(row); row = []; cur = ""; }
      else if (c !== "\r") cur += c;
    }
    return out;
  };
  const files = { fighters: fightersCsv(yw), rankings: rankingsCsv(yw), results: resultsCsv(yw), stats: statsCsv(yw) };
  const sizes: string[] = [];
  for (const [name, csv] of Object.entries(files)) {
    const rows = parse(csv);
    const uneven = rows.filter((r) => r.length !== rows[0].length).length;
    if (uneven) bad.push(`${name}.csv has ${uneven} rows of another width`);
    sizes.push(`${name} ${rows.length - 1}`);
  }
  const done = Object.values(yw.bouts).filter((b) => b.status === "done" && b.res).length;
  if (parse(files.fighters).length - 1 !== Object.keys(yw.fighters).length) bad.push("fighters.csv is not one row per fighter");
  if (parse(files.results).length - 1 !== done) bad.push("results.csv is not one row per finished fight");
  const page = renderToString(<Legacy tab="stats" promo="ufc" />).replace(/<!-- -->/g, "");
  if (!page.includes("Strikes landed per minute")) bad.push("the Stats leaders tab doesn't list strikes per minute");
  if (bad.length) {
    failures++;
    console.log(`  FAIL stats leaders and CSV: ${bad.slice(0, 4).join("; ")}`);
  } else {
    const top = (l: typeof inWorld, id: string) => { const x = l.find((y) => y.id === id)?.rows[0]; return x ? `${x.f.surname} ${x.text}` : "none"; };
    console.log(`Stats leaders: ${inWorld.length} lists in this world (strikes per minute: ${top(inWorld, "slpm")}, takedowns: ${top(inWorld, "tdL")}), ${official.length} official (${top(official, "slpm")}); CSV rows: ${sizes.join(", ")}`);
  }
  // The scouting report (world/scouting.ts): the method split as on the books, the numbers from
  // a named source (the UFC career or this world), a few notes, and no NaN or undefined in them.
  {
    const sbad: string[] = [];
    const pool = Object.values(yw.fighters).filter((f) => f.status === "active" && f.stats.fights >= 1);
    let withNotes = 0;
    let official = 0;
    let rounds = 0;
    for (const f of pool) {
      const r = scoutReport(yw, f, null, null);
      if (r.wins.ko !== f.rec.koW || r.wins.sub !== f.rec.subW || r.wins.dec !== f.rec.decW) sbad.push(`${f.surname}'s wins split differs from the record`);
      if (r.numbers && !/^(UFC career, \d+ fights|this world, \d+ fights?)$/.test(r.numbers.source)) sbad.push(`odd source "${r.numbers.source}"`);
      if (r.numbers && Object.values(r.numbers).some((v) => typeof v === "number" && !Number.isFinite(v))) sbad.push(`${f.surname}'s numbers aren't all numbers`);
      if (r.notes.length > 5 || r.notes.some((x) => /NaN|undefined|Infinity/.test(x.t))) sbad.push(`${f.surname}'s notes: ${r.notes.map((x) => x.t).join(" / ")}`);
      if (r.notes.length) withNotes++;
      if (r.numbers?.source.startsWith("UFC")) official++;
      if (r.byRound) rounds++;
    }
    if (withNotes < pool.length * 0.3) sbad.push(`only ${withNotes} of ${pool.length} reports have notes`);
    if (sbad.length) {
      failures++;
      console.log(`  FAIL scouting: ${sbad.slice(0, 3).join("; ")}`);
    } else console.log(`Scouting: ${pool.length} reports, ${withNotes} with notes, ${official} from official UFC numbers, ${rounds} with round-by-round output`);
  }
  // The career arc (world/arc.ts): a point a month for the UFC's and the PFL's fighters, in
  // order; the fighter page charts it and the rankings name who moved.
  {
    const tracked = Object.values(yw.fighters).filter((f) => f.status === "active" && (f.promo === "ufc" || f.promo === "pfl"));
    const withArc = tracked.filter((f) => arcOf(f).length >= 6);
    const abad: string[] = [];
    if (withArc.length < tracked.length * 0.8) abad.push(`only ${withArc.length} of ${tracked.length} UFC and PFL fighters have six months of arc`);
    for (const f of withArc) {
      const a = arcOf(f);
      if (a.some((p, i) => i > 0 && p.day <= a[i - 1].day)) { abad.push(`${f.surname}'s arc is out of order`); break; }
      if (a.some((p) => !(p.ovr > 0 && p.ovr <= 100))) { abad.push(`${f.surname}'s arc has an odd overall`); break; }
    }
    const champ = withArc.find((f) => yw.promos.ufc.champs[f.div] === f.id) ?? withArc[0];
    const page = champ ? renderToString(<FighterPage id={champ.id} tab="legacy" />).replace(/<!-- -->/g, "") : "";
    if (champ && (!page.includes("Overall over time") || !page.includes("Rank over time"))) abad.push("the fighter's legacy doesn't chart the career arc");
    const mv = (["LW", "WW", "FW", "BW", "MW"] as const).map((d) => movers(yw, "ufc", d));
    const ups = mv.reduce((a, m) => a + m.up.length, 0);
    const downs = mv.reduce((a, m) => a + m.down.length, 0);
    if (ups + downs === 0) abad.push("nobody moved in five UFC divisions over half a year");
    // The charts: every belt held since the arc began shows, however short the reign; the promotions run from
    // where a real fighter was when the world began to today's; and their names never sit on each other.
    let moved = 0;
    for (const f of Object.values(yw.fighters)) {
      const base = arcOf(f);
      if (base.length < 3 || abad.length > 4) continue;
      const a = rankArc(yw, f);
      const from = a[0].day;
      if (a.some((p, i) => i > 0 && p.day < a[i - 1].day)) abad.push(`${f.surname}'s chart is out of order`);
      const reign = Object.values(yw.promos).flatMap((p) => p.reigns).find((r) => r.fighter === f.id && r.won > from && !a.some((p) => p.rank === 0 && p.day >= r.won && p.day < (r.lost ?? Infinity)));
      if (reign && reign.lost !== reign.won) abad.push(`${f.surname}'s ${reign.promo} belt is missing from the chart`);
      const stays = staysOf(yw, f, from);
      if (stays.length > 1) moved++;
      if (f.prior && f.prior.promo !== f.promo && f.promo && f.joined > from && stays[0]?.p !== f.prior.promo) abad.push(`${f.surname}'s chart starts at ${stays[0]?.p}, not ${f.prior.promo}`);
      if (f.promo && f.status === "active" && !f.amateur && stays[stays.length - 1]?.p !== f.promo) abad.push(`${f.surname}'s chart ends at ${stays[stays.length - 1]?.p}, not ${f.promo}`);
    }
    // Four promotions in three months, on a phone: the names go up a row, none past the edge.
    const names = placeNames((["cw", "one", "ksw", "ufc"] as PromoId[]).map((p, i) => ({ day: 300 + i * 25, p })), (d) => 40 + (d / 380) * 290, 330);
    for (const [i, a] of names.entries()) {
      if (a.left + a.name.length * 6 > 330) abad.push(`the name ${a.name} runs past the chart`);
      for (const b of names.slice(0, i)) if (a.row === b.row && Math.min(a.left + a.name.length * 6, b.left + b.name.length * 6) - Math.max(a.left, b.left) > 0) abad.push(`${a.name} over ${b.name} on the chart`);
    }
    if (abad.length) {
      failures++;
      console.log(`  FAIL career arc: ${abad.join("; ")}`);
    } else console.log(`Career arc: ${withArc.length} of ${tracked.length} UFC and PFL fighters charted (${champ ? `${champ.surname}: ${arcOf(champ).length} months` : ""}), ${moved} who changed promotion; movers in five UFC divisions: ${ups} up, ${downs} down`);
  }
  // The judges (engine/sim.ts JUDGING): every decision keeps the three judges' leanings, and all three kinds sit on the cards.
  {
    const decs = Object.values(yw.bouts).filter((b) => b.status === "done" && (b.res?.method === "DEC" || b.res?.method === "DRAW"));
    const bad = decs.filter((b) => !/^[dvg]{3}$/.test(b.res!.jt ?? "")).length;
    const kinds = new Set(decs.flatMap((b) => (b.res!.jt ?? "").split("")));
    if (!decs.length || bad || kinds.size < 3) { failures++; console.log(`  FAIL judges: ${bad} of ${decs.length} decisions without three leanings, kinds ${[...kinds].join("")}`); }
    else console.log(`Judges: ${decs.length} decisions, each with three leanings (${[...kinds].sort().join(", ")} all seen)`);
  }
  // The books (world/odds.ts): lines move in fight week and keep the opening price; the year's
  // favourites win about as often as real UFC favourites do, and the upsets are the long shots.
  {
    const done = Object.values(yw.bouts).filter((b) => b.status === "done" && b.odds !== undefined);
    const moved = done.filter((b) => b.open !== undefined).length;
    const bk = booksYear(yw, yearOf(yw.day) - 1);
    const rate = bk.fights ? bk.favWins / bk.fights : 0;
    const obad: string[] = [];
    if (!moved) obad.push("no line moved between booking and the fight");
    if (bk.fights < 100 || rate < 0.55 || rate > 0.75) obad.push(`the books' ${bk.year}: favourites ${bk.favWins} of ${bk.fights}`);
    if (bk.upsets.some((u) => u.p >= 0.5)) obad.push("an upset with the winner as the favourite");
    if (obad.length) {
      failures++;
      console.log(`  FAIL the books: ${obad.join("; ")}`);
    } else console.log(`The books: ${moved} of ${done.length} lines moved before the fight; in ${bk.year} UFC and PFL favourites won ${Math.round(rate * 100)}% (${bk.favWins} of ${bk.fights}), the longest winning price ${bk.upsets[0] ? `${Math.round(bk.upsets[0].p * 100)}%` : "none"}`);
  }
}

// The spotlight: call-outs, fight talk, a press conference, both kinds of weight miss, every life event, the BMF call.
{
  const sw2 = createWorld(roster, { name: "UI", seed: 84, mode: "fighter", difficulty: "normal", takeover: "ufc-arman-tsarukyan" });
  const me = sw2.fighters[sw2.career.fighters[0]];
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  setWorld(sw2);
  // Calling someone out builds heat and leaves a quote.
  const t = calloutChoices(sw2, me).find((x) => x.id !== sw2.promos.ufc.champs[me.div]) ?? calloutChoices(sw2, me)[0];
  const r = withRng(sw2, (rng) => callOut(sw2, rng, me, t, "trash"));
  if (!r.quote || heatOf(sw2, me.id, t.id) <= 0) fail("a call-out left no heat");
  const again = withRng(sw2, (rng) => callOut(sw2, rng, me, t, "callout"));
  if (again.quote) fail("the call-out cooldown did not hold");
  // A fight booked against someone else, for the press and the scale.
  const ev = sw2.upcoming.map((id) => sw2.events[id]).find((e) => e.promo === "ufc" && e.day - sw2.day > 20)!;
  const opp = calloutChoices(sw2, me).find((x) => !x.booked && x.id !== t.id && x.id !== sw2.promos.ufc.champs[me.div])!;
  const b = makeBout(sw2, ev, me, opp, "regular");
  const s = withRng(sw2, (rng) => startSession(sw2, rng, me, b, "presser"));
  if (s.questions.length < 3) fail(`a press conference with only ${s.questions.length} questions`);
  const pop0 = me.pop;
  // An answer can bring another question (story/press.ts), so the list is read as it grows.
  for (let i = 0; i < s.questions.length; i++) answerQuestion(sw2, s, i, Math.max(0, s.questions[i].answers.findIndex((a) => a.tone === "confident")));
  if (!sessionComplete(s)) fail("a press conference with a question left over");
  if (!s.questions.some((q) => q.follow === "face")) fail("a press conference without a face-off");
  const sum = finishSession(sw2, s);
  if (!s.done || !sum || me.pop <= pop0) fail("the press conference did not settle");
  console.log(`Press conference: ${s.questions.length} questions ("${s.questions[0].q}"). ${sum}`);
  check("Press room", <PressRoom sid={s.id} />);
  // The scale: the player misses (the extra hour), then the opponent misses (take the fine).
  const lim = boutLimit(b);
  withRng(sw2, (rng) => scaleDay(sw2, rng, b, { [b.a === me.id ? "a" : "b"]: { weight: lim + 2.4, made: false, drain: 0.2, text: "" } }));
  const miss = sw2.inbox.find((m) => m.ref === b.id && m.needs && m.data?.step === "miss");
  if (!miss) fail("no decision when the player missed weight");
  else {
    check("Inbox (missed weight)", <Inbox id={miss.id} />);
    console.log(`Missed weight, the extra hour: ${answer(sw2, miss.id, "miss:hour")}`);
  }
  const face = sw2.inbox.find((m) => m.ref === b.id && m.needs && m.data?.step === "faceoff");
  if (b.status === "booked" && !face) fail("no face-off after the scale");
  if (face) console.log(`Face-off: ${answer(sw2, face.id, "faceoff:talk")}`);
  if (b.status === "booked") {
    b.weighIn = undefined;
    const os = b.a === me.id ? "b" : "a";
    withRng(sw2, (rng) => scaleDay(sw2, rng, b, { [os === "a" ? "b" : "a"]: { weight: lim, made: true, drain: 0.1, text: "" } }, { [os]: { weight: lim + 3.2, miss: true } }));
    const om = sw2.inbox.find((m) => m.ref === b.id && m.needs && m.data?.step === "oppmiss");
    if (!om) fail("no decision when the opponent missed weight");
    else {
      check("Inbox (opponent missed weight)", <Inbox id={om.id} />);
      console.log(`Opponent missed weight, hold out for more: ${answer(sw2, om.id, "oppmiss:more")}`);
    }
  }
  // Nothing to cut (a spot a division up, a heavyweight inside the limit): the scale says what the fighter
  // walks at and nobody misses. It used to say the limit: a 225 lb light heavyweight came in at 265.
  {
    const rng = new Rng(7);
    const up = { ...b, weighIn: undefined, div: "HW", limit: undefined, kind: "regular" } as Bout;
    const lhw = { ...me, div: "LHW", walk: 225 } as Fighter;
    const hvy = { ...opp, div: "HW", walk: 248 } as Fighter;
    let off = 0;
    for (let i = 0; i < 400; i++) {
      const p = weighInPlayer(sw2, rng, lhw, up);
      const q = aiScale(rng, up, hvy);
      if (!p.made || p.drain > 0 || p.weight > 225 || p.weight < 222) off++;
      if (q.miss || q.weight > 248 || q.weight < 245) off++;
    }
    if (off) fail(`${off} of 800 weigh-ins with nothing to cut didn't read the walking weight`);
    // At the fighter's own division the cut still brings the limit, or a miss.
    for (let i = 0; i < 100; i++) {
      const p = weighInPlayer(sw2, rng, lhw, { ...up, div: "LHW" } as Bout);
      if (p.made ? p.weight < 204 || p.weight > 206 : p.weight <= 206) { fail(`a cut to 205 read ${p.weight} lb (${p.made ? "made" : "missed"})`); break; }
    }
    // The scale's message says which weight the fight is at, when it isn't the fighter's own.
    const away = { ...b, id: "check-away", weighIn: undefined, catchweight: undefined, div: neighbourDivisions(me.div).up! } as Bout;
    scaleDay(sw2, rng, away, { [away.a === me.id ? "a" : "b"]: { weight: 170, made: true, drain: 0, text: "" } }, { [away.a === me.id ? "b" : "a"]: { weight: 170, miss: false } });
    const am = sw2.inbox.find((m) => m.ref === "check-away");
    const cls = am?.facts?.find((x) => x.k === "Weight class")?.v ?? "nothing";
    if (!/a division up$/.test(cls)) fail(`the scale of a fight a division up says "${cls}"`);
    sw2.inbox = sw2.inbox.filter((m) => m.ref !== "check-away");
    console.log(`Nothing to cut: 800 weigh-ins at the walking weight; the fight a division up reads "${cls}"`);
  }
  // The amateurs: no purse to fine and no catchweight, so a miss on either side calls the bout off.
  {
    const aev = sw2.upcoming.map((id) => sw2.events[id]).find((e) => PROMOTIONS[e.promo].tier === "amateur" && e.day - sw2.day > 3);
    if (!aev) fail("no amateur event to weigh in at");
    else for (const who of ["me", "them"] as const) {
      if (me.booked && sw2.bouts[me.booked]?.status === "booked") cancelBout(sw2, sw2.bouts[me.booked], "check");
      const foe = Object.values(sw2.fighters).find((x) => x.status === "active" && x.div === me.div && !x.booked && !x.ctrl && x.id !== me.id)!;
      const ab = makeBout(sw2, aev, me, foe, "regular");
      const mine = ab.a === me.id ? "a" : "b";
      const theirs = mine === "a" ? "b" : "a";
      const al = boutLimit(ab);
      if (who === "me") {
        withRng(sw2, (rng) => scaleDay(sw2, rng, ab, { [mine]: { weight: al + 2.4, made: false, drain: 0.2, text: "" } }));
        const am = sw2.inbox.find((m) => m.ref === ab.id && m.needs && m.data?.step === "miss");
        if (!am) fail("no decision when the player missed weight in the amateurs");
        else {
          if (!/no purse/i.test(am.body)) fail("the amateur miss doesn't say there's no purse to fine");
          const t = answer(sw2, am.id, "miss:accept");
          if (ab.status !== "cancelled") fail("an amateur weight miss did not call the bout off");
          console.log(`Amateur, the player misses: ${t}`);
        }
      } else {
        withRng(sw2, (rng) => scaleDay(sw2, rng, ab, { [mine]: { weight: al, made: true, drain: 0.1, text: "" } }, { [theirs]: { weight: al + 3, miss: true } }));
        if (ab.status !== "cancelled") fail("an amateur opponent's weight miss did not call the bout off");
        if (sw2.inbox.some((m) => m.ref === ab.id && m.data?.step === "oppmiss")) fail("an amateur opponent's miss offered a fine");
        console.log(`Amateur, the opponent misses: ${sw2.inbox.find((m) => m.ref === ab.id)?.subject}`);
      }
    }
  }
  // A short-notice call: ask for something, take it, and the promotion owes one.
  {
    if (me.booked && sw2.bouts[me.booked]?.status === "booked") cancelBout(sw2, sw2.bouts[me.booked], "check");
    for (const o of sw2.career.fightOffers) if (o.status === "open") o.status = "withdrawn";
    const sev = sw2.upcoming.map((id) => sw2.events[id]).find((e) => e.promo === me.promo && e.day - sw2.day >= 5 && e.day - sw2.day <= 14);
    const so = sev ? withRng(sw2, (rng) => offerFight(sw2, rng, sev, me, undefined, undefined, true)) : null;
    if (!so) console.log("Short-notice asks: no event in range, skipped");
    else {
      const sm = sw2.inbox.find((m) => m.ref === so.id && m.needs)!;
      if (!canAsk(sw2, so) || !askChoices(sw2, so).some((c) => c.id === "money")) fail("a short-notice call has nothing to ask for");
      const show0 = so.show;
      const t = answer(sw2, sm.id, "ask:money");
      console.log(`Short notice, asked for more: ${t}`);
      if (so.status !== "open") fail("asking for more lost the short-notice fight");
      if (so.show < show0) fail("asking for more lowered the purse");
      if (canAsk(sw2, so)) fail("a second ask was allowed");
      const sm2 = sw2.inbox.find((m) => m.ref === so.id && m.needs && !m.done);
      if (!sm2) fail("no fresh offer message after the ask");
      else {
        check("Inbox (after a short-notice ask)", <Inbox id={sm2.id} />);
        answer(sw2, sm2.id, "accept");
        const fav = sw2.career.fc[me.id]?.favour;
        if (!fav || fav.promo !== so.promo) fail("saving a card left no favour owed");
        if (!sw2.inbox.some((m) => m.subject === "Thank you for stepping in")) fail("no thank-you from the matchmaker");
        // The favour paid back: the next ordinary offer pays more, and one no costs nothing.
        const fb = sw2.bouts[me.booked ?? ""];
        if (fb) { cancelBout(sw2, fb, "check"); fb.pending = undefined; }
        const lev = sw2.upcoming.map((id) => sw2.events[id]).find((e) => e.promo === me.promo && e.id !== so.ev && e.day - sw2.day > 30);
        const no = lev ? withRng(sw2, (rng) => offerFight(sw2, rng, lev, me)) : null;
        if (!no) console.log("Short-notice favour: no later offer to check, skipped");
        else {
          if (!no.thanks) fail("the offer after a short-notice save carried no thank-you");
          if (declineChoices(sw2, no).some((c) => c.cost > 0 && !c.raise)) fail("the owed favour didn't make a no free");
          const nm = sw2.inbox.find((m) => m.ref === no.id && m.needs)!;
          console.log(`Short-notice favour, turned down free: ${answer(sw2, nm.id, "decline:rest")}`);
          if (!sw2.career.fc[me.id]?.favour?.used) fail("the free no was not spent");
        }
      }
    }
  }
  // Every unexpected event that can happen to this fighter now, answered.
  let made = 0;
  for (const id of LIFE_IDS) {
    const m = forceLife(sw2, me, id);
    if (!m) continue;
    made++;
    if (made === 1) check("Inbox (life event)", <Inbox id={m.id} />);
    if (!m.data?.why) fail(`life event ${id} has no "why now" line`);
    const text = answer(sw2, m.id, m.actions![m.actions!.length - 1].id);
    if (!text) fail(`life event ${id} gave no answer`);
    if (!m.outcome) fail(`life event ${id} kept no outcome`);
  }
  {
    // An event with a follow-up: the choice is kept in the story, and the follow-up comes weeks later.
    const fcx = sw2.career.fc[me.id];
    const story = fcx.story?.length ?? 0;
    const m = forceLife(sw2, me, "hospital");
    if (m) {
      const visit = m.actions!.find((x) => x.id === "life:visit")!;
      answer(sw2, m.id, visit.id);
      if ((fcx.story?.length ?? 0) <= story) fail("an event choice did not go into the career story");
      const due = fcx.follow?.find((x) => x.key === "hospital:visit");
      if (!due) fail("the hospital visit scheduled no follow-up");
      else {
        due.day = sw2.day;
        followWeekly(sw2);
        const fu = sw2.inbox.find((x) => x.from === "Follow-up");
        if (!fu) fail("the follow-up never came");
        else console.log(`Event follow-up: "${fu.subject}"; outcome kept: ${m.outcome?.facts.map((x) => `${x.k} ${x.v}`).join(", ") || "none"}`);
      }
    } else console.log("Event follow-up: the hospital visit can't happen right now, skipped");
  }
  console.log(`Life events: ${made} of ${LIFE_IDS.length} possible for ${me.surname} right now, all answered`);
  // The unexpected (career/twists.ts): every one that can happen now, answered.
  let twists = 0;
  for (const id of TWIST_IDS) {
    const m = forceTwist(sw2, me, id);
    if (!m) continue;
    twists++;
    if (twists === 1) check("Inbox (the unexpected)", <Inbox id={m.id} />);
    const text = answer(sw2, m.id, m.actions![m.actions!.length - 1].id);
    if (!text) fail(`unexpected event ${id} gave no answer`);
  }
  console.log(`The unexpected: ${twists} of ${TWIST_IDS.length} possible for ${me.surname} right now, all answered`);
  // Fight talk about the division.
  play(sw2, 35);
  const talk = talkableFights(sw2, me, 3);
  if (talk[0]) console.log(`Fight talk: ${withRng(sw2, (rng) => talkFight(sw2, rng, me, talk[0], "doubt"))}`);
  // The BMF: a popular lightweight calls for it and is first in line.
  me.pop = Math.max(me.pop, 60);
  me.booked = null;
  const holder = sw2.promos.ufc.bmf?.holder ? sw2.fighters[sw2.promos.ufc.bmf.holder!] : null;
  if (holder) {
    const fc = sw2.career.fc[me.id];
    fc.lastSocial = undefined;
    withRng(sw2, (rng) => callOut(sw2, rng, me, holder, "callout", { asBmf: true }));
    if ((fc.bmfCall ?? 0) < sw2.day) fail("the BMF call did not register");
    const nev = sw2.upcoming.map((id) => sw2.events[id]).find((e) => e.promo === "ufc" && e.kind === "numbered" && (sw2.promos.ufc.bmf!.last ?? 0) + 240 <= e.day);
    let picked = false;
    // One the world has booked already would rule out a second: it steps aside for the question.
    const held = Object.values(sw2.bouts).filter((b) => b.kind === "bmf" && b.status === "booked");
    for (const b of held) b.status = "cancelled";
    for (let k = 0; k < 12 && nev && !picked; k++) {
      const pair = bmfPairing(sw2, new Rng(900 + k), nev, () => true);
      picked = !!pair && pair.some((x) => x.id === me.id);
    }
    for (const b of held) b.status = "booked";
    console.log(`BMF: ${me.surname} called out ${holder.surname}; first in line for the next BMF fight: ${picked}`);
    if (nev && !picked) fail("a player who called for the BMF title was not picked");
  }
  setWorld(sw2);
  check("Media (rivals, moments, BMF)", <Media />);
  check("Fighter (call-out panel)", <FighterPage id={t.id} />);
  check("Contracts (the team)", <Contracts />);
  check("Home (spotlight)", <Home />);
}

// Turning pro: a debut signing clears the amateur flag, and loading repairs a fighter left as an amateur.
{
  const aw = createWorld(roster, { name: "UI", seed: 85, mode: "fighter", difficulty: "normal", created: { first: "Pro", surname: "Debut", sex: "M", country: "RU", div: "LW", age: 18, height: 70, reach: 71, stance: "orthodox", art: "wrestling", talent: "prospect", start: "amateur" } });
  const me = aw.fighters[aw.career.fighters[0]];
  me.am = { ...me.am, w: 3, l: 4 };
  withRng(aw, (rng) => signTo(aw, me, "cffc", rng));
  if (me.amateur) { failures++; console.log("  FAIL a pro debut left the amateur flag on"); }
  me.amateur = true;
  repair(aw);
  if (me.amateur) { failures++; console.log("  FAIL loading did not repair a pro left as an amateur"); }
  setWorld(aw);
  // React marks the joins between text pieces with empty comments.
  const html = renderToString(<Home />).replace(/<!-- -->/g, "");
  if (!html.includes("Pro record") || !html.includes("Amateur 3-4")) { failures++; console.log("  FAIL Home does not show the pro record with the amateur record under it"); }
  else console.log("Turning pro: the flag clears on a debut and on load; Home shows the pro record and Amateur 3-4");
}

// Neck work: the strength sessions build the chin, less after knockouts, and a knockout loss says what it cost.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const nw = createWorld(roster, { name: "UI", seed: 86, mode: "fighter", difficulty: "normal", created: { first: "Neck", surname: "Work", sex: "M", country: "BR", div: "LW", age: 22, height: 70, reach: 71, stance: "orthodox", art: "boxing", talent: "prospect", start: "amateur" } });
  const me = nw.fighters[nw.career.fighters[0]];
  const chinOf = (tpl: string, f = me) => trainingWeek(nw, structuredClone(f), templatePlan(tpl), new Rng(1), false).growth.chin ?? 0;
  const sc = chinOf("conditioning");
  const bal = chinOf("balanced");
  const none = chinOf("taper");
  const ko = structuredClone(me);
  ko.rec = { ...ko.rec, l: 3, koL: 3 };
  const cracked = chinOf("conditioning", ko);
  if (!(sc > bal && bal > 0 && none === 0)) fail(`strength sessions should build the chin, more with more of them (S&C ${sc}, balanced ${bal}, taper ${none})`);
  if (!(cracked < sc * 0.75)) fail(`three knockout losses should leave less for neck work (${cracked} against ${sc})`);
  const y = structuredClone(me);
  const c0 = y.attrs.chin;
  for (let i = 0; i < 52; i++) trainingWeek(nw, y, templatePlan("conditioning"), new Rng(10 + i), true);
  const yb = structuredClone(me);
  for (let i = 0; i < 52; i++) trainingWeek(nw, yb, templatePlan("balanced"), new Rng(10 + i), true);
  const year = y.attrs.chin - c0;
  const yearBal = yb.attrs.chin - c0;
  if (!(year > 0.5 && year < 3.6 && yearBal > 0.1 && yearBal < year)) fail(`a year of training should add a sensible amount of chin (S&C ${year.toFixed(2)}, balanced ${yearBal.toFixed(2)})`);
  nw.career.fc[me.id].plan = templatePlan("conditioning");
  setWorld(nw);
  const page = renderToString(<Training />).replace(/<!-- -->/g, "");
  if (!/Chin\s*<small>neck work<\/small>/.test(page)) fail("the training page does not show the neck work");
  nw.fighters[me.id] = ko;
  const page2 = renderToString(<Training />).replace(/<!-- -->/g, "");
  if (!page2.includes("After 3 knockout losses, neck work does")) fail("the training page does not say what the knockouts cost the neck work");
  nw.fighters[me.id] = me;
  console.log(`Neck work: chin +${year.toFixed(2)} a year on the S&C week, +${yearBal.toFixed(2)} on a balanced week; three knockout losses leave ${Math.round(neckWork(ko) * 100)}%`);

  // A knockout loss: the result says what it cost the chin.
  const kw = createWorld(roster, { name: "UI", seed: 87, mode: "fighter", difficulty: "normal", takeover: "ufc-joshua-van" });
  const jv = kw.fighters[kw.career.fighters[0]];
  const ev = kw.upcoming.map((id) => kw.events[id]).find((e) => e.promo === "ufc" && e.day - kw.day > 20)!;
  const opp = Object.values(kw.fighters).find((x) => x.promo === "ufc" && x.div === jv.div && x.id !== jv.id && !x.booked && x.status === "active")!;
  const b = makeBout(kw, ev, jv, opp, "regular");
  const o = quickSim(kw, b);
  o.winner = b.a === jv.id ? "b" : "a";
  o.method = "KO";
  o.detail = "punches";
  const chin0 = jv.attrs.chin;
  withRng(kw, (rng) => applyResult(kw, rng, b, o));
  const msg = kw.inbox.find((m) => m.ref === b.id && m.kind === "result");
  if (!(jv.attrs.chin < chin0)) fail("a knockout loss did not cost any chin");
  else if (!msg?.body.includes("took something off the chin") || !msg.facts?.some((x) => x.k === "Chin")) fail("the result of a knockout loss does not say what it cost the chin");
  else console.log(`Knockout loss: ${msg.body.slice(msg.body.indexOf("The knockout"))}`);
}

// The interim belt: every fight is for it (the unification with the champion back, a
// defence while the champion is out), losing one loses it, and two refusals cost it.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const setup = (seed: number) => {
    const iw = createWorld(roster, { name: "UI", seed, mode: "fighter", difficulty: "normal", takeover: "ufc-arman-tsarukyan" });
    const me = iw.fighters[iw.career.fighters[0]];
    const ps = iw.promos.ufc;
    const champ = iw.fighters[ps.champs[me.div]!];
    ps.interim[me.div] = me.id;
    ps.reigns.push({ fighter: me.id, promo: "ufc", div: me.div, won: iw.day - 180, defenses: 0, how: "interim", interim: true });
    for (const f of [me, champ]) {
      if (f.booked && iw.bouts[f.booked]) cancelBout(iw, iw.bouts[f.booked], "test");
      f.lastFight = iw.day - 180;
      f.injury = null;
      f.susp = 0;
    }
    // Belt fights in the UFC go on the numbered cards.
    const ev = iw.upcoming.map((id) => iw.events[id]).find((e) => e.promo === "ufc" && e.kind === "numbered" && e.day - iw.day > 40)!;
    return { iw, me, ps, champ, ev };
  };
  {
    const { iw, me, champ, ev } = setup(88);
    const o = withRng(iw, (rng) => offerFight(iw, rng, ev, me));
    const b = o ? Object.values(iw.bouts).find((x) => x.pending === o.id) : undefined;
    if (!o || o.kind !== "title" || o.opp !== champ.id || b?.stake !== "unify") fail(`with the champion fit, the interim champion should be offered the unification (got ${o?.kind ?? "nothing"}, ${b?.stake})`);
    else console.log(`Interim champion, the champion fit: offered the unification with ${champ.surname} over ${b.rounds} rounds`);
  }
  {
    const { iw, me, champ, ev } = setup(89);
    champ.injury = withRng(iw, (rng) => makeInjury(rng, INJURY.acl, iw.day, "training"));
    champ.injury.until = iw.day + 365;
    const o = withRng(iw, (rng) => offerFight(iw, rng, ev, me));
    const b = o ? Object.values(iw.bouts).find((x) => x.pending === o.id) : undefined;
    if (!o || !b || o.kind !== "interim" || b.stake !== "interim-defence") fail(`with the champion out a year, the interim champion should defend the interim belt (got ${o?.kind ?? "nothing"}, ${b?.stake})`);
    else {
      const opp = iw.fighters[o.opp];
      b.pending = undefined;
      const out = quickSim(iw, b);
      out.winner = b.a === me.id ? "b" : "a";
      out.method = "DEC";
      out.detail = "unanimous decision";
      withRng(iw, (rng) => applyResult(iw, rng, b, out));
      if (iw.promos.ufc.interim[me.div] !== opp.id || b.res?.belt?.[b.a === me.id ? "a" : "b"] !== "Lost the interim title") fail("losing an interim defence did not pass the interim belt to the winner");
      else console.log(`Interim champion, the champion out a year: defends against ${opp.surname}, loses, and ${opp.surname} is the interim champion`);
    }
  }
  {
    const { iw, me, champ, ev } = setup(90);
    champ.injury = withRng(iw, (rng) => makeInjury(rng, INJURY.acl, iw.day, "training"));
    champ.injury.until = ev.day + 40;
    const o = withRng(iw, (rng) => offerFight(iw, rng, ev, me));
    if (o) fail(`with the champion nearly back, the interim champion was offered a ${o.kind} fight`);
    setWorld(iw);
    const home = renderToString(<Home />).replace(/<!-- -->/g, "");
    if (!home.includes("You hold the interim belt")) fail("Home does not tell a waiting interim champion why there is no fight");
    const other = Object.values(iw.fighters).find((x) => x.promo === "ufc" && x.div === me.div && x.id !== me.id && x.id !== champ.id && !x.booked && x.status === "active")!;
    const b = makeBout(iw, ev, me, other, "regular");
    if (b.kind !== "interim" || b.rounds !== 5) fail(`an ordinary fight made for the interim champion stayed ${b.kind} over ${b.rounds} rounds`);
    b.kind = "regular";
    b.stake = undefined;
    b.rounds = 3;
    repair(iw);
    const loaded = iw.bouts[b.id];
    if (loaded.kind !== "interim" || loaded.stake !== "interim-defence" || loaded.rounds !== 5) fail(`loading did not put the interim belt on a booked fight (${loaded.kind}, ${loaded.stake}, ${loaded.rounds} rounds)`);
    else console.log("Interim champion, the champion nearly back: no ordinary fight, Home says why; a fight made any other way, or booked in an old save, is an interim defence");
  }
  {
    const { iw, me, ps, ev } = setup(91);
    for (let i = 0; i < 2; i++) {
      const o = withRng(iw, (rng) => offerFight(iw, rng, ev, me));
      if (o) declineFight(iw, o.id);
    }
    const r = ps.reigns.find((x) => x.fighter === me.id && x.interim);
    if (ps.interim[me.div] === me.id || r?.ended !== "stripped") fail("turning down two fights for the belts did not cost the interim title");
    else console.log("Interim champion: two refusals and the interim title is taken");
  }
}

// A champion who loses the belt goes straight to number one; an interim champion heads the list without a number.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const rw = createWorld(roster, { name: "UI", seed: 92, mode: "fighter", difficulty: "normal", takeover: "ufc-arman-tsarukyan" });
  const ps = rw.promos.ufc;
  const d = "WW" as const;
  const champ = rw.fighters[ps.champs[d]!];
  const low = rw.fighters[ps.ranks[d]![9]];
  for (const f of [champ, low]) if (f.booked && rw.bouts[f.booked]) cancelBout(rw, rw.bouts[f.booked], "test");
  const ev = rw.upcoming.map((id) => rw.events[id]).find((e) => e.promo === "ufc" && e.day - rw.day > 20)!;
  const b = makeBout(rw, ev, champ, low, "title");
  const out = quickSim(rw, b);
  out.winner = b.a === low.id ? "a" : "b";
  out.method = "KO";
  out.detail = "punch";
  withRng(rw, (rng) => applyResult(rw, rng, b, out));
  updateRankings(rw, "ufc", [d]);
  if (ps.champs[d] !== low.id || rankOf(rw, champ) !== 1) fail(`the champion who lost the belt is ranked ${rankOf(rw, champ)}, not number one`);
  else console.log(`Lost the belt: ${champ.surname} is number one behind the new champion ${low.surname}`);
  // An interim champion above the list doesn't take the number one.
  const ic = rw.fighters[ps.ranks[d]![3]];
  ps.interim[d] = ic.id;
  updateRankings(rw, "ufc", [d]);
  if (ps.ranks[d]![0] !== ic.id || rankOf(rw, champ) !== 1) fail(`with an interim champion, the former champion is ranked ${rankOf(rw, champ)}`);
  setWorld(rw);
  const page = renderToString(<Rankings />).replace(/<!-- -->/g, "");
  if (!page.includes(">IC<")) fail("the rankings page does not mark the interim champion");
  // Fighting again ends it: the rankings take over.
  champ.lastFight = (champ.lastFight ?? rw.day) + 60;
  if (justDethroned(rw, "ufc", d).has(champ.id)) fail("the former champion kept number one after fighting again");
  else console.log("With an interim champion heading the list, the former champion is still number one; a fight later the rankings take over");
}

// A home town picked from the country's cities or typed in, and shown where the fighter is from.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const base = { first: "Home", surname: "Town", sex: "M" as const, country: "BR", div: "BW" as const, age: 21, height: 67, reach: 69, stance: "orthodox" as const, art: "bjj" as const, talent: "prospect" as const, start: "debut" as const };
  // Five screens, a question each; the fighter's name on every stage, the way on in every foot, and
  // the attributes beside the three that make them (the user asked for a read-only Attributes
  // screen to be merged into the pages that make the numbers).
  const screens = CREATE_PARTS.map((_, k) => renderToString(<CreateForm cf={base} setCf={() => {}} onBack={() => {}} onNext={() => {}} part={k} setPart={() => {}} />).replace(/<!-- -->/g, ""));
  const flat = screens.join("");
  if (!screens[0].includes("Home town") || !screens[0].includes("Curitiba") || !screens[0].includes("Somewhere else")) fail("the creation form does not offer the country's towns and somewhere else");
  const own = ["The name on the card", "The frame", "On the mat", "How you strike", "What you're known for"];
  const has = (html: string, t: string) => html.replace(/&#x27;/g, "'").includes(`>${t}<`);
  const mixed = screens.findIndex((html, k) => own.some((t, j) => has(html, t) !== (j === k)));
  const foots = screens.map((html) => html.slice(html.lastIndexOf('class="mk-foot')));
  const nexts = foots.map((html) => (html.match(/class="go"[^>]*><span>([^<]+)(?:<em>([^<]+)<\/em>)?/) ?? []).slice(1).join(""));
  const wantNext = [...CREATE_PARTS.slice(1).map((t) => `Next: ${t}`), "Start career"];
  if (foots.some((html) => !html.startsWith('class="mk-foot'))) fail("a creation screen has no foot with Next");
  else if (mixed >= 0) fail(`the creation form is one long page again (screen ${mixed + 1} holds another screen's question, or not its own)`);
  else if (nexts.some((t, k) => t !== wantNext[k])) fail(`the foot's button should say where it goes (${nexts.join(", ")})`);
  else if (!screens.every((html, k) => />Home <\/span>Town<\/h1>/.test(html) && foots[k].includes("<b>Home Town</b>"))) fail("a creation screen does not name the fighter on its stage and in its foot");
  else console.log(`Creating a fighter: ${CREATE_PARTS.length} screens (${CREATE_PARTS.join(", ")}), ${(flat.match(/class="pk[ "]/g) ?? []).length} picks; each ends in the foot with "Home Town" and ${nexts.join(", ")}`);
  // The body: reach up to nine inches over the height (Jon Jones is +8.5), its figures on the
  // stage, and a frame that moves points between attributes without changing the level.
  const beside = screens.map((html) => html.includes('class="la"'));
  if (!screens[1].includes(`max="${base.height + 9}"`) || !/Reach, \d+ cm/.test(screens[1]) || beside.join() !== "false,true,true,true,false") fail(`the creation form doesn't offer the full reach range, the tape on its stage, or the attributes beside the body, the background and the styles (${beside.join()})`);
  // Without a name there's no way on, and the foot says so.
  const nameless = renderToString(<CreateForm cf={{ ...base, first: "", surname: "" }} setCf={() => {}} onBack={() => {}} onNext={() => {}} part={4} />);
  if (!/class="mk-miss"/.test(nameless) || !/class="go" disabled=""/.test(nameless)) fail("a fighter without a name can start a career");
  // The talk at the gym door: every answer leads on, and whatever is said makes a fighter the world accepts.
  {
    const said = new Map<string, Set<string>>();
    const told: CreatedFighter[] = [];
    const broken: string[] = [];
    for (let seed = 1; seed <= 240; seed++) {
      const r = new Rng(seed);
      const home = COUNTRY_LIST[seed % COUNTRY_LIST.length];
      let d = openDoor(seed);
      for (let n = 0; d.step !== "end" && n < 40; n++) {
        if (d.step === "name") d = tellName(d, "Home", "Town", seed % 3 ? "M" : "F");
        else if (d.step === "home") d = tellHome(d, home.code, home.cities[0]);
        else {
          const m = r.pick(doorMoves(d));
          said.set(d.step, (said.get(d.step) ?? new Set()).add(m.key));
          d = answerDoor(d, m.key);
        }
      }
      const words = d.log.map((l) => l.text).join(" ") + JSON.stringify(doorCard(d));
      if (d.step !== "end" || /undefined|NaN|\bnull\b/.test(words)) broken.push(`talk ${seed} ends at ${d.step}`);
      told.push(finishCreated(d.cf));
    }
    const arts = new Set(told.map((x) => x.art));
    const missing = ART_IDS.filter((a) => !arts.has(a));
    const early = told.filter((x) => (x.age < 18 && x.start !== "amateur") || !x.door?.said || !x.strike || !x.wrestle || !x.grapple);
    const dw = createWorld(roster, { name: "UI", seed: 92, mode: "fighter", difficulty: "normal", created: told[7] });
    const df = dw.fighters[dw.career.fighters[0]];
    if (broken.length || missing.length || early.length) fail(`the talk at the gym door: ${[...broken.slice(0, 3), missing.length ? `never told: ${missing.join(", ")}` : "", early.length ? `${early.length} fighters nobody could start with` : ""].filter(Boolean).join("; ")}`);
    else if (!dw.career.fc[df.id].door?.said || !dw.inbox.some((m) => m.body.includes(dw.career.fc[df.id].door!.said))) fail("what was said at the gym door isn't kept, or the first message doesn't bring it up");
    else console.log(`The talk at the gym door: ${told.length} talks to the end, ${[...said].map(([k, v]) => `${k} ${v.size}`).join(", ")} answers, all ${arts.size} backgrounds; "${dw.career.fc[df.id].door!.said}" is kept and brought up`);
    if (!FACTS.some((x) => x.n === String(Object.keys(FIGHT_STYLES).length))) fail(`the title screen counts other fighting styles than the game has (${Object.keys(FIGHT_STYLES).length})`);
  }
  {
    const make = (body: Partial<typeof base> & { build: "lean" | "muscular"; walk: number }) => {
      const bw = createWorld(roster, { name: "UI", seed: 98, mode: "fighter", difficulty: "normal", created: { ...base, div: "LHW", height: 74, reach: 77, ...body } });
      return bw.fighters[bw.career.fighters[0]];
    };
    const big = make({ height: 72, reach: 74, build: "muscular", walk: 238 });
    const long = make({ height: 76, reach: 84.5, build: "lean", walk: 218 });
    const lvl = (f: typeof big) => Object.values(f.attrs).reduce((a, v) => a + v, 0) / Object.values(f.attrs).length;
    if (!(big.attrs.strength > long.attrs.strength + 2 && long.attrs.cardio > big.attrs.cardio + 1.5) || Math.abs(lvl(big) - lvl(long)) > 0.6 || long.reach !== 84.5 || long.build !== "lean" || long.walk !== 218) fail(`the body should trade strength for cardio at the same level (strength ${big.attrs.strength.toFixed(1)} v ${long.attrs.strength.toFixed(1)}, cardio ${big.attrs.cardio.toFixed(1)} v ${long.attrs.cardio.toFixed(1)}, mean ${lvl(big).toFixed(2)} v ${lvl(long).toFixed(2)}, reach ${long.reach})`);
    else console.log(`The body: 6'0" muscular at 238 lb has strength ${big.attrs.strength.toFixed(1)}, cardio ${big.attrs.cardio.toFixed(1)}; 6'4" lean with an 84.5" reach at 218 lb has ${long.attrs.strength.toFixed(1)} and ${long.attrs.cardio.toFixed(1)}; the same level (${lvl(big).toFixed(2)} v ${lvl(long).toFixed(2)})`);
  }
  // The style families are chips that wrap, so none hides past the edge of the panel
  // (Taekwondo did, in a row of tabs): every family with its count in all three pickers
  // (striking, wrestling, grappling), and a mark on the family each chosen style comes from.
  {
    const chips = [...flat.matchAll(/class="sp-fam[^"]*"[^>]*>([^<]+)<i>(\d+)<\/i>/g)].map((m) => `${m[1]} ${m[2]}`);
    const want = STYLE_KINDS.flatMap((kind) =>
      KIND_GROUPS[kind]
        .map((g) => [g, Object.values(FIGHT_STYLES).filter((st) => st.kind === kind && st.group === g).length] as const)
        .filter(([, n]) => n > 0)
        .map(([g, n]) => `${g === "Brazilian jiu-jitsu" ? "BJJ" : g} ${n}`),
    );
    const missing = want.filter((x) => !chips.includes(x));
    const marks = (flat.match(/sp-has/g) ?? []).length;
    if (flat.includes("sp-tabs") || missing.length > 0 || chips.filter((c) => c.startsWith("Your background")).length !== 3 || marks !== 3) fail(`the style families should all show as chips with their counts, the chosen style's family marked (missing: ${missing.join(", ") || "none"}; marks ${marks})`);
    else console.log(`Style families: ${chips.length} chips that wrap, none cut off (${chips.filter((c) => !c.startsWith("Your")).slice(0, 7).join(", ")}, ...)`);
  }
  const typed = renderToString(<CreateForm cf={{ ...base, hometown: "Itaquaquecetuba" }} setCf={() => {}} onBack={() => {}} onNext={() => {}} />);
  if (!typed.includes('value="Itaquaquecetuba"')) fail("a typed home town does not show in its own box");
  const hw = createWorld(roster, { name: "UI", seed: 93, mode: "fighter", difficulty: "normal", created: { ...base, hometown: "Itaquaquecetuba" } });
  const me = hw.fighters[hw.career.fighters[0]];
  setWorld(hw);
  const page = renderToString(<FighterPage id={me.id} />).replace(/<!-- -->/g, "");
  if (me.hometown !== "Itaquaquecetuba" || !page.includes("Itaquaquecetuba, Brazil")) fail("the chosen home town is not the fighter's, or does not show on the fighter page");
  else console.log("Home town: the form offers Brazil's cities or a typed town; Itaquaquecetuba, Brazil shows on the fighter page");
}

// Beating the champion: an old save's fight with no belt on it gives the winner the
// title shot, and a top contender who calls out the champion gets a title fight.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const setupChamp = (seed: number) => {
    const cw2 = createWorld(roster, { name: "UI", seed, mode: "fighter", difficulty: "normal", takeover: "ufc-arman-tsarukyan" });
    const me = cw2.fighters[cw2.career.fighters[0]];
    const ps = cw2.promos.ufc;
    const champ = cw2.fighters[ps.champs[me.div]!];
    for (const f of [me, champ]) {
      if (f.booked && cw2.bouts[f.booked]) cancelBout(cw2, cw2.bouts[f.booked], "test");
      f.lastFight = cw2.day - 200;
      f.injury = null;
      f.susp = 0;
    }
    ps.contender[me.div] = null;
    const ev = cw2.upcoming.map((id) => cw2.events[id]).find((e) => e.promo === "ufc" && e.day - cw2.day > 20)!;
    return { cw2, me, ps, champ, ev };
  };
  {
    const { cw2, me, ps, champ, ev } = setupChamp(94);
    const b = makeBout(cw2, ev, me, champ, "regular");
    // As the old version booked it: no belt on the fight.
    b.kind = "regular";
    b.stake = undefined;
    b.rounds = 3;
    const out = quickSim(cw2, b);
    out.winner = b.a === me.id ? "a" : "b";
    out.method = "SUB";
    out.detail = "neck crank";
    withRng(cw2, (rng) => applyResult(cw2, rng, b, out));
    repair(cw2);
    const msg = cw2.inbox.find((m) => m.subject === "First in line for the title" && m.fighter === me.id);
    if (ps.contender[me.div] !== me.id || !msg) fail("beating the champion in a fight with no belt on it did not make the winner first in line");
    else console.log(`Old save, beat the champion ${champ.surname} with no belt on it: first in line for the title, and told so`);
  }
  {
    const { cw2, me, champ, ev } = setupChamp(95);
    me.streak = Math.max(me.streak, 2);
    const rf = rankOf(cw2, me);
    cw2.career.fc[me.id].callout = { target: champ.id, until: cw2.day + 30, ok: false };
    const o = withRng(cw2, (rng) => offerFight(cw2, rng, ev, me));
    if (rf === null || rf < 1 || rf > 5) console.log(`  (skipped the call-out check: ${me.surname} is ranked ${rf})`);
    else if (!o || o.kind !== "title" || o.opp !== champ.id) fail(`a #${rf} contender who called out the champion was offered ${o ? `a ${o.kind} fight` : "nothing"}`);
    else console.log(`#${rf} ${me.surname} called out the champion ${champ.surname}: offered the title fight`);
  }
}

// The PFL's pound for pound and full rankings from the start, past fights' ranks, and the home town at the press conference.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const pw = createWorld(roster, { name: "UI", seed: 96, mode: "fighter", difficulty: "normal", takeover: "ufc-arman-tsarukyan" });
  setWorld(pw);
  const pfl = renderToString(<Rankings promo="pfl" />).replace(/<!-- -->/g, "");
  if ((pw.promos.pfl.p4p?.length ?? 0) < 10 || !pfl.includes("Pound for pound") || !pfl.includes("in the PFL")) fail("the PFL has no pound-for-pound list");
  const unranked = PROMOTIONS.pfl.divisions.filter((d) => !pw.promos.pfl.ranks[d]?.length && Object.values(pw.fighters).some((f) => f.promo === "pfl" && f.div === d));
  if (unranked.length) fail(`PFL divisions with fighters and no rankings: ${unranked.join(", ")}`);
  if (pfl.includes(">NEW<")) fail("the first rankings mark everybody as new");
  const past = { rankA: 0, rankB: 3, kind: "title", res: { belt: { b: "Won the title" } } } as unknown as Bout;
  const unify = { rankA: 0, rankB: 1, kind: "title", stake: "unify", res: { belt: {} } } as unknown as Bout;
  if (rankThen(past, "a") !== "C" || rankThen(past, "b") !== "#3" || rankThen(unify, "b") !== "IC") fail("a finished fight does not show the ranks the fighters took into it");
  const me = pw.fighters[pw.career.fighters[0]];
  const ev = pw.upcoming.map((id) => pw.events[id]).find((e) => e.promo === "ufc" && e.day - pw.day > 20)!;
  const opp = Object.values(pw.fighters).find((x) => x.promo === "ufc" && x.div === me.div && x.id !== me.id && !x.booked && x.status === "active" && x.country !== me.country)!;
  if (me.booked && pw.bouts[me.booked]) cancelBout(pw, pw.bouts[me.booked], "test");
  const bt = makeBout(pw, ev, me, opp, "regular");
  ev.city = me.hometown;
  ev.country = me.country;
  const qs = withRng(pw, (rng) => preQuestions(pw, rng, me, bt, opp, "respect")).filter(Boolean);
  if (!qs.some((q) => q!.q.includes("is your home town"))) fail("no home-town question for a fight in the fighter's home town");
  else console.log(`PFL pound for pound (#1 ${pw.fighters[pw.promos.pfl.p4p![0]].surname}), every PFL division ranked, no "new" on the first rankings; finished fights show the ranks going in; ${me.hometown} gets its own press question`);
}

// Turning a fight down: the matchmaker weighs the reason, the relationship pays for a
// weak one, ducking a name gets out, a valuable fighter can say no to the money once,
// and whoever was turned down is not the next offer.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const dw = createWorld(roster, { name: "UI", seed: 97, mode: "fighter", difficulty: "normal", created: { first: "Turn", surname: "Down", sex: "M", country: "US", div: "WW", age: 25, height: 72, reach: 74, stance: "orthodox", art: "wrestling", talent: "prospect", start: "regional" } });
  setWorld(dw);
  const me = dw.fighters[dw.career.fighters[0]];
  const promo = me.promo!;
  const free = () => {
    if (me.booked && dw.bouts[me.booked]) cancelBout(dw, dw.bouts[me.booked], "test");
    me.booked = null;
    me.injury = null;
    me.susp = 0;
    me.lastFight = dw.day - 120;
  };
  const evs = dw.upcoming.map((id) => dw.events[id]).filter((e) => e.promo === promo && e.day - dw.day > 30);
  const msgOf = (id: string) => dw.inbox.find((m) => m.ref === id && m.needs && !m.done);
  free();
  const o1 = withRng(dw, (rng) => offerFight(dw, rng, evs[0], me));
  if (!o1) fail(`no ${promo} offer to turn down`);
  else {
    const choices = declineChoices(dw, o1);
    const picker = renderToString(<DeclinePicker w={dw} o={o1} onPick={() => {}} onCancel={() => {}} />).replace(/<!-- -->/g, "");
    if (choices.length !== 7 || choices.filter((c) => c.best).length !== 1 || !picker.includes("Tell the matchmaker why") || !picker.includes("Best reason")) fail("the reasons for turning a fight down don't show, or no single best reason");
    const before = rapport(dw, me.id, promo);
    const reply = answer(dw, msgOf(o1.id)!.id, "decline:hurt");
    const after = rapport(dw, me.id, promo);
    const firstOpp = o1.opp;
    if (after !== before - 6 || !/aren't convinced/.test(reply) || !dw.inbox.some((m) => m.subject === `Re: ${dw.fighters[firstOpp].surname}`)) fail(`a fit fighter claiming an injury should cost 6 and get a reply (${before} -> ${after}: ${reply})`);
    free();
    const o2 = withRng(dw, (rng) => offerFight(dw, rng, evs[1], me));
    if (!o2 || o2.opp === firstOpp) fail(`after turning down ${dw.fighters[firstOpp].surname}, the next offer should be someone else (got ${o2 ? dw.fighters[o2.opp].surname : "nothing"})`);
    else {
      // Ducking: a better, better-known opponent, turned down for "a bigger name".
      const opp = dw.fighters[o2.opp];
      opp.elo = me.elo + 120;
      opp.pop = 45;
      const news = dw.news.length;
      const r0 = rapport(dw, me.id, promo);
      answer(dw, msgOf(o2.id)!.id, "decline:bigger");
      const ducked = dw.news.slice(0, dw.news.length - news + 1).some((n) => n.text.includes(`turned down a fight with ${fullName(opp)}`));
      if (rapport(dw, me.id, promo) !== r0 - 9 || !ducked || heatOf(dw, me.id, opp.id) < 8) fail(`turning down a better name for "a bigger name" should cost 9, make the news and start bad blood (${r0} -> ${rapport(dw, me.id, promo)}, news ${ducked}, heat ${heatOf(dw, me.id, opp.id)})`);
      // The money: a fighter the promotion values hears back once with more.
      free();
      me.pop = 55;
      // On strained terms (35 after those two) there's no better number: back to good terms first.
      dw.career.fc[me.id].rapport = { ...dw.career.fc[me.id].rapport, [promo]: 60 };
      const o3 = withRng(dw, (rng) => offerFight(dw, rng, evs[2], me));
      if (!o3 || o3.opp === firstOpp || o3.opp === opp.id) fail(`the third offer should be a third opponent (got ${o3 ? dw.fighters[o3.opp].surname : "nothing"})`);
      else {
        const show = o3.show;
        answer(dw, msgOf(o3.id)!.id, "decline:money");
        const again = msgOf(o3.id);
        const raised = o3.status === "open" && !!o3.raised && o3.show > show && !!again;
        if (again) answer(dw, again.id, "decline:money");
        if (!raised || o3.status !== "declined") fail(`a valuable fighter's "not for this money" should bring one better number, then the matchmaker walks (raised ${raised}, ${o3.status})`);
        else {
          setWorld(dw);
          const page = renderToString(<Contracts id={me.id} />).replace(/<!-- -->/g, "");
          if (!page.includes("The matchmakers") || !page.includes("What moved the matchmakers") || !page.includes("Turned down")) fail("the Contracts page doesn't show the matchmakers and what moved them");
          else console.log(`Turning fights down: an excuse cost 6, ducking ${opp.surname} cost 9 and made the news, the money got ${PROMOTIONS[promo].short} up from ${show} to ${o3.show} once; three offers, three opponents; ${PROMOTIONS[promo].short} now ${rapportLabel(rapport(dw, me.id, promo)).toLowerCase()} terms (${Math.round(rapport(dw, me.id, promo))})`);
        }
      }
    }
  }
}

// Contracts that remember, the UFC's approach and the ranked debut: a promotion turned
// down comes back at the same money (a $1.9M PFL champion no longer hears $162k), a
// champion whose deal has no champion's clause walks into free agency and leaves the belt
// behind (with the clause, the deal runs on), the UFC talks to a fighter on
// the last fight of a PFL deal while the PFL matches, a deal signed early starts after
// that fight, and a long PFL reign earns a ranked opponent first time out.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const allIn = (o: { show: number; win: number }) => perFight(o.show, o.win);
  const usd = (x: number) => `$${Math.round(x).toLocaleString("en-US")}`;
  const openOf = (w: World, id: string) => w.career.contractOffers.filter((o) => o.fighter === id && o.status === "open");
  const pflChamp = (seed: number) => {
    const w = createWorld(roster, { name: "UI", seed, mode: "fighter", difficulty: "normal", takeover: "pfl-usman-nurmagomedov" });
    const f = w.fighters[w.career.fighters[0]];
    const r = [...w.promos.pfl.reigns].reverse().find((x) => x.fighter === f.id && x.lost === undefined);
    if (r) r.defenses = 11;
    f.booked = null;
    w.day += 10;
    return { w, f };
  };
  {
    const { w, f } = pflChamp(84);
    // A deal signed without the champion's clause (it was negotiated out at the table).
    f.contract = { ...f.contract!, show: 1900000, win: 0, left: 0, champClause: false };
    withRng(w, (rng) => careerInterest(w, rng));
    const first = openOf(w, f.id).find((o) => o.promo === "pfl");
    if (!first) fail("a PFL champion whose deal is done got no renewal");
    else {
      for (const o of openOf(w, f.id)) rejectContract(w, o.id);
      const vacated = w.promos.pfl.champs[f.div] !== f.id && w.news.some((n) => n.text.includes("leaves the PFL as champion"));
      let back: ContractOffer | undefined;
      for (let m = 0; m < 5 && !back; m++) {
        for (let d = 0; d < 30; d++) {
          w.day++;
          expireOffers(w);
        }
        withRng(w, (rng) => careerInterest(w, rng));
        back = openOf(w, f.id).find((o) => o.promo === "pfl");
      }
      const ratio = back ? allIn(back) / allIn(first) : 0;
      if (!vacated) fail("walking away from the PFL as champion left the belt with a free agent");
      else if (!back) fail("the PFL never came back after being turned down");
      else if (ratio < 0.85 || ratio > 1.3) fail(`the PFL came back at ${Math.round(ratio * 100)}% of the money it offered (${usd(allIn(first))} then, ${usd(allIn(back))} now)`);
      else if (!back.last) fail("the PFL's second offer doesn't remember the first");
      else console.log(`Turned down: the PFL's ${usd(allIn(first))} a fight came back as ${usd(allIn(back))} (${Math.round(ratio * 100)}%), and the belt was vacated on the way out`);
    }
  }
  {
    // With the champion's clause, a deal that is done runs on a fight at a time: turning the
    // new deal down keeps the champion, and the belt, where they are.
    const { w, f } = pflChamp(86);
    f.contract = { ...f.contract!, left: 0, champClause: true };
    const fights = f.contract.fights;
    withRng(w, (rng) => careerInterest(w, rng));
    const renewal = openOf(w, f.id).find((o) => o.promo === "pfl");
    if (renewal) rejectContract(w, renewal.id);
    if (f.contract?.left !== 1 || f.contract.fights !== fights + 1) fail(`the champion's clause didn't hold the deal (${f.contract?.left} left of ${f.contract?.fights})`);
    else if (f.promo !== "pfl" || w.promos.pfl.champs[f.div] !== f.id) fail("the champion's clause let a champion walk away");
    else if (!renewal) fail("a champion held by the clause got no new deal to consider");
    else if (!w.inbox.some((m) => m.subject === "The champion's clause" && m.fighter === f.id)) fail("the player wasn't told the champion's clause holds");
    else console.log(`The champion's clause: the PFL deal ran on (${f.contract.left} left of ${f.contract.fights}), the new deal was turned down and ${f.surname} kept the belt`);
  }
  {
    const { w, f } = pflChamp(85);
    f.contract = { ...f.contract!, show: 600000, win: 0, left: 1 };
    for (let m = 0; m < 5 && !openOf(w, f.id).some((o) => o.promo === "ufc"); m++) withRng(w, (rng) => careerInterest(w, rng));
    const ufc = openOf(w, f.id).find((o) => o.promo === "ufc");
    const match = openOf(w, f.id).find((o) => o.promo === "pfl");
    if (!ufc || !ufc.approach) fail("the UFC never approached a PFL champion on the last fight of the deal");
    else if (!match || match.matches !== "ufc" || allIn(match) < allIn(ufc) * 0.98) fail("the PFL didn't answer the UFC's approach with a match");
    else {
      setWorld(w);
      const page = renderToString(<Contracts id={f.id} />).replace(/<!-- -->/g, "");
      withRng(w, (rng) => signContract(w, rng, ufc.id));
      const waits = f.promo === "pfl" && !!w.career.fc[f.id].next && match.status !== "open";
      setWorld(w);
      const signedPage = renderToString(<Contracts id={f.id} />).replace(/<!-- -->/g, "");
      startSignedDeals(w);
      const stillPfl = f.promo === "pfl";
      f.contract!.left = 0;
      startSignedDeals(w);
      if (!page.includes("An approach") || !page.includes("Matches the UFC") || !page.includes("a fight, all in")) fail("the Contracts page doesn't say which offer is the UFC's approach and which is the PFL's match");
      else if (!waits || !stillPfl || !signedPage.includes("Signed next")) fail("signing the UFC's approach didn't wait for the last PFL fight, or the Contracts page doesn't show the deal signed next");
      else if (f.promo !== "ufc" || f.contract!.show !== ufc.show || w.promos.pfl.champs[f.div] === f.id) fail("the deal signed early didn't start after the last PFL fight, or the PFL belt stayed");
      else {
        const ev = w.upcoming.map((id) => w.events[id]).find((e) => e.promo === "ufc" && e.status === "planned" && e.day > w.day + 21)!;
        const fo = withRng(w, (rng) => offerFight(w, rng, ev, f));
        const opp = fo ? w.fighters[fo.opp] : null;
        const r = opp ? rankOf(w, opp) : null;
        setWorld(w);
        const msg = fo ? w.inbox.find((m) => m.ref === fo.id) : undefined;
        const view = msg ? renderToString(<Inbox id={msg.id} />).replace(/<!-- -->/g, "") : "";
        if (!fo || !opp || r === null || r < 1 || !fo.rankedDebut) fail(`a PFL champion with 11 defences debuted against ${opp ? `${opp.first} ${opp.surname} (${r === null ? "unranked" : `#${r}`})` : "nobody"}`);
        else if (!view.includes("Ranked debut")) fail("the debut offer doesn't say it's against the ranked");
        else console.log(`The UFC approached on the last PFL fight (${usd(allIn(ufc))} a fight), the PFL matched (${usd(allIn(match))}); signed, the move waited for that fight; first UFC offer: ${opp.first} ${opp.surname}, #${r} (${fo.rankedDebut})`);
      }
    }
  }
}

// The Contender Series: a regional champion with three defences (Bilal Hasan's road) is
// invited, not signed; said yes, the week is set and booked when its card is made. A
// long reign (Salahdine Parnasse's) is signed by the UFC straight away.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const w = createWorld(roster, { name: "UI", seed: 86, mode: "fighter", difficulty: "normal", created: { first: "Cage", surname: "Fury", sex: "M", country: "US", div: "FLY", age: 24, height: 66, reach: 68, stance: "orthodox", art: "wrestling", talent: "prospect", start: "debut" } });
  const f = w.fighters[w.career.fighters[0]];
  w.day += 10;
  f.promo = "lfa";
  touchRoster(w, f);
  f.amateur = false;
  f.contract = { promo: "lfa", fights: 3, left: 2, show: 6000, win: 6000, escal: 600, start: w.day, end: w.day + 700, champClause: false, signBonus: 0 };
  for (const k of Object.keys(f.attrs) as (keyof typeof f.attrs)[]) f.attrs[k] = Math.max(f.attrs[k], 14.6);
  f.rec = { ...f.rec, w: 9, l: 0 };
  f.streak = 9;
  w.promos.lfa.champs.FLY = f.id;
  const reign = { fighter: f.id, promo: "lfa" as const, div: "FLY" as const, won: w.day - 500, defenses: 3, how: "won" };
  w.promos.lfa.reigns.push(reign);
  for (let m = 0; m < 6; m++) withRng(w, (rng) => careerInterest(w, rng));
  const direct = w.career.contractOffers.some((o) => o.promo === "ufc");
  for (const o of w.career.contractOffers) if (o.status === "open") rejectContract(w, o.id);
  // Two weeks of a season, eight and nine weeks out.
  const weeks: MMAEvent[] = [0, 1].map((k) => ({ id: `ev-ui-dwcs-${k}`, promo: "dwcs", name: `Contender Series S99, Week ${k + 1}`, day: w.day + 56 + k * 7, city: "Las Vegas", country: "US", venue: "Meta APEX", kind: "tryout", number: k + 1, bouts: [], status: "planned" }));
  for (const e of weeks) {
    w.events[e.id] = e;
    w.upcoming.push(e.id);
  }
  w.upcoming.sort((a, b) => w.events[a].day - w.events[b].day);
  for (let k = 0; k < 4 && !w.career.fc[f.id].tryout; k++) withRng(w, (rng) => tryoutInvites(w, rng));
  const inv = w.inbox.find((m) => m.ref?.startsWith("tryout:") && m.fighter === f.id);
  if (direct) fail("a regional champion with three defences was signed by the UFC without the Contender Series");
  else if (!inv || !inv.actions?.some((a) => a.id === "tryout:yes")) fail("a regional champion with three defences got no Contender Series invitation");
  else {
    answer(w, inv.id, "tryout:yes");
    const t = w.career.fc[f.id].tryout!;
    const ev = t.ev ? w.events[t.ev] : undefined;
    setWorld(w);
    const page = renderToString(<Contracts id={f.id} />).replace(/<!-- -->/g, "");
    if (ev) withRng(w, (rng) => buildCard(w, rng, ev));
    const b = f.booked ? w.bouts[f.booked] : undefined;
    if (!ev || !b || b.ev !== ev.id || b.pending) fail("an accepted Contender Series invitation wasn't booked when the card was made");
    else if (!page.includes("Contender Series") || !page.includes(ev.name)) fail("the Contracts page doesn't show the Contender Series week");
    else {
      cancelBout(w, b, "check");
      reign.defenses = 5;
      let note = "";
      for (let m = 0; m < 10 && !note; m++) {
        for (const o of w.career.contractOffers) if (o.status === "open") rejectContract(w, o.id);
        for (const o of w.career.contractOffers) if (o.promo === "ufc") note = o.note ?? "";
        if (!note) withRng(w, (rng) => careerInterest(w, rng));
        for (const o of w.career.contractOffers) if (o.promo === "ufc") note = o.note ?? "";
      }
      if (!note.includes("doesn't need the Contender Series")) fail("a regional champion with five defences wasn't signed by the UFC straight away");
      else console.log(`The Contender Series: three LFA defences brought an invitation, not a contract, and ${ev.name} was booked once said yes; five brought the UFC's call ("${note}")`);
    }
  }
}

// Ranked at two weights: a bantamweight who beats the featherweight #8 is ranked at
// featherweight too, in that place; the matchmaker offers fights at either weight; and
// moving up keeps the place.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const w = createWorld(roster, { name: "UI", seed: 88, mode: "fighter", difficulty: "normal", takeover: "ufc-bilal-hasan" });
  const me = w.fighters[w.career.fighters[0]];
  me.div = "BW";
  touchRoster(w, me);
  me.booked = null;
  w.day += 10;
  updateRankings(w, "ufc");
  const eighth = w.fighters[(w.promos.ufc.ranks.FW ?? [])[7]];
  const ev = w.upcoming.map((id) => w.events[id]).find((e) => e.promo === "ufc" && e.status === "planned")!;
  eighth.booked = null;
  const keep = { ...me.attrs };
  for (const k of Object.keys(me.attrs) as (keyof typeof me.attrs)[]) me.attrs[k] = 20;
  const b = makeBout(w, ev, me, eighth, "regular", { div: "FW" });
  // The check is the place at the second weight, not the fight: an all-20 fighter still loses one in fourteen, so it's played until he wins.
  let out = quickSim(w, b);
  for (let t = 1; t < 7 && out.winner !== "a"; t++) out = simulate(fightInputFor(w, b, new Rng(t), t, true));
  withRng(w, (rng) => applyResult(w, rng, b, out));
  Object.assign(me.attrs, keep);
  updateRankings(w, "ufc", ["FW", "BW"]);
  const there = rankIn(w, me, "ufc", "FW");
  setWorld(w);
  const page = renderToString(<Rankings />).replace(/<!-- -->/g, "");
  const home = renderToString(<Home />).replace(/<!-- -->/g, "");
  if (out.winner !== "a") fail("the check's bantamweight lost the fight at featherweight");
  else if (!there || there > 9 || (rankOf(w, eighth) ?? 99) <= there) fail(`beating the featherweight #8 ranked a bantamweight ${there ? `#${there}` : "nowhere"} at featherweight (the beaten one #${rankOf(w, eighth)})`);
  else if (!w.inbox.some((m) => m.subject.startsWith("Ranked at featherweight")) || !w.news.some((n) => n.text.includes("is ranked at featherweight too"))) fail("no news or word to the player of the place at the second weight");
  else if (!page.includes("ranked here too after a win at featherweight") || !home.includes(`#${there} at featherweight`)) fail("the Rankings page or Home doesn't show the place at the second weight");
  else {
    let atFw = 0;
    let said = false;
    const evs = w.upcoming.map((id) => w.events[id]).filter((e) => e.promo === "ufc" && e.status === "planned" && e.day > w.day + 40).slice(0, 8);
    for (const e of evs) {
      me.booked = null;
      me.lastFight = e.day - 160;
      const fo = withRng(w, (rng) => offerFight(w, rng, e, me));
      if (!fo) continue;
      if (fo.div === "FW") {
        atFw++;
        said = said || w.inbox.some((m) => m.ref === fo.id && m.body.includes(`where you're ranked #`));
      }
      const bt = Object.values(w.bouts).find((x) => x.pending === fo.id);
      if (bt) cancelBout(w, bt, "check");
      fo.status = "withdrawn";
    }
    me.booked = null;
    const moved = moveDivision(w, me, "FW");
    const after = rankOf(w, me);
    if (!atFw || !said) fail(`ranked at featherweight, the bantamweight got ${atFw} featherweight offers in ${evs.length}${atFw && !said ? ", and none said where they're ranked" : ""}`);
    else if (!after) fail(`moving up to featherweight lost the place won there (${moved})`);
    else console.log(`Two weights: beating the featherweight #8 ranked a bantamweight #${there} there (the beaten one now #${rankOf(w, eighth)}); ${atFw} of ${evs.length} offers came at featherweight; moving up kept #${after}`);
  }
}

// A champion from a bigger stage goes straight to a title fight: a UFC champion with
// twelve defences who walks out and signs with the PFL meets the PFL champion first
// (Cris Cyborg's Bellator debut was for the belt), computer-run or the player's own.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const base = { first: "Arr", surname: "Ival", sex: "M" as const, country: "BR", div: "LW" as const, age: 24, height: 70, reach: 72, stance: "orthodox" as const, art: "bjj" as const, talent: "prospect" as const, start: "debut" as const };
  {
    const w = createWorld(roster, { name: "UI", seed: 21, mode: "fighter", difficulty: "normal", created: base });
    skipDays(w, 30);
    const f = w.fighters[w.promos.ufc.champs.WFLY!];
    const r = [...w.promos.ufc.reigns].reverse().find((x) => x.fighter === f.id && x.lost === undefined);
    if (r) r.defenses = 12;
    f.booked = null;
    release(w, f, "", "walks out");
    withRng(w, (rng) => signTo(w, f, "pfl", rng));
    let first = "";
    let regular = 0;
    for (const id of w.upcoming) {
      const ev = w.events[id];
      if (ev.promo !== "pfl" || ev.status !== "planned") continue;
      w.day = Math.max(w.day, ev.day - 56);
      f.lastFight = Math.min(f.lastFight ?? w.day - 200, w.day - 200);
      withRng(w, (rng) => buildCard(w, rng, ev));
      for (const bid of ev.bouts) {
        const b = w.bouts[bid];
        if (b.a !== f.id && b.b !== f.id) continue;
        if (b.kind === "title" || b.kind === "vacant") first = `${ev.name}, ${b.kind === "title" ? "for the title" : "for the vacant title"}, against ${w.fighters[b.a === f.id ? b.b : b.a].surname}`;
        else regular++;
      }
      if (first || regular) break;
    }
    if (w.promos.pfl.contender.WFLY !== f.id && !first) fail("a UFC champion signing with the PFL wasn't named its number one contender");
    else if (!first || regular) fail(`a UFC champion with 12 defences started in the PFL with ${regular} ordinary fight${regular === 1 ? "" : "s"}`);
    else if (!w.news.some((n) => n.text.includes("goes straight to a title fight"))) fail("no news of the champion going straight to a title fight");
    else console.log(`A champion from a bigger stage: ${f.first} ${f.surname} walked out on the UFC (12 defences), and her first PFL fight is ${first}`);
  }
  {
    const probe = createWorld(roster, { name: "UI", seed: 22, mode: "fighter", difficulty: "normal", created: base });
    const w = createWorld(roster, { name: "UI", seed: 22, mode: "fighter", difficulty: "normal", takeover: probe.promos.ufc.champs.WFLY! });
    const f = w.fighters[w.career.fighters[0]];
    skipDays(w, 30);
    const r = [...w.promos.ufc.reigns].reverse().find((x) => x.fighter === f.id && x.lost === undefined);
    if (r) r.defenses = 12;
    f.booked = null;
    // A UFC deal without the champion's clause: when it's done, the champion can walk.
    f.contract = { ...f.contract!, left: 0, champClause: false };
    withRng(w, (rng) => careerInterest(w, rng));
    for (const o of w.career.contractOffers.filter((x) => x.status === "open")) rejectContract(w, o.id);
    const pfl = withRng(w, (rng) => makeContractOffer(w, rng, f, "pfl", {}));
    if (pfl) withRng(w, (rng) => signContract(w, rng, pfl.id));
    const told = w.inbox.some((m) => m.subject === "Straight to a title fight" && m.fighter === f.id);
    let offer = "";
    let waited = 0;
    for (const id of w.upcoming) {
      const ev = w.events[id];
      if (ev.promo !== "pfl" || ev.status !== "planned" || ev.day < w.day + 25) continue;
      f.lastFight = ev.day - 200;
      const fo = withRng(w, (rng) => offerFight(w, rng, ev, f));
      if (fo) {
        offer = fo.kind === "title" || fo.kind === "vacant" ? `${ev.name}, ${fo.kind}, against ${w.fighters[fo.opp].surname}` : `an ordinary fight against ${w.fighters[fo.opp].surname}`;
        break;
      }
      waited++;
    }
    if (f.promo !== "pfl" || !waitingForTitle(w, f) && !offer) fail("the player's UFC champion didn't sign with the PFL as its number one contender");
    else if (!told) fail("the player wasn't told the PFL title fight comes first");
    else if (!offer.includes("title")) fail(`the player's UFC champion was first offered ${offer || "nothing"} in the PFL`);
    else console.log(`The player's UFC champion turned the UFC down, signed with the PFL and was first offered ${offer}${waited ? ` (after ${waited} card${waited === 1 ? "" : "s"} waiting for the champion)` : ""}`);
  }
}

// Gyms: one City Kickboxing (the fighter the data listed at "The Fight Centre & City
// Kickboxing" trains there), no two gyms with the same name, New England in America,
// an old save's duplicates merged on load, and the Training page's gym panel naming
// the training partners.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const w = createWorld(roster, { name: "UI", seed: 92, mode: "fighter", difficulty: "normal", created: { first: "Gym", surname: "Check", sex: "M", country: "NZ", div: "LW", age: 24, height: 70, reach: 72, stance: "orthodox", art: "kickboxing", talent: "prospect", start: "debut" } });
  const names = Object.values(w.gyms).map((g) => g.name.toLowerCase());
  const cityKb = Object.values(w.gyms).filter((g) => g.name.toLowerCase().includes("city kickboxing"));
  const ben = Object.values(w.fighters).find((f) => f.first === "Ben" && f.surname === "Johnston");
  const ne = Object.values(w.gyms).find((g) => g.name === "New England Cartel");
  if (new Set(names).size !== names.length) fail(`${names.length - new Set(names).size} gym names are used twice in a new world`);
  else if (cityKb.length !== 1 || (ben && ben.gym !== cityKb[0].id)) fail(`City Kickboxing is listed ${cityKb.length} times (${cityKb.map((g) => g.name).join(", ")})`);
  else if (!ne || ne.country !== "US") fail("New England Cartel isn't in the United States");
  else {
    // A save from before: the duplicate listing and a made-up gym's twin come back, and loading merges them.
    const me = w.fighters[w.career.fighters[0]];
    const kb = cityKb[0];
    w.gyms["gym-real-308"] = { ...kb, id: "gym-real-308", name: "The Fight Centre & City Kickboxing" };
    const moved = Object.values(w.fighters).find((f) => f.gym === kb.id && f.id !== me.id)!;
    moved.gym = "gym-real-308";
    touchRoster(w, moved);
    const made = Object.values(w.gyms).find((g) => !g.real)!;
    w.gyms["gym-twin"] = { ...made, id: "gym-twin" };
    repair(w);
    const after = Object.values(w.gyms).map((g) => g.name.toLowerCase());
    if (w.gyms["gym-real-308"] || moved.gym !== kb.id) fail("loading an old save didn't merge the second City Kickboxing listing");
    else if (new Set(after).size !== after.length) fail("loading an old save left two gyms with the same name");
    else {
      me.gym = kb.id;
      touchRoster(w, me);
      touch(w);
      setWorld(w);
      const page = pageAt("/training?tab=gym", <Training />);
      const mates = trainingPartners(w, me).map((x) => x.surname);
      if (!page.includes("Training partners") || !mates.length || !page.includes(mates[0])) fail("the gym panel doesn't name the training partners");
      else console.log(`Gyms: ${Object.values(w.gyms).filter((g) => g.real).length} real gyms, no name twice; City Kickboxing once (${gymMembers(w, kb.id).length} fighters, training partners ${mates.slice(0, 3).join(", ")}); an old save's second listing and a made-up twin were merged and renamed on load`);
    }
  }
}

// Watching a fight: a fight left mid-way (another page, or a reload) picks up at the same
// exchange, a fight that ended before the save is the same fight on the way back, the result
// goes in the books once, and no second simulation can replace it (a TKO stayed a TKO).
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const disk = new Map<string, string>();
  const was = g.localStorage;
  g.localStorage = { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, String(v)), removeItem: (k: string) => void disk.delete(k) };
  const lw = createWorld(roster, { name: "UI", seed: 93, mode: "fighter", difficulty: "normal", takeover: "ufc-ilia-topuria" });
  let ev: MMAEvent | null = null;
  for (let k = 0; k < 300 && !(ev = fightNight(lw)); k++) {
    const r = advance(lw, 7);
    if (r.stop?.kind === "decision") autoAnswer(lw);
  }
  if (!ev) fail("no fight night came for the live-fight check");
  else {
    setWorld(lw);
    openFightNight(lw, ev);
    const b = ev.bouts.map((id) => lw.bouts[id]).find((x) => x.awaiting)!;
    const mine: 0 | 1 = lw.fighters[b.a].ctrl ? 0 : 1;
    // Someone at the screen: answers most calls (some the corner's way, some not), lets the rest
    // go, shouts now and then, and changes the plan and the corner's minute between rounds.
    const drive = (s: FightSim, seed: number, stop: (s: FightSim) => boolean) => {
      const r = new Rng(seed);
      let n = 0;
      while (!s.over && !stop(s) && n++ < 20000) {
        if (s.between) {
          s.corner(mine, r.chance(0.5) ? "recover" : "head");
          if (r.chance(0.6)) s.setPlan(mine, { ...s.s[mine].base, tempo: Math.max(-2, Math.min(2, s.s[mine].base.tempo + (r.chance(0.5) ? 1 : -1))) });
          s.nextRound();
          continue;
        }
        s.step();
        const adv = s.liveAdvice(mine, 0.7);
        if (adv && r.chance(0.75)) s.answer(mine, adv, r.int(0, adv.options.length - 1), r.chance(0.8) ? "you" : "instinct", true);
        if (r.chance(0.015)) s.act(mine, r.chance(0.5) ? "push" : "jab");
        if (r.chance(0.01)) s.clearShout(mine, "pace");
        s.cornerFeedback(mine);
      }
    };
    const snap = (s: FightSim) => JSON.stringify({ steps: s.steps, round: s.round, t: s.t, pos: s.pos, between: s.between, over: s.over, log: s.log, cards: s.cards, calls: s.calls, side: s.s.map((x) => [x.sta, x.head, x.body, x.legs, x.stun, x.cut, x.read, x.shouts, x.plan, x.rs]) });
    const res = (o: { winner: string | null; method: string; detail: string; round: number; time: number; log?: unknown[] }) => `${o.winner} ${o.method} ${o.detail} R${o.round} ${o.time}s, ${o.log?.length} lines`;
    // A fight still going in round 2 (some end in the first minute; the choices change that).
    let A = liveFight(lw, b);
    for (let seed = 11; seed < 90; seed++) {
      dropLive(lw, b);
      A = liveFight(lw, b);
      drive(A, seed, (s) => s.round >= 2 && s.t > 100);
      if (!A.over) break;
    }
    keepLive(lw, b);
    const tapeKb = Math.round([...disk.values()].join("").length / 102.4) / 10;
    // A reload: memory is gone, the tape on disk rebuilds the fight.
    forgetLiveFights();
    const B = liveFight(lw, b);
    const html = renderToString(<FightNight />).replace(/<!-- -->/g, "");
    // "Simulate the rest" from that point, twice from the tape: one result.
    const kept = JSON.parse(disk.get(`mma.live.${lw.id}`) ?? "{}")[b.id];
    const fresh = () => FightSim.replay({ ...kept.input, a: lw.fighters[b.a], b: lw.fighters[b.b] }, kept.tape);
    const oc = fresh().playOut(mine, 0.7, false, true);
    const od = fresh().playOut(mine, 0.7, false, true);
    if (A.over) fail("every try at the live fight ended before round 2");
    else if (B === A || snap(B) !== snap(A)) fail(`a reload mid-fight didn't rebuild the same fight (step ${A.steps} vs ${B.steps}, ${A.log.length} vs ${B.log.length} lines)`);
    else if (!html.includes("Resume the fight") || !html.includes("waited for you")) fail("the fight-night screen didn't open the fight under way, paused");
    else if (res(oc) !== res(od)) fail(`simulating the rest of a fight under way gave two results: ${res(oc)} / ${res(od)}`);
    else {
      drive(A, 12, () => false);
      drive(B, 12, () => false);
      const oa = A.outcome();
      const ob = B.outcome();
      // The fight ends, and the page reloads before the save: the same fight, over.
      keepLive(lw, b);
      forgetLiveFights();
      const E = liveFight(lw, b);
      const sameEnd = E.over ? res(E.outcome()) : "not over";
      if (res(oa) !== res(ob)) fail(`the fight picked up after a reload ended differently: ${res(oa)} / ${res(ob)}`);
      else if (sameEnd !== res(ob)) fail(`a finished fight rebuilt from its tape isn't the same: ${res(ob)} / ${sameEnd}`);
      else {
        const first = resolvePlayerBout(lw, b, ob);
        const again = resolvePlayerBout(lw, b, quickSim(lw, b));
        const kept = b.res ? `${b.res.method} R${b.res.round} ${b.res.time}` : "none";
        tidyLive(lw);
        // Only the tapes: the last career's id sits in storage too, for a reload.
        const tapes = () => [...disk.keys()].filter((k) => k.startsWith("mma.live.")).length;
        const tapeKept = tapes() > 0;
        dropLive(lw, b);
        // Back from the menu: the card is in the books with the fight that was watched.
        forgetLiveFights();
        const back = renderToString(<FightNight />).replace(/<!-- -->/g, "").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
        if (!first || again) fail(`the fight went in the books ${first ? (again ? "twice" : "once") : "never"}`);
        else if (kept !== `${ob.method} R${ob.round} ${ob.time}`) fail(`the result changed after it was in the books: ${kept} instead of ${ob.method} R${ob.round} ${ob.time}`);
        else if (!tapeKept || tapes()) fail(`the tape ${tapeKept ? "outlived its save" : "went before the save"}`);
        else if (fightNight(lw) || !back.includes("in the books") || !back.includes(methodPhrase(ob.method, ob.detail))) fail("back on the fight-night page, the card isn't in the books with the watched result");
        else if (JSON.stringify(A.wp) !== JSON.stringify(B.wp) || A.wp.length < 5 || A.wp.some(([, q]) => q < 0 || q > 1) || ![0, 0.5, 1].includes(A.wp[A.wp.length - 1][1])) fail(`the chance-to-win line: ${A.wp.length} points, rebuilt ${JSON.stringify(A.wp) === JSON.stringify(B.wp) ? "the same" : "differently"}, ending at ${A.wp[A.wp.length - 1]?.[1]}`);
        else console.log(`Live fight: left in round 2 and rebuilt from a ${tapeKb} KB tape at the same exchange (${B.steps} exchanges, ${B.log.length} lines); chance-to-win line of ${A.wp.length} points, the same rebuilt; finished the same either way (${res(ob)}), in the books once, a second simulation refused`);
      }
    }
  }
  g.localStorage = was;
}

// Rankings: full lists. A division ranks its size (fifteen in the UFC, ten below it, a
// top five in a regional women's division) whenever the roster has the fighters; new
// signings fill the open places only below everyone who has fought there (marked as
// debuts); and a save whose lists were left short is filled when it loads.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const w = fw;
  setWorld(w);
  const sizes = `${rankSizeOf("ufc", "LW")}/${rankSizeOf("pfl", "WFLY")}/${rankSizeOf("eternal", "WW")}/${rankSizeOf("eternal", "WSW")}`;
  let short = 0;
  let order = 0;
  let fresh = 0;
  let divs = 0;
  let freshDiv: { promo: PromoId; d: DivisionId } | null = null;
  for (const id of PROMO_IDS) {
    if (!PROMOTIONS[id].rankSize) continue;
    updateRankings(w, id);
    const ps = w.promos[id];
    for (const d of PROMOTIONS[id].divisions) {
      divs++;
      const pool = rosterOf(w, id, d).filter((f) => f.status === "active" && f.id !== ps.champs[d] && f.id !== ps.interim[d]);
      const list = (ps.ranks[d] ?? []).filter((x) => x !== ps.interim[d]);
      if (list.length < Math.min(rankSizeOf(id, d), pool.length)) short++;
      let seen = false;
      for (const x of list) {
        const f = w.fighters[x];
        const isNew = f.div === d && f.joined > w.start && fightsInPromo(w, f, id) === 0;
        if (isNew) {
          seen = true;
          fresh++;
          if (!freshDiv && id !== "ufc" && id !== "pfl") freshDiv = { promo: id, d };
        } else if (seen) order++;
      }
    }
  }
  // A save from before: three places left open in a regional list; loading fills them, keeping the arrows.
  const ps = w.promos.eternal;
  const full = (ps.ranks.WW ?? []).slice();
  ps.ranks.WW = full.slice(0, Math.max(0, full.length - 3));
  const prev = (ps.prevRanks.WW ?? []).slice();
  w.fixv = undefined;
  repair(w);
  const refilled = (ps.ranks.WW ?? []).length;
  const page = freshDiv ? renderToString(<Rankings promo={freshDiv.promo} div={freshDiv.d} />).replace(/<!-- -->/g, "") : "";
  const women = renderToString(<Rankings promo="eternal" div="WSW" />).replace(/<!-- -->/g, "");
  if (sizes !== "15/10/10/5") fail(`ranking sizes (UFC LW / PFL WFLY / Eternal WW / Eternal WSW) are ${sizes}, not 15/10/10/5`);
  else if (short) fail(`${short} of ${divs} rankings are shorter than their roster allows`);
  else if (order) fail(`${order} fighters who have fought here are ranked below a new signing yet to debut`);
  else if (refilled !== full.length || JSON.stringify(ps.prevRanks.WW ?? []) !== JSON.stringify(prev)) fail(`loading didn't fill a short list (${refilled} of ${full.length}) or lost its arrows`);
  else if (freshDiv && !page.includes(">Debut<")) fail("a new signing in an open place isn't marked as a debut on the rankings page");
  else if (!women.includes("ranked to 5")) fail("a regional women's division doesn't say it ranks a top five");
  else console.log(`Rankings: ${divs} divisions all as full as their rosters allow (sizes ${sizes}); ${fresh} new signings in open places, all below the fighters who have fought there; a short list from an old save refilled on load (${refilled})`);
}

// The amateur scene and the agency's reach (career/pitching.ts, world/championships.ts,
// world/amateur.ts, career/promises.ts, world/agencies.ts, world/needs.ts):
// - a year of championships: every circuit's, GAMMA's and IMMAF's brackets done, medals
//   given, amateur rankings at every weight (women's bantamweight too), no elbows in
//   amateur fights;
// - real amateur pedigrees: Raul Rosas Jr.'s youth world gold, Robelis Despaigne an Olympian;
// - pitching: a regional client pitched to the PFL and the UFC, the log, the wait between
//   calls; a bidding war's offers; the PFL's right to match; promises; specialists;
// - an old save (format 8) gains the amateur rankings, the other agencies and the needs.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const y = yearDone ?? fw;
  const am = y.am ?? [];
  const kinds = new Set(am.filter((t) => t.year === 2027).map((t) => t.kind));
  const undone = am.filter((t) => t.year === 2027 && !t.done).length;
  const medals = Object.values(y.fighters).reduce((n, f) => n + (f.medals ?? []).filter((m) => !m.real && m.year === 2027).length, 0);
  const elbows = Object.values(y.bouts).filter((b) => b.status === "done" && b.res && PROMOTIONS[b.promo].tier === "amateur" && /elbow/i.test(b.res.detail ?? "")).length;
  const lists = Object.values(y.amRanks ?? {}).flatMap((x) => Object.entries(x ?? {}));
  const wbw = lists.filter(([d, l]) => d === "WBW" && (l?.length ?? 0) > 0).length;
  const rosas = y.fighters["ufc-raul-rosas-jr"];
  const despaigne = y.fighters["ufc-robelis-despaigne"];
  if (!kinds.has("continental") || !kinds.has("worlds") || !kinds.has("gamma")) fail(`2027's championships are missing some (${[...kinds].join(", ")})`);
  else if (undone) fail(`${undone} of 2027's brackets never finished`);
  else if (medals < 100) fail(`only ${medals} medals given in 2027`);
  else if (elbows) fail(`${elbows} amateur fights ended with elbows`);
  else if (wbw < 4) fail(`women's bantamweight is ranked on only ${wbw} amateur circuits`);
  else if (!rosas?.medals?.some((m) => m.real && m.color === "gold") || despaigne?.pedigree?.level !== "olympic") fail("the real amateur medals and pedigrees are missing (Rosas Jr., Despaigne)");
  else console.log(`Amateur: 2027's ${am.filter((t) => t.year === 2027).length} brackets all done (${[...kinds].join(", ")}), ${medals} medals, ${lists.length} ranked lists (${wbw} at women's bantamweight), no elbows in amateur fights; medal table led by ${medalTable(y)[0]?.country}; Rosas Jr. and Despaigne carry their real pedigrees`);

  // The amateur lists go by the record first and head to head, as the professional ones do:
  // a winner moves above the fighter beaten. A 1-1 newcomer used to sit at number two above
  // the number nine who had just beaten him, and beating the number two didn't take his
  // place. Every ranked amateur has a win, the lists are the plan's, and in every fight
  // after which neither man fought again, the winner is ranked above the loser.
  {
    const plan = amRankPlan(y);
    updateAmRanks(y);
    let lists = 0;
    let noWin = 0;
    let last = 0;
    const bad: string[] = [];
    for (const p of plan) {
      const list = y.amRanks?.[p.promo]?.[p.d] ?? [];
      // The champion on top, then the rest by the rules.
      const champ = y.promos[p.promo]?.champs[p.d];
      const order = champ && p.order.includes(champ) ? [champ, ...p.order.filter((id) => id !== champ)] : p.order;
      if (list.join() !== order.slice(0, list.length).join()) bad.push(`${p.promo} ${p.d}: the list is not the plan's`);
      if (!list.length) continue;
      lists++;
      for (const id of list) if (y.fighters[id].am.w < 1) noWin++;
      const at = new Map(p.order.map((id, k) => [id, k]));
      const meetings = amMeetings(y, p.scored);
      meetings.forEach((m, k) => {
        const later = meetings.slice(k + 1).some((n) => n.day > m.day && (n.win === m.win || n.lose === m.win || n.win === m.lose || n.lose === m.lose));
        if (later || m.lose === champ) return;
        last++;
        if (at.get(m.win)! > at.get(m.lose)!) bad.push(`${y.fighters[m.lose].surname} (${amRecordText(y.fighters[m.lose])}) above ${y.fighters[m.win].surname}, who beat him last`);
      });
    }
    if (noWin) fail(`${noWin} ranked amateurs have no win`);
    else if (bad.length) fail(`amateur lists: ${bad.slice(0, 3).join("; ")}`);
    else console.log(`Amateur lists: ${lists} lists, every ranked amateur with a win, and in all ${last} last meetings between ranked amateurs the winner is above the loser`);
  }

  // A bracket fight can't end level: at the amateur championships (IMMAF's rules) and at
  // Road to UFC, a draw after three rounds goes to an extra round, scored on its own, and
  // someone always goes through. Every bracket fight of the year either has a winner or
  // ended early (a technical draw, a no contest); straight from the engine, fights under
  // tournament rules never go to the cards a draw (amateur rules, and three five-minute
  // rounds as at Road to UFC), while the same fights under ordinary rules still can. Title
  // fights and every other fight keep the draw.
  {
    const done = Object.values(y.bouts).filter((b) => (b.am || b.rtu) && b.status === "done" && b.res);
    const level = done.filter((b) => b.res!.method === "DRAW" && !b.res!.detail.startsWith("Technical"));
    const extra = done.filter((b) => b.res!.ot);
    const outside = Object.values(y.bouts).filter((b) => !b.am && !b.rtu && !b.gp && b.res?.ot).length;
    const pairsOf = (pool: Fighter[]) => {
      const out: [Fighter, Fighter][] = [];
      for (const d of new Set(pool.map((f) => f.div))) {
        const list = pool.filter((f) => f.div === d);
        for (let k = 0; k + 1 < list.length; k += 2) out.push([list[k], list[k + 1]]);
      }
      return out.slice(0, 500);
    };
    const amPairs = pairsOf(Object.values(y.fighters).filter((f) => f.amateur && f.status === "active"));
    const proPairs = pairsOf(Object.values(y.fighters).filter((f) => !f.amateur && f.status === "active" && f.promo && PROMOTIONS[f.promo].tier === "regional"));
    let draws = 0;
    let tied = 0;
    let ot = 0;
    let badOt = 0;
    let text = "";
    const run = (pairs: [Fighter, Fighter][], base: { rounds: number; roundSec: number; tier: number; amateur: boolean }, seed: number) =>
      pairs.forEach(([a, b], i) => {
        const input = { a, b, div: a.div, seed: seed + i, ...base };
        const plain = simulate(input);
        const cup = simulate({ ...input, overtime: true });
        if (plain.method === "DRAW") draws++;
        if (cup.method === "DRAW" && !cup.detail.startsWith("Technical")) tied++;
        if (cup.ot) {
          ot++;
          if (!cup.winner || cup.round !== base.rounds + 1) badOt++;
          // A technical decision ends inside the extra round, as a finish does: its round says so, not its verdict.
          if (cup.method === "DEC" && !cup.detail.startsWith("Technical") && !text) text = methodText(cup.method, cup.detail);
        }
      });
    run(amPairs, { rounds: 3, roundSec: 180, tier: 0, amateur: true }, 7000);
    run(proPairs, { rounds: 3, roundSec: 300, tier: 3, amateur: false }, 9000);
    // Draws are rare (three to seven in these fights): a set without one plays on, with new dice, until there is one to look at.
    for (let more = 1; !ot && more < 6; more++) {
      run(amPairs, { rounds: 3, roundSec: 180, tier: 0, amateur: true }, 7000 + more * 10000);
      run(proPairs, { rounds: 3, roundSec: 300, tier: 3, amateur: false }, 9000 + more * 10000);
    }
    if (level.length) fail(`${level.length} bracket fights ended a draw (${level.map((b) => `${y.fighters[b.a].surname} v ${y.fighters[b.b].surname}`).slice(0, 2).join(", ")})`);
    else if (outside) fail(`${outside} fights outside a bracket went to an extra round`);
    else if (tied) fail(`${tied} fights under tournament rules ended a draw`);
    else if (!ot || badOt) fail(`tournament rules gave ${ot} extra rounds (${badOt} without a winner in the extra round) for ${draws} ordinary draws`);
    else if (!text.endsWith("decision after an extra round")) fail(`an extra-round decision reads "${text}"`);
    else {
      if (extra.length) {
        setWorld(y);
        // A decision says "after an extra round"; a finish in it, or a technical decision, is timed in the "Extra round".
        const toCards = (b: Bout) => b.res!.method === "DEC" && !b.res!.detail.startsWith("Technical");
        const ex = extra.find(toCards) ?? extra[0];
        const page = renderToString(<EventPage id={ex.ev} />);
        if (!page.includes(toCards(ex) ? "after an extra round" : "Extra round")) fail("the event page doesn't say a bracket fight went to an extra round");
      }
      // The Road to UFC bracket marks a fight that went to an extra round (one is marked here:
      // an extra round is rare enough that a year may have none).
      // The page shows the latest season: a season drawn but not yet fought is set aside.
      const seasons = y.rtu ?? [];
      const yearOfBout = (b: Bout) => seasons.find((t) => t.id === b.rtu?.id)?.year ?? -1;
      const rbs = Object.values(y.bouts).filter((b) => b.rtu && b.status === "done" && b.res && !b.res.ot);
      const lastYear = Math.max(-1, ...rbs.map(yearOfBout));
      const rb = rbs.filter((b) => yearOfBout(b) === lastYear).sort((p, q) => q.day - p.day)[0];
      if (rb) {
        rb.res!.ot = true;
        y.rtu = seasons.filter((t) => t.year <= lastYear);
        setWorld(y);
        const html = renderToString(<PromotionPage id="rtu" />);
        y.rtu = seasons;
        delete rb.res!.ot;
        if (!html.includes("extra round")) fail("the Road to UFC bracket doesn't mark a fight that went to an extra round");
      }
      const am = done.filter((b) => b.am).length;
      console.log(`Bracket draws: none in ${done.length} bracket fights of the year (${am} at the amateur championships, ${done.length - am} at Road to UFC; ${extra.length} went to an extra round), and no extra round anywhere else; in ${amPairs.length + proPairs.length} amateur and pro fights, ${draws} ordinary draws became ${ot} extra rounds under tournament rules ("${text}")`);
    }
  }

  // Pitching, in an agency career.
  const mw2 = createWorld(roster, { name: "UI", seed: 95, mode: "manager", difficulty: "normal", agency: "Pitch Check" });
  setWorld(mw2);
  const reg = Object.values(mw2.fighters).find((f) => f.promo === "lfa" && !f.real && f.rec.w >= 7 && f.rec.l <= 3 && f.streak >= 1)!;
  addControlled(mw2, reg);
  hireRole(mw2, "liaison");
  hireRole(mw2, "lawyer");
  const targets = pitchTargets(mw2, reg);
  const pfl = readPitch(mw2, reg, "pfl", "deal");
  const ufc = readPitch(mw2, reg, "ufc", "dwcs");
  const msg = withRng(mw2, (rng) => sendPitch(mw2, rng, reg, "pfl", "deal"));
  const again = readPitch(mw2, reg, "pfl", "deal");
  const log = pitchesOf(mw2, reg);
  const page = renderToString(<Contracts id={reg.id} />).replace(/<!-- -->/g, "");
  const agencyPage = pageAt("/agency?tab=office", <Agency />) + pageAt("/agency?tab=market", <Agency />);
  if (!targets.includes("ufc") || !targets.includes("pfl") || !asksFor(mw2, reg, "ufc").includes("dwcs")) fail(`a regional client's pitch targets are wrong (${targets.join(", ")})`);
  else if (pfl.blocked || ufc.blocked || pfl.p <= 0 || !pfl.why.length) fail(`a regional client can't be pitched (${pfl.blocked ?? ufc.blocked ?? "no case"})`);
  else if (log.length !== 1 || !again.blocked) fail(`the pitch wasn't logged, or the same promotion could be called again at once (${msg})`);
  else if (!page.includes("The promotions") || !/>(Pitch|Look)</.test(page) || !agencyPage.includes("The staff") || !agencyPage.includes("The agencies")) fail("the pitch panel or the agency's new panels don't show");
  else console.log(`Pitching: ${reg.surname} to the PFL at ${Math.round(pfl.p * 100)}% (${msg.slice(0, 60)}...), to the UFC's Contender Series at ${Math.round(ufc.p * 100)}%; the next PFL call waits; the panel, the specialists and the other agencies show`);

  // A bidding war, and the PFL's right to match.
  const fa = Object.values(mw2.fighters).find((f) => !f.promo && !f.ctrl && f.status === "active" && !f.amateur && f.rec.w >= 6 && !f.real)!;
  addControlled(mw2, fa);
  let bids = 0;
  for (let k = 0; k < 6 && !bids; k++) {
    withRng(mw2, (rng) => sendAuction(mw2, rng, fa, ["pfl", "lfa", "cw", "ksw"].filter((p) => PROMOTIONS[p as PromoId].divisions.includes(fa.div)) as PromoId[]));
    bids = mw2.career.contractOffers.filter((o) => o.fighter === fa.id && o.status === "open" && o.auction).length;
    mw2.day += 100;
  }
  const pflDeal = Object.values(mw2.fighters).find((f) => f.promo === "pfl" && !f.ctrl && f.contract && !f.real)!;
  addControlled(mw2, pflDeal);
  pflDeal.contract = { ...pflDeal.contract!, matchRight: true, left: 1 };
  const rival = withRng(mw2, (rng) => makeContractOffer(mw2, rng, pflDeal, "ufc", { approach: true, note: "check" }));
  if (rival) { rival.show = Math.round(rival.show * 0.5); rival.win = rival.show; }
  const matched = rival ? withRng(mw2, (rng) => signContract(mw2, rng, rival.id)) : "";
  hireRole(mw2, "scout");
  const roleCost = rolesCost(mw2.career.agency);
  const promised = makePromise(mw2, reg, "active");
  if (!bids) fail("a bidding war never brought an offer");
  else if (!/match/i.test(matched) || pflDeal.promo !== "pfl") fail(`the PFL's right to match didn't keep the fighter (${matched})`);
  else if (roleCost !== 2800 + 3500 + 4000) fail(`the specialists cost ${roleCost} a month`);
  else if (!/Promised/.test(promised) || !(mw2.career.promises ?? []).length) fail(`a promise couldn't be made (${promised})`);
  else console.log(`Agency: a bidding war brought ${bids} offers; the PFL matched the UFC for ${pflDeal.surname} ("${matched.slice(0, 50)}..."); specialists ${roleCost}/month; a promise made; ties with the PFL ${Math.round(ties(mw2, "pfl"))}`);
  monthlyPromises(mw2);

  // An old save gains the new state.
  const old = JSON.parse(JSON.stringify(mw2));
  old.v = 8;
  delete old.amRanks;
  delete old.agencies;
  delete old.needs;
  const back = migrate(old, roster);
  if (back.v !== SAVE_VERSION || !back.amRanks || !(back.agencies ?? []).length || !back.needs) fail("an old save didn't gain the amateur rankings, the other agencies or the needs");
  else console.log(`Save format 9: an old save gains ${Object.keys(back.amRanks).length} circuits' rankings, ${back.agencies!.length} agencies and ${visibleNeeds(back).length} needs`);
}

// A short-notice call from a bigger promotion is a one-fight deal at the call's purse, and the
// contract is talked over after the fight: won, the full deal; lost after making a fight of it, a
// deal still; knocked out in the first round, free agency. Nothing is settled before three days.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const usd0 = (x: number) => `$${Math.round(x).toLocaleString("en-US")}`;
  const w = createWorld(roster, { name: "UI", seed: 93, mode: "fighter", difficulty: "normal", created: { first: "Step", surname: "In", sex: "M", country: "US", div: "LW", age: 26, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent: "prospect", start: "regional" } });
  const f = w.fighters[w.career.fighters[0]];
  for (const o of w.career.fightOffers.filter((x) => x.fighter === f.id && x.status === "open")) declineFight(w, o.id, true);
  const ev = Object.values(w.events).filter((e) => e.promo === "ufc" && e.status !== "done" && e.day - w.day >= 6).sort((a, b) => a.day - b.day)[0];
  const b = ev && ev.bouts.map((id) => w.bouts[id]).find((x) => x?.status === "booked" && x.kind === "regular" && !x.pending);
  if (!ev || !b) fail("no UFC fight to step into");
  else {
    // As the matchmaker's call does it (world/matchmaking.ts callPlayer).
    const out = b.a;
    const stay = w.fighters[b.b];
    const days = ev.day - w.day;
    w.fighters[out].booked = null;
    if (f.booked && w.bouts[f.booked]) cancelBout(w, w.bouts[f.booked], "test");
    f.booked = null;
    Object.assign(b, { a: f.id, div: f.div, replaced: out, sub: f.id, notice: days, shortNotice: true });
    f.booked = b.id;
    const offer = withRng(w, (rng) => offerFight(w, rng, ev, f, stay, b.kind, true, b, { notice: days, debut: "ufc", replaced: out }));
    const msg = offer && w.inbox.find((m) => m.ref === offer.id);
    if (!offer || !msg) fail("the late call wasn't made");
    else {
      const said = `${msg.body} ${(msg.facts ?? []).map((x) => `${x.k}: ${x.v}`).join("; ")}`;
      if (!/one-fight deal/.test(msg.body) || !(msg.facts ?? []).some((x) => x.k === "Deal")) fail(`the call doesn't say it's a one-fight deal (${said.slice(0, 160)})`);
      acceptFight(w, offer.id);
      const c = f.contract;
      if (f.promo !== "ufc" || !c || c.fights !== 1 || !c.trial || !c.stepIn || c.show !== offer.show || c.win !== offer.win) fail(`taking the call didn't sign a one-fight UFC deal at its purse (${f.promo}, ${JSON.stringify(c)})`);
      // The fight, as each way it can go; then the days after.
      const after = (winner: "me" | "them", method: string, round: number, wait: number) => {
        const x = structuredClone(w);
        const me = x.fighters[f.id];
        const bout = x.bouts[b.id];
        bout.status = "done";
        bout.res = { winner: winner === "me" ? "a" : "b", method, detail: "", round, time: 150 } as never;
        me.booked = null;
        x.fighters[stay.id].booked = null;
        if (!me.bouts.includes(bout.id)) me.bouts.push(bout.id);
        me.lastFight = bout.day;
        me.contract!.left = 0;
        me.streak = winner === "me" ? 1 : -1;
        x.day = bout.day + wait;
        withRng(x, (rng) => trialDeals(x, rng));
        const deal = x.career.contractOffers.find((o) => o.fighter === me.id && o.promo === "ufc" && o.status === "open");
        return { deal, promo: me.promo, inbox: x.inbox };
      };
      const early = after("me", "DEC", 3, 1);
      const won = after("me", "DEC", 3, 3);
      const close = after("them", "DEC", 3, 3);
      const flat = after("them", "KO", 1, 3);
      if (early.deal) fail("the one-fight deal was settled the day after the fight");
      else if (!won.deal?.renewal || !/won/.test(won.deal.note ?? "")) fail(`a short-notice win brought no contract talk (${won.deal?.note})`);
      else if (!close.deal || !/counted/.test(close.deal.note ?? "")) fail(`a decision loss on short notice brought no contract talk (${close.deal?.note})`);
      else if (flat.deal || flat.promo !== null || !flat.inbox.some((m) => m.subject === "The one-fight deal is done")) fail(`a first-round knockout on short notice didn't end the deal (${flat.promo}, ${flat.deal?.note})`);
      else console.log(`Short notice: a one-fight UFC deal at ${usd0(offer.show)} + ${usd0(offer.win)}; won, "${won.deal.note}" (${won.deal.fights} fights at ${usd0(won.deal.show)}); a decision loss, "${close.deal.note}" (${usd0(close.deal.show)}); a first-round knockout, free agency`);
    }
  }
}

// A retired fighter's exhibition offer is answered as one: taking it fights the exhibition, and
// "Stay retired" stays retired (it was read as a fight offer, "no longer open" the day it came).
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const w = createWorld(roster, { name: "UI", seed: 95, mode: "fighter", difficulty: "normal", created: { first: "Old", surname: "Night", sex: "M", country: "US", div: "LW", age: 30, height: 70, reach: 72, stance: "orthodox", art: "boxing", talent: "prospect", start: "regional" } });
  const f = w.fighters[w.career.fighters[0]];
  const opp = Object.values(w.fighters).find((x) => x.id !== f.id && x.status === "retired" && x.sex === f.sex) ?? Object.values(w.fighters).find((x) => x.id !== f.id && x.div === f.div)!;
  const said: string[] = [];
  for (const action of ["exh:yes", "exh:no"]) {
    const x = structuredClone(w);
    notify(x, { kind: "offer", fighter: f.id, ref: `exh:${f.id}:${x.day}`, from: "Exhibition promoter", subject: `One more night: ${f.surname} v ${opp.surname}`, body: "An exhibition.", data: { opp: opp.id, purse: 200000 }, actions: [{ id: "exh:yes", label: "Take the exhibition", primary: true }, { id: "exh:no", label: "Stay retired" }] });
    said.push(answer(x, x.inbox[0].id, action));
  }
  if (!/^The exhibition: (won|lost|a draw)/.test(said[0])) fail(`taking the exhibition said "${said[0]}"`);
  else if (said[1] !== "Retired stays retired.") fail(`staying retired said "${said[1]}"`);
  else console.log(`Exhibition: taken, "${said[0]}"; turned down, "${said[1]}"`);
}

// A legend's comeback is at the legend's own promotion: a retired UFC great comes back to fight
// at the UFC, not to fight someone at ONE, and never cuts down a weight to do it.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const w = createWorld(roster, { name: "UI", seed: 97, mode: "fighter", difficulty: "normal", created: { first: "Back", surname: "Again", sex: "M", country: "US", div: "LW", age: 27, height: 70, reach: 72, stance: "orthodox", art: "boxing", talent: "prospect", start: "regional" } });
  const f = w.fighters[w.career.fighters[0]];
  const retire = (id: string) => {
    const x = w.fighters[id];
    if (!x) return null;
    Object.assign(x, { status: "retired", retired: w.day - 400, legacy: Math.max(x.legacy ?? 0, 90), pop: Math.max(x.pop, 60), promo: null, booked: null });
    return x;
  };
  const gaethje = retire("ufc-justin-gaethje");
  const usman = retire("ufc-kamaru-usman");
  const stage = (x: { id: string; prior?: { promo: string } }) => lastBout(w, w.fighters[x.id])?.promo ?? x.prior?.promo ?? null;
  if (!gaethje || !usman) fail("Gaethje or Usman isn't in the world");
  else {
    const seen: string[] = [];
    for (const [promo, div] of [["ufc", "LW"], ["one", "LW"], ["pfl", "LW"], ["ufc", "FW"]] as const) {
      Object.assign(f, { promo, div });
      const lg = comebackLegend(w, f);
      seen.push(`${promo} ${div}: ${lg ? `${lg.first} ${lg.surname} (${stage(lg)}, ${lg.div})` : "nobody"}`);
      if (lg && promo !== "ufc" && stage(lg) !== promo) fail(`a ${promo} fighter's legend comeback is ${lg.first} ${lg.surname}, of the ${stage(lg)}`);
      if (lg && lg.id === usman.id && div === "LW") fail("Usman would cut to lightweight for a comeback");
      if (lg && div === "FW" && lg.div !== "FW" && lg.div !== "BW") fail(`a featherweight's legend comes down from ${lg.div}`);
    }
    Object.assign(f, { promo: "ufc", div: "LW" });
    const ufc = comebackLegend(w, f);
    if (!ufc) fail(`no UFC legend for a UFC lightweight (${seen.join("; ")})`);
    else console.log(`Legend comebacks: ${seen.join("; ")}`);
  }
}

// The Development pick on the New Career screen: an early developer, a prodigy (most of the growth
// by about 23, Phenom only) or built to last (the clock that holds near 40), and a pick the talent
// doesn't allow falls back to steady. The fighter's page says which.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const make = (arc: string, talent: string) => {
    const w = createWorld(roster, { name: "UI", seed: 99, mode: "fighter", difficulty: "normal", created: { first: "Arc", surname: "Test", sex: "M", country: "US", div: "LW", age: 19, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent, start: "debut", arc } as never });
    return { w, f: w.fighters[w.career.fighters[0]] };
  };
  const prodigy = make("prodigy", "phenom");
  const lasting = make("lasting", "average");
  const notAllowed = make("prodigy", "prospect");
  const steady = make("steady", "phenom");
  if (!prodigy.f.hid.prodigy || !prodigy.f.hid.early) fail("a prodigy isn't marked a prodigy and an early developer");
  if (lasting.f.hid.aging !== "durable") fail(`built to last gives the ${lasting.f.hid.aging} clock`);
  if (notAllowed.f.hid.prodigy || notAllowed.f.hid.early) fail("a prospect picked as a prodigy is one anyway");
  if (steady.f.hid.early || steady.f.hid.prodigy || steady.f.hid.lasting) fail("a steady pick carries an early or lasting mark");
  const pf = fadeStart(prodigy.f), lf = fadeStart(lasting.f), sf = fadeStart(steady.f);
  // What the years take by 40 (a created wrestler is a late bloomer already, by style).
  const lostBy40 = (f: typeof steady.f) => { let s = 0; for (let a = 25; a < 40; a += 0.25) s += yearlyDecline(f, a) * 0.25; return s; };
  const ll = lostBy40(lasting.f), sl = lostBy40(steady.f);
  if (!(lf > sf) || ll > sl * 0.7) fail(`built to last fades at ${lf.toFixed(1)} and loses ${ll.toFixed(1)} by 40; steady ${sf.toFixed(1)}, ${sl.toFixed(1)}`);
  if (growthMonths(prodigy.f, 19) > 4 * 12 + 1 || growthMonths(prodigy.f, 19) >= growthMonths(steady.f, 19)) fail(`a prodigy of 19 grows over ${growthMonths(prodigy.f, 19).toFixed(0)} months`);
  setWorld(prodigy.w);
  const page = renderToString(<FighterPage id={prodigy.f.id} />).replace(/<!-- -->/g, "");
  if (!page.includes("Prodigy: most of the growing done by 23")) fail("the fighter page doesn't call a prodigy one");
  setWorld(lasting.w);
  const lpage = renderToString(<FighterPage id={lasting.f.id} />).replace(/<!-- -->/g, "");
  if (!lpage.includes("Built to last")) fail("the fighter page doesn't say built to last");
  console.log(`Development picks: prodigy grows ${growthMonths(prodigy.f, 19).toFixed(0)} months from 19 (steady ${growthMonths(steady.f, 19).toFixed(0)}); fades at ${pf.toFixed(1)}, built to last ${lf.toFixed(1)} (${ll.toFixed(1)} lost by 40), steady ${sf.toFixed(1)} (${sl.toFixed(1)})`);
}

// Named next for a belt at the UFC, the player's fighter gets it: the title fight (or an interim one
// with the champion out long) once both are free, with no ordinary fight and no short-notice call
// while waiting. An eliminator's winner is next; a gym mate of the champion isn't named unless the
// two have agreed to fight, and is told why.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const w = createWorld(roster, { name: "UI", seed: 1234, mode: "fighter", difficulty: "normal", created: { first: "Next", surname: "Inline", sex: "M", country: "BR", div: "BW", age: 25, height: 68, reach: 70, stance: "orthodox", art: "bjj", talent: "phenom", start: "regional", ability: "readymade" }, agency: "A" } as any);
  const me = w.fighters[w.career.fighters[0]];
  signTo(w, me, "ufc", new Rng(1));
  for (const k of Object.keys(me.attrs) as (keyof typeof me.attrs)[]) me.attrs[k] = Math.min(20, me.attrs[k] + 3);
  w.career.fc[me.id].shortNotice = true;
  me.streak = 6;
  me.lastFight = w.day - 70;
  const ps = w.promos.ufc;
  const champ = w.fighters[ps.champs.BW!];
  if (champ.gym === me.gym) me.gym = Object.values(w.gyms).find((g) => g.id !== champ.gym && !g.owner)!.id;
  ps.ranks.BW = [me.id, ...(ps.ranks.BW ?? []).filter((id) => id !== me.id)];
  ps.contender.BW = me.id;
  const start = w.day;
  const seen = new Set<string>();
  let calls = 0, belt: string | null = null, other = 0;
  for (let wk = 0; wk < 40 && !belt; wk++) {
    for (const o of w.career.fightOffers) {
      if (seen.has(o.id)) continue;
      seen.add(o.id);
      if (o.shortNotice && o.kind !== "title" && o.kind !== "interim" && o.kind !== "vacant") calls++;
    }
    play(w, 7);
    other = 0;
    for (const id of me.bouts) {
      const b = w.bouts[id];
      if (!b || b.status !== "done" || b.promo !== "ufc") continue;
      if (b.kind === "title" || b.kind === "interim") belt = b.kind;
      else other++;
    }
  }
  const weeks = Math.round((w.day - start) / 7);
  if (!belt) fail(`the named contender had no belt fight in ${weeks} weeks (${other} other fights)`);
  if (other) fail(`the named contender took ${other} ordinary fights while waiting`);
  if (calls) fail(`the named contender got ${calls} short-notice calls`);
  // An eliminator's winner, with a contender already named, is next once the slot is free.
  const w2 = createWorld(roster, { name: "UI", seed: 77, mode: "fighter", difficulty: "normal", created: { first: "Elim", surname: "Winner", sex: "M", country: "BR", div: "BW", age: 25, height: 68, reach: 70, stance: "orthodox", art: "bjj", talent: "phenom", start: "regional", ability: "readymade" }, agency: "A" } as any);
  const ps2 = w2.promos.ufc;
  const champ2 = w2.fighters[ps2.champs.BW!];
  const ranked = (ps2.ranks.BW ?? []).map((id) => w2.fighters[id]).filter((f) => f.div === "BW" && f.gym !== champ2.gym);
  const [first, second] = ranked;
  first.streak = 3;
  second.streak = 1;
  ps2.contender.BW = first.id;
  eliminatorWon(w2, { promo: "ufc", div: "BW" } as any, second);
  first.streak = -1;
  nameContenders(w2, "ufc");
  const elimNext = ps2.contender.BW === second.id;
  if (!elimNext) fail(`an eliminator's winner wasn't next once the contender lost (${ps2.contender.BW ? w2.fighters[ps2.contender.BW].surname : "nobody"} named)`);
  // The champion's gym mate on a run at the top: passed over and told, then named once both agree.
  const me3 = w2.fighters[w2.career.fighters[0]];
  signTo(w2, me3, "ufc", new Rng(2));
  me3.gym = champ2.gym;
  me3.streak = 8;
  ps2.ranks.BW = [me3.id, ...(ps2.ranks.BW ?? []).filter((id) => id !== me3.id)];
  ps2.contender.BW = null;
  nameContenders(w2, "ufc");
  if (ps2.contender.BW === me3.id) fail("the champion's gym mate was named contender without agreeing to fight");
  if (!w2.inbox.some((m) => m.ref === `matebelt:${me3.id}:${champ2.id}`)) fail("a gym mate passed over for the belt isn't told");
  me3.mateOk = champ2.id;
  champ2.mateOk = me3.id;
  ps2.contender.BW = null;
  nameContenders(w2, "ufc");
  if (ps2.contender.BW !== me3.id) fail("gym mates who agreed to fight: the contender still isn't named");
  // The champion loses the belt with a rematch earned (two defences): it goes first, the named
  // contender is told and is next, and is named once the rematch is fought.
  const later = w2.upcoming.map((id) => w2.events[id]).filter((e) => e.promo === "ufc" && e.day - w2.day > 20).sort((a, b) => a.day - b.day);
  const ev2 = later[0];
  const ev3 = later.find((e) => e.day > ev2.day + 7)!;
  const x = ranked.find((f) => f.id !== me3.id && f.id !== second.id && f.status === "active")!;
  for (const f of [champ2, x, me3]) if (f.booked && w2.bouts[f.booked]) cancelBout(w2, w2.bouts[f.booked], "test");
  const reign2 = [...ps2.reigns].reverse().find((r) => r.fighter === champ2.id && r.div === "BW" && !r.interim);
  if (reign2) reign2.defenses = 2;
  const settle = (ev: typeof ev2, champ: typeof x, challenger: typeof x, winner: typeof x) => {
    const b = makeBout(w2, ev, champ, challenger, "title");
    const out = quickSim(w2, b);
    out.winner = b.a === winner.id ? "a" : "b";
    out.method = "KO";
    out.detail = "punch";
    withRng(w2, (rng) => applyResult(w2, rng, b, out));
  };
  settle(ev2, champ2, x, x);
  const putBack = ps2.contender.BW === champ2.id && ps2.next?.BW === me3.id;
  if (!putBack) fail(`the rematch the reign earned didn't go first with the named contender next (contender ${ps2.contender.BW ? w2.fighters[ps2.contender.BW].surname : "nobody"}, next ${ps2.next?.BW ? w2.fighters[ps2.next.BW].surname : "nobody"})`);
  if (!w2.inbox.some((m) => m.fighter === me3.id && m.subject === "The rematch goes first")) fail("the contender put back by the rematch isn't told");
  settle(ev3, x, champ2, x);
  nameContenders(w2, "ufc");
  const afterRematch = ps2.contender.BW === me3.id;
  if (!afterRematch) fail(`the contender put back by the rematch isn't named once it's fought (${ps2.contender.BW ? w2.fighters[ps2.contender.BW].surname : "nobody"} named)`);
  console.log(`Named contender: ${belt ?? "no"} fight after ${weeks} weeks, ${other} other fights, ${calls} short-notice calls; an eliminator's winner next: ${elimNext ? "yes" : "no"}; the champion's gym mate passed over and told, named once both agree; put back by an owed rematch: ${putBack ? "told, next" : "no"}${afterRematch ? ", named after it" : ""}`);
}

// Year-end awards and records: a year's awards are made once (the UFC's six where the
// year had them, a Fighter of the Year elsewhere), shown on the Legacy page and the
// winner's page, and the records page lists every ranked promotion with real times.
// Judged on a world that has played all of 2027: in five months of a year few fighters
// fit in the two wins a Fighter of the Year needs (UFC fighters go about 200 days between fights).
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const w = yearDone ?? fw;
  setWorld(w);
  w.awards = [];
  yearEndAwards(w, 2027);
  const first = w.awards.length;
  yearEndAwards(w, 2027);
  const ufc = w.awards.filter((a) => a.promo === "ufc");
  const foy = ufc.find((a) => a.kind === "fighter");
  const tab = renderToString(<Legacy tab="awards" />).replace(/<!-- -->/g, "");
  const rec = renderToString(<Legacy tab="records" promo="ufc" />).replace(/<!-- -->/g, "");
  const all = renderToString(<Legacy tab="records" promo="all" />).replace(/<!-- -->/g, "");
  const page = foy ? renderToString(<FighterPage id={foy.fighters[0]} tab="legacy" />).replace(/<!-- -->/g, "") : "";
  const fastest = records(w, "ufc").find((r) => r.label === "Fastest finishes");
  if (!first || w.awards.length !== first) fail(`the ${first} awards for 2027 were ${first ? "made twice" : "never made"}`);
  else if (!foy || !ufc.some((a) => a.kind === "fight")) fail(`the UFC's 2027 awards miss the Fighter or the Fight of the Year (${ufc.map((a) => a.kind).join(", ")})`);
  else if (!tab.includes("Fighter of the Year") || !tab.includes("Handed out in January 2028")) fail("the Legacy page's awards tab doesn't show the 2027 awards");
  else if (!/Fighter of the Year 2027/.test(page)) fail("the Fighter of the Year's page has no honours");
  else if (!rec.includes("Fastest finishes") || !rec.includes("Most title-fight wins") || !all.includes("Whole careers")) fail("the records page misses a list or the whole-career view");
  else if (fastest?.rows.some((x) => x.v <= 0)) fail("a finish is timed at 0:00");
  else console.log(`Awards: ${first} for 2027 (UFC: ${ufc.map((a) => AWARD_NAME[a.kind]).join(", ")}; Fighter of the Year ${w.fighters[foy.fighters[0]].surname}, ${foy.why}), made once, on the Legacy page and the winner's page; records at ${PROMO_IDS.filter((x) => PROMOTIONS[x].rankSize).length} promotions, fastest finish ${fastest?.rows[0]?.text ?? "none"}`);
}

// Belts told right: a defence reads as a defence (the count, one title story, no new-champion
// message), a lost belt and a belt won back say so, the hero groups the standing, a champion
// who beats the champion a weight up keeps one of the two belts, family-name-first names, the
// news a career keeps, the inbox's order after a fight, one division's rankings page, and the
// profile's tab in the address.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const tw = createWorld(roster, { name: "UI", seed: 91, mode: "fighter", difficulty: "normal", takeover: "ufc-petr-yan" });
  setWorld(tw);
  const me = tw.fighters[tw.career.fighters[0]];
  const ps = tw.promos.ufc;
  const d = me.div;
  const ach = new Set(tw.career.achievements.filter((a) => a.fighter === me.id).map((a) => a.id));
  if (!ach.has("first-win") || !ach.has("ufc-champ") || !ach.has("ufc-debut") || tw.inbox.some((m) => m.from === "Milestone")) fail("a taken-over champion's record didn't count for the milestones, or they came as messages");
  const evs = tw.upcoming.map((id) => tw.events[id]).filter((e) => e.promo === "ufc" && e.kind === "numbered" && e.day - tw.day > 20);
  const free = (f: Fighter) => {
    if (f.booked && tw.bouts[f.booked]) cancelBout(tw, tw.bouts[f.booked], "test");
    f.injury = null;
    f.susp = 0;
  };
  // Fight one: the champion wins, and the stories and messages count it as a defence.
  const fight = (ev: MMAEvent, a: Fighter, o: Fighter, win: Fighter, opts: { div?: DivisionId } = {}) => {
    free(a);
    free(o);
    const b = makeBout(tw, ev, a, o, "regular", { div: opts.div });
    const out = quickSim(tw, b);
    out.winner = b.a === win.id ? "a" : "b";
    out.method = "KO";
    out.detail = "punches";
    out.round = 2;
    out.time = 95;
    const inbox0 = tw.inbox.length;
    const news0 = tw.news.length;
    withRng(tw, (rng) => applyResult(tw, rng, b, out));
    return { b, msgs: tw.inbox.slice(0, tw.inbox.length - inbox0), stories: tw.news.slice(0, tw.news.length - news0).filter((n) => n.ev === b.ev && (n.fighters ?? []).includes(a.id)) };
  };
  const contender = tw.fighters[(ps.ranks[d] ?? []).find((id) => tw.fighters[id].gym !== me.gym)!];
  // A first defence: the reign set back to none (Yan's real one already has a defence).
  const reign = [...ps.reigns].reverse().find((r) => r.fighter === me.id && r.div === d && r.lost === undefined);
  if (reign) reign.defenses = 0;
  const f1 = fight(evs[0], me, contender, me);
  const r1 = f1.msgs.find((m) => m.kind === "result" && m.ref === f1.b.id);
  if (f1.b.kind !== "title") fail(`the champion's fight was made as a ${f1.b.kind} fight, not for the belt`);
  else if (!r1?.subject.startsWith("First title defence") || !r1.facts?.some((x) => x.k === "Belt" && x.v.includes("1st defence"))) fail(`a defence's result message reads "${r1?.subject}"`);
  else if (f1.msgs.some((m) => /yours to defend|is the new/.test(m.body) || m.kind === "title")) fail("a defence still sends the new-champion message");
  else if (f1.stories.length !== 1 || f1.stories[0].kind !== "title" || !/defends the UFC .* \(first defence\)/.test(f1.stories[0].text)) fail(`a defence's news is ${JSON.stringify(f1.stories.map((n) => `${n.kind}: ${n.text}`))}`);
  // The inbox puts the fight first on the day.
  const inboxHtml = renderToString(<Inbox />).replace(/<!-- -->/g, "");
  const firstSubject = /<h2[^>]*>([^<]*)</.exec(inboxHtml)?.[1] ?? "";
  if (!firstSubject.startsWith("First title defence")) fail(`the inbox opens on "${firstSubject}", not the fight's result`);
  // Fight two: the belt is lost.
  const f2 = fight(evs[1], me, contender, contender);
  const r2 = f2.msgs.find((m) => m.kind === "result" && m.ref === f2.b.id);
  if (!r2?.subject.startsWith("Lost the title to") || !/The reign lasted/.test(r2.body)) fail(`losing the belt reads "${r2?.subject}"`);
  else if (f2.stories.length !== 1 || !f2.stories[0].text.startsWith("NEW CHAMPION:")) fail(`a new champion's news is ${JSON.stringify(f2.stories.map((n) => n.text))}, not one story`);
  // Fight three: won back, and the promotion has its word for the new champion.
  const f3 = fight(evs[2], me, contender, me);
  const r3 = f3.msgs.find((m) => m.kind === "result" && m.ref === f3.b.id);
  const word = f3.msgs.find((m) => m.kind === "title" && !m.actions?.length);
  // The question that follows a belt won: how the reign is run (career/reign.ts).
  const ask = f3.msgs.find((m) => m.actions?.some((a) => a.id.startsWith("reign:")));
  if (!r3?.subject.startsWith("Won the title") || !word || !/(?: is|'re) the new UFC (?:men's )?bantamweight champion/.test(word.body)) fail(`a belt won back reads "${r3?.subject}", promotion's word: ${word?.subject ?? "none"}`);
  else if (!ask || ask.actions?.length !== 4) fail(`a belt won back brings no question about the reign: ${ask?.subject ?? "none"}`);
  else console.log(`Belt messages: "${r1!.subject}", "${r2!.subject}", "${r3!.subject}" (+ "${word.subject}", then "${ask.subject}"); news: "${f1.stories[0].text}"`);
  // The hero: the standing first, the other weight's place in words, the Contender Series in the bio.
  me.tags = [...(me.tags ?? []), "dwcs"];
  const fwList = (ps.ranks.FW ??= []);
  if (!fwList.includes(me.id)) fwList.splice(3, 0, me.id);
  me.xw = [{ promo: "ufc", div: "FW", beat: [fwList[4]], lost: 0, last: tw.day, score: 1 }];
  const hero = renderToString(<FighterPage id={me.id} />).replace(/<!-- -->/g, "");
  if (!hero.includes("Also #4 at featherweight") || hero.includes('class="tag">Contender Series') || !hero.includes("Came through") || !hero.includes("Your fighter") || !/>Champion</.test(hero) || !/Since \d/.test(hero)) fail("the fighter hero still shows the old pill row (other weight, Contender Series) or the champion's reign is missing");
  else console.log("Hero: Champion, P4P, division and promotion, 'Also #4 at featherweight', 'Your fighter' apart; the Contender Series in the bio; the reign under the C");
  const tabs = renderToString(<FighterPage id={me.id} tab="fights" />).replace(/<!-- -->/g, "");
  if (!tabs.includes('class="on">Fights<')) fail("the profile doesn't open the tab in the address");
  // Champion against champion: the call, the fight at the other weight, two belts, one kept.
  me.pop = Math.max(me.pop, 70);
  me.lastFight = tw.day - 200;
  const target = superfightTarget(tw, me);
  if (!target || !canCallSuperfight(tw, me)) fail("a champion with a name has no champion-versus-champion call");
  else {
    free(target.t);
    target.t.lastFight = tw.day - 200;
    callSuperfight(tw, me);
    let sf: ReturnType<typeof superfightOpp> = null;
    for (let k = 0; k < 40 && !sf; k++) sf = withRng(tw, (rng) => superfightOpp(tw, rng, me, evs[3]));
    if (!sf) fail("the promotion never made the champion-versus-champion fight");
    else {
      const f4 = fight(evs[3], me, sf.t, me, { div: sf.div });
      const twoBelts = tw.inbox.find((m) => m.data?.kind === "twobelts" && m.needs && !m.done);
      const stake = stakeLabel(f4.b);
      if (f4.b.kind !== "title" || f4.b.div !== sf.div || ps.champs[sf.div] !== me.id || ps.champs[d] !== me.id || !twoBelts) fail(`the champion-versus-champion fight (${f4.b.kind} at ${f4.b.div}, ${stake}) didn't leave two belts and a choice`);
      else {
        answer(tw, twoBelts.id, `belts:keep:${sf.div}`);
        if (me.div !== sf.div || ps.champs[sf.div] !== me.id || ps.champs[d] === me.id) fail("keeping the new belt didn't move the fighter or give the old one up");
        else console.log(`Champion vs champion: ${me.surname} beat ${sf.t.surname} for the ${sf.div} belt, kept it and gave up ${d} (now ${ps.champs[d] ? tw.fighters[ps.champs[d]!].surname : "vacant"})`);
      }
    }
  }
  // Names written family name first.
  const sy = tw.fighters["ufc-song-yadong"];
  if (!sy || fullName(sy) !== "Song Yadong" || sy.surname !== "Song" || !sy.fam) fail(`Song Yadong is "${sy ? fullName(sy) : "missing"}", short name "${sy?.surname}"`);
  else {
    // A save from before: the given name was taken for the surname.
    sy.first = "Song";
    sy.surname = "Yadong";
    delete sy.fam;
    repair(tw);
    if (fullName(sy) !== "Song Yadong" || sy.surname !== "Song") fail("loading an old save didn't put Song Yadong's family name back as the short name");
    else console.log(`Names: ${fullName(sy)} (short: ${sy.surname}), ${fullName(tw.fighters["ufc-zhang-weili"])} (short: ${tw.fighters["ufc-zhang-weili"].surname}), fixed on load too`);
  }
  // The news a career keeps: the player's stories outlast the world's.
  addNews(tw, { kind: "other", fighters: [me.id], text: "A story about the player's fighter." });
  addNews(tw, { kind: "result", promo: "lfa", text: "An old regional result." });
  for (let k = 0; k < 760; k++) addNews(tw, { kind: "result", promo: "lfa", text: `Filler ${k}` });
  const keptMine = tw.news.some((n) => n.text === "A story about the player's fighter.");
  const droppedOld = !tw.news.some((n) => n.text === "An old regional result.");
  if (!keptMine || !droppedOld || tw.news.length > 700) fail(`the news kept the player's story: ${keptMine}, dropped an old regional result: ${droppedOld}, holds ${tw.news.length}`);
  // One division's rankings page; the Top stories labels.
  const solo = renderToString(<Rankings promo="ufc" div="FW" />).replace(/<!-- -->/g, "");
  if (!solo.includes("The title picture") || !solo.includes("Recent title fights") || !solo.includes("The contenders")) fail("one division's rankings page has no title picture");
  const home = renderToString(<Home />).replace(/<!-- -->/g, "");
  if (/ · (result|title|signing|booking) · /.test(home)) fail("Home's top stories show the raw kind");
}

// The real cards: a new world begins on its snapshot's Monday and its first months follow the
// UFC's and the PFL's real calendars, the real fights booked in their real billing, none for
// the player's own fighter.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const rw = createWorld(roster, { name: "UI", seed: 99, mode: "fighter", difficulty: "normal", takeover: "ufc-charles-oliveira" });
  setWorld(rw);
  const dayOfIso = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return dayOf(y, m - 1, d); };
  const real = REAL_CARDS.events.filter((e) => dayOfIso(e.date) >= rw.day + 3);
  const evs = rw.upcoming.map((id) => rw.events[id]).filter((e) => e.real);
  const ufc335 = evs.find((e) => e.promo === "ufc" && e.number === 335);
  const ufc336 = evs.find((e) => e.promo === "ufc" && e.number === 336);
  const live = (e: MMAEvent) => e.bouts.map((id) => rw.bouts[id]).filter((b) => b.status !== "cancelled");
  const pair = (b: Bout | undefined, x: string, y: string) => !!b && ((b.a === x && b.b === y) || (b.a === y && b.b === x));
  if (rw.day !== startDayOf(roster) || ymd(rw.day).dow !== 0) fail(`the world begins on day ${rw.day}, not the snapshot's Monday (${roster.date})`);
  if (evs.length !== real.length) fail(`${evs.length} real events in a new world, the file has ${real.length}`);
  if (!ufc335 || ufc335.day !== dayOfIso("2026-12-12") || ufc335.venue !== "T-Mobile Arena" || ufc335.country !== "US" || ufc335.kind !== "numbered") fail(`UFC 335 isn't on 12 December at the T-Mobile Arena (${ufc335 ? `${ufc335.day} ${ufc335.venue} ${ufc335.country} ${ufc335.kind}` : "missing"})`);
  // Oliveira is the player's: the real fight with Lopes comes as an offer to answer, not a
  // booking, and the real co-main event heads the card.
  const ob = rw.fighters["ufc-charles-oliveira"].booked ? rw.bouts[rw.fighters["ufc-charles-oliveira"].booked!] : undefined;
  if (ob && (!ob.pending || !pair(ob, "ufc-charles-oliveira", "ufc-diego-lopes"))) fail("the player's own fighter was booked from the real card without being asked");
  if (!rw.career.fightOffers.some((o) => o.status === "open" && o.fighter === "ufc-charles-oliveira" && o.opp === "ufc-diego-lopes")) fail("Oliveira was not offered his real fight with Lopes");
  if (ufc335 && !pair(live(ufc335)[0], "ufc-alex-pereira", "ufc-sergei-pavlovich")) fail(`UFC 335 isn't headed by Pereira vs Pavlovich with Oliveira the player's (${live(ufc335)[0]?.a} vs ${live(ufc335)[0]?.b})`);
  if (ufc335 && live(ufc335).some((b) => (b.a === "ufc-diego-lopes" || b.b === "ufc-diego-lopes") && !pair(b, "ufc-charles-oliveira", "ufc-diego-lopes"))) fail("Lopes is on UFC 335 without his opponent");
  if (!ufc336 || !pair(live(ufc336)[0], "ufc-joshua-van", "ufc-manel-kape") || live(ufc336)[0].kind !== "title") fail(`UFC 336 isn't headed by Van vs Kape for the title (${ufc336 ? `${live(ufc336)[0]?.a} vs ${live(ufc336)[0]?.b} ${live(ufc336)[0]?.kind}` : "missing"})`);
  // Nobody on two cards, and the world's own events gone from the real stretch.
  const seen = new Set<string>();
  for (const b of Object.values(rw.bouts)) {
    if (b.status !== "booked") continue;
    for (const id of [b.a, b.b]) {
      if (seen.has(id)) fail(`${id} is booked twice`);
      seen.add(id);
    }
  }
  for (const promo of ["ufc", "pfl"] as const) {
    const last = Math.max(...evs.filter((e) => e.promo === promo).map((e) => e.day));
    const own = rw.upcoming.map((id) => rw.events[id]).filter((e) => e.promo === promo && !e.real && e.day <= last);
    if (own.length) fail(`${promo}: the world's own events left in the real stretch: ${own.map((e) => e.name).join(", ")}`);
  }
  // The numbering carries on from UFC 337.
  const nextNum = rw.upcoming.map((id) => rw.events[id]).find((e) => e.promo === "ufc" && !e.real && e.kind === "numbered");
  if (nextNum && nextNum.number !== 338) fail(`the first numbered card after the real ones is UFC ${nextNum.number}, not 338`);
  const topNum = Math.max(...rw.upcoming.map((id) => rw.events[id]).filter((e) => e.promo === "ufc" && e.number).map((e) => e.number!));
  if (rw.promos.ufc.counter !== topNum + 1) fail(`the UFC's counter is ${rw.promos.ufc.counter}, its calendar goes to UFC ${topNum}`);
  const booked = evs.reduce((a, e) => a + live(e).length, 0);
  const wanted = real.reduce((a, e) => a + e.bouts.length, 0);
  if (booked < wanted - 12) fail(`only ${booked} of ${wanted} real fights booked at the start`);
  // Released and retired real fighters are in the world, off the rosters.
  const gone = roster.fighters.filter((f) => f.rel || f.ret).map((f) => rw.fighters[f.id]);
  if (!gone.length || gone.some((f) => !f || f.promo || f.contract || (roster.fighters.find((r) => r.id === f.id)?.ret ? f.status !== "retired" : f.status !== "active"))) fail("the fighters released or retired since the source aren't free agents and retired in the new world");
  // A real card made months out shows its fights, not "to be announced".
  const card = renderToString(<EventPage id={ufc335!.id} />).replace(/<!-- -->/g, "");
  if (!card.includes("Pereira") || card.includes("The card is not announced yet") || !card.includes("The real card")) fail("UFC 335's page doesn't show its real fights");
  const list = renderToString(<Events />).replace(/<!-- -->/g, "");
  if (!list.includes("anb Arena") || !list.includes("Kigali")) fail("the events list doesn't show the real venues");
  console.log(`Real cards: the world begins ${fmtDate(rw.day, { dow: true })}; ${evs.length} events, ${booked} of ${wanted} real fights booked at the start; UFC 335 headed by ${rw.fighters[live(ufc335!)[0].a].surname} vs ${rw.fighters[live(ufc335!)[0].b].surname}; next numbered UFC ${nextNum?.number}; ${gone.length} released or retired since the source`);
}

// The data editor: a change made, kept and bounded, saved as a data pack and loaded into
// another career (the real fighter and the real gym are there, the made-up gym isn't).
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const ew = createWorld(roster, { name: "UI", seed: 100, mode: "fighter", difficulty: "normal", takeover: "ufc-ilia-topuria" });
  setWorld(ew);
  const id = "ufc-alex-pereira";
  const f = ew.fighters[id];
  const gym = Object.values(ew.gyms).find((g) => g.real && g.id !== f.gym)!;
  const made = Object.values(ew.gyms).find((g) => !g.real)!;
  const done = applyEdit(ew, { k: "fighter", id, set: { nick: "The Test", hometown: "  São   Bernardo do Campo ", power: 2, chin: -5, gym: gym.id, stance: "lefty", surname: "" } });
  if (f.attrs.power !== 2 || f.attrs.chin !== 1 || f.gym !== gym.id || f.nick !== "The Test" || f.hometown !== "São Bernardo do Campo" || f.stance === ("lefty" as never) || f.surname !== "Pereira") fail(`the fighter edit wasn't applied within bounds: ${JSON.stringify(done)}`);
  if (!gymMembers(ew, gym.id).some((x) => x.id === id)) fail("the new gym doesn't list the fighter");
  applyEdit(ew, { k: "gym", id: gym.id, set: { headCoach: "Test Coach", "coaches.striking": 140 } });
  applyEdit(ew, { k: "gym", id: made.id, set: { name: "Made-Up Gym Renamed" } });
  if (gym.headCoach !== "Test Coach" || gym.coaches.striking !== 100) fail("the gym edit wasn't applied within bounds");
  if ((ew.edits ?? []).length !== 3) fail(`${ew.edits?.length} edits kept, not 3`);
  for (const [tab, x] of [["fighters", id], ["fighters", undefined], ["gyms", gym.id], ["gyms", undefined], ["pack", undefined], ["scenarios", undefined]] as const) {
    const html = renderToString(<Editor tab={tab} id={x} />).replace(/<!-- -->/g, "");
    if (html.length < 400 || (tab === "fighters" && !!x && !html.includes("Pereira")) || (tab === "scenarios" && SCENARIOS.some((s) => !html.includes(s.name))) || (tab === "pack" && !html.includes("Save data pack"))) fail(`the editor's ${tab} tab doesn't render`);
  }
  // Styles are the editor's too; and each change can be put back, to the decimal, one by one or all at once.
  {
    const x = ew.fighters["ufc-islam-makhachev"];
    const before = JSON.stringify([x.attrs, x.style, x.hid.pot, x.birth, x.reach, x.gym, x.nick ?? "", x.best]);
    const st = fightStyle(x);
    const other = Object.values(FIGHT_STYLES).find((s) => s.kind === "wrestle" && s.id !== st.w)!.id;
    applyEdit(ew, { k: "fighter", id: x.id, set: { wrestle: other, strike: other, wrestleM: 12, boxing: 20, pot: 60, reach: 71.5, gym: gym.id, birth: x.birth - 900, nick: "Checked" } });
    if (x.style!.w !== other || x.style!.wm !== 12 || (x.style!.s as string) === other || x.reach !== 71.5) fail("a style, its mastery or half an inch of reach can't be changed in the editor");
    applyEdit(ew, { k: "fighter", id: x.id, set: { boxing: 19 } });
    const page = renderToString(<Editor tab="fighters" id={x.id} />).replace(/<!-- -->/g, "");
    if (!/was \d+</.test(page) || !page.includes("Put it back")) fail("the editor doesn't show what a changed value was, or can't put it back");
    if (undoEdit(ew, "fighter", x.id, "boxing") !== 1 || editOf(ew, "fighter", x.id)?.set.boxing !== undefined) fail("one change can't be put back on its own");
    undoEdit(ew, "fighter", x.id);
    const after = JSON.stringify([x.attrs, x.style, x.hid.pot, x.birth, x.reach, x.gym, x.nick ?? "", x.best]);
    if (after !== before || editOf(ew, "fighter", x.id) || !gymMembers(ew, x.gym).includes(x)) fail(`changes put back don't leave the fighter as they were: ${before} v ${after}`);
    if (JSON.stringify(packOf(ew)).includes('"was"')) fail("a data pack carries what stood there before in this world");
  }
  // Into another career: the real fighter and gym change, the made-up gym isn't there.
  const pack = JSON.parse(JSON.stringify(packOf(ew)));
  const ow = createWorld(roster, { name: "UI", seed: 101, mode: "fighter", difficulty: "normal", takeover: "ufc-ilia-topuria" });
  const r = loadPack(ow, pack);
  const g2 = ow.gyms[gym.id];
  if (ow.fighters[id].attrs.power !== 2 || ow.fighters[id].attrs.chin !== 1 || ow.fighters[id].gym !== gym.id || g2?.headCoach !== "Test Coach" || r.applied !== 2 || r.missing !== 1) fail(`the data pack didn't load into another career: ${JSON.stringify(r)}`);
  let threw = false;
  try {
    loadPack(ow, { hello: 1 });
  } catch {
    threw = true;
  }
  if (!threw) fail("a file that isn't a data pack was taken");
  console.log(`Data editor: ${Object.keys(done).length} fighter fields changed (out-of-bounds ones clamped or refused), pack loaded into another career: ${r.applied} applied, ${r.missing} not there`);
}

// Regional and amateur belts (13 Dec 2026). A merger moves the local champion up and calls off the
// fight still booked at the old promotion (it had turned into a vacant-title fight with them in
// it). On an amateur circuit the number one is offered the vacant belt, the AI holds that belt
// while the number one is booked, and a championship invitation with a fight booked near it says
// so; yes pulls out of that fight.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const made = (div: string, start: string) => ({ first: "Pierre", surname: "Check", sex: "M", country: "FR", div, age: 22, height: 68, reach: 70, stance: "orthodox", art: "wrestling", talent: "prospect", start });
  // The merger: Hexagone champion, a title defence booked there, Cage Warriors' champion at the weight.
  {
    const hw = createWorld(roster, { name: "UI", seed: 505, mode: "fighter", difficulty: "normal", created: made("LW", "debut") } as never);
    setWorld(hw);
    const me = hw.fighters[hw.career.fighters[0]];
    const d = me.div;
    if (me.booked && hw.bouts[me.booked]) cancelBout(hw, hw.bouts[me.booked], "check");
    me.booked = null;
    me.promo = "hexagone";
    if (me.contract) me.contract = { ...me.contract, promo: "hexagone", left: 3 };
    const hx = hw.promos.hexagone;
    hx.champs[d] = me.id;
    hx.reigns.push({ fighter: me.id, promo: "hexagone", div: d, won: hw.day - 90, defenses: 1, how: "won" } as never);
    const cwChamp = rosterOf(hw, "cw", d).find((x) => !x.booked && x.status === "active" && !x.ctrl)!;
    hw.promos.cw.champs[d] = cwChamp.id;
    const ev = hw.upcoming.map((id) => hw.events[id]).find((e) => e.promo === "hexagone" && e.day - hw.day >= 30)!;
    const opp = rosterOf(hw, "hexagone", d).find((x) => !x.booked && x.id !== me.id)!;
    const def = makeBout(hw, ev, me, opp, "title");
    const m = forceTwist(hw, me, "merger");
    if (!m) fail("no merger offered to a local champion with a regional champion at the weight");
    else {
      if (!m.facts?.some((x) => x.k === "Booked") || !m.body.includes("pulling out")) fail("the merger doesn't say the booked Hexagone fight is off if the answer is yes");
      const text = answer(hw, m.id, "tw:unify");
      const stuck = Object.values(hw.bouts).find((b) => b.status === "booked" && b.promo === "hexagone" && (b.a === me.id || b.b === me.id));
      const now: string | null = hw.fighters[me.id].promo;
      if (now !== "cw") fail(`after unifying the player is at ${now}, not Cage Warriors`);
      if (hx.champs[d] === me.id) fail("the player still holds the Hexagone belt after moving over");
      if (stuck) fail(`still booked at ${hw.events[stuck.ev].name} (${stuck.kind}) after moving over`);
      if (!/is off/.test(text)) fail(`the answer doesn't say the Hexagone fight is off: ${text}`);
      console.log(`Merger: ${text} The Hexagone fight: ${def.status}${def.sub ? `, ${hw.fighters[def.sub].surname} steps in` : ""}`);
    }
  }
  // The amateur circuit: the number one, the vacant belt, the hold and the championship.
  {
    const aw = createWorld(roster, { name: "UI", seed: 77, mode: "fighter", difficulty: "normal", created: made("BW", "amateur") } as never);
    setWorld(aw);
    const me = aw.fighters[aw.career.fighters[0]];
    const promo = me.promo!;
    const d = me.div;
    const ps = aw.promos[promo];
    me.am = { ...me.am, w: 9, l: 0, d: 0 } as never;
    me.lastFight = aw.day - 60;
    // The nine wins through the game's own rating step, each over a copy of a rival on the circuit (the
    // rivals keep their ratings): a record set by hand alone leaves the level of a fighter who never
    // fought, and an earned 10-1 with a better level rightly ranks above that.
    const rivals = rosterOf(aw, promo, d).filter((x) => x.id !== me.id && x.amateur);
    for (let i = 0; i < 9 && rivals.length; i++) eloUpdate(aw, { div: d, kind: "regular" } as never, me, me, { ...rivals[i % rivals.length] });
    // No champion here: one would be on top of the list, whatever the records.
    ps.champs[d] = null;
    updateAmRanks(aw);
    const list = aw.amRanks![promo]![d]!;
    if (list[0] !== me.id) fail(`a 9-0 amateur is #${list.indexOf(me.id) + 1} on the circuit, not #1`);
    ps.champs[d] = null;
    if (me.booked && aw.bouts[me.booked]) cancelBout(aw, aw.bouts[me.booked], "check");
    me.booked = null;
    const evs = aw.upcoming.map((id) => aw.events[id]).filter((e) => e.promo === promo && e.day - aw.day >= 28);
    const o = withRng(aw, (rng) => offerFight(aw, rng, evs[0], me));
    const ob = o ? Object.values(aw.bouts).find((b) => b.pending === o.id) : undefined;
    if (ob?.kind !== "vacant") fail(`the circuit's number one is offered ${ob?.kind ?? "nothing"}, not the vacant belt`);
    if (ob) cancelBout(aw, ob, "check");
    aw.career.fightOffers = aw.career.fightOffers.filter((x) => x.id !== o?.id);
    me.booked = null;
    // Booked on one card: the next card doesn't give the belt to two others.
    const opp = Object.values(aw.fighters).find((x) => x.promo === promo && x.div === d && x.id !== me.id && !x.booked && !list.slice(0, 3).includes(x.id))!;
    const early = makeBout(aw, evs[0], me, opp, "regular");
    const later = evs.find((e) => e.day > evs[0].day && e.bouts.length === 0);
    const v = later ? (withRng(aw, (rng) => buildCard(aw, rng, later)), later.bouts.map((id) => aw.bouts[id]).find((b) => b.div === d && b.kind === "vacant")) : undefined;
    if (v) fail(`the vacant belt went to ${aw.fighters[v.a].surname} and ${aw.fighters[v.b].surname} while the number one was booked`);
    cancelBout(aw, early, "check");
    me.booked = null;
    // Turned down: the belt doesn't wait any more.
    const o2 = later ? withRng(aw, (rng) => offerFight(aw, rng, later, me)) : null;
    const next = later && evs.find((e) => e.day > later.day && e.bouts.length === 0);
    let filled = "";
    if (o2 && next && Object.values(aw.bouts).find((b) => b.pending === o2.id)?.kind === "vacant") {
      declineFight(aw, o2.id, false);
      me.booked = null;
      withRng(aw, (rng) => buildCard(aw, rng, next));
      const vb = next.bouts.map((id) => aw.bouts[id]).find((b) => b.div === d && b.kind === "vacant");
      if (!vb) fail(`after the number one turned the vacant belt down, ${next.name} has no fight for it`);
      else filled = `, turned down it goes to ${aw.fighters[vb.a].surname} and ${aw.fighters[vb.b].surname}`;
    }
    // The circuit championship with a fight booked three weeks before it.
    const plan = champPlans(yearOf(aw.day) + 1).find((x) => x.kind === "continental" && x.circuit === promo)!;
    aw.day = plan.days[0] - FIELD_LEAD.continental - 30;
    me.lastFight = aw.day - 60;
    withRng(aw, (rng) => ensureSchedule(aw, rng));
    updateAmRanks(aw);
    const champEv = aw.upcoming.map((id) => aw.events[id]).find((e) => e.champ?.kind === "continental" && e.champ.circuit === promo && e.champ.round === 0);
    const near = champEv && aw.upcoming.map((id) => aw.events[id]).find((e) => e.promo === promo && Math.abs(e.day - champEv.day) < 28 && e.day > aw.day);
    if (!champEv || !near) console.log("Amateur championship with a booked fight: no card near it, skipped");
    else {
      const opp2 = Object.values(aw.fighters).find((x) => x.promo === promo && x.div === d && x.id !== me.id && !x.booked)!;
      const clash = makeBout(aw, near, me, opp2, "regular");
      aw.day = champEv.day - FIELD_LEAD.continental;
      withRng(aw, (rng) => champsDaily(aw, rng));
      const inv = aw.inbox.find((m) => m.ref?.startsWith("champ:") && m.fighter === me.id);
      if (!inv) fail("the circuit's number one, with a fight booked near the championship, was not invited");
      else {
        if (!/pulling out/.test(inv.body)) fail("the invitation doesn't say going means pulling out of the booked fight");
        const yes = answerChamp(aw, inv, "champ:yes");
        if (me.booked === clash.id) fail("still booked in the clashing fight after saying yes to the championship");
        console.log(`Amateur belts: the number one offered the vacant belt (${ob ? aw.fighters[ob.a === me.id ? ob.b : ob.a].surname : "?"}), no vacant fight for others while booked${filled}; ${yes}`);
      }
    }
  }
}

/** What a page says, line by line: the text, and what a pointer or a screen reader gets; without the words somebody says or could say, if asked. */
const linesOf = (el: JSX.Element, quotes = true): string[] => {
  const html = renderToString(el).replace(quotes ? /<!-- -->/g : /<!-- -->|<p class="q">[^<]*<\/p>|(?<=<span class="rp-t">)<b>[^<]*<\/b>/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, "\u201d").replace(/&amp;/g, "&");
  // (The initials on somebody's octagon aren't words: Hydra Electrolytes is "HE".)
  return [...html.replace(/<span class="oct[^>]*>[^<]*<\/span>/g, "").matchAll(/>([^<]+)</g), ...html.matchAll(/(?:title|aria-label|placeholder)="([^"]+)"/g)].map((m) => m[1].trim());
};

// A woman's career is told about women: her pages, the opponent's and her messages through a camp and a
// fight, read for a man's words in a line that names no man ("Keeps his pace", "Built for him").
{
  const HIS = /(?<!\p{L})(he|him|his|himself|he's|he'd|he'll|man|guy)(?!\p{L})/iu;
  const HERS = /(?<!\p{L})(she|her|hers|herself|she's|she'd|she'll|woman)(?!\p{L})/iu;
  const champ = createWorld(roster, { name: "UI", seed: 1, mode: "manager", difficulty: "normal", agency: "Check" }).promos.ufc.champs.WSW!;
  const w = createWorld(roster, { name: "UI", seed: 7, mode: "fighter", difficulty: "easy", takeover: champ });
  setWorld(w);
  const me = w.fighters[champ];
  // A surname men and women share (Silva) names no man here.
  const women = new Set(Object.values(w.fighters).filter((f) => f.sex === "F").map((f) => f.surname));
  const men = [...new Set(Object.values(w.fighters).filter((f) => f.sex === "M" && f.surname.length > 3 && !women.has(f.surname)).map((f) => f.surname))];
  const found = new Map<string, string>();
  let read = 0;
  const look = (page: string, el: JSX.Element) => {
    for (const l of linesOf(el)) {
      read++;
      if (HIS.test(l) && !HERS.test(l) && !found.has(l) && !men.some((s) => l.includes(s))) found.set(l, page);
    }
  };
  // On until she has fought and the talk about it is in, half a year at most.
  const foughtOn = () => me.bouts.map((id) => w.bouts[id]).filter((b) => b?.status === "done").map((b) => b.day)[0];
  const end = w.day + 182;
  for (let guard = 0; w.day < Math.min(end, (foughtOn() ?? end) + 10) && guard < 200; guard++) {
    const r = advance(w, 14);
    const b = me.booked ? w.bouts[me.booked] : undefined;
    if (b && !b.pending) {
      const opp = w.fighters[b.a === me.id ? b.b : b.a];
      watchReel(w, opp);
      for (const tape of tapesOf(w, opp).slice(0, 2)) watchTape(w, tape);
      look("the opponent's page", <FighterPage id={opp.id} />);
    }
    for (const m of w.inbox.filter((x) => w.day - x.day <= 14)) look(`the message "${m.subject}"`, <Inbox id={m.id} />);
    look("Next fight", <NextFight />);
    look("Training", <Training />);
    look("Team", <Team />);
    look("Media", <Media />);
    look("Contracts", <Contracts />);
    for (const tab of ["fights", "techniques", "story"]) look(`her page, ${tab}`, <FighterPage id={me.id} tab={tab} />);
    if (r.stop?.kind === "decision") autoAnswer(w);
    const ev = fightNight(w);
    if (ev) for (const x of openFightNight(w, ev)) resolvePlayerBout(w, x, quickSim(w, x));
  }
  for (const [l, page] of found) {
    failures++;
    console.log(`  FAIL a man's words in a woman's career, ${page}: "${l.slice(0, 200)}"`);
  }
  // Without a fight there's no scouting report, no graded plan and no result to read.
  if (!foughtOn()) { failures++; console.log("  FAIL a woman's career read without a fight in it"); }
  console.log(`A woman's career: ${read} lines read, a fight on day ${foughtOn() ?? "none"}, ${found.size} with a man's words`);
}

// The guide: every part draws with all its answers, each has a name of its own, what leads to a page
// leads to one there is, what points to an answer finds it, and an ordinary question gets the right one.
{
  const fail = (what: string) => { failures++; console.log(`  FAIL ${what}`); };
  const shell = readFileSync("src/ui/GameShell.tsx", "utf8");
  const routes = new Set([...shell.matchAll(/case "([a-z]+)":/g)].map((m) => m[1]));
  let n = 0;
  for (const p of HELP) {
    const html = pageAt(`/help?part=${p.id}`, <Help />);
    if (!html.includes(`<h1>${p.title}</h1>`)) fail(`the guide's part ${p.id} has no page`);
    for (const l of p.lines) {
      n++;
      if (!html.includes(`id="hb-${p.id}-${l.id}"`) || !html.includes(l.h)) fail(`the guide: ${p.id}/${l.id} isn't on its page`);
      if (p.lines.filter((x) => x.id === l.id).length > 1) fail(`the guide: two answers named ${p.id}/${l.id}`);
      if (l.to && !routes.has(l.to[1].split(/[/?]/)[1])) fail(`the guide: ${p.id}/${l.id} leads to ${l.to[1]}, which isn't a page`);
      if (/\{|\}|undefined/.test(l.t.replace(/\{[tT]he pfl\}/g, ""))) fail(`the guide: ${p.id}/${l.id} has a hole in its words`);
    }
    // Outside a career nothing leads into one.
    const out = pageAt(`/help?part=${p.id}`, <Help outside />);
    for (const l of p.lines) if (l.to && out.includes(`href="#${l.to[1].replace(/&/g, "&amp;")}"`)) fail(`the guide outside a career leads to ${l.to[1]}`);
  }
  for (const e of ESSENTIALS) if (!helpLine(...e.at)) fail(`the guide's first steps lead to ${e.at.join("/")}, which isn't there`);
  // The lines that fit the moment (ui/help/now.ts) by their names in the source, whichever career they're for.
  for (const m of readFileSync("src/ui/help/now.ts", "utf8").matchAll(/add\("(\w+)", (?:x\.promo === "ufc" \? )?"([\w-]+)"(?: : "([\w-]+)")?/g))
    for (const line of [m[2], m[3]].filter(Boolean)) if (!helpLine(m[1], line)) fail(`the guide has nothing named ${m[1]}/${line}`);
  const ASKED: [string, string][] = [
    ["how do I get a title shot", "rank/next-shot"], ["southpaw", "night/stance"], ["overdraft", "money/bank"], ["why did I lose", "night/why"],
    ["weight cut", "camp/cut"], ["pfl", "world/mvp"], ["buy a promotion", "ways/own"], ["short notice", "ladder/short-notice"], ["getting up", "styles/getup"],
    ["negotiate", "deals/table"], ["judges", "night/judges"], ["export save", "saves/files"], ["real fighters", "world/who-is-real"], ["jet lag", "camp/abroad"],
    ["call somebody out", "press/callout"], ["edit fighters", "editor/database"], ["drug test", "fighter/tests"], ["old age", "fighter/clock"],
  ];
  for (const [q, want] of ASKED) {
    const got = searchHelp(q).slice(0, 2).map((x) => `${x.part.id}/${x.line.id}`);
    if (!got.includes(want)) fail(`the guide, asked "${q}": ${got.join(", ") || "nothing"} instead of ${want}`);
  }
  console.log(`The guide: ${HELP.length} parts, ${n} answers, ${ASKED.length} questions asked`);
}

// An agency's pages talk about the client, not to them: a champion's, a regional fighter's and a free
// agent's pages and offers, read for a "you" that isn't the agency (career/clientwords.ts).
{
  const YOU = /(?<!\p{L})you(?:r|rs|rself|'\p{L}+)?(?!\p{L})/iu;
  // The agency's own: its office and analyst, its cut, what it picks, and the side it's on.
  const OWN = /\b(?:your (?:clients?|office|agency|analyst|team|call|cut|edges?|matchmaking desk|matchmaking liaison|working relationship|roster|\d+%)|yours to pick|you (?:pick|like|manage|never see|saw it)|your (?:own )?tape|yourself|thank[- ]you|(?:needs|waits? on) you|for your information|your answer)\b/giu;
  const w = createWorld(roster, { name: "UI", seed: 11, mode: "manager", difficulty: "normal", agency: "Check" });
  setWorld(w);
  const all = Object.values(w.fighters).filter((f) => f.status === "active" && !f.amateur);
  const mine = [w.fighters[w.promos.ufc.champs.LW!], all.find((f) => f.promo === "lfa")!, all.find((f) => !f.promo)!];
  for (const f of mine) addControlled(w, f);
  const found = new Map<string, string>();
  const seen = new Set<string>();
  let read = 0;
  const look = (page: string, el: JSX.Element) => {
    for (const l of linesOf(el, false)) {
      read++;
      if (YOU.test(l.replace(/\u201d[^\u201d]*\u201d/g, "").replace(OWN, "")) && !found.has(l)) found.set(l, page);
    }
  };
  const loc = (g.window as { location: { hash: string } }).location;
  let fights = 0;
  for (const end = w.day + 150; w.day < end; ) {
    const r = advance(w, 14);
    for (const m of w.inbox.filter((x) => (x.kind === "offer" || x.kind === "contract") && !seen.has(x.id))) {
      seen.add(m.id);
      look(`the message "${m.subject}"`, <Inbox id={m.id} />);
    }
    for (const { id } of mine) {
      const at = (hash: string, page: string, el: JSX.Element) => {
        loc.hash = `#${hash}`;
        look(page, el);
        loc.hash = "";
      };
      if (w.fighters[id].booked) for (const tab of ["camp", "opponent", "plan", "week"]) at(`/fight/${id}?tab=${tab}`, `Next fight, ${tab}`, <NextFight id={id} />);
      else look("Next fight, nothing booked", <NextFight id={id} />);
      for (const tab of ["week", "styles", "body", "gym"]) at(`/training/${id}?tab=${tab}`, `Training, ${tab}`, <Training id={id} />);
      look("Media", <Media id={id} />);
      look("Contracts", <Contracts id={id} />);
      for (const tab of ["overview", "stats", "legacy", "techniques"]) look(`the client's page, ${tab}`, <FighterPage id={id} tab={tab} />);
    }
    if (r.stop?.kind === "decision") autoAnswer(w);
    const ev = fightNight(w);
    if (ev) for (const x of openFightNight(w, ev)) { resolvePlayerBout(w, x, quickSim(w, x)); fights++; }
  }
  for (const [l, page] of found) {
    failures++;
    console.log(`  FAIL an agency spoken to as its client, ${page}: "${l.slice(0, 200)}"`);
  }
  if (!fights || !seen.size) { failures++; console.log("  FAIL an agency's pages read without a fight or an offer"); }
  console.log(`An agency's pages: ${read} lines read, ${seen.size} offers, ${fights} fights, ${found.size} speaking to the client`);
}

// One typeface in one set of sizes (src/ui/css/base.css lists them): a rule that leaves the steps makes
// two texts that should match look slightly off beside each other.
{
  const STEPS: Record<string, RegExp> = {
    "font-size": /^(?:(?:10|12|13|14|15|17|20|24|28|34|42|52|64|80|104|140|178)px|0|0\.5em|inherit|var\(--bill, .*|(?:clamp|min)\(.*)$/,
    "font-weight": /^(?:400|500|600|700|800|850|inherit)$/,
    "font-stretch": /^(?:62|75|100|110)%$/,
    "line-height": /^(?:0|0\.8|0\.9|1|1\.1|1\.2|1\.35|1\.45|inherit|\d+px)$/,
  };
  let rules = 0;
  for (const file of readdirSync("src/ui/css").filter((x) => x.endsWith(".css"))) {
    const css = readFileSync(`src/ui/css/${file}`, "utf8").replace(/\/\*[\s\S]*?\*\/|@font-face\s*\{[^}]*\}/g, (x) => x.replace(/[^\n]/g, ""));
    const line = (i: number) => css.slice(0, i).split("\n").length;
    const off = (i: number, what: string) => { failures++; console.log(`  FAIL ${file}:${line(i)} leaves the type's steps: ${what}`); };
    for (const m of css.matchAll(/(?<![\w-])(font-size|font-weight|font-stretch|line-height):\s*([^;}]+)/g)) {
      rules++;
      const v = m[2].replace(/\s*!important/, "").trim();
      if (!STEPS[m[1]].test(v)) off(m.index!, `${m[1]}: ${v}`);
    }
    for (const m of css.matchAll(/(?<![\w-])font:\s*([^;}]+)/g)) {
      const x = /^(\d+) (\S+?)(?:\/(\S+))? (.+)$/.exec(m[1].trim());
      if (m[1].trim() !== "inherit" && !(x && STEPS["font-weight"].test(x[1]) && STEPS["font-size"].test(x[2]) && (!x[3] || STEPS["line-height"].test(x[3])) && /^(?:var\(--text\)|inherit)$/.test(x[4]))) off(m.index!, `font: ${m[1].trim()}`);
    }
    // (A signature is somebody's own hand.)
    for (const m of css.matchAll(/(?<![\w-])font-family:\s*([^;}]+)/g)) if (!/^(?:var\(--text\)|inherit)$/.test(m[1].trim()) && !/cursive/.test(m[1])) off(m.index!, `font-family: ${m[1].trim()}`);
  }
  console.log(`Type: ${rules} sizes, weights, widths and line heights read`);
}

const mw = createWorld(roster, { name: "UI", seed: 79, mode: "manager", difficulty: "normal", agency: "Check Management" });
for (const f of starterClients(mw, 3)) addControlled(mw, f);
pages(mw, "Manager, day 0");
play(mw, 200);
pages(mw, "Manager, after 200 days");

if (failures) {
  console.log(`${failures} page(s) failed`);
  process.exit(1);
}
console.log("Every page renders.");
