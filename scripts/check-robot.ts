// A robot that plays. It takes every kind of career, answers every question at random, presses what
// the screens offer whenever they'd offer it, and holds the world to its own rules as the days go by:
//   - nobody is booked twice, and a booked fight has both its fighters, its card and its day;
//   - champions, contenders and rankings are people who can hold them, once each;
//   - numbers are numbers, attributes and records stay in range, money adds up;
//   - every answer to a message does something, and Continue never sticks;
//   - every text reads: no blanks, no doubled words or stops, "an" where it belongs, "she" for a woman;
//   - from 1 January 2027 the PFL is MVP: a text written then says MVP, unless it tells the PFL's past.
// What it finds is told once a kind, with how often and where first.
//   npm run check:robot                       (every career, two years each)
//   npm run check:robot -- --quick            (four months each)
//   npm run check:robot -- 10 --only champion (ten years of one)
//   npm run check:robot -- --seed 7 --all     (another seed; every example, not the first three)
//   npm run check:robot -- 8 --steady         (a sensible player instead: takes the offers and the advised
//                                              answers, keeps a manager, presses little; a line for each year)
//   npm run check:robot -- 1 --open a.json    (an exported career instead, from this version or an older one:
//                                              opened as the game opens it, then played on)
//   npm run check:robot -- 2 --watch "Ann Lee" (a line each day something about one fighter changes: how a
//                                              fault above came about)

import { readFileSync, writeFileSync } from "node:fs";
import rosterJson from "../public/data/roster.json";
import { Rng } from "../src/core/rng";
import { ageAt, fmtDate, isMonday } from "../src/core/time";
import { DIVISIONS, type DivisionId } from "../src/data/divisions";
import { MVP_DAY, PROMOTIONS, PROMO_IDS } from "../src/data/promotions";
import { ATTRS, ovrOf } from "../src/model/attributes";
import { PRESETS, suggestPlan, type PlanStyle } from "../src/engine/plan";
import type { Camp, Fighter, Message, MessageAction, World } from "../src/model/types";
import { createWorld, starterClients, type CreatedFighter, type NewGameOptions } from "../src/world/create";
import type { RosterFile } from "../src/world/real";
import { fullName, signedFight, withRng } from "../src/world/core";
import { lookAgain } from "../src/career/injury";
import { advanceDay, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { answer } from "../src/career/actions";
import { blocking, lastDay } from "../src/career/inbox";
import { changeCamp, startCamp, type CampPick } from "../src/career/camp";
import { chooseFly, FLIES, tripOf } from "../src/career/trip";
import { setCampPlan, tapesOf, watchReel, watchTape } from "../src/career/intel";
import { SESSION_IDS, TEMPLATES, templatePlan } from "../src/career/training";
import { askFirst, askMove, canAsk, canMove, gymOptions, joinGym, moveDivision } from "../src/career/moves";
import { fireStaff, hirePerson } from "../src/career/staff";
import { askForFight, counterOffer, fireManager, hireManager } from "../src/career/offers";
import { HABITS, setHabit } from "../src/career/habits";
import { OFFER_ORDERS, setOfferOrder, setTerms } from "../src/career/orders";
import { REIGN_PLANS, setReignPlan } from "../src/career/reign";
import { advanceFor, JOB_IDS, jobOf, livingCost, loanLimit, setJob, takeAdvance, takeLoan } from "../src/career/grind";
import { buyOut, cantBuyOut, cantOpen, invest, OWN_GYMS, openGym, playerGym, sellGym, upgradeGym, withdrawInvestment } from "../src/career/business";
import { CALL_TONES, calloutCheck, calloutChoices, callOut, makePeace, talkableFights, talkFight, TALK_TONES, type CallTone, type TalkTone } from "../src/career/social";
import { answerQuestion, finishSession, openSession, sessionComplete, walkOut } from "../src/career/media";
import { asksFor, pitchOpponents, pitchTargets, pitchWeights, readPitch, sendAuction, sendPitch } from "../src/career/pitching";
import { askHome, canAskHome } from "../src/career/homenight";
import { piOffer, rehabAtPI } from "../src/career/rehab";
import { challengeOnMats, matsVenue } from "../src/career/xsport";
import { setWalkout, WALKOUTS } from "../src/career/broadcast";
import { askFarewell, callOffFarewell, farewellCase } from "../src/career/farewell";
import { cantRaise, raiseEnd, wouldListen } from "../src/career/clientend";
import { namesYou, saysYou, unknownWords } from "../src/career/clientwords";
import { becomeManager, retirePlayer } from "../src/career/retire";
import { becomeCoach, protegeOptions } from "../src/career/coach";
import { boothOffer, joinBooth, leaveBooth } from "../src/career/booth";
import { cantLetAgentGo, clientCapacity, dropClient, fireRole, hireRole, hireStaff, letAgentGo, pitch, ROLES } from "../src/career/agency";
import { cantPromise, makePromise, PROMISE, type PromiseKind } from "../src/career/promises";
import { answerFeud, feudMoves, feudOf, feudOpen, openers, startFeud } from "../src/career/feud";
import { cantSit, freshSitting, lastSitting, openSitting, sitChance, sitDown, sitMoves } from "../src/career/signing";
import { askShare, cantAskShare, SHARE_HIGH, SHARE_LOW, shareOdds } from "../src/career/share";
import { movesNow, play as playTable, saidSoFar, type Step } from "../src/career/table";
import { begin as startTalk, openScenes, reply, sit, topicsFor } from "../src/story/engine";
import { peopleOf } from "../src/story/people";
import type { Scene } from "../src/story/types";
import { bookMainEvent, buyable, buyPromotion, ownedRoster, promoPrice, sellPromotion, setTicketPrice } from "../src/career/modes";
import { runScenario, SCENARIOS } from "../src/world/scenarios";
import { cantChoose, overdraft } from "../src/career/bank";
import { importFile } from "../src/state/persist";
import { money, tidyText } from "../src/core/util";
import { faultsIn } from "./text-rules";

const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes(`--${n}`);
const opt = (n: string) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const quick = flag("quick");
const years = quick ? 1 / 3 : Number(argv.find((a, i) => /^\d+(\.\d+)?$/.test(a) && argv[i - 1] !== "--seed") ?? 2);
const SEED = Number(opt("seed") ?? 1);
const STEADY = flag("steady");
const ONLY = opt("only")?.split(",");
/** A file for every text the careers showed, with where it came from: to read through. */
const TEXTS = opt("texts");
const texts: string[] = [];
/** Exported careers to open instead of new ones. */
const OPEN = opt("open")?.split(",");
const roster = rosterJson as unknown as RosterFile;

// ---------- what it finds ----------

const found = new Map<string, { n: number; ex: string[] }>();
let where = "";
const recent: string[] = [];
function say(rule: string, example: string): void {
  const x = found.get(rule) ?? { n: 0, ex: [] };
  x.n++;
  if (x.ex.length < (flag("all") ? 40 : 3)) x.ex.push(`${where}: ${example}`);
  found.set(rule, x);
}
const used = new Map<string, number>();
/** What broke and the functions it came through, without the paths. */
const trace = (e: unknown) => {
  const [head, ...at] = String((e as Error).stack ?? e).split("\n");
  return `${head} < ${at.slice(0, 7).map((x) => x.trim().replace(/^at (async )?/, "").replace(/\(?file:.*[\\/]([^\\/]+?:\d+):\d+\)?/, "($1)")).join(" < ")}`;
};

// ---------- the texts ----------

const seenText = new Set<string>();
/** The world being played, for the texts that name someone else in it. */
let theWorld: World | undefined;
/** A text anybody could read: what's wrong with it, if anything. */
/** The real gyms' head coaches are real people: no message, answer or line of the game's own is theirs (world/core.ts coachOf). */
let coaches: { w: World; re: RegExp | null; gyms: string[] } | undefined;
function realCoachIn(text: string): string | null {
  if (!theWorld) return null;
  if (coaches?.w !== theWorld) {
    const fighters = new Set(Object.values(theWorld.fighters).map((x) => `${x.first} ${x.surname}`));
    const real = Object.values(theWorld.gyms).filter((g) => g.real && g.headCoach && !fighters.has(g.headCoach));
    const names = [...new Set(real.map((g) => g.headCoach))];
    // (A gym named after its coach is still the gym: Chute Boxe Diego Lima.)
    coaches = { w: theWorld, gyms: real.filter((g) => g.name.includes(g.headCoach)).map((g) => g.name), re: names.length ? new RegExp(`(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?!\\p{L})`, "u") : null };
  }
  return coaches.re?.exec(coaches.gyms.reduce((t, g) => t.split(g).join(""), text))?.[0] ?? null;
}

function readable(text: unknown, from: string, about?: Fighter): void {
  if (typeof text !== "string") {
    if (text !== undefined && text !== null) say("a text that isn't one", `${from}: ${JSON.stringify(text)}`);
    return;
  }
  if (seenText.has(text)) return;
  seenText.add(text);
  if (TEXTS) texts.push(from + "\t" + text);
  for (const [rule, at] of faultsIn(text, from)) {
    // (An is a surname too: "An vs Ling".)
    if (/^"an" before/.test(rule) && /\bAn [a-z]/.test(text) && theWorld && Object.values(theWorld.fighters).some((x) => x.surname === "An")) continue;
    say(`text: ${rule}`, `${from}: "${at}"`);
  }
  const real = realCoachIn(text);
  if (real) say("text: a real gym's head coach by name", `${from}: ${real}: "${text.slice(0, 170)}"`);
  if (about?.sex === "F") {
    // Someone else in the text may be a man; a text with a woman's own name and only his words is worth a look.
    // (Her own name is no word about a man: Xiaonan He, on a card called "He vs. Almeida". Nor is anyone a man named with her.)
    const own = text.includes(about.surname);
    const said = text.replace("Dana White liked what he saw", "");
    const others = own ? said.split(`${about.first} ${about.surname}`).join("").replace(new RegExp(`\\b${about.surname} vs\\.|vs\\. ${about.surname}\\b`, "g"), "") : said;
    if (/\bhas died\b/.test(from) || (theWorld && Object.values(theWorld.fighters).some((x) => x.sex === "M" && text.includes(`${x.first} ${x.surname}`)))) return;
    if ((own || /^a fact/.test(from)) && /\b(he|his|him|himself)\b/i.test(others) && !/\b(she|her|hers|herself)\b/i.test(text)) say("text: a man's words about a woman?", `${from}: "${text.slice(0, 170)}"`);
  }
}

/** Messages whose answers are explained by a sheet under them (ui/advice.tsx). */
const SHEETS = new Set(["offer", "contract"]);
function readMessage(w: World, m: Message): void {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  readable(m.subject, "a message's subject", f);
  readable(m.body, `the message "${m.subject}"`, f);
  readable(m.from, "who a message is from");
  for (const a of m.actions ?? []) {
    readable(a.label, `an answer to "${m.subject}"`, f);
    readable(a.hint, `an answer's hint in "${m.subject}"`, f);
  }
  // A choice says what each answer does. A fight and a contract have a sheet of their own, and at the
  // microphone and in the booth the answer is the words.
  if ((m.actions?.length ?? 0) > 1 && !SHEETS.has(m.kind) && !m.actions!.some((a) => /^booth:/.test(a.id)) && m.actions!.some((a) => !a.hint)) say("an answer that doesn't say what it does", `"${m.subject}" (${m.kind}): ${m.actions!.filter((a) => !a.hint).map((a) => `"${a.label}"`).join(", ")}`);
  for (const x of m.facts ?? []) {
    readable(x.k, `a fact in "${m.subject}"`, f);
    readable(x.v, `a fact in "${m.subject}"`, f);
  }
  for (const x of m.outcome?.facts ?? []) readable(`${x.k}: ${x.v}`, `what came of "${m.subject}"`);
  // An agency reads about its client, not "you" (career/clientwords.ts).
  const you = saysYou(w, m);
  if (you) say("text: an agency spoken to as its client", `the message "${m.subject}": "…${you}…"`);
  const named = namesYou(w, m);
  if (named) say("text: your own message names you", `the message "${m.subject}": "…${named}…"`);
}

/** From 2027 the PFL is MVP: a text written then names the PFL only for its past (a belt won as the PFL, a former champion, a year before 2027). */
const PFL_PAST = /\b(?:is MVP now|is gone: from today|former|ex-|won as|as the PFL|in 20(?:1\d|2[0-6])|20(?:1\d|2[0-6]) PFL|PFL (?:World Championship|Championship|Europe|MENA|Africa|Lyon|Playoffs?|Challenger Series)|PFL's (?:last|old|former|final)|the PFL became|became MVP|until 2027|before 2027)\b/i;
/** A retired champion's recap names each belt by the day it was given up: as many PFL ones as were over by 2027. */
function beltsThen(text: unknown, f?: Fighter): unknown {
  if (typeof text !== "string" || !f || !theWorld) return text;
  const then = (theWorld.promos.pfl?.reigns ?? []).filter((r) => r.fighter === f.id && !r.interim && (r.lost ?? Infinity) < MVP_DAY).length;
  return text.replace(/World champion: [^.]*\./, (s) => ((s.match(/\bPFL\b/g) ?? []).length === then ? "" : s));
}

function saysPfl(text: unknown, day: number, from: string): void {
  if (day < MVP_DAY || typeof text !== "string") return;
  const m = text.match(/\bPFL\b/);
  if (!m || PFL_PAST.test(text)) return;
  const i = m.index ?? 0;
  say("text: PFL named after it became MVP", `${from}, ${fmtDate(day)}: "…${text.slice(Math.max(0, i - 60), i + 60)}…"`);
}

const readMsgs = new Set<string>();
const readNews = new Set<string>();
/** Messages an older version wrote (--open): only the answer they get from here on is read. */
const oldMsgs = new Set<string>();
const readWhys = new Set<string>();
function readAll(w: World): void {
  for (const m of w.inbox) {
    const by = lastDay(m);
    if (by !== undefined && w.day > by + 1) say("an invitation still open after its last day", `"${m.subject}" of ${fmtDate(m.day)}, open until ${fmtDate(by)}, on ${fmtDate(w.day)}`);
    const key = `${m.id}:${m.done ?? ""}`;
    if (readMsgs.has(key)) continue;
    readMsgs.add(key);
    if (!oldMsgs.has(m.id)) readMessage(w, m);
    readable(m.done, `the answer to "${m.subject}"`, m.fighter ? w.fighters[m.fighter] : undefined);
    for (const t of [m.subject, m.body, m.done, ...(m.actions ?? []).flatMap((a) => [a.label, a.hint])]) saysPfl(beltsThen(t, m.fighter ? w.fighters[m.fighter] : undefined), m.day, `the message "${m.subject}"`);
  }
  for (const [id, lines] of Object.entries(w.career.whys ?? {})) {
    if (readWhys.has(`${id}:${lines.length}`)) continue;
    readWhys.add(`${id}:${lines.length}`);
    for (const l of lines) readable(l.text, "why it went that way");
  }
  for (const n of w.news) {
    if (readNews.has(n.id)) continue;
    readNews.add(n.id);
    const only = n.fighters?.length === 1 ? w.fighters[n.fighters[0]] : undefined;
    readable(n.text, `the news (${n.kind})`, only);
    saysPfl(n.text, n.day, `the news (${n.kind})`);
  }
}

// ---------- the world's rules ----------

const faultsTold = new Set<string>();

const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);

function rules(w: World): void {
  const day = w.day;
  const at = fmtDate(day);
  const name = (id: string | null | undefined) => (id ? (w.fighters[id] ? `${fullName(w.fighters[id])} (${w.fighters[id].promo ?? "free"} ${w.fighters[id].div})` : id) : "nobody");
  const after = recent.length ? `; after ${recent.slice(-4).join(", ")}` : "";
  // Fights that are on.
  const on = new Map<string, string[]>();
  for (const b of Object.values(w.bouts)) {
    if (b.status !== "booked") continue;
    const A = w.fighters[b.a];
    const B = w.fighters[b.b];
    if (!A || !B) {
      say("a booked fight with nobody in a corner", `${at} ${b.id} ${name(b.a)} v ${name(b.b)}`);
      continue;
    }
    const ev = w.events[b.ev];
    if (!ev) say("a booked fight without a card", `${at} ${name(b.a)} v ${name(b.b)}${after}`);
    else {
      if (!ev.bouts.includes(b.id)) say("a booked fight its card doesn't list", `${at} ${ev.name}: ${name(b.a)} v ${name(b.b)}${after}`);
      if (ev.day !== b.day) say("a fight and its card on different days", `${at} ${ev.name} ${ev.day} against ${b.day}${after}`);
      if (ev.day < day && !b.awaiting) say("a fight left behind its day", `${at} ${ev.name} of ${fmtDate(ev.day)}: ${name(b.a)} v ${name(b.b)}${after}`);
    }
    if (b.a === b.b) say("a fighter against themself", `${at} ${name(b.a)}`);
    if (A.sex !== B.sex) say("a man against a woman", `${at} ${name(b.a)} v ${name(b.b)}`);
    for (const f of [A, B]) {
      if (!b.pending) on.set(f.id, [...(on.get(f.id) ?? []), b.id]);
      if (f.status !== "active") say("a retired fighter booked", `${at} ${name(f.id)}, ${ev?.name}${after}`);
      else if (!b.pending && !b.rtu && !b.am && f.promo !== b.promo && b.promo !== "dwcs" && PROMOTIONS[b.promo].tier !== "amateur") say("booked by a promotion they aren't with", `${at} ${name(f.id)} (${f.promo ?? "free"}) for ${ev?.name}, ${b.kind}${after}`);
      if (!b.pending && f.booked !== b.id) say("a booked fighter who doesn't know it", `${at} ${name(f.id)} for ${ev?.name}, booked ${f.booked}${after}`);
      if (f.injury && f.injury.until > b.day && !f.ctrl && !b.pending && b.day - day < 2) say("a hurt fighter about to fight", `${at} ${name(f.id)}: ${f.injury.name} until ${fmtDate(f.injury.until)}, fights ${fmtDate(b.day)}`);
      const gap = Math.abs(DIVISIONS[f.div].order - DIVISIONS[b.div].order);
      if (gap > 2 && b.kind !== "bmf") say("a fight far from a fighter's weight", `${at} ${name(f.id)} at ${b.div}`);
    }
    if ((b.kind === "title" || b.kind === "vacant" || b.kind === "interim") && b.rounds !== 5 && b.promo === "ufc") say("a UFC belt fight of three rounds", `${at} ${ev?.name}`);
  }
  for (const [id, list] of on) if (list.length > 1) say("booked twice", `${at} ${name(id)}: ${list.map((x) => w.events[w.bouts[x].ev]?.name).join(" and ")}${after}`);
  // Everyone.
  const gymSeen = new Set<string>();
  for (const f of Object.values(w.fighters)) {
    if (f.status === "active") {
      if (f.booked && !w.bouts[f.booked]) say("booked for a fight that isn't there", `${at} ${name(f.id)}: ${f.booked}${after}`);
      if (f.booked && w.bouts[f.booked] && w.bouts[f.booked].status !== "booked") say("booked for a fight that's over", `${at} ${name(f.id)}: ${w.events[w.bouts[f.booked].ev]?.name} (${w.bouts[f.booked].status})${after}`);
      const age = ageAt(f.birth, day);
      if (age < (f.amateur ? 14 : 18)) say("a pro too young", `${at} ${name(f.id)}, ${age.toFixed(1)}`);
      if (age > 48 && f.promo) say("still fighting past 48", `${at} ${name(f.id)}, ${age.toFixed(1)}`);
      if (f.promo && !PROMOTIONS[f.promo]) say("a promotion that isn't there", `${at} ${name(f.id)}`);
      if (f.contract && f.promo !== f.contract.promo) say("a contract with another promotion", `${at} ${name(f.id)}: ${f.contract.promo}${after}`);
      if (f.contract && f.contract.left < 0) say("a contract with fewer than no fights", `${at} ${name(f.id)}: ${f.contract.left}`);
      if (f.promo && !PROMOTIONS[f.promo].divisions.includes(f.div)) say("in a promotion without their weight", `${at} ${name(f.id)}`);
      if (!gymSeen.has(f.gym)) {
        gymSeen.add(f.gym);
        if (!w.gyms[f.gym]) say("a gym that isn't there", `${at} ${name(f.id)}: ${f.gym}`);
      }
    }
    for (const k of ATTRS) if (!num(f.attrs[k]) || f.attrs[k] < 1 || f.attrs[k] > 20) say("an attribute out of range", `${at} ${name(f.id)} ${k} ${f.attrs[k]}${after}`);
    for (const k of ["pop", "elo", "walk", "fatigue", "sharp", "morale", "streak", "height", "reach", "dmg"] as const) if (!num(f[k])) say("a number that isn't one", `${at} ${name(f.id)} ${k} ${f[k]}${after}`);
    if (f.pop < 0 || f.pop > 100 || f.morale < 0 || f.morale > 100 || f.fatigue < 0 || f.fatigue > 100) say("a meter out of range", `${at} ${name(f.id)}: popularity ${f.pop}, morale ${f.morale}, fatigue ${f.fatigue}${after}`);
    for (const r of [f.rec, f.am]) {
      if (Object.values(r).some((v) => !num(v) || v < 0)) say("a record with a wrong number", `${at} ${name(f.id)} ${JSON.stringify(r)}`);
      if (r.koW + r.subW + r.decW > r.w + 0.01 || r.koL + r.subL + r.decL > r.l + 0.01) say("more ways to win than wins", `${at} ${name(f.id)} ${JSON.stringify(r)}`);
    }
  }
  // Belts and rankings.
  for (const p of PROMO_IDS) {
    const ps = w.promos[p];
    if (!ps) continue;
    for (const d of Object.keys(ps.champs) as DivisionId[]) {
      const id = ps.champs[d];
      if (!id) continue;
      const f = w.fighters[id];
      if (!f) say("a champion who isn't there", `${at} ${p} ${d} ${id}`);
      else {
        if (f.status !== "active") say("a retired champion", `${at} ${p} ${d} ${name(id)}${after}`);
        if (f.promo !== p) say("a champion of somewhere they left", `${at} ${p} ${d} ${name(id)}${after}`);
        // Champion of two weights: at one of them. Of one: there.
        if (f.div !== d && ps.champs[f.div] !== id && ps.interim[f.div] !== id) say("a champion at another weight", `${at} ${p} ${d} ${name(id)}${after}`);
        const open = ps.reigns.filter((r) => r.div === d && !r.interim && r.lost === undefined);
        if (open.length !== 1 || open[0].fighter !== id) say("a belt and its reigns disagree", `${at} ${p} ${d} ${name(id)}: open ${open.map((r) => name(r.fighter)).join(", ") || "none"}${after}`);
      }
    }
    for (const d of Object.keys(ps.interim) as DivisionId[]) {
      const id = ps.interim[d];
      if (!id) continue;
      const f = w.fighters[id];
      if (!f || f.status !== "active" || f.promo !== p) say("an interim champion who can't be", `${at} ${p} ${d} ${name(id)}${after}`);
      if (ps.champs[d] === id) say("a champion holding the interim belt too", `${at} ${p} ${d} ${name(id)}${after}`);
      if (f && f.div !== d && ps.champs[f.div] !== id && ps.interim[f.div] !== id) say("an interim champion at another weight", `${at} ${p} ${d} ${name(id)}${after}`);
    }
    for (const d of Object.keys(ps.ranks) as DivisionId[]) {
      const list = ps.ranks[d] ?? [];
      if (new Set(list).size !== list.length) say("ranked twice in a list", `${at} ${p} ${d}`);
      for (const id of list) {
        const f = w.fighters[id];
        if (!f) say("a ranked fighter who isn't there", `${at} ${p} ${d} ${id}`);
        else if (f.status !== "active" && day - (f.retired ?? 0) > 1) say("a retired fighter ranked", `${at} ${p} ${d} ${name(id)}, retired ${fmtDate(f.retired ?? 0)}`);
        else if (f.status === "active" && f.promo !== p) say("ranked where they don't fight", `${at} ${p} ${d} ${name(id)}, joined ${fmtDate(f.joined)}${after}`);
        if (ps.champs[d] === id) say("a champion in the numbered list", `${at} ${p} ${d} ${name(id)}${after}`);
      }
    }
  }
  // Cards.
  const days = new Map<string, string>();
  for (const ev of Object.values(w.events)) {
    if (ev.status === "done") continue;
    if (ev.day < day) say("a card left behind its day", `${at} ${ev.name} of ${fmtDate(ev.day)}${after}`);
    const k = `${ev.promo}:${ev.day}`;
    // (The Inner Circle is ONE's late show on the night of Friday Fights.)
    if (days.has(k) && !ev.champ && !ev.rtu && ev.series !== "inner") say("two cards of a promotion on a day", `${at} ${days.get(k)} and ${ev.name}, ${fmtDate(ev.day)}`);
    days.set(k, ev.name);
    for (const id of ev.bouts) if (!w.bouts[id]) say("a card with a fight that isn't there", `${at} ${ev.name} ${id}${after}`);
  }
  // The career.
  const c = w.career;
  if (!num(c.money)) say("money that isn't a number", `${at} ${c.money}${after}`);
  // An agency pays its own bills and its share of a client's camp, never the client's fines.
  if (c.mode === "manager")
    for (const e of c.ledger) {
      if (e.day < day - 1) break;
      if (e.cat === "fine") say("a client's fine on the agency's account", `${at} ${e.what} ${money(e.amount)}${after}`);
    }
  // Past the overdraft only the bills that come anyway: a year of them at most, before the bank has its way.
  const deep = -overdraft(w) - 12 * (livingCost(w) + 4000) - 40000;
  if (c.money < deep) say("debt nobody stopped", `${at} ${money(c.money)}, the overdraft ends at ${money(-overdraft(w))}${after}`);
  // What the safety net caught (core/faults.ts): the day went on, but something in it broke.
  for (const x of w.faults ?? []) if (!faultsTold.has(x.where + x.text)) {
    faultsTold.add(x.where + x.text);
    say("a fault the safety net caught", `${fmtDate(x.day)} ${x.where}: ${x.text}${x.at ? ` (${x.at})` : ""}${after}`);
  }
  for (const x of c.ledger) if (!num(x.amount)) say("a line in the books that isn't a number", `${at} ${x.what} ${x.amount}`);
  for (const o of c.fightOffers) if (o.status === "open" && (!w.fighters[o.opp] || w.fighters[o.opp].status !== "active")) say("an offer to fight someone who's gone", `${at} ${name(o.opp)}${after}`);
  for (const id of c.fighters) {
    const f = w.fighters[id];
    if (!f) say("a client who isn't there", `${at} ${id}`);
    else if (!c.fc[id]) say("a client without a file", `${at} ${name(id)}`);
    else if (f.status === "active" && !f.ctrl) say("a client the player can't control", `${at} ${name(id)}${after}`);
  }
}

// ---------- the robot ----------

type Move = { name: string; can: (w: World, f: Fighter) => boolean; run: (w: World, f: Fighter, r: Rng) => unknown; odds?: number };

const booked = (w: World, f: Fighter) => {
  const b = f.booked ? w.bouts[f.booked] : undefined;
  return b && b.status === "booked" && !b.pending ? b : null;
};
const isChamp = (w: World, f: Fighter) => !!f.promo && Object.values(w.promos[f.promo].champs).includes(f.id);
const opp = (w: World, f: Fighter) => {
  const b = booked(w, f);
  return b ? w.fighters[b.a === f.id ? b.b : b.a] : undefined;
};
const campPicks = (r: Rng): CampPick =>
  r.pick<CampPick>([
    { k: "sparring", v: r.int(0, 2) as 0 | 1 | 2 },
    { k: "nutrition", v: r.int(0, 2) as 0 | 1 | 2 },
    { k: "site", v: r.pick(["home", "altitude", "topgym"] as const) },
    { k: "drill", v: r.pick([undefined, "strike", "grapple"] as const) },
    { k: "cut", v: r.pick(["early", "standard", "late"] as const) },
  ]);
const campOf = (w: World, f: Fighter): Camp | null => {
  const b = booked(w, f);
  if (!b) return null;
  const fc = w.career.fc[f.id];
  if (!fc.camp || fc.camp.bout !== b.id) startCamp(w, f, b);
  return w.career.fc[f.id].camp;
};

/** Every line somebody says, and every answer that can be given, is read as it comes up. */
const heard = (lines: { text: string }[], what: string, f: Fighter) => lines.forEach((l) => readable(l.text, what, f));
const offered = (list: { text: string; hint?: string; off?: string }[], what: string, f: Fighter) => list.forEach((m) => (readable(m.text, `an answer ${what}`, f), readable(m.hint, `an answer's hint ${what}`, f), readable(m.off, `why an answer can't be given ${what}`, f)));

/** A conversation to its end: any answer, until there's none left to give. */
function talkOut(w: World, f: Fighter, s: Scene | null, r: Rng): void {
  if (!s) return;
  for (let i = 0; i < 30 && !s.done && s.replies.length; i++) {
    offered(s.replies, `in the talk "${s.talk}"`, f);
    if (!reply(w, s.id, r.pick(s.replies).i)) break;
  }
  heard(s.log, `the talk "${s.talk}"`, f);
  if (!s.done) say("a conversation that doesn't end", `${fmtDate(w.day)} ${s.talk} at "${s.node}"`);
}

/** What a fighter can press, each only when its button is there. */
const MOVES: Move[] = [
  { name: "camp choice", odds: 3, can: (w, f) => !!booked(w, f), run: (w, f, r) => changeCamp(w, f, booked(w, f)!, campOf(w, f)!, campPicks(r)) },
  { name: "game plan", odds: 2, can: (w, f) => !!booked(w, f) && !!opp(w, f), run: (w, f, r) => setCampPlan(w, campOf(w, f)!, r.chance(0.5) ? suggestPlan(f.attrs, opp(w, f)!.attrs, f.reach - opp(w, f)!.reach) : { ...PRESETS[r.pick(Object.keys(PRESETS) as PlanStyle[])] }) },
  { name: "flight", can: (w, f) => !!booked(w, f) && !!tripOf(w, f, booked(w, f)!), run: (w, f, r) => { campOf(w, f); return chooseFly(w, f, booked(w, f)!, r.pick(FLIES)); } },
  { name: "walkout", can: (w, f) => !!booked(w, f), run: (w, f, r) => setWalkout(w, booked(w, f)!, f, r.pick(WALKOUTS).v) },
  { name: "film", can: (w, f) => !!opp(w, f), run: (w, f, r) => { const t = tapesOf(w, opp(w, f)!); return t.length && r.chance(0.7) ? watchTape(w, r.pick(t)).why : watchReel(w, opp(w, f)!).why; } },
  { name: "training week", odds: 2, can: () => true, run: (w, f, r) => { const fc = w.career.fc[f.id]; if (r.chance(0.3)) fc.plan = { ...fc.plan, custom: true, week: Array.from({ length: 10 }, () => r.pick(SESSION_IDS)) }; else if (r.chance(0.5)) fc.plan = { ...templatePlan(r.pick(TEMPLATES).id), custom: r.chance(0.3) }; else fc.plan = { ...fc.plan, custom: false, focus: r.pick(["balanced", "striking", "wrestling", "grappling", "conditioning"] as const), intensity: r.int(0, 2) as 0 | 1 | 2 }; } },
  { name: "gym", odds: 0.5, can: (w, f) => !booked(w, f), run: (w, f, r) => { const g = gymOptions(w, f); return g.length ? joinGym(w, f, r.pick(g).g.id) : undefined; } },
  { name: "weight", odds: 0.6, can: () => true, run: (w, f, r) => { const to = r.pick(Object.keys(DIVISIONS) as DivisionId[]); const ask = askFirst(f); const c = ask ? canAsk(w, f, to) : canMove(w, f, to); readable(c.why, "why a weight can't be changed", f); return c.ok ? (ask ? askMove(w, f, to) : moveDivision(w, f, to)) : undefined; } },
  { name: "hire", can: (w) => !!w.career.staffMarket?.pool.length, run: (w, f, r) => hirePerson(w, f, r.pick(w.career.staffMarket!.pool)) },
  { name: "let go", odds: 0.4, can: (w, f) => !!w.career.fc[f.id].team && Object.keys(w.career.fc[f.id].team!).length > 0, run: (w, f, r) => fireStaff(w, f, r.pick(Object.keys(w.career.fc[f.id].team!)) as never) },
  { name: "manager", odds: 0.5, can: (w) => w.career.mode === "fighter", run: (w, f, r) => (w.career.fc[f.id].manager ? fireManager(w, f) : hireManager(w, f, r.pick([40, 60, 75, f.pop >= 30 ? 90 : 60]))) },
  { name: "the same from now on", odds: 0.5, can: () => true, run: (w, _f, r) => { const h = r.pick(HABITS); setHabit(w, h.id, r.chance(0.65) ? r.pick(h.can).v : null); } },
  { name: "offer orders", can: () => true, run: (w, f, r) => (r.chance(0.6) ? setOfferOrder(w, f, r.pick(OFFER_ORDERS)) : setTerms(w, f, r.chance(0.5))) },
  { name: "reign plan", can: (w, f) => isChamp(w, f), run: (w, f, r) => setReignPlan(w, f, r.pick(REIGN_PLANS)) },
  { name: "think again about a fight, hurt", odds: 2, can: (w, f) => !!signedFight(w, f) && !!f.injury && f.injury.until > signedFight(w, f)!.day, run: (w, f) => { const m = withRng(w, (rng) => lookAgain(w, rng, f)); if (m?.needs) offered(m.actions!.map((a) => ({ key: a.id, text: a.label, hint: a.hint })), "at the doctor's second look", f); return m?.body; } },
  { name: "ask for a fight", can: (w, f) => !booked(w, f) && !!f.promo, run: (w, f) => askForFight(w, f) },
  { name: "negotiate", odds: 3, can: (w, f) => w.career.contractOffers.some((o) => o.fighter === f.id && o.status === "open"), run: (w, f, r) => { const o = w.career.contractOffers.find((x) => x.fighter === f.id && x.status === "open")!; const up = r.range(1, 1.6); const out = withRng(w, (rng) => counterOffer(w, rng, o.id, { show: Math.round(o.show * up), win: Math.round(o.win * up), fights: r.int(Math.max(1, o.fights - 1), o.fights + 2), rematch: r.chance(0.3), headline: r.chance(0.3) ? Math.round(o.show * 0.5) : undefined, noChamp: r.chance(0.3) && o.champClause, out: r.chance(0.3) && !o.outClause })); return (out as { text?: string }).text; } },
  {
    name: "at the table",
    odds: 3,
    can: (w, f) => w.career.contractOffers.some((o) => o.fighter === f.id && o.status === "open"),
    run: (w, f, r) => {
      const o = w.career.contractOffers.find((x) => x.fighter === f.id && x.status === "open")!;
      const most = o.limit * 1.35;
      let step: Step = "top";
      for (let i = r.int(2, 9); i > 0 && o.status === "open"; i--) {
        const list = movesNow(w, o, step);
        offered(list, "at the table", f);
        // Signing and leaving are the page's; the pen opens a sheet of its own (counterOffer, above).
        const on = list.filter((m) => !m.off && m.key !== "sign" && m.key !== "write" && (m.key !== "stand" || r.chance(0.2)));
        if (!on.length) break;
        const m = r.pick(on);
        if (m.go) step = m.go;
        else {
          withRng(w, (rng) => playTable(w, rng, o, m.key));
          step = "top";
        }
      }
      heard(saidSoFar(w, o), "the table", f);
      if (o.status === "open" && o.show > most) say("a table that gave more than it had", `${fmtDate(w.day)} ${PROMOTIONS[o.promo].short}: ${money(o.show)}, with ${money(most)} at the most`);
    },
  },
  {
    name: "argue in public",
    can: (w, f) => !feudOpen(w, feudOf(w, f)) && calloutChoices(w, f).length > 0,
    run: (w, f, r) => {
      const t = r.pick(calloutChoices(w, f));
      if (!calloutCheck(w, f, t).ok) return;
      const list = openers(w, f, t);
      offered(list, "in public", f);
      withRng(w, (rng) => startFeud(w, rng, f, t, r.pick(list).key as CallTone));
      for (let i = 0; i < 10 && feudOpen(w, feudOf(w, f)); i++) {
        const next = feudMoves(w, f);
        offered(next, "in public", f);
        withRng(w, (rng) => answerFeud(w, rng, f, r.pick(next).key));
      }
      const x = feudOf(w, f);
      if (!x) return say("an argument nobody remembers", `${fmtDate(w.day)} ${fullName(f)} and ${fullName(t)}`);
      heard(x.log, "an argument in public", f);
      if (x.open) say("an argument that never ends", `${fmtDate(w.day)} ${fullName(f)} and ${fullName(t)}`);
    },
  },
  {
    name: "talk to somebody",
    odds: 2.5,
    can: () => true,
    run: (w, f, r) => {
      const waiting = openScenes(w).filter((s) => s.fighter === f.id);
      if (waiting.length) return talkOut(w, f, sit(w, r.pick(waiting).id), r);
      const all = peopleOf(w, f).flatMap((p) => topicsFor(w, f, p).topics.map((x) => ({ p, x })));
      all.forEach((x) => readable(x.x.about, "something to talk about", f));
      if (!all.length) return;
      const { p, x } = r.pick(all);
      talkOut(w, f, startTalk(w, f, p.key, x.id), r);
    },
  },
  { name: "job", can: () => true, run: (w, f, r) => setJob(w.career.fc[f.id], r.pick(JOB_IDS)) },
  { name: "life style", can: () => true, run: (w, _f, r) => { w.career.lifestyle = r.pick(["lean", "normal", "comfort"] as const); } },
  { name: "loan", odds: 0.3, can: (w) => loanLimit(w) > 0, run: (w, _f, r) => takeLoan(w, Math.min(loanLimit(w), r.pick([1000, 5000, 20000]))) },
  { name: "advance", can: (w, f) => !!advanceFor(w, f), run: (w, f) => takeAdvance(w, f) },
  { name: "invest", can: (w) => w.career.money > 5000, run: (w, _f, r) => (r.chance(0.7) || !w.career.invest?.balance ? invest(w, Math.round(w.career.money * r.range(0.05, 0.4))) : withdrawInvestment(w, w.career.invest.balance)) },
  { name: "own gym", odds: 0.6, can: (w) => w.career.mode === "fighter", run: (w, f, r) => { const mine = playerGym(w); if (mine) return r.chance(0.7) ? upgradeGym(w) : sellGym(w); const t = r.pick(OWN_GYMS); const no = cantOpen(w, f, OWN_GYMS.indexOf(t), `${f.surname} MMA`); readable(no, "why a gym can't be opened"); return no ? undefined : openGym(w, f, OWN_GYMS.indexOf(t), `${f.surname} MMA`); } },
  { name: "buy out", odds: 0.3, can: (w, f) => !cantBuyOut(w, f) && w.career.mode === "fighter", run: (w, f) => buyOut(w, f) },
  { name: "talk about a fight", can: (w, f) => talkableFights(w, f).length > 0, run: (w, f, r) => withRng(w, (rng) => talkFight(w, rng, f, r.pick(talkableFights(w, f)), r.pick(Object.keys(TALK_TONES)) as TalkTone)) },
  { name: "call out", can: (w, f) => calloutChoices(w, f).length > 0, run: (w, f, r) => { const t = r.pick(calloutChoices(w, f)); const c = calloutCheck(w, f, t); if (!c.ok) return readable((c as { why?: string }).why, "why a call-out can't be made"); return withRng(w, (rng) => callOut(w, rng, f, t, r.pick(Object.keys(CALL_TONES)) as CallTone)).text; } },
  { name: "make peace", odds: 0.5, can: (w, f) => calloutChoices(w, f).length > 0, run: (w, f, r) => makePeace(w, f, r.pick(calloutChoices(w, f))) },
  { name: "pitch to a promotion", odds: 1.5, can: (w, f) => pitchTargets(w, f).length > 0, run: (w, f, r) => { const p = r.pick(pitchTargets(w, f)); const asks = asksFor(w, f, p); if (!asks.length) return; const ask = r.pick(asks); const div = ask === "weight" ? pitchWeights(w, f)[0] : undefined; const vs = ask === "opponent" ? pitchOpponents(w, f)[0]?.id : undefined; if ((ask === "weight" && !div) || (ask === "opponent" && !vs)) return; const o = { div, opp: vs }; const read = readPitch(w, f, p, ask, o); for (const x of read.why) readable(x.text, `the read on a pitch (${ask})`, f); readable(read.yes, `what a pitch brings (${ask})`, f); readable(read.blocked, `why a pitch waits (${ask})`, f); return read.blocked ? undefined : withRng(w, (rng) => sendPitch(w, rng, f, p, ask, o)); } },
  { name: "bidding war", odds: 0.4, can: (w, f) => pitchTargets(w, f).filter((p) => p !== f.promo).length > 1 && !f.promo, run: (w, f, r) => withRng(w, (rng) => sendAuction(w, rng, f, r.shuffle(pitchTargets(w, f).filter((p) => p !== f.promo)).slice(0, 3))) },
  { name: "ask for a night at home", can: (w, f) => canAskHome(w, f).ok, run: (w, f) => askHome(w, f) },
  { name: "rehab", can: (w, f) => !!piOffer(w, f), run: (w, f) => rehabAtPI(w, f) },
  { name: "meet on the mats", odds: 0.4, can: () => true, run: (w, f, r) => { const o = Object.values(w.fighters).filter((x) => x.sex === f.sex && x.status === "active" && x.id !== f.id && x.pop > 20 && Math.abs(DIVISIONS[x.div].order - DIVISIONS[f.div].order) < 3); if (!o.length) return; const x = r.pick(o); const v = matsVenue(f, x); readable(v.why, "why two can't meet on the mats", f); return v.comp ? challengeOnMats(w, f, x) : undefined; } },
  { name: "farewell", odds: 0.2, can: (w, f) => !!farewellCase(w, f) && (w.career.mode === "fighter" || wouldListen(w, f)), run: (w, f, r) => (w.career.fc[f.id].farewell && r.chance(0.5) ? callOffFarewell(w, f) : askFarewell(w, f).text) },
];

const AGENCY: { name: string; odds?: number; can: (w: World) => boolean; run: (w: World, r: Rng) => unknown }[] = [
  { name: "sign a client", odds: 3, can: (w) => w.career.fighters.length < clientCapacity(w), run: (w, r) => { const free = Object.values(w.fighters).filter((f) => f.status === "active" && !f.ctrl && !f.amateur && (f.pop < 30 || r.chance(0.05))); if (!free.length) return; const kinds = [undefined, ...(Object.keys(PROMISE) as PromiseKind[])]; return withRng(w, (rng) => pitch(w, rng, r.pick(free), w.career.agency!.cut, r.pick(kinds))); } },
  {
    name: "sit down with somebody",
    odds: 3,
    can: (w) => w.career.fighters.length < clientCapacity(w),
    run: (w, r) => {
      const free = Object.values(w.fighters).filter((f) => f.status === "active" && !f.ctrl && (f.pop < 30 || r.chance(0.05)));
      if (!free.length) return;
      const f = r.pick(free);
      const no = cantSit(w, f);
      if (no) return no;
      for (let i = 0; i < 16; i++) {
        const s = openSitting(w, f) ?? (i ? undefined : freshSitting(w, f));
        if (!s) break;
        const list = sitMoves(w, f, s);
        offered(list, "at a sit-down", f);
        sitChance(w, f, s).why.forEach((x) => readable(x.text, "a reason at a sit-down", f));
        const m = r.pick(list.filter((x) => x.key !== "skip" || r.chance(0.2)));
        withRng(w, (rng) => sitDown(w, rng, f, m.key));
      }
      const s = lastSitting(w, f);
      if (!s) return say("a meeting nobody remembers", `${fmtDate(w.day)} ${fullName(f)}`);
      heard(s.log, "a sit-down", f);
      if (!s.end) say("a meeting that never ends", `${fmtDate(w.day)} ${fullName(f)}`);
      if (s.end === "yes" && !w.career.fighters.includes(f.id)) say("a signature that signed nobody", `${fmtDate(w.day)} ${fullName(f)}`);
    },
  },
  {
    name: "ask for another cut",
    can: (w) => w.career.fighters.length > 0,
    run: (w, r) => {
      const f = w.fighters[r.pick(w.career.fighters)];
      const no = cantAskShare(w, f);
      if (no) return no;
      const to = r.int(SHARE_LOW, SHARE_HIGH);
      shareOdds(w, f, to).why.forEach((x) => readable(x.text, "a reason about the cut", f));
      return withRng(w, (rng) => askShare(w, rng, f, to));
    },
  },
  { name: "agents", odds: 0.6, can: (w) => !!w.career.agency, run: (w, r) => (r.chance(0.5) ? hireStaff(w) : cantLetAgentGo(w) ?? letAgentGo(w)) },
  { name: "drop a client", odds: 0.3, can: (w) => w.career.fighters.length > 2, run: (w, r) => dropClient(w, w.fighters[r.pick(w.career.fighters)]) },
  { name: "talk about stopping", odds: 0.6, can: (w) => w.career.fighters.some((id) => !cantRaise(w, w.fighters[id])), run: (w, r) => raiseEnd(w, w.fighters[r.pick(w.career.fighters.filter((id) => !cantRaise(w, w.fighters[id])))]).text },
  { name: "agency staff", can: () => true, run: (w, r) => { const k = r.pick(Object.keys(ROLES)) as keyof typeof ROLES; return r.chance(0.65) ? hireRole(w, k) : fireRole(w, k); } },
  { name: "promise", can: (w) => w.career.fighters.length > 0, run: (w, r) => { const f = w.fighters[r.pick(w.career.fighters)]; const k = r.pick(Object.keys(PROMISE)) as PromiseKind; const no = cantPromise(w, f, k); readable(no, "why a promise can't be made", f); return no ? undefined : makePromise(w, f, k); } },
];

const OWNER: { name: string; can: (w: World) => boolean; run: (w: World, r: Rng) => unknown }[] = [
  { name: "buy a promotion", can: (w) => !w.career.promoter && buyable(w).some((p) => promoPrice(p) < w.career.money), run: (w, r) => buyPromotion(w, r.pick(buyable(w).filter((p) => promoPrice(p) < w.career.money))) },
  { name: "ticket price", can: (w) => !!w.career.promoter, run: (w, r) => setTicketPrice(w, r.pick([0.7, 1, 1.3, 1.6])) },
  { name: "book a main event", can: (w) => !!w.career.promoter, run: (w, r) => { const ev = Object.values(w.events).filter((e) => e.promo === w.career.promoter!.id && e.status !== "done" && e.day > w.day + 7).sort((a, b) => a.day - b.day)[0]; const free = ownedRoster(w).filter((f) => !f.booked && !f.injury); if (!ev || free.length < 2) return; const a = r.pick(free); const b = free.find((x) => x.div === a.div && x.id !== a.id); return b ? bookMainEvent(w, ev.id, a.id, b.id) : undefined; } },
  { name: "sell the promotion", can: (w) => !!w.career.promoter, run: (w, r) => (r.chance(0.1) ? sellPromotion(w) : undefined) },
];

function press(w: World, name: string, run: () => unknown): void {
  recent.push(name);
  if (recent.length > 12) recent.shift();
  used.set(name, (used.get(name) ?? 0) + 1);
  try {
    const out = run();
    const t = typeof out === "string" ? out : undefined;
    // (Shown as every short word from the game is, state/store.ts toast.)
    if (t !== undefined) readable(tidyText(t), `what "${name}" said`);
  } catch (e) {
    say(`"${name}" breaks`, `${fmtDate(w.day)} ${trace(e)}`);
  }
}

function weightedPick<T extends { odds?: number }>(r: Rng, list: T[]): T {
  return r.weighted(list, (x) => x.odds ?? 1);
}

function mediaTime(w: World, m: Message, r: Rng): boolean {
  if (!m.data?.session && m.kind !== ("media" as Message["kind"])) return false;
  const s = openSession(w, m);
  if (!s || s.done) return false;
  // An answer can bring another question: the list grows while it's being answered.
  for (let i = 0; i < s.questions.length; i++) {
    readable(s.questions[i].q, "a reporter's question", w.fighters[s.fighter]);
    for (const a of s.questions[i].answers) readable(a.text, "an answer to the press", w.fighters[s.fighter]);
    if (r.chance(0.03)) {
      readable(walkOut(w, s), "walking out on the press");
      return true;
    }
    readable(answerQuestion(w, s, i, r.int(0, s.questions[i].answers.length - 1)), "the room's reply", w.fighters[s.fighter]);
  }
  if (!sessionComplete(s)) say("a press session that can't be finished", `${fmtDate(w.day)} ${m.subject}`);
  readable(finishSession(w, s), "the end of a press session");
  for (const h of s.heads ?? []) readable(h.text, "a headline", w.fighters[s.fighter]);
  return true;
}

/** What a sensible player presses: what the game advises, else yes, else the first choice. */
function advised(list: MessageAction[]): MessageAction {
  return list.find((a) => a.primary) ?? list.find((a) => /^(accept|sign|yes)\b|:(accept|sign|yes)$/.test(a.id)) ?? list[0];
}

/** A sensible week: a manager as soon as there's money for one, a job while the purses don't pay the bills. */
function steadyWeek(w: World): void {
  const f = w.fighters[w.career.fighters[0]];
  if (!f || f.status !== "active" || w.career.mode !== "fighter") return;
  const fc = w.career.fc[f.id];
  if (!fc.manager && !f.amateur && w.career.money > 3000) press(w, "manager", () => hireManager(w, f, f.pop >= 40 ? 75 : 60));
  const job = f.promo === "ufc" || w.career.money > 40000 ? "none" : w.career.money < 4000 ? "part" : undefined;
  if (job && jobOf(fc) !== job) press(w, "job", () => setJob(fc, job));
}

/** One line for a year of a steady career. */
function yearLine(w: World, n: number, was: { w: number; l: number; money: number; msgs: number; needs: number }): void {
  const f = w.fighters[w.career.fighters[0] ?? w.career.retiredFighter ?? ""];
  if (!f) return;
  const r = { w: f.rec.w + f.am.w, l: f.rec.l + f.am.l };
  const place = f.promo ? w.promos[f.promo].champs[f.div] === f.id ? "champion" : (() => { const i = (w.promos[f.promo].ranks[f.div] ?? []).indexOf(f.id); return i >= 0 ? `#${i + 1}` : "unranked"; })() : "";
  console.log(`   year ${n}: age ${ageAt(f.birth, w.day).toFixed(0)}, ${f.status !== "active" ? "retired" : `${f.promo ? PROMOTIONS[f.promo].short : "free agent"} ${place}`}, ${r.w - was.w}-${r.l - was.l} in the year, ${f.rec.w}-${f.rec.l}${f.am.w + f.am.l ? ` (amateur ${f.am.w}-${f.am.l})` : ""}, overall ${ovrOf(f.attrs).toFixed(0)}, ${money(w.career.money)} (${w.career.money >= was.money ? "+" : "-"}${money(Math.abs(w.career.money - was.money))}), popularity ${f.pop.toFixed(0)}, ${tally.msgs - was.msgs} messages, ${tally.needs - was.needs} to answer`);
}
const tally = { msgs: 0, needs: 0 };

function settle(w: World, r: Rng): void {
  for (let g = 0; g < 60; g++) {
    const list = blocking(w);
    // Questions that needn't be answered are answered now and then too.
    const open = STEADY ? [] : w.inbox.filter((m) => !m.needs && !m.done && m.actions?.length && r.chance(0.2)).slice(0, 2);
    const todo = [...list, ...open];
    if (!todo.length) return;
    for (const m of todo) {
      if (m.done) continue;
      if (!oldMsgs.has(m.id)) readMessage(w, m);
      recent.push(`"${m.subject}"`);
      if (recent.length > 12) recent.shift();
      try {
        if (r.chance(0.6) && mediaTime(w, m, r) && m.done) continue;
        if (!m.actions?.length) {
          if (m.kind === "offer" || m.kind === "contract") say("a question with nothing to press", `${fmtDate(w.day)} ${m.kind}: ${m.subject}`);
          m.needs = false;
          m.done = "ok";
          continue;
        }
        // Only what's on: a choice the bank won't pay for has its button off.
        const open = m.actions.filter((x) => !cantChoose(w, m, x));
        const a = STEADY ? advised(open) : r.pick(open);
        const was = m.done;
        const text = answer(w, m.id, a.id);
        used.set(`answer:${a.id.split(":")[0]}`, (used.get(`answer:${a.id.split(":")[0]}`) ?? 0) + 1);
        if (!text && m.done === a.id && m.needs === false) say("an answer that does nothing", `${fmtDate(w.day)} "${m.subject}": ${a.label} (${a.id})`);
        if (m.needs && m.done === was && blocking(w).includes(m)) m.tries = (m.tries ?? 0) + 1;
      } catch (e) {
        say("an answer breaks", `${fmtDate(w.day)} "${m.subject}": ${trace(e)}`);
        m.needs = false;
        m.done = "broken";
      }
    }
  }
  for (const m of blocking(w)) {
    say("Continue sticks on a message", `${fmtDate(w.day)} "${m.subject}" (${m.kind}): ${(m.actions ?? []).map((a) => a.id).join(", ")}`);
    m.needs = false;
    m.done = "stuck";
  }
}

declare module "../src/model/types" {
  interface Message {
    tries?: number;
  }
}

/** One fighter, followed: what changed today, with the day's news and letters about them. */
const WATCH = opt("watch");
const lastSeen = new Map<string, string>();
function watch(w: World): void {
  for (const f of Object.values(w.fighters)) {
    if (fullName(f) !== WATCH) continue;
    const belts = PROMO_IDS.flatMap((p) => Object.entries(w.promos[p].champs).filter(([, id]) => id === f.id).map(([d]) => `${p} ${d}`));
    const b = f.booked ? w.bouts[f.booked] : undefined;
    const now = [f.status, f.amateur ? "amateur" : "pro", f.promo ?? "free", f.div, `${f.rec.w}-${f.rec.l}`, `age ${ageAt(f.birth, w.day).toFixed(2)}`.slice(0, 7), b ? `booked ${b.promo} ${b.div} ${b.kind}` : "", belts.length ? `belts ${belts.join(", ")}` : ""].filter(Boolean).join(" · ");
    if (lastSeen.get(f.id) === now) continue;
    lastSeen.set(f.id, now);
    const news = w.news.filter((n) => n.day >= w.day - 1 && n.fighters?.includes(f.id)).map((n) => n.text);
    const mail = w.inbox.filter((m) => m.day >= w.day - 1 && (m.fighter === f.id || m.body.includes(f.surname))).map((m) => m.subject);
    console.log(`    ${fmtDate(w.day)} ${f.id} ${now}${news.length ? ` | ${news.join(" | ")}` : ""}${mail.length ? ` | letters: ${mail.join("; ")}` : ""}`);
  }
}

function play(w: World, r: Rng, days: number, o: { rich?: boolean; scenarios?: boolean; retire?: number }): void {
  const end = w.day + days;
  let nextRules = w.day;
  const from = w.day;
  let since = { w: 0, l: 0, money: w.career.money, msgs: 0, needs: 0 };
  const mark = () => {
    const f = w.fighters[w.career.fighters[0] ?? w.career.retiredFighter ?? ""];
    since = { w: f ? f.rec.w + f.am.w : 0, l: f ? f.rec.l + f.am.l : 0, money: w.career.money, msgs: tally.msgs, needs: tally.needs };
  };
  mark();
  const seenMsg = new Set(w.inbox.map((m) => m.id));
  while (w.day < end) {
    const before = w.day;
    if (WATCH) watch(w);
    settle(w, r);
    for (let ev = fightNight(w), g = 0; ev && g < 10; ev = fightNight(w), g++) {
      const waiting = openFightNight(w, ev);
      for (const b of waiting) {
        try {
          if (!resolvePlayerBout(w, b, quickSim(w, b))) say("a fight that won't go in the books", `${fmtDate(w.day)} ${ev.name}`);
        } catch (e) {
          say("a fight night breaks", `${fmtDate(w.day)} ${ev.name}: ${trace(e)}`);
          b.status = "cancelled";
        }
      }
      if (g === 9) say("a fight night that never ends", `${fmtDate(w.day)} ${ev.name}`);
    }
    if (STEADY && isMonday(w.day)) steadyWeek(w);
    const n = STEADY ? 0 : isMonday(w.day) ? 3 : r.chance(0.35) ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const mine = w.career.fighters.map((id) => w.fighters[id]).filter((f) => f?.status === "active");
      if (mine.length && r.chance(w.career.mode === "manager" ? 0.7 : 0.94)) {
        const f = r.pick(mine);
        const can = MOVES.filter((m) => m.can(w, f));
        const m = weightedPick(r, can);
        press(w, m.name, () => m.run(w, f, r));
      } else if (w.career.mode === "manager" && w.career.agency) {
        const can = AGENCY.filter((m) => m.can(w));
        if (can.length) {
          const m = weightedPick(r, can);
          press(w, m.name, () => m.run(w, r));
        }
      }
      if (o.rich && r.chance(0.4)) {
        const can = OWNER.filter((m) => m.can(w));
        if (can.length) {
          const m = r.pick(can);
          press(w, m.name, () => m.run(w, r));
        }
      }
    }
    if (o.scenarios && r.chance(1 / 60)) {
      const s = r.pick(SCENARIOS);
      press(w, `scenario: ${s.name}`, () => runScenario(w, s.id));
    }
    // Retired, the career goes on: the booth, then a protégé or an agency.
    if (o.retire !== undefined && w.day - w.start > o.retire && w.career.mode === "fighter" && !w.career.retiredFighter) {
      const f = w.fighters[w.career.fighters[0]];
      if (f?.status === "active") press(w, "retire", () => retirePlayer(w, f));
    }
    if (w.career.retiredFighter && w.career.mode === "fighter") {
      if (!w.career.booth && boothOffer(w) && r.chance(0.2)) press(w, "join the booth", () => joinBooth(w));
      else if (w.career.booth && r.chance(0.004)) press(w, "leave the booth", () => leaveBooth(w));
      else if (w.day - (w.career.retiredAt ?? w.day) > 120) {
        const p = protegeOptions(w);
        if (p.length && r.chance(0.5)) press(w, "become a coach", () => becomeCoach(w, r.pick(p).id));
        else press(w, "open an agency", () => becomeManager(w, "The Robot Agency"));
      }
    }
    settle(w, r);
    try {
      advanceDay(w);
    } catch (e) {
      say("a day breaks", `${fmtDate(w.day)}: ${trace(e)}; after ${recent.slice(-4).join(", ")}`);
      if (w.day === before) w.day++;
    }
    if (w.day <= before) {
      say("a day that doesn't pass", fmtDate(w.day));
      w.day = before + 1;
    }
    if (STEADY) {
      for (const m of w.inbox) if (!seenMsg.has(m.id)) {
        seenMsg.add(m.id);
        tally.msgs++;
        if (m.needs || m.actions?.length) tally.needs++;
      }
      if ((w.day - from) % 365 === 0) {
        yearLine(w, (w.day - from) / 365, since);
        mark();
      }
    }
    readAll(w);
    if (w.day >= nextRules) {
      rules(w);
      nextRules = w.day + (quick ? 3 : 5);
    }
  }
}

// ---------- the careers ----------

const me = (x: Partial<CreatedFighter>): CreatedFighter => ({ first: "Robo", surname: "Tester", sex: "M", country: "US", div: "LW", age: 21, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent: "prospect", start: "amateur", ...x }) as CreatedFighter;
const CAREERS: { id: string; what: string; o: Partial<NewGameOptions>; play?: Parameters<typeof play>[3]; ready?: (w: World) => void }[] = [
  { id: "amateur", what: "an amateur man from Indonesia", o: { created: me({ country: "ID", div: "FW", height: 68, reach: 69, art: "muaythai", talent: "prospect" }) } },
  { id: "amateurw", what: "an amateur woman from Brazil", o: { created: me({ first: "Roberta", sex: "F", country: "BR", div: "WSW", height: 64, reach: 64, art: "bjj", talent: "phenom" }) } },
  { id: "debut", what: "a pro debut in England", o: { created: me({ country: "GB-ENG", start: "debut", age: 23, div: "BW", height: 67, reach: 68, art: "boxing" }), challenge: "hardcore" } },
  { id: "prospect", what: "a regional prospect from Japan", o: { created: me({ country: "JP", start: "regional", age: 25, div: "FLY", height: 65, reach: 66, art: "judo", talent: "phenom" }), challenge: "belts" } },
  { id: "champion", what: "the UFC featherweight champion", o: { takeover: "champ:ufc:FW" } },
  { id: "championw", what: "a UFC women's champion", o: { takeover: "champ:ufc:WFLY" } },
  { id: "ranked", what: "the UFC's number five at welterweight", o: { takeover: "rank:ufc:WW:4" }, play: { retire: 420 } },
  { id: "pfl", what: "a PFL champion", o: { takeover: "champ:pfl:LW" } },
  { id: "ksw", what: "a KSW champion", o: { takeover: "champ:ksw:MW" }, play: { scenarios: true } },
  { id: "agency", what: "an agency", o: { mode: "manager" } },
  { id: "owner", what: "a rich champion who buys a promotion", o: { takeover: "champ:ufc:MW" }, play: { rich: true }, ready: (w) => { w.career.money = 60_000_000; } },
];

function begin(c: (typeof CAREERS)[number], seed: number): World {
  const base: NewGameOptions = { name: "Robot", seed, mode: "fighter", difficulty: (["easy", "normal", "hard", "veryhard"] as const)[seed % 4] as NewGameOptions["difficulty"], ...c.o };
  if (base.takeover?.includes(":")) {
    // Whoever holds the place on the day the world begins.
    const [how, p, d, n] = base.takeover.split(":");
    const probe = createWorld(roster, { name: "x", seed: 1, mode: "manager", difficulty: "normal" });
    const ps = probe.promos[p as keyof typeof probe.promos];
    const id = how === "champ" ? ps.champs[d as DivisionId] ?? ps.ranks[d as DivisionId]?.[0] : ps.ranks[d as DivisionId]?.[Number(n)];
    base.takeover = id ?? undefined;
    if (!id) say("nobody to take over", c.id);
  }
  if (c.o.mode === "manager") {
    const probe = createWorld(roster, { ...base });
    base.clients = starterClients(probe, 12).slice(0, 3).map((f) => f.id);
    base.agency = "The Robot Agency";
    base.managerName = "Robo Manager";
  }
  const w = createWorld(roster, base);
  c.ready?.(w);
  return w;
}

const t0 = Date.now();
const LIST: ((typeof CAREERS)[number] & { file?: string })[] = OPEN ? OPEN.map((file) => ({ id: file.replace(/^.*[\\/]/, ""), what: `the career in ${file.replace(/^.*[\\/]/, "")}`, o: {}, file })) : CAREERS;
for (const c of LIST) {
  if (ONLY && !ONLY.includes(c.id)) continue;
  const seed = SEED * 1000 + LIST.indexOf(c);
  where = c.id;
  recent.length = 0;
  const t = Date.now();
  let w: World;
  try {
    if (c.file) {
      const { world, fixes } = await importFile(new File([readFileSync(c.file, "utf8")], c.id));
      w = world;
      // What an older version wrote stays as it wrote it: only what's written from here on is read.
      for (const m of w.inbox) {
        oldMsgs.add(m.id);
        readMsgs.add(`${m.id}:${m.done ?? ""}`);
      }
      for (const n of w.news) readNews.add(n.id);
      for (const [id, lines] of Object.entries(w.career.whys ?? {})) readWhys.add(`${id}:${lines.length}`);
      console.log(`${c.id}: opened on ${fmtDate(w.day)}${fixes.length ? `, repaired: ${fixes.join("; ")}` : ", nothing to repair"}`);
    } else w = begin(c, seed);
  } catch (e) {
    say("a career that won't start", trace(e));
    continue;
  }
  theWorld = w;
  play(w, new Rng(`robot:${seed}`), Math.round(365 * years), c.play ?? {});
  const f = w.fighters[w.career.fighters[0] ?? w.career.retiredFighter ?? ""];
  console.log(`${c.what}: ${((w.day - w.start) / 365).toFixed(1)} years in ${((Date.now() - t) / 1000).toFixed(0)} s; ${f ? `${fullName(f)} ${f.rec.w}-${f.rec.l}${f.amateur ? ` (amateur ${f.am.w}-${f.am.l})` : ""}, overall ${ovrOf(f.attrs).toFixed(0)}` : `${w.career.fighters.length} clients`}, ${w.career.mode}, $${Math.round(w.career.money).toLocaleString("en-US")}, ${w.inbox.length} messages`);
  // Where the money came from and went, the biggest first.
  if (flag("money")) {
    const low = Math.min(...w.career.monthly.map((m) => m.bal), w.career.money);
    const bank = w.career.bank;
    console.log(`  balance: lowest month-end ${money(low)}, now ${money(w.career.money)}, overdraft to ${money(-overdraft(w))}${w.career.debt ? `, owes ${money(w.career.debt.left)}` : ""}${bank?.broke ? `, bankrupt ${fmtDate(bank.broke.day)}` : ""}; by month: ${w.career.monthly.filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 12)) === 0).map((m) => money(m.bal)).join(" ")}`);
    const by = new Map<string, number>();
    for (const e of w.career.ledger) {
      const k = e.what.replace(/[:(].*/, "").replace(/[\d$,.]+/g, "#").trim();
      by.set(k, (by.get(k) ?? 0) + e.amount);
    }
    const top = [...by].sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 24);
    console.log(`  money: ${top.map(([k, v]) => `${k} ${v < 0 ? "-" : "+"}$${Math.abs(Math.round(v)).toLocaleString("en-US")}`).join("; ")}`);
  }
}

if (TEXTS) writeFileSync(TEXTS, texts.join("\n"));
if (flag("moves")) console.log(`\nPressed: ${[...used].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")}`);
const unpressed = [...MOVES, ...(ONLY && !ONLY.includes("agency") ? [] : AGENCY), ...(ONLY && !ONLY.includes("owner") ? [] : OWNER)].filter((m) => !used.has(m.name)).map((m) => m.name);
if (unpressed.length) console.log(`Never offered: ${unpressed.join(", ")}`);
// (A verb after "you" that career/clientwords.ts doesn't list is guessed: worth a place in its list.)
if (unknownWords.size) console.log(`Verbs guessed for an agency: ${[...unknownWords].join(", ")}`);
console.log("");
const list = [...found].sort((a, b) => b[1].n - a[1].n);
for (const [rule, x] of list) {
  console.log(`✗ ${rule}: ${x.n}`);
  for (const e of x.ex) console.log(`    ${e.slice(0, 420)}`);
}
console.log(list.length ? `\n${list.length} kinds of fault.` : `\nThe robot found nothing wrong (${((Date.now() - t0) / 1000).toFixed(0)} s).`);
process.exit(list.length ? 1 : 0);
