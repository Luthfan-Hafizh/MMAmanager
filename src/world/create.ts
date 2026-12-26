// Creating a world: the real UFC and PFL rosters and the real names of the regional
// scene, every regional, local and amateur promotion filled with fighters of its own
// level, gyms in every country, a calendar, and the player's career.

import type { Difficulty } from "../career/difficulty";
import { Rng, hashString } from "../core/rng";
import { ageAt, dayOf } from "../core/time";
import { clamp } from "../core/util";
import { COUNTRY_LIST, countryOf, REGION_IDS, type RegionId } from "../data/countries";
import { DIVISIONS, type DivisionId, type Sex } from "../data/divisions";
import { makeName } from "../data/names";
import { PROMOTIONS, PROMO_IDS, levelOf, promoWith, rosterTarget, type PromoId, namesOn, the, The } from "../data/promotions";
import { ARTS, type BaseArt } from "../data/styles";
import { ATTRS, ovrOf } from "../model/attributes";
import type { Bout, Career, Contract, Fighter, Gym, PromoState, Stance, World } from "../model/types";
import { defaultTraining } from "../career/training";
import { ensureSchedule, fixVenues } from "./calendar";
import { addNews, coachOf, fullName, gymMembers, gymPlace, nextId, proRun, rankOf, rosterOf, touch, withRng, touchRoster, namesInUse, signedFight } from "./core";
import { championRecord, expectedAttrs, generateFighter, makeRecord, pickCountry, recordEdge } from "./generate";
import { createdAttrs, fitOvr, INNATE, innateMean, type AttrEdits } from "./shape";
import { estimateLegacy, seedRecords } from "./legacy";
import { applyWorld } from "./history";
import { setupChallenge } from "../career/modes";
import { fillGyms } from "./gymfill";
import { applyRealAmateur, currentStreak, potentialNoise, prospectRoom, realFighter, realGym, realStartLegacy, rosterContext, type RosterFile, leagueBalance } from "./real";
import { entryElo, p4pOf, refitRankings, tidyRankings, updateP4P, updateRankings } from "./rankings";
import { refitReigns, tidyBelts } from "./titles";
import { managerPerson } from "../career/advisor";
import { initBmf, isBeltFight } from "./belts";
import { fileAway, notify } from "../career/inbox";
import { leaveTryout } from "../career/tryout";
import { creditRealRecord } from "../career/achievements";
import { createdClock, realClock, rollClock } from "./bodyclock";
import { pruneAllReports } from "./report";
import { slimRetired } from "./market";
import { applyPick, type SignatureId } from "./traits";
import { offerFight, refreshCard } from "./matchmaking";
import { realFightFor, seedRealCards } from "./realcards";
import { applyIqStyle, fightStyle, grantStyleTech, pickStyles, switchStyle, upgradeStyle } from "./fightstyle";
import { learnMoves } from "./knowhow";
import { dayOfIso, familyFirst, isRealRegional, realSignals, realStance, REAL_REGIONAL, startDayOf } from "./real";
import { styleFit, stylesForArt, type GrappleStyle, type StrikeStyle, type StyleId, type StyleKind, type WrestleStyle } from "../data/fightstyles";
import { heavyWalk, type Build } from "../data/body";
import { spreadHeavies } from "./heavies";
import { fridayLevel, mainDeal } from "./oneseries";
import { FRIDAY_PAY } from "../data/series";
import GYM_FIXES from "../data/gym-fixes.json";
import FIGHTER_FIXES from "../data/fighter-fixes.json";
import TEAMS from "../data/teams.json";
import { AM_RANK_RULES, updateAmRanks } from "./amateur";
import { applyPedigree, sportOfArt } from "./pedigree";
import type { PedigreeLevel } from "../model/types";
import { initAgencies } from "./agencies";
import { monthlyNeeds } from "./needs";
import { ensureStaff } from "../career/people";
import { saneFighter } from "./sane";
import { gymFee, gymOptions, gymQuality, isUfcPI, settleClimbs } from "../career/moves";

// The save format's version lives in world/saveversion.ts, so the title screen can read it
// without this module: bump it there, with a migrate step here.
import { SAVE_VERSION, OLDEST_SAVE } from "./saveversion";
import { headlineStep, toFreeAgency } from "../career/offers";
import { LEVERS } from "../career/difficulty";
import { hireStaff } from "../career/staff";
import { startGuide } from "../career/guide";
import { rebrandAhead, rebrandOld } from "./rebrand";
import { settleShares } from "../career/share";
import { stateOf } from "../story/state";
export { SAVE_VERSION, OLDEST_SAVE };

/** Bring a save from an older format up to date (the roster fills in what it did not keep). */
export function migrate(w: World, roster: RosterFile | null): World {
  // Format 10, first: Passing, split from top control (which is riding now). Filled before
  // anything else, since the older steps below pick styles from the attributes.
  if (w.v < 10) for (const f of Object.values(w.fighters)) fillPassing(f);
  if (w.v < 3) {
    // Format 2: real fighters are scouted as prospects. Their potential used
    // to sit barely above their level, so young real fighters never grew.
    // Their fights on the big stage before the world began, and the streaks
    // the snapshot was missing, come from the roster.
    // Format 3: a second scouting with more room for prospects and fighters in
    // their prime; short-notice calls on (there was no way to turn them on);
    // managers get a name.
    const byId = new Map((roster?.fighters ?? []).map((rf) => [rf.id, rf] as const));
    for (const f of Object.values(w.fighters)) {
      if (!f.real) continue;
      const rf = byId.get(f.id);
      if (rf?.pr && !f.prior) f.prior = { promo: rf.p as PromoId, n: rf.pr[0] + rf.pr[1] + rf.pr[2] };
      if (rf && !f.bouts.some((id) => w.bouts[id]?.status === "done")) f.streak = currentStreak(rf);
      if (rf) f.bestStreak = Math.max(f.bestStreak ?? 0, rf.bs ?? 0, f.streak);
      if (f.status !== "active") continue;
      const cur = ovrOf(f.attrs);
      const view = {
        age: ageAt(f.birth, w.day),
        w: f.rec.w,
        l: f.rec.l,
        d: f.rec.d,
        finishes: f.rec.koW + f.rec.subW,
        pop: f.pop,
        rank: rankOf(w, f),
        top: f.promo === "ufc" || f.promo === "pfl" || f.promo === "one",
        growth: rf?.dv[1],
      };
      const pot = Math.round(clamp(cur + prospectRoom(view, cur, potentialNoise(f.id, w.seed)), cur, 94));
      if (pot > f.hid.pot) f.hid.pot = pot;
    }
    withRng(w, (rng) => {
      for (const id of Object.keys(w.career.fc)) {
        const fc = w.career.fc[id];
        const f = w.fighters[id];
        if (w.v < 3) fc.shortNotice = true;
        if (fc.manager && !fc.manager.person && f) Object.assign(fc.manager, managerPerson(rng, f));
      }
    });
    w.v = 3;
  }
  if (w.v < 4) {
    // Format 4: the BMF title, as it stood when the world began.
    initBmf(w);
    w.v = 4;
  }
  if (w.v < 5) {
    // Format 5: fighting styles. Real fighters get theirs from how they really fight.
    const byId = new Map((roster?.fighters ?? []).map((rf) => [rf.id, rf] as const));
    for (const f of Object.values(w.fighters)) {
      if (f.style) continue;
      const rf = f.real ? byId.get(f.id) : undefined;
      // The real background, where the snapshot names it, replaces the old guess.
      if (rf?.ba && rf.ba in ARTS) f.base = rf.ba as BaseArt;
      f.style = pickStyles(f, new Rng(hashString(f.id) ^ w.seed), rf ? realSignals(rf) : null);
      grantStyleTech(f);
    }
    w.v = 5;
  }
  if (w.v < 6 && roster?.titles) {
    // Format 6: the reigns the world began with start on the real date, with the real defences.
    for (const promo of ["ufc", "pfl"] as const) {
      for (const r of w.promos[promo]?.reigns ?? []) {
        const real = roster.titles[r.fighter];
        if (!real || r.won >= w.start || r.how !== "won") continue;
        r.won = Math.min(w.start - 1, dayOfIso(real[0]));
        r.defenses += real[1];
      }
    }
    w.v = 6;
  }
  if (w.v < 7 && roster) {
    // Format 7: the PFL's real fighters take the UFC's shape (leagueBalance). Built the old
    // way their fights went to the mat and ended in a knockout a third less often than real
    // PFL fights do. The player's own fighters and clients are left as they are.
    const balance = leagueBalance(roster.fighters);
    const pfl = new Set(roster.fighters.filter((rf) => rf.p === "pfl").map((rf) => rf.id));
    const mine = new Set(w.career.fighters);
    for (const f of Object.values(w.fighters)) {
      if (!f.real || !pfl.has(f.id) || f.ctrl || mine.has(f.id)) continue;
      for (const k of ATTRS) f.attrs[k] = Math.round(clamp(f.attrs[k] + (balance[k] ?? 0), 1, 20) * 10) / 10;
    }
    w.v = 7;
  }
  if (w.v < 8 && roster) {
    // Format 8: body clocks (world/bodyclock.ts). The world's own fighters get theirs from
    // the way they fight, the real ones from the record the world began with (the old
    // rule made every ranked real fighter of 34 or more a late bloomer, and the top fives
    // filled with forty-year-olds), and a created fighter of the player's a standard or a
    // late clock by style.
    const ranks = rosterContext(roster).rankOf;
    const byId = new Map(roster.fighters.map((rf) => [rf.id, rf] as const));
    for (const f of Object.values(w.fighters)) {
      const rf = f.real ? byId.get(f.id) : undefined;
      if (rf) f.hid.aging = realClock(rf.a, ranks(rf.id), rf.dv[2]);
      else if (f.ctrl || w.career.fighters.includes(f.id)) f.hid.aging = createdClock(f);
      else f.hid.aging = rollClock(f);
      if (f.status === "retired" && !f.ctrl) slimRetired(f);
    }
    // Old round-by-round reports and cards the monthly pass no longer reaches.
    pruneAllReports(w);
    // The reigns the world began with, as the champions lists have them (Justin Gaethje's
    // from the night he beat Ilia Topuria rather than his interim win, Ciryl Gane's from
    // his promotion), and the PFL interim champion's reign, which wasn't written down.
    if (roster.titles) {
      for (const promo of ["ufc", "pfl"] as const) {
        const ps = w.promos[promo];
        if (!ps) continue;
        for (const r of ps.reigns) {
          const t = roster.titles[r.fighter];
          if (!t || r.won >= w.start || !!r.interim !== !!t[2]) continue;
          r.won = Math.min(w.start - 1, dayOfIso(t[0]));
          if (t[3]) r.how = t[3];
        }
      }
      const pps = w.promos.pfl;
      for (const [d, id] of Object.entries(roster.pfl.interim) as [DivisionId, string | undefined][]) {
        const t = id ? roster.titles[id] : undefined;
        if (!id || !t || pps?.interim[d] !== id || pps.reigns.some((r) => r.fighter === id && r.interim)) continue;
        pps.reigns.push({ fighter: id, promo: "pfl", div: d, won: Math.min(w.start - 1, dayOfIso(t[0])), defenses: t[1], interim: true, how: "interim" });
      }
    }
    // Gyms (data/teams.json, from the fighters' Wikipedia articles): real fighters the source
    // gave no gym go to the team their article names, the teams that weren't in the game
    // come in as gyms, and gyms get their cities where the source had none. A real fighter
    // still without a known gym moves to one of the world's own gyms rather than staying at a
    // real gym they don't train at, and the source's made-up head coaches lose their names.
    const rosterGyms = new Map(roster.gyms.map((g) => [g.id, g] as const));
    for (const g of roster.gyms) if (!w.gyms[g.id]) w.gyms[g.id] = realGym(g);
    for (const g of Object.values(w.gyms)) {
      const rg = rosterGyms.get(g.id);
      if (!rg) continue;
      g.headCoach = rg.hc || "";
      g.city = rg.city ?? "";
    }
    const found = TEAMS.gym as Record<string, string>;
    const own = new Set(w.career.fighters);
    for (const f of Object.values(w.fighters)) {
      if (!f.real || f.ctrl || own.has(f.id)) continue;
      const rf = byId.get(f.id);
      if (!rf) continue;
      if (rf.g && w.gyms[rf.g]) {
        if (found[f.id] === rf.g && f.gym !== rf.g) {
          f.gym = rf.g;
          touchRoster(w, f);
        }
      } else if (w.gyms[f.gym]?.real) {
        f.gym = pickGym(w, new Rng(hashString(f.id) ^ w.seed), f.country, ovrOf(f.attrs), true).id;
        touchRoster(w, f);
      }
    }
    w.v = 8;
  }
  if (w.v < 9 && roster) {
    // Format 9: the amateur scene and the agency's reach. Real fighters get their amateur
    // records, medals and backgrounds from their articles; the amateur rankings are drawn up;
    // the other agencies open their doors; the promotions say what they need.
    for (const f of Object.values(w.fighters)) applyRealAmateur(f);
    updateAmRanks(w);
    const side = new Rng(w.seed ^ 0x51a9e ^ w.day);
    initAgencies(w, side);
    monthlyNeeds(w, side);
    w.v = 9;
  }
  if (w.v < 10) {
    // Format 10: three style slots, striking, wrestling and grappling. The old second style
    // moves to the slot it belongs in with its mastery; the empty slot is picked for the fighter.
    for (const f of Object.values(w.fighters)) if (f.style) upgradeStyle(f, w.seed);
    w.v = 10;
  }
  if (w.v < 11) {
    liftInborn(w);
    w.v = 11;
  }
  if (w.v < 12) {
    // Format 12: the real styles added since (Brady's top pressure, Prates' complete nak muay,
    // Chimaev as a pressure fighter): the real fighters pinned to a style get it, with its moves.
    for (const f of Object.values(w.fighters)) if (f.real && !f.ctrl && applyIqStyle(f)) grantStyleTech(f);
    w.v = 12;
  }
  if (w.v < 13) {
    // Format 13: the gyms rated again (scripts/build-data.mjs). The source simulated its gyms'
    // staff, and American Kickboxing Academy rated below a Zagreb affiliate.
    if (roster) rateGyms(w, roster);
    // The UFC's institutes became its roster's alone: anyone else placed at one moves on.
    leaveInstitutes(w);
    w.v = 13;
  }
  if (w.v < 14) {
    // Format 14: points of the pay-per-view became a headliner bonus, a fixed sum per main event
    // (career/offers.ts). Points convert a step each; a UFC champion or star of the player's,
    // who used to share in the pay-per-view without points, keeps a step.
    type Old = { show: number; headline?: number; ppv?: number; promo?: string };
    const conv = (c: Old, star: boolean) => {
      const pts = (c.ppv ?? 0) + (star ? 1 : 0);
      if (pts > 0 && !c.headline) c.headline = pts * headlineStep(c.show);
      delete c.ppv;
    };
    for (const f of Object.values(w.fighters)) {
      if (!f.contract) continue;
      const star = !!f.ctrl && f.contract.promo === "ufc" && (w.promos.ufc?.champs[f.div] === f.id || f.pop >= 70);
      conv(f.contract as Old, star);
    }
    for (const fc of Object.values(w.career.fc)) if (fc?.next) conv(fc.next as Old, false);
    for (const o of w.career.contractOffers) conv(o as Old, false);
    w.v = 14;
  }
  if (w.v < 15) {
    // Format 15: legacy points kept by reason (world/core.ts addLegacy), so the all-time list says
    // why. An older save's are worked out once from the record; what it can't show (time on the
    // pound-for-pound list, records broken) is listed as earlier.
    const byId = new Map((roster?.fighters ?? []).map((rf) => [rf.id, rf] as const));
    estimateLegacy(w, (f) => {
      const rf = f.real ? byId.get(f.id) : undefined;
      return rf ? realStartLegacy(rf) : 0;
    });
    w.v = 15;
  }
  if (w.v < 16) {
    // Format 16: a pro's run counts the pro fights only. Turning pro used to carry the amateur
    // streak over (a pro's "31 wins in a row" counted the amateur wins too): worked out again
    // for every pro who fought as an amateur in this world.
    for (const f of Object.values(w.fighters)) {
      if (f.amateur || !f.bouts.some((id) => { const b = w.bouts[id]; return !!b && PROMOTIONS[b.promo]?.tier === "amateur"; })) continue;
      f.streak = proRun(w, f);
    }
    w.v = 16;
  }
  return w;
}

/**
 * Format 13: the real gyms take the roster's levels, once. The famous camps rate as the elite
 * rooms they are, and every other real gym by what its fighters have done; what the Editor
 * changed in a gym stays as it was. The career's fighters hear about their own gym's change.
 */
export function rateGyms(w: World, roster: RosterFile): void {
  const edited = new Map<string, Set<string>>();
  for (const e of w.edits ?? []) {
    if (e.k !== "gym") continue;
    const keys = edited.get(e.id) ?? new Set<string>();
    for (const k of Object.keys(e.set)) keys.add(k);
    edited.set(e.id, keys);
  }
  const was = new Map<string, number>();
  for (const rg of roster.gyms) {
    const g = w.gyms[rg.id];
    if (!g || !g.real || g.owner) continue;
    const keep = edited.get(g.id);
    was.set(g.id, gymQuality(g));
    if (!keep?.has("rep")) g.rep = rg.rep;
    if (!keep?.has("facilities")) g.facilities = rg.fac;
    (["head", "striking", "grappling", "wrestling", "sc"] as const).forEach((k, i) => {
      if (!keep?.has(`coaches.${k}`)) g.coaches[k] = rg.q[i];
    });
  }
  const told = new Set<string>();
  for (const id of w.career?.fighters ?? []) {
    const f = w.fighters[id];
    const g = f ? w.gyms[f.gym] : undefined;
    const before = g ? was.get(g.id) : undefined;
    if (!f || !g || before === undefined || told.has(g.id)) continue;
    const now = gymQuality(g);
    if (Math.abs(now - before) < 2) continue;
    told.add(g.id);
    const up = now > before;
    notify(w, {
      kind: "training",
      fighter: f.id,
      from: w.career.mode === "manager" ? "Agency office" : "Your manager",
      subject: `${g.name} rates ${up ? "higher" : "lower"} now`,
      body: `The new gym ratings are out, from what each room has made: the famous camps rate with the elite, and every other gym by what its fighters have done. ${g.name} rates ${now} now, from ${before}. ${up ? "Better-rated coaching means faster training and a higher ceiling." : "The training here counts for a little less than it did."}`,
      facts: [{ k: "Room", v: `${before} → ${now}`, tone: up ? "good" : "warn" }],
    });
  }
}

/**
 * Passing for a fighter from before the split: their old top control (now riding), moved
 * toward the jiu-jitsu side for a submission grappler and the wrestling side for a wrestler.
 */
/**
 * Format 11: the inborn attributes (chin, power, strength, speed, toughness, heart) no longer
 * follow the level all the way down. Saves made before had them as low as the skills, so a young
 * amateur's chin sat near 6. Each made-up fighter's inborn attributes rise by what the new
 * shape adds at their level (never down), and the skills give a little back so the overall
 * stays where it was. Real fighters keep the numbers their records gave them.
 */
export function liftInborn(w: World): void {
  for (const f of Object.values(w.fighters)) {
    if (f.real || !f.attrs) continue;
    const a = f.attrs;
    const before = ovrOf(a);
    const mean = ATTRS.reduce((s, k) => s + a[k], 0) / ATTRS.length;
    const lift = innateMean(mean) - mean;
    if (lift <= 0.05) continue;
    const was = { chin: a.chin, power: a.power, strength: a.strength };
    for (const k of INNATE) a[k] = Math.round(Math.min(20, a[k] + lift) * 10) / 10;
    fitOvr(a, before);
    for (const k of ATTRS) a[k] = Math.round(a[k] * 10) / 10;
    if (f.ctrl && w.career?.fighters?.includes(f.id)) {
      notify(w, {
        kind: "training",
        fighter: f.id,
        from: "Head coach",
        subject: "What you were born with, measured again",
        body: `The chin, the power, the strength, the speed, the toughness and the heart are mostly what a fighter is born with, not what the level says, and ${f.ctrl && w.career.mode === "fighter" ? "yours" : `${f.surname}'s`} were rated too low. They're up about ${lift.toFixed(1)} each; the skills give a little back, so the overall stays at ${Math.round(before)}. Neck work in the strength sessions still builds the chin from here.`,
        facts: [
          { k: "Chin", v: `${was.chin} → ${a.chin}`, tone: "good" },
          { k: "Power", v: `${was.power} → ${a.power}`, tone: "good" },
          { k: "Strength", v: `${was.strength} → ${a.strength}`, tone: "good" },
          { k: "Overall", v: `${Math.round(before)}, the same` },
        ],
      });
    }
  }
}

export function fillPassing(f: Fighter): void {
  const a = f.attrs as Fighter["attrs"] & { passing?: number };
  if (!a || typeof a.passing === "number") return;
  a.passing = Math.round(clamp(a.topControl + (a.subs - a.takedowns) * 0.25 + (a.bottomGame - a.clinchControl) * 0.1, 1, 20) * 10) / 10;
}

/**
 * Gyms the roster used to list twice (City Kickboxing, and "The Fight Centre &
 * City Kickboxing" for one fighter who named both) are merged into one, the real
 * gyms get their cleaned names and places, and a made-up gym that shares a name
 * with another is renamed. For saves made before the roster was cleaned.
 */
export function tidyGyms(w: World): void {
  const merge = GYM_FIXES.merge as Record<string, string>;
  let moved = false;
  for (const f of Object.values(w.fighters)) {
    const to = merge[f.gym];
    if (to && w.gyms[to]) {
      f.gym = to;
      touchRoster(w, f);
      moved = true;
    }
  }
  for (const [from, to] of Object.entries(merge)) {
    const a = w.gyms[from];
    const b = w.gyms[to];
    if (!a || !b) continue;
    b.rep = Math.max(a.rep, b.rep);
    b.facilities = Math.max(a.facilities, b.facilities);
    delete w.gyms[from];
    moved = true;
  }
  // The levels are the roster's, taken once (format 13, rateGyms above): set again on every load,
  // they undid the Editor's changes and a head coach's leaving.
  for (const [id, fx] of Object.entries(GYM_FIXES.fix as Record<string, { n?: string; c?: string; city?: string; hc?: string }>)) {
    const g = w.gyms[id];
    if (!g) continue;
    if (fx.n) g.name = fx.n;
    if (fx.hc) g.headCoach = fx.hc;
    if (fx.c) g.country = fx.c;
    if (fx.city) g.city = fx.city;
  }
  // Gyms merged or moved country: the lists by country are made again.
  gymsChanged(w);
  // Made-up gyms that share a name (two "Kazan Muay Thai" in Kazan, a second "Manchester Top Team").
  const taken = new Set<string>();
  for (const g of Object.values(w.gyms).sort((a, b) => Number(!!b.real) - Number(!!a.real))) {
    if (!g.real && !g.owner) g.name = opening(g.name);
    // A gym of the player's own, opened from one with no city on record, had none either.
    if (g.owner && !g.city) g.city = countryOf(g.country).cities[0];
    if (taken.has(g.name.toLowerCase()) && !g.real && !g.owner) g.name = freeGymName(taken, g.name, g.city, hashString(g.id));
    taken.add(g.name.toLowerCase());
  }
  if (moved) touch(w);
}

/** A sign over a door starts with a capital: "De Graaf Jiu-Jitsu", whatever the surname does. */
const opening = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

/**
 * A made-up gym's name that no gym has yet: the next of the usual patterns for the
 * same city and surname, and only failing those a number.
 */
function freeGymName(taken: Set<string>, name: string, city: string, seed: number): string {
  // The surname in a "Team Silva" kind of name, when there is one.
  const m = name.match(/^Team (.+)$|^(.+) Combat Academy$|^(.+) Jiu-Jitsu$|^Iron (.+) Gym$/);
  const last = m ? (m[1] ?? m[2] ?? m[3] ?? m[4]) : null;
  const options = GYM_PATTERNS.filter((p) => last || !p.includes("{name}"));
  for (let k = 0; k < options.length; k++) {
    const n = opening(options[(seed + k) % options.length].replace("{city}", city).replace("{name}", last ?? ""));
    if (!taken.has(n.toLowerCase())) return n;
  }
  for (let k = 2; ; k++) if (!taken.has(`${name} ${k}`.toLowerCase())) return `${name} ${k}`;
}

/** Fixes for every save on load, whatever its version. */
export function repair(w: World): World {
  namesOn(w.day);
  // Saved before the passes that a world needs only once, and that would undo what has happened
  // in it since if they were run again (a venue, the rankings, a gym).
  const old = (w.fixv ?? 0) < 1;
  // The private coaches of saves from before the team had names get a name and a face.
  if (w.career) ensureStaff(w);
  settleShares(w);
  // Saves from before the coach built the weeks: a set week becomes the focus it stands for, a week written by hand stays the fighter's own.
  for (const id of w.career?.fighters ?? []) {
    const p = w.career.fc[id]?.plan;
    if (!p || p.focus) continue;
    if (p.template === "custom") p.custom = true;
    p.focus = (["balanced", "striking", "wrestling", "grappling", "conditioning"] as const).find((x) => x === p.template) ?? "balanced";
  }
  // Numbers that aren't numbers, whatever broke them: the fight engine can't use them (world/sane.ts).
  for (const f of Object.values(w.fighters ?? {})) saneFighter(f);
  // Promotions added since the save was made (Road to UFC).
  for (const id of PROMO_IDS) if (!w.promos[id]) w.promos[id] = blankPromo(id);
  applyWorld(w);
  // ONE Championship, added after the save was made: its roster, champions and rankings.
  if (!Object.values(w.fighters).some((f) => f.promo === "one")) seedOne(w, new Rng(`one-${w.seed ?? 0}`), w.day);
  if ((w.fixv ?? 0) < 2) honestRecords(w);
  tidyGyms(w);
  // A move of weight made before moves waited for a fight (career/moves.ts): out of the rankings
  // at the new weight until a fight there, and the first fight matched by the rank it holds now.
  for (const id of w.career?.fighters ?? []) {
    const f = w.fighters[id];
    const promo = f?.promo;
    if (!f || !promo || f.moved || f.status !== "active" || !PROMOTIONS[promo].rankSize) continue;
    const ps = w.promos[promo];
    if (ps.champs[f.div] === f.id || ps.interim[f.div] === f.id) continue;
    const last = f.bouts.map((b) => w.bouts[b]).filter((b) => b?.status === "done" && b.promo === promo).pop();
    // The last fight here at another weight, and not a one-off there (that leaves a place at that weight).
    if (!last || last.div === f.div || f.xw?.some((x) => x.div === last.div)) continue;
    const r = rankOf(w, f);
    const star = ps.reigns.some((x) => x.fighter === f.id) || (f.reigns > 0 && f.joined <= w.start);
    f.moved = { promo, from: last.div, day: w.day, rank: r !== null && r > 0 ? r : null, star: star || undefined };
    updateRankings(w, promo, [f.div]);
  }
  // A Contender Series fight or invitation kept after signing with the UFC is let go.
  for (const id of w.career?.fighters ?? []) {
    const f = w.fighters[id];
    if (f && f.status === "active") withRng(w, (rng) => leaveTryout(w, rng, f));
  }
  // The Fight IQ styles, added after the save was made: the real fighters known for them get them, once.
  if ((w.iqv ?? 0) < 1) {
    for (const f of Object.values(w.fighters)) if (f.real && !(w.career?.fighters ?? []).includes(f.id) && applyIqStyle(f)) grantStyleTech(f);
    w.iqv = 1;
  }
  // Styles that were retired (the teep fighter, the switch-hitter...): every fighter moves to the one that took over.
  for (const f of Object.values(w.fighters)) if (f.style) fightStyle(f);
  // The styles added later (the unorthodox, the one-punch counter, the crucifix): the real fighters known for them get them, once.
  if ((w.iqv ?? 0) < 2) {
    for (const f of Object.values(w.fighters)) if (f.real && !(w.career?.fighters ?? []).includes(f.id) && applyIqStyle(f)) grantStyleTech(f);
    w.iqv = 2;
  }
  // Everyone but the player's fighters used to stop learning the day the world began: they catch up, once (world/knowhow.ts).
  if ((w.khv ?? 0) < 1) {
    for (const f of Object.values(w.fighters)) if (f.status === "active" && !f.ctrl && !(w.career?.fighters ?? []).includes(f.id)) learnMoves(f);
    w.khv = 1;
  }
  // Heavyweights used to walk near the same 248 lb, every one of them (world/heavies.ts).
  if ((w.hwv ?? 0) < 1) {
    spreadHeavies(w);
    w.hwv = 1;
  }
  // Amateur opens and local cards used to be booked into the city's famous arena.
  if (old) fixVenues(w);
  // Amateur rankings made by the old rules (the rating first: a 1-1 newcomer could sit at
  // number two, above the fighter who beat him) are made again by the record and head to head.
  if (w.amRanks && (w.amRankV ?? 1) < AM_RANK_RULES) updateAmRanks(w, true);
  // Finished bouts used to keep "awaiting: false".
  for (const b of Object.values(w.bouts)) if (b.awaiting === false) delete b.awaiting;
  // Real fighters the source placed in a gym where they don't train (Ian Machado Garry has been at
  // Chute Boxe Diego Lima since 2023): moved, if still at the gym they were given ("from", one or a
  // list; none when the source gave them no gym and the world picked one, set right once).
  for (const [id, fx] of Object.entries(FIGHTER_FIXES as Record<string, { gym?: string; from?: string | string[] }>)) {
    const f = w.fighters[id];
    if (!f || !fx.gym || !w.gyms[fx.gym] || f.gym === fx.gym || f.ctrl || w.career.fighters.includes(id)) continue;
    if (fx.from ? !(Array.isArray(fx.from) ? fx.from : [fx.from]).includes(f.gym) : !old) continue;
    f.gym = fx.gym;
    touchRoster(w, f);
  }
  // A long career saved before the archiving rules: every old bout trimmed once.
  if ((w.arch ?? 0) < 1) {
    pruneAllReports(w);
    w.arch = 1;
  }
  // Real fighters' real stances (Wikipedia infoboxes, scripts/build-stance.mjs): most used to be drawn at random.
  for (const f of Object.values(w.fighters)) {
    if (!f.real) continue;
    const st = realStance(f.id);
    if (st && f.stance !== st) f.stance = st;
  }
  // Real fighters the source got wrong (Shaqueme Rock was 833 years old).
  for (const [id, fx] of Object.entries(FIGHTER_FIXES as Record<string, { born?: string }>)) {
    const f = w.fighters[id];
    if (!f || !fx.born) continue;
    const [y, m, d] = fx.born.split("-").map(Number);
    const born = dayOf(y, m - 1, d);
    if (Math.abs(f.birth - born) > 400) f.birth = born;
  }
  // A generated fighter sharing a real fighter's name (a second "Dricus Du Plessis") gets their own.
  {
    const real = new Set<string>();
    for (const f of Object.values(w.fighters)) if (f.real) real.add(`${f.first} ${f.surname}`);
    const mine = new Set(w.career.fighters);
    for (const f of Object.values(w.fighters)) {
      if (f.real || f.ctrl || mine.has(f.id) || f.status !== "active" || !real.has(`${f.first} ${f.surname}`)) continue;
      const rng = new Rng(hashString(`${f.id}:name`) ^ w.seed);
      for (let k = 0; k < 8 && real.has(`${f.first} ${f.surname}`); k++) {
        const n = makeName(rng, countryOf(f.country).culture, f.sex);
        f.first = n.first;
        f.surname = n.last;
      }
    }
  }
  // Names written family name first (Song Yadong) used to take the last word as the surname ("the win over Yadong").
  for (const f of Object.values(w.fighters)) {
    if (!f.real || f.fam || !familyFirst(f.id) || !f.first) continue;
    const family = f.first;
    f.first = f.surname;
    f.surname = family;
    f.fam = true;
  }
  // "Ariane" was in the Brazilian men's names.
  for (const f of Object.values(w.fighters)) if (!f.real && f.sex === "M" && f.first === "Ariane") f.first = "Adriano";
  // An amateur fight that ended in a no contest used to go on the professional record.
  for (const f of Object.values(w.fighters)) {
    if (!f.promo || PROMOTIONS[f.promo].tier !== "amateur" || !f.rec.nc || f.rec.w + f.rec.l + f.rec.d > 0) continue;
    f.am.nc += f.rec.nc;
    f.rec.nc = 0;
    f.amateur = true;
  }
  // Some signings used to leave the amateur flag on a fighter who had turned pro.
  for (const f of Object.values(w.fighters)) {
    if (f.amateur && ((f.promo && PROMOTIONS[f.promo].tier !== "amateur") || f.rec.w + f.rec.l + f.rec.d + f.rec.nc > 0)) f.amateur = false;
  }
  // Reigns left open when a second vacant-title winner overwrote the first, or an interim belt was dropped.
  for (const ps of Object.values(w.promos)) {
    for (const r of ps.reigns) {
      if (r.lost !== undefined) continue;
      const holder = r.interim ? ps.interim[r.div] : ps.champs[r.div];
      if (holder === r.fighter) continue;
      const next = ps.reigns.find((x) => x !== r && x.div === r.div && !!x.interim === !!r.interim && x.won >= r.won);
      r.lost = next ? next.won : w.day;
      r.ended = "vacated";
    }
  }
  // An interim champion moved up a weight used to keep the belt left behind.
  tidyBelts(w);
  // Free agents, the retired and champions used to keep their number until the month's rankings.
  tidyRankings(w);
  // A champion who changed weight used to read as one who had left the promotion.
  refitReigns(w);
  // Fighters who went up a weight on a frame too short for it used to pay nothing for it.
  settleClimbs(w);
  // Champions used to be booked in fights with no belt on the line: a fighter who
  // beat the champion in one is first in line for the title.
  for (const [pid, ps] of Object.entries(w.promos)) {
    for (const [d, champId] of Object.entries(ps.champs) as [DivisionId, string | null | undefined][]) {
      const c = champId ? w.fighters[champId] : null;
      if (!c) continue;
      let last: Bout | undefined;
      for (let k = c.bouts.length - 1; k >= 0 && !last; k--) if (w.bouts[c.bouts[k]]?.status === "done") last = w.bouts[c.bouts[k]];
      if (!last || !last.res?.winner || isBeltFight(last) || last.promo !== pid || last.div !== d) continue;
      const day = last.day;
      const won = w.fighters[last.res.winner === "a" ? last.a : last.b];
      const held = ps.reigns.some((r) => r.fighter === c.id && r.div === d && r.won < day && (r.lost === undefined || r.lost >= day));
      if (!held || !won || won.id === c.id || won.status !== "active" || won.lastFight !== day || won.promo !== pid || won.div !== d || ps.contender[d] === won.id) continue;
      ps.contender[d] = won.id;
      if (won.ctrl) {
        notify(w, {
          kind: "info",
          fighter: won.id,
          from: `${PROMOTIONS[pid as PromoId].short} matchmaker`,
          subject: "First in line for the title",
          body: `You won against the champion, ${fullName(c)}, in a fight the belt should have been on. The next fight for the ${DIVISIONS[d].name.toLowerCase()} title is yours.`,
          facts: [
            { k: "Beat", v: `${fullName(c)}, the champion`, tone: "good" },
            { k: "Next", v: "The title fight", tone: "good" },
          ],
        });
      }
    }
  }
  // Once: divisions with fighters but nobody ranked yet (the PFL's unranked ones), the PFL's pound for
  // pound, and rankings with open places (new signings weren't ranked before their first fight) or a
  // new size. The monthly rankings keep to it from then on.
  if (old) {
    for (const [pid, ps] of Object.entries(w.promos)) {
      const p = PROMOTIONS[pid as PromoId];
      if (!p?.rankSize) continue;
      for (const d of p.divisions) if (!ps.ranks[d]?.length && Object.values(w.fighters).some((f) => f.promo === pid && f.div === d && f.status === "active")) updateRankings(w, pid as PromoId, [d]);
    }
    if (w.promos.pfl && !w.promos.pfl.p4p) w.promos.pfl.p4p = p4pOf(w, "pfl", 10);
    refitRankings(w);
  }
  // Real fighters the player took over: the milestones their record already held, without a message.
  for (const id of w.career.fighters) if (w.fighters[id]) creditRealRecord(w, w.fighters[id]);
  // Champions and interim champions used to be booked in fights with no belt on the line.
  for (const id of w.upcoming) {
    const ev = w.events[id];
    if (ev && ev.status !== "done") refreshCard(w, ev);
  }
  // The all-time record book, written down so the next record passed makes the news.
  seedRecords(w);
  // A new fighter in the same world used to inherit the last career's inbox: what came before the
  // retirement, about someone no longer the player's, is filed under that career.
  const c = w.career;
  if (c.retiredAt !== undefined && c.fighters.length) {
    for (const m of w.inbox) {
      if (m.past || m.day > c.retiredAt || (m.fighter && c.fighters.includes(m.fighter))) continue;
      const who = m.fighter ? w.fighters[m.fighter] : undefined;
      m.past = who && who.status === "retired" ? `${fullName(who)}'s career` : "An earlier career";
      m.read = true;
      if (m.needs && !m.done) {
        m.needs = false;
        m.done = "Filed with the earlier career";
      }
    }
  }
  // The PFL is MVP from 1 January 2027: its cards, and what was written since then.
  rebrandOld(w);
  leaveWrongShow(w);
  // Elite rooms used to hold only the one or two real fighters the roster names.
  if (!w.gymFill) {
    fillGyms(w);
    w.gymFill = 1;
  }
  w.fixv = 2;
  return w;
}

/**
 * Local shows used to sign a fighter at a weight they don't run (women's bantamweight), and no fight ever
 * came. In a save from then the contract ends, and the shows that run the weight can call.
 */
function leaveWrongShow(w: World): void {
  for (const id of w.career?.fighters ?? []) {
    const f = w.fighters[id];
    if (!f?.promo || f.status !== "active" || signedFight(w, f)) continue;
    const p = PROMOTIONS[f.promo];
    if (p.tier === "amateur" || p.divisions.includes(f.div)) continue;
    const weight = DIVISIONS[f.div].name.toLowerCase();
    toFreeAgency(w, f);
    notify(w, {
      kind: "contract", fighter: f.id, from: "Manager", subject: "Free agent",
      body: `${The(p.id)} doesn't run ${weight}, so no fight was ever going to come there. The contract is over, and you're a free agent: the shows that do run ${weight} can call, and you can pitch to them from the Contracts page.`,
    });
  }
}

/**
 * Made-up fighters used to come with records nobody signs (an 0-22 in a world league, a regional
 * champion at 0-0). In a save from then, the ones who haven't fought since it began get one that fits;
 * whoever has fought keeps the record they're known by.
 */
function honestRecords(w: World): void {
  for (const f of Object.values(w.fighters)) {
    if (f.real || f.ctrl || f.bouts.length || !f.promo || f.status !== "active") continue;
    const tier = PROMOTIONS[f.promo].tier;
    const level = tier === "league" ? 3 : tier === "regional" ? 2 : tier === "local" ? 1 : 0;
    if (!level) continue;
    const champ = Object.values(w.promos[f.promo].champs).includes(f.id);
    const rng = new Rng(hashString(`${f.id}:record`) ^ w.seed);
    const n = f.rec.w + f.rec.l;
    if (n >= 4 && f.rec.w < n * (level === 1 ? 0.35 : 0.5)) f.rec = makeRecord(rng, ovrOf(f.attrs), ageAt(f.birth, w.day), level, false);
    if (champ) championRecord(rng, f.rec, level);
  }
}

export type StartLevel = "amateur" | "debut" | "regional";
export type Talent = "average" | "prospect" | "phenom";

export interface CreatedFighter {
  first: string;
  surname: string;
  nick?: string;
  nickAt?: "front";
  sex: Sex;
  country: string;
  hometown?: string;
  div: DivisionId;
  age: number;
  height: number;
  reach: number;
  /** Body composition and the walking weight (lb); the division's usual when missing. */
  build?: Build;
  walk?: number;
  stance: Stance;
  art: BaseArt;
  /** The way they strike, wrestle and grapple, from their background. */
  strike?: StrikeStyle;
  wrestle?: WrestleStyle;
  grapple?: GrappleStyle;
  talent: Talent;
  start: StartLevel;
  gym?: string;
  /** A trait picked at the start, with its trade-off (world/traits.ts). */
  signature?: SignatureId;
  /** A background at the top of the base art's sport (world/pedigree.ts). */
  pedigree?: PedigreeLevel;
  /** How good they already are, apart from the record: a few fights in and far ahead of it. */
  ability?: Ability;
  /** Early developer: most of the growth by about 25, like Ian Garry (needs a prospect's talent or better). */
  early?: boolean;
  /** The Development pick: how soon the fighter gets good and how long it lasts (`early` stands for an old pick). */
  arc?: CareerArc;
  /** Points moved between attributes before the career (world/shape.ts). */
  edits?: AttrEdits;
  /** Made by talking to a coach at the gym door (career/door.ts): how far you said this goes, which the coach keeps. */
  door?: { said: string; far: Talent };
}

/** The Development pick: how soon a created fighter gets good, and how long the body holds. */
export type CareerArc = "steady" | "early" | "prodigy" | "lasting";

export const ARC: Record<CareerArc, { label: string; sub: string; title: string; desc: string; needs?: Talent[] }> = {
  steady: { label: "Steady", sub: "Best around 29 to 32", title: "The usual climb: better every year through the twenties.", desc: "Better every year through the twenties, then at the best until about 32." },
  early: { label: "Early developer", sub: "Near the top by about 25", needs: ["prospect", "phenom"], title: "Like Ian Garry or Navajo Stirling: good years ahead of the usual.", desc: "Most of the growth comes by about 25; the ceiling is the same, the fade at the usual age." },
  prodigy: { label: "Prodigy", sub: "Near the top by about 23", needs: ["phenom"], title: "Jon Jones was the UFC champion at 23.", desc: "Most of the growth comes by about 23, so the title can come in the early twenties if the record gets there. The ceiling is the same, the fade at the usual age." },
  lasting: { label: "Built to last", sub: "Still good near 40", title: "Glover Teixeira won the UFC title at 42.", desc: "Slower through the twenties and at the best in the mid-thirties, then a body that holds: the fade starts about three years later and comes slower, so the late thirties can still be title years." },
};

/** The arc a created fighter was given (a pick the talent doesn't allow is steady). */
export function arcOf(cf: Pick<CreatedFighter, "arc" | "early" | "talent">): CareerArc {
  const a: CareerArc = cf.arc ?? (cf.early ? "early" : "steady");
  const needs = ARC[a].needs;
  return needs && !needs.includes(cf.talent) ? "steady" : a;
}

export type Ability = "standard" | "ahead" | "bluechip" | "readymade";

/** What each starting ability adds to the start level's overall, and the talent it needs. */
export const ABILITY: Record<Ability, { add: number; label: string; sub: string; desc: string; needs?: Talent[] }> = {
  standard: { add: 0, label: "As the record", sub: "Level with the start", desc: "As good as the record says: the climb is the career." },
  ahead: { add: 8, label: "Ahead of it", sub: "About +8 overall", desc: "Better than the record: years in a good room before the first fight. Less left to grow into." },
  bluechip: { add: 15, label: "Blue-chip", sub: "About +15 overall", desc: "A handful of fights and already at the level of a big promotion's roster. The matchmakers will notice fast; less left to grow into.", needs: ["prospect", "phenom"] },
  readymade: { add: 22, label: "Ready-made", sub: "About +22 overall", desc: "Ten fights in and already at the level of a top-five contender: the rare one who arrives finished. Close to the ceiling from day one.", needs: ["phenom"] },
};

/** The potential a talent gives, before the difficulty. */
export const TALENT_POT: Record<Talent, number> = { average: 72, prospect: 82, phenom: 90 };

/** Whether a starting ability goes with a talent. */
export function abilityAllowed(ab: Ability, t: Talent): boolean {
  return !ABILITY[ab].needs || ABILITY[ab].needs!.includes(t);
}

/** The overall a created fighter starts at: the start level, the ability on top, always a few points under the potential. */
export function startOvr(cf: Pick<CreatedFighter, "start" | "ability" | "talent">): number {
  const ab = cf.ability && abilityAllowed(cf.ability, cf.talent) ? cf.ability : "standard";
  const base = START_OVR[cf.start] + ABILITY[ab].add;
  return Math.min(base, TALENT_POT[cf.talent] - 4);
}

export interface NewGameOptions {
  name: string;
  seed: number;
  mode: "fighter" | "manager";
  difficulty: Difficulty;
  takeover?: string;
  created?: CreatedFighter;
  managerName?: string;
  agency?: string;
  clients?: string[];
  /** A challenge for a created fighter (career/modes.ts). */
  challenge?: "none" | "hardcore" | "belts" | "noscene";
  /** The guided first camp (career/guide.ts). */
  guide?: boolean;
}

const GYM_PATTERNS = ["{city} MMA", "{city} Fight Club", "Team {name}", "{name} Combat Academy", "{city} Top Team", "{name} Jiu-Jitsu", "{city} Muay Thai", "{city} Wrestling Club", "Iron {name} Gym", "{city} Martial Arts Centre"];

function makeGym(w: World, rng: Rng, country: string, rep: number): Gym {
  const c = countryOf(country);
  const city = rng.pick(c.cities);
  const { last } = makeName(rng, c.culture, "M");
  const id = nextId(w, "gym");
  let name = opening(rng.pick(GYM_PATTERNS).replace("{city}", city).replace("{name}", last));
  // No two gyms share a name, real or made up (the patterns repeat in a big city).
  const taken = new Set(Object.values(w.gyms).map((x) => x.name.toLowerCase()));
  if (taken.has(name.toLowerCase())) name = freeGymName(taken, name, city, hashString(id));
  const q = () => Math.round(clamp(rep + rng.normal(0, 8), 20, 90));
  const head = makeName(rng, c.culture, "M");
  const g: Gym = {
    id,
    name,
    country,
    city,
    rep: Math.round(rep),
    facilities: q(),
    coaches: { head: q(), striking: q(), grappling: q(), wrestling: q(), sc: q() },
    headCoach: `${head.first} ${head.last}`,
    fee: rep >= 80 ? 15 : rep >= 70 ? 12 : 10,
  };
  w.gyms[g.id] = g;
  gymsChanged(w);
  return g;
}

const gymIndex = new WeakMap<World, { day: number; by: Map<string, Gym[]> }>();

/** A gym opened (or one changed hands): the lists by country are made again. */
export function gymsChanged(w: World): void {
  gymIndex.delete(w);
}

/** The gyms a fighter can be placed at: never the UFC's institutes, which only its roster chooses. */
function gymsIn(w: World, country: string): Gym[] {
  let ix = gymIndex.get(w);
  if (!ix || ix.day !== w.day) {
    const by = new Map<string, Gym[]>();
    for (const g of Object.values(w.gyms)) {
      if (isUfcPI(g)) continue;
      const list = by.get(g.country);
      if (list) list.push(g);
      else by.set(g.country, [g]);
    }
    ix = { day: w.day, by };
    gymIndex.set(w, ix);
  }
  return (ix.by.get(country) ?? []).filter((g) => !g.owner);
}

/**
 * A gym for a fighter. `madeUp` for a real fighter whose real gym no source names: one of
 * the world's own gyms (a new one if the country has none), never a real gym they don't
 * train at.
 */
export function pickGym(w: World, rng: Rng, country: string, level: number, madeUp = false): Gym {
  if (madeUp) {
    const own = gymsIn(w, country).filter((g) => !g.real);
    return own.length ? rng.weighted(own, (g) => Math.exp(-Math.abs(g.rep - (level - 10)) / 14) + 0.02) : makeGym(w, rng, country, clamp(level - 12, 40, 75));
  }
  let list = gymsIn(w, country);
  if (!list.length) {
    const region = countryOf(country).region;
    list = Object.values(w.gyms).filter((g) => countryOf(g.country).region === region && !g.owner && !isUfcPI(g));
  }
  if (!list.length) return makeGym(w, rng, country, 40);
  // Better fighters end up in better rooms.
  return rng.weighted(list, (g) => Math.exp(-Math.abs(g.rep - (level - 10)) / 14) + 0.02);
}

/**
 * The UFC's institutes are for its roster (career/moves.ts). One of the world's own fighters no
 * longer under UFC contract trains at a gym at home instead. A career fighter keeps the place for
 * three months between deals; signed elsewhere, or longer without one, the manager finds the best
 * room nearby that says yes. A real fighter's team is on record, and stays. Monthly.
 */
export function leaveInstitutes(w: World): number {
  let moved = 0;
  for (const pi of Object.values(w.gyms)) {
    if (!isUfcPI(pi)) continue;
    for (const x of [...gymMembers(w, pi.id)]) {
      if (x.real || x.status !== "active" || x.promo === "ufc") continue;
      const rng = new Rng(hashString(x.id) ^ w.seed);
      const fc = x.ctrl ? w.career.fc[x.id] : undefined;
      if (!fc) {
        x.gym = pickGym(w, rng, x.country, ovrOf(x.attrs)).id;
        moved++;
        continue;
      }
      if (!x.promo && x.freeSince !== undefined && w.day - x.freeSince < 90) continue;
      // Not in the middle of a camp: next month.
      const bout = x.booked ? w.bouts[x.booked] : null;
      if (bout && bout.status === "booked" && !bout.pending && bout.day - w.day < 28) continue;
      const to =
        gymOptions(w, x)
          .filter((o) => o.g.country === pi.country && !o.g.owner && !o.closed && o.wait === undefined && o.chance >= 0.5)
          .sort((a, b) => b.quality - a.quality)[0]?.g ?? pickGym(w, rng, pi.country, ovrOf(x.attrs));
      x.gym = to.id;
      to.fee = gymFee(to);
      // The same country: a new room, not a new life.
      fc.adapt = 4;
      fc.gymSince = w.day;
      moved++;
      const mgr = w.career.mode === "manager";
      notify(w, {
        kind: "training",
        fighter: x.id,
        from: mgr ? (w.career.agency?.name ?? "The agency") : fc.manager ? (fc.manager.person ?? fc.manager.name) : "Your team",
        subject: `${pi.name} closes its door`,
        body: `The institute is only for fighters under UFC contract, and ${mgr ? `${fullName(x)} isn't` : "you aren't"} one any more. ${to.name} in ${gymPlace(to)} said yes: 4 weeks of settling in before training runs at full speed, and the gym takes ${to.fee}% of purses. Training, under The gym, has other gyms to ask.`,
      });
    }
  }
  if (moved) touchRoster(w);
  return moved;
}

function blankPromo(id: PromoId): PromoState {
  return {
    id,
    champs: {},
    interim: {},
    ranks: {},
    prevRanks: {},
    reigns: [],
    counter: PROMOTIONS[id].firstNumber ?? 1,
    cityCount: {},
    nextEvent: 0,
    contender: {},
  };
}

export function contractFor(promo: PromoId, f: Fighter, day: number, rng: Rng, opts: { rank?: number | null; fights?: number } = {}): Contract {
  const p = PROMOTIONS[promo];
  const rank = opts.rank ?? null;
  let show: number;
  if (p.tier === "amateur") show = 0;
  else if (promo === "ufc") {
    if (rank === 0) show = Math.round(rng.range(500, 1100)) * 1000;
    else if (rank !== null && rank <= 5) show = Math.round(rng.range(150, 320)) * 1000;
    else if (rank !== null) show = Math.round(rng.range(55, 150)) * 1000;
    else show = Math.round(clamp(12 + f.pop * 0.5 + rng.range(0, 22), 12, 70)) * 1000;
  } else if (promo === "pfl") {
    if (rank === 0) show = Math.round(rng.range(350, 900)) * 1000;
    else if (rank !== null) show = Math.round(rng.range(50, 180)) * 1000;
    else show = Math.round(rng.range(10, 45)) * 1000;
  } else {
    const champ = rank === 0;
    show = Math.round((p.showLow + (p.showHigh - p.showLow) * (champ ? 0.6 : clamp((ovrOf(f.attrs) - 50) / 40, 0, 0.5) * rng.next())) / 100) * 100;
  }
  const flat = (promo === "ufc" || promo === "pfl" || promo === "one") && rank === 0;
  // ONE signs a newcomer under the main roster's level for Friday Fights (world/oneseries.ts).
  const friday = promo === "one" && rank === null && fridayLevel(f);
  if (friday) show = Math.round((show * FRIDAY_PAY) / 100) * 100;
  const fights = opts.fights ?? (p.tier === "amateur" ? 99 : promo === "ufc" ? rng.int(1, 5) : rng.int(1, 4));
  return {
    promo,
    fights: Math.max(fights, 1),
    left: Math.max(fights, 1),
    show,
    win: flat ? 0 : show,
    escal: p.tier === "major" ? 2000 : p.tier === "league" ? 2500 : Math.round(show * 0.1),
    start: day,
    end: day + (p.tier === "amateur" ? 3650 : 365 * (promo === "ufc" ? 3 : 2)),
    champClause: p.tier === "major" || p.tier === "league",
    signBonus: 0,
    ...(friday ? { friday: true } : {}),
  };
}

/**
 * ONE Championship: a world league built from Asia (Bangkok's Lumpinee, Singapore, Manila), with
 * fighters from everywhere. Generated, as the roster file has no ONE data: about 18 men and 12
 * women at each weight, a champion in each, and a top five.
 */
export function seedOne(w: World, rng: Rng, day: number): void {
  const p = PROMOTIONS.one;
  const ps = w.promos.one;
  for (const d of p.divisions) {
    const members: Fighter[] = [];
    const want = rosterTarget("one", d);
    for (let k = 0; k < want; k++) {
      const region = rng.chance(0.6) ? rng.pick(["ea", "ea", "oc", "wa"] as RegionId[]) : rng.pick(["na", "we", "ee", "sa", "af"] as RegionId[]);
      const o2 = clamp(rng.normal(65, 4.5), 54, 77);
      const age = Math.round(clamp(rng.normal(28.5, 3.5), 21, 38));
      // One in five is Japanese: SAMURAI is theirs every month. ONE's light heavyweights go to 225 lb, so its
      // heavyweights start there.
      const f = generateFighter(rng, { id: nextId(w, "f"), ...(k % 5 === 2 ? { country: "JP" } : { region }), div: d, ovr: o2, age, day, taken: namesInUse(w), ...(d === "HW" ? { walk: Math.max(227, heavyWalk(DIVISIONS.HW.height, rng.normal(0, 1))) } : {}) });
      f.gym = pickGym(w, rng, f.country, o2).id;
      f.rec = makeRecord(rng, o2, age, 3, false);
      f.promo = "one";
      f.contract = contractFor("one", f, day, rng);
      f.elo = Math.round(1380 + (o2 - 65) * 11);
      f.lastFight = day - rng.int(30, 170);
      f.pop = Math.round(clamp((o2 - 45) * 0.75, 4, 42));
      f.joined = day;
      w.fighters[f.id] = f;
      touchRoster(w, f);
      members.push(f);
    }
    const champ = members.slice().sort((a, b) => ovrOf(b.attrs) + (b.rec.w - b.rec.l) * 0.8 - (ovrOf(a.attrs) + (a.rec.w - a.rec.l) * 0.8))[0];
    if (champ) {
      championRecord(rng, champ.rec, 3);
      ps.champs[d] = champ.id;
      champ.elo += 60;
      champ.streak = Math.max(champ.streak, rng.int(2, 5));
      champ.reigns = Math.max(1, champ.reigns);
      champ.pop = Math.max(champ.pop, 35);
      ps.reigns.push({ fighter: champ.id, promo: "one", div: d, won: day - rng.int(60, 700), defenses: rng.int(0, 3), how: "won" });
      if (champ.contract) champ.contract.show = Math.round(champ.contract.show * 1.8);
    }
    updateRankings(w, "one", [d]);
    // The champion and the ranked are the main roster, whatever their numbers say.
    for (const f of members) if (f.contract?.friday && (f === champ || rankOf(w, f) !== null)) f.contract = mainDeal(f.contract, day);
  }
  ps.p4p = p4pOf(w, "one", 10);
}

/**
 * The regional promotions with real fighters in the game (KSW, LFA): the belts where they really
 * are, with the real reigns, and ratings that keep the rankings in their real order. A belt
 * nobody holds stays empty (null); one whose holder isn't in the game is left for one of the
 * promotion's made-up fighters (populate, below), never handed to another real one.
 */
function seatRegional(w: World, roster: RosterFile): void {
  for (const promo of REAL_REGIONAL) {
    const x = roster.regional?.[promo];
    const ps = w.promos[promo];
    if (!x || !ps) continue;
    const here = (id: string | undefined): id is string => !!id && w.fighters[id]?.promo === promo;
    for (const f of Object.values(w.fighters)) if (f.promo === promo) f.elo = Math.min(1500, entryElo(promo, ovrOf(f.attrs), 1500) + (f.rec.w - f.rec.l) * 6);
    for (const d of PROMOTIONS[promo].divisions) {
      const seat = (id: string, interim: boolean) => {
        const t = roster.titles?.[id];
        w.fighters[id].elo = interim ? 1610 : 1640;
        (interim ? ps.interim : ps.champs)[d] = id;
        ps.reigns.push({ fighter: id, promo, div: d, won: Math.min(w.day - 1, t ? dayOfIso(t[0]) : w.day - 200), defenses: t?.[1] ?? 0, how: interim ? "interim" : t?.[3] ?? "won", ...(interim ? { interim } : {}) });
      };
      const c = x.champs[d];
      const ic = x.interim[d];
      if (here(c)) seat(c, false);
      else if (x.vacant.includes(d)) ps.champs[d] = null;
      if (here(ic)) seat(ic, true);
      (x.ranks[d] ?? []).filter(here).forEach((id, i) => (w.fighters[id].elo = 1580 - i * 8));
    }
  }
}

function populate(w: World, rng: Rng, promo: PromoId): void {
  const p = PROMOTIONS[promo];
  const ps = w.promos[promo];
  const lvl = levelOf(promo);
  if (!lvl || p.region === "global") return;
  for (const d of p.divisions) {
    const women = DIVISIONS[d].sex === "F";
    const count = Math.round(p.rosterPerDiv * (women ? 0.6 : 1));
    // The real fighters come first (KSW, LFA); the rest of the division is the world's own, and
    // nobody made up is better than a real champion.
    const real = isRealRegional(promo) ? rosterOf(w, promo, d).length : 0;
    const holder = ps.champs[d] ? w.fighters[ps.champs[d]!] : null;
    const most = holder ? Math.min(80, ovrOf(holder.attrs) - 2) : 80;
    const members: Fighter[] = [];
    for (let k = real; k < count; k++) {
      const ageMean = p.tier === "amateur" ? 21 : p.tier === "local" ? 25.5 : 27.5;
      const age = Math.round(clamp(rng.normal(ageMean, p.tier === "amateur" ? 2.2 : 3.6), p.tier === "amateur" ? 17 : 19, 38));
      const o = clamp(rng.normal(lvl[0], lvl[1]), 35, most);
      const f = generateFighter(rng, { id: nextId(w, "f"), region: p.region as RegionId, div: d, ovr: o, age, day: w.day, amateur: p.tier === "amateur", taken: namesInUse(w) });
      f.gym = pickGym(w, rng, f.country, o).id;
      if (p.tier === "amateur") f.am = makeRecord(rng, o, age, 0, true);
      else {
        f.rec = makeRecord(rng, o, age, p.tier === "local" ? 1 : 2, false);
        f.am = makeRecord(rng, o, Math.min(age, 22), 0, true);
      }
      f.promo = promo;
      f.contract = contractFor(promo, f, w.day, rng);
      f.elo = entryElo(promo, ovrOf(f.attrs), 1500) + recordEdge(f.rec);
      f.lastFight = w.day - rng.int(14, Math.round(p.gap * 1.3));
      f.streak = rng.chance(0.6) ? rng.int(1, 3) : -rng.int(1, 2);
      f.pop = Math.round(clamp((o - 40) * 0.6 + rng.normal(0, 5), 1, 40));
      f.joined = w.day;
      w.fighters[f.id] = f;
      touchRoster(w, f);
      members.push(f);
    }
    // The champion: the best of them, usually, unless the belt is really held or really empty
    // (seatRegional). The count of reigns is for the UFC, the PFL and ONE, so it stays as it is.
    if (ps.champs[d] === undefined && (p.tier !== "amateur" || rng.chance(0.8))) {
      // An amateur champion is the one with the record: nobody wins a circuit at 2-7. Where nobody
      // there has won more than was lost (a thin women's division), the next championships crown one.
      const merit = (x: Fighter) => (p.tier === "amateur" ? x.am.w * 10 - x.am.l * 12 + ovrOf(x.attrs) * 0.5 : ovrOf(x.attrs) + x.rec.w * 0.3);
      const best = members.filter((x) => p.tier !== "amateur" || x.am.w > x.am.l).sort((a, b) => merit(b) - merit(a));
      const champ = best[rng.chance(0.75) ? 0 : 1] ?? best[0];
      if (champ) {
        if (p.tier !== "amateur") championRecord(rng, champ.rec, p.tier === "local" ? 1 : 2);
        ps.champs[d] = champ.id;
        champ.elo += 60;
        champ.streak = Math.max(champ.streak, rng.int(2, 5));
        ps.reigns.push({ fighter: champ.id, promo, div: d, won: w.day - rng.int(40, 500), defenses: rng.int(0, 2), how: "won" });
        if (champ.contract) champ.contract.show = Math.round(champ.contract.show * 1.6);
      }
    }
  }
}

function freeAgentPool(w: World, rng: Rng): void {
  for (const region of REGION_IDS) {
    const n = region === "na" || region === "sa" || region === "ee" ? 30 : 16;
    for (let k = 0; k < n; k++) {
      const men = rng.chance(0.85);
      const div: DivisionId = men ? rng.pick(["FLY", "BW", "FW", "LW", "WW", "MW", "LHW", "HW"]) : rng.pick(["WSW", "WFLY", "WBW"]);
      const o = clamp(rng.normal(55, 6), 40, 72);
      const age = Math.round(clamp(rng.normal(27, 4), 19, 38));
      const f = generateFighter(rng, { id: nextId(w, "f"), region, div, ovr: o, age, day: w.day, taken: namesInUse(w) });
      f.gym = pickGym(w, rng, f.country, o).id;
      f.rec = makeRecord(rng, o, age, 1, false);
      f.elo = 1150 + (o - 54) * 9;
      f.lastFight = w.day - rng.int(30, 300);
      w.fighters[f.id] = f;
      touchRoster(w, f);
    }
  }
}

export function createWorld(roster: RosterFile, o: NewGameOptions): World {
  const seed = o.seed >>> 0;
  const rng = new Rng(seed);
  // The promotions as they were: no other world's changes carried over.
  applyWorld({} as World);
  // The world begins on the snapshot's Monday (day 0 is 5 October 2026, the first snapshot's).
  const day = startDayOf(roster);
  namesOn(day);
  const career: Career = {
    mode: o.mode,
    difficulty: o.difficulty,
    name: o.managerName ?? o.name,
    fighters: [],
    money: 0,
    ledger: [],
    monthly: [],
    fc: {},
    fightOffers: [],
    contractOffers: [],
    sponsors: [],
    living: 1500,
    pitches: [],
    achievements: [],
  };
  const w: World = {
    v: SAVE_VERSION,
    id: `w${seed.toString(36)}${Date.now().toString(36)}`,
    name: o.name,
    created: Date.now(),
    seed,
    rng: rng.s,
    day,
    start: day,
    fighters: {},
    bouts: {},
    events: {},
    promos: {},
    gyms: {},
    news: [],
    inbox: [],
    career,
    ids: {},
    p4p: [],
    awards: [],
    hof: [],
    stamp: 0,
    upcoming: [],
  };
  for (const id of PROMO_IDS) w.promos[id] = blankPromo(id);

  // Gyms: the real ones, then rooms in every country.
  for (const g of roster.gyms) w.gyms[g.id] = realGym(g);
  for (const c of COUNTRY_LIST) {
    const n = Math.max(1, Math.round(Math.sqrt(c.talent) * 1.6));
    for (let k = 0; k < n; k++) makeGym(w, rng, c.code, clamp(rng.normal(38 + Math.sqrt(c.talent) * 3, 10), 15, 70));
  }

  // The real fighters.
  const ctx = rosterContext(roster);
  for (const rf of roster.fighters) {
    const f = realFighter(rf, ctx, seed);
    applyRealAmateur(f);
    if (f.promo === "pfl" && !PROMOTIONS.pfl.divisions.includes(f.div)) {
      f.promo = null; // the PFL runs no women's strawweight division
    }
    // Released since the source: a free agent; retired: out of the sport, the record kept.
    if (rf.rel || rf.ret) f.promo = null;
    if (rf.ret) {
      f.status = "retired";
      // Out of the cage since the last real fight: what the Hall of Fame's wait and a comeback count from.
      f.retired = rf.lf ? Math.min(day, dayOfIso(rf.lf)) : day;
    }
    if (!f.gym || !w.gyms[f.gym]) f.gym = pickGym(w, rng, f.country, ovrOf(f.attrs), true).id;
    const rank = f.promo ? ctx.rankOf(f.id) : null;
    // An interim champion on the regional scene is paid as a champion there.
    if (f.promo) f.contract = contractFor(f.promo, f, day, rng, { rank: ctx.interim?.(f.id) ? 0 : rank });
    f.joined = day;
    const gap = f.promo === "ufc" ? 200 : 170;
    const guess = day - rng.int(rank === 0 ? 60 : 21, gap);
    // The real last fight where the histories know it (the dice still fall as they did). A
    // long lay-off counts at most 450 days: the market lets an idle fighter go after 540, and
    // the promotion that still has them should get a few months to book them first.
    f.lastFight = rf.lf ? Math.min(day - 1, Math.max(day - 450, dayOfIso(rf.lf))) : guess;
    w.fighters[f.id] = f;
    touchRoster(w, f);
  }
  // UFC titles, rankings and ratings from the official list.
  const ups = w.promos.ufc;
  for (const [d, r] of Object.entries(roster.ufc.ranks) as [DivisionId, { c: string | null; e: string[] }][]) {
    if (r.c && w.fighters[r.c]) {
      ups.champs[d] = r.c;
      const f = w.fighters[r.c];
      // The real reign when the fight histories have it; otherwise an estimate.
      const est = day - rng.int(120, 700);
      const real = roster.titles?.[r.c];
      ups.reigns.push({ fighter: r.c, promo: "ufc", div: d, won: real ? Math.min(day - 1, dayOfIso(real[0])) : est, defenses: real?.[1] ?? 0, how: real?.[3] ?? "won" });
      f.elo = 1860;
    } else ups.champs[d] = null;
    ups.ranks[d] = r.e.filter((id) => w.fighters[id]?.promo === "ufc");
    ups.ranks[d]!.forEach((id, i) => (w.fighters[id].elo = 1800 - i * 9));
  }
  for (const f of Object.values(w.fighters)) {
    if (f.promo === "ufc" && ctx.rankOf(f.id) === null) f.elo = Math.round(clamp(1480 + (ovrOf(f.attrs) - 72) * 13 + clamp(f.streak, -3, 8) * 6, 1380, 1665));
  }
  const pps = w.promos.pfl;
  for (const d of PROMOTIONS.pfl.divisions) {
    const c = roster.pfl.champs[d];
    pps.champs[d] = c && w.fighters[c] ? c : null;
    if (c && w.fighters[c]) {
      w.fighters[c].elo = 1690;
      const est = day - rng.int(90, 500);
      const real = roster.titles?.[c];
      pps.reigns.push({ fighter: c, promo: "pfl", div: d, won: real ? Math.min(day - 1, dayOfIso(real[0])) : est, defenses: real?.[1] ?? 0, how: real?.[3] ?? "won" });
    }
    const ic = roster.pfl.interim[d];
    pps.interim[d] = ic && w.fighters[ic] ? ic : null;
    if (ic && w.fighters[ic]) {
      w.fighters[ic].elo = 1660;
      // The interim reign, when the champions list has it, so the lineage shows it too.
      const real = roster.titles?.[ic];
      if (real) pps.reigns.push({ fighter: ic, promo: "pfl", div: d, won: Math.min(day - 1, dayOfIso(real[0])), defenses: real[1], interim: true, how: "interim" });
    }
    pps.ranks[d] = (roster.pfl.ranks[d] ?? []).filter((id) => w.fighters[id]?.promo === "pfl");
    pps.ranks[d]!.forEach((id, i) => (w.fighters[id].elo = 1650 - i * 11));
  }
  for (const f of Object.values(w.fighters)) {
    if (f.promo === "pfl" && ctx.rankOf(f.id) === null && pps.interim[f.div] !== f.id) f.elo = Math.round(clamp(1390 + (ovrOf(f.attrs) - 66) * 11 + clamp(f.streak, -3, 8) * 5, 1250, 1600));
  }
  w.p4p = roster.ufc.p4p.filter((id) => w.fighters[id]?.promo === "ufc");

  // PFL divisions with few real fighters get generated depth.
  for (const d of PROMOTIONS.pfl.divisions) {
    const have = Object.values(w.fighters).filter((f) => f.promo === "pfl" && f.div === d).length;
    const want = DIVISIONS[d].sex === "F" ? 14 : 22;
    for (let k = have; k < want; k++) {
      const region = rng.pick(["na", "we", "ee", "sa", "af", "wa"] as RegionId[]);
      const o2 = clamp(rng.normal(66, 4.5), 55, 78);
      const age = Math.round(clamp(rng.normal(29, 3.5), 22, 38));
      const f = generateFighter(rng, { id: nextId(w, "f"), region, div: d, ovr: o2, age, day, taken: namesInUse(w) });
      f.gym = pickGym(w, rng, f.country, o2).id;
      f.rec = makeRecord(rng, o2, age, 3, false);
      f.promo = "pfl";
      f.contract = contractFor("pfl", f, day, rng);
      f.elo = Math.round(1390 + (o2 - 66) * 11);
      f.lastFight = day - rng.int(30, 160);
      f.pop = Math.round(clamp((o2 - 45) * 0.8, 5, 45));
      f.joined = day;
      w.fighters[f.id] = f;
      touchRoster(w, f);
    }
  }
  // Divisions the real PFL rankings don't cover are ranked by rating; then the PFL's pound for pound.
  for (const d of PROMOTIONS.pfl.divisions) if (!pps.ranks[d]?.length) updateRankings(w, "pfl", [d]);
  pps.p4p = p4pOf(w, "pfl", 10);
  seedOne(w, new Rng(`one-${seed}`), day);

  // Every region's ladder: the real champions and rankings first, then everyone else.
  seatRegional(w, roster);
  for (const id of PROMO_IDS) populate(w, rng, id);
  freeAgentPool(w, rng);
  touch(w);
  for (const id of PROMO_IDS) if (PROMOTIONS[id].rankSize && id !== "ufc" && id !== "pfl" && id !== "one") updateRankings(w, id);

  // First events: every promotion starts within its own interval.
  for (const id of PROMO_IDS) {
    const p = PROMOTIONS[id];
    const ps = w.promos[id];
    // The championships have no cards of their own (world/champdates.ts).
    if (!p.eventsPerYear) continue;
    const first = id === "ufc" ? 5 : Math.round(rng.range(3, Math.max(8, 365 / p.eventsPerYear)));
    let d0 = day + first;
    while (((d0 % 7) + 7) % 7 !== p.day) d0++;
    ps.nextEvent = d0;
  }
  ensureSchedule(w, rng);
  w.rng = rng.s;

  // What everyone knows, for their level and the fights behind them (world/knowhow.ts).
  for (const f of Object.values(w.fighters)) if (f.status === "active") learnMoves(f);
  setupCareer(w, roster, o);
  // The first months on the UFC's and the PFL's real calendars, with the real fights booked.
  seedRealCards(w);
  updateP4P(w);
  initBmf(w);
  // The amateur rankings, the other agencies and what the promotions need, from a draw of
  // their own (the world above is the same for a seed either way).
  updateAmRanks(w);
  {
    const side = new Rng(w.seed ^ 0x51a9e);
    initAgencies(w, side);
    monthlyNeeds(w, side);
    // The world begins with the needs already known around the sport.
    for (const n of w.needs ?? []) n.early = w.day;
  }
  // A real fighter taken over is offered the real fight that was booked for them, from a draw
  // of its own (the world is the same either way).
  for (const id of w.career.mode === "fighter" ? w.career.fighters : []) {
    const f = w.fighters[id];
    const real = f?.real ? realFightFor(w, f) : null;
    if (real) offerFight(w, new Rng(w.seed ^ 0x7ea1), real.ev, f, real.opp, real.title ? "title" : "regular");
  }
  if (o.guide) startGuide(w);
  welcome(w, o);
  seedRecords(w);
  fillGyms(w);
  w.gymFill = 1;
  // What an older save is put through once when it's opened (repair, above): a new world is made
  // that way already, so the career read back is the one that was saved.
  refitRankings(w);
  w.fixv = 2;
  w.iqv = 2;
  w.khv = 1;
  w.hwv = 1;
  w.arch = 1;
  return w;
}

function difficultyMoney(o: NewGameOptions, base: number): number {
  return Math.round(base * (o.difficulty === "easy" ? 1.8 : o.difficulty === "hard" ? 0.6 : o.difficulty === "veryhard" ? 0.45 : 1));
}

export function addControlled(w: World, f: Fighter): void {
  f.ctrl = true;
  if (!w.career.fighters.includes(f.id)) w.career.fighters.push(f.id);
  w.career.fc[f.id] = {
    id: f.id,
    plan: defaultTraining(f),
    camp: null,
    goals: [],
    progress: [{ day: w.day, ovr: Math.round(ovrOf(f.attrs)) }],
    since: { day: w.day, attrs: { ...f.attrs } },
    dayJob: false,
    manager: null,
    mediaStyle: "confident",
    shortNotice: true,
    ...(w.career.mode === "manager" && w.career.agency ? { share: w.career.agency.cut } : {}),
  };
  // A real fighter's record already holds some milestones (a champion has won in the UFC).
  creditRealRecord(w, f);
}

function setupCareer(w: World, roster: RosterFile, o: NewGameOptions): void {
  const c = w.career;
  if (o.mode === "fighter") {
    let f: Fighter | undefined;
    if (o.takeover && w.fighters[o.takeover]) {
      f = w.fighters[o.takeover];
      const champ = f.promo ? w.promos[f.promo].champs[f.div] === f.id : false;
      const est = (f.contract?.show ?? 10000) * (f.rec.w + f.rec.l) * 0.25;
      c.money = difficultyMoney(o, clamp(est, 15000, champ ? 2500000 : 600000));
      c.living = f.promo === "ufc" ? (champ ? 15000 : 5000) : 3000;
    } else if (o.created) {
      f = createPlayerFighter(w, o.created, o);
      const start = o.created.start;
      c.money = difficultyMoney(o, start === "amateur" ? 2500 : start === "debut" ? 4000 : 9000);
      c.living = start === "amateur" ? 1100 : start === "debut" ? 1500 : 2200;
    }
    if (f) {
      addControlled(w, f);
      if (o.created && o.created.start !== "regional") c.fc[f.id].dayJob = true;
      if (o.created) keepDoor(w, f, o.created);
      // Easy: a cheap nutritionist on the team from the start, at half a good one's wage (career/difficulty.ts).
      if (LEVERS[o.difficulty].cheapNutritionist && !c.fc[f.id].team?.nutrition) {
        hireStaff(w, f, "nutrition", 60);
        const p = c.fc[f.id].staff?.nutrition;
        if (p) p.wage = 120;
      }
      setupChallenge(w, f, o.challenge);
      c.name = fullName(f);
    }
  } else {
    c.money = difficultyMoney(o, 60000);
    c.living = 4500;
    c.agency = { name: o.agency || "New Agency", rep: 22, cut: 15, staff: 1, scouting: [] };
    for (const id of o.clients ?? []) {
      const f = w.fighters[id];
      if (f) addControlled(w, f);
    }
  }
  touch(w);
}

/** How much deeper a created fighter starts the styles of their own background: they came up in them. */
export const OWN_DEPTH = 8;

/** The overall a created fighter starts at, by where the career starts. */
export const START_OVR: Record<StartLevel, number> = { amateur: 47, debut: 53, regional: 61 };

/**
 * The mastery a created fighter starts a style at: deeper the further along the start,
 * a little more or less for how well it suits them, and deeper still for a style of their
 * own background. New Career shows the same number.
 */
export function startMastery(start: StartLevel, kind: StyleKind, fit: number, own: boolean): number {
  const depth = start === "amateur" ? 26 : start === "debut" ? 34 : 44;
  const [off, lo, hi] = kind === "strike" ? [0, 15, 60] : kind === "wrestle" ? [-2, 12, 58] : [-4, 12, 55];
  const bonus = own ? OWN_DEPTH : 0;
  return Math.round(clamp(depth + off + bonus + (fit - 50) * 0.15, lo, hi + bonus));
}

export function createPlayerFighter(w: World, cf: CreatedFighter, o: NewGameOptions): Fighter {
  const region = countryOf(cf.country).region;
  const level = startOvr(cf);
  const pot = TALENT_POT[cf.talent] + (o.difficulty === "easy" ? 3 : o.difficulty === "hard" ? -3 : o.difficulty === "veryhard" ? -5 : 0);
  const f = withRng(w, (rng) => {
    // The chosen body shapes the fighter: height moves strength and footwork.
    const g = generateFighter(rng, { id: nextId(w, "p"), country: cf.country, region, div: cf.div, ovr: level, age: cf.age, day: w.day, art: cf.art, pot, height: cf.height, reach: cf.reach, build: cf.build, walk: cf.walk });
    if (cf.build) g.build = cf.build;
    g.first = cf.first;
    g.surname = cf.surname;
    g.nick = cf.nick || undefined;
    if (cf.nick && cf.nickAt === "front") g.nickAt = "front";
    g.hometown = cf.hometown || g.hometown;
    g.height = cf.height;
    g.reach = cf.reach;
    g.stance = cf.stance;
    g.hid.pot = pot;
    // A created fighter never gets a hidden early fade; the clock is set from the styles below.
    g.hid.aging = "normal";
    g.hid.peak = Math.round(clamp(rng.normal(29.5, 0.8), 28, 31) * 10) / 10;
    // The Development pick: an early developer or a prodigy grows sooner; built to last, the clock that holds.
    const arc = arcOf(cf);
    if (arc === "early" || arc === "prodigy") g.hid.early = true;
    if (arc === "prodigy") g.hid.prodigy = true;
    if (arc === "lasting") g.hid.lasting = true;
    g.hid.consistency = Math.max(g.hid.consistency, 11);
    g.pers.professionalism = Math.max(g.pers.professionalism, 13);
    g.gym = cf.gym && w.gyms[cf.gym] ? cf.gym : pickGym(w, rng, cf.country, level + 8).id;
    if (cf.start === "regional") {
      g.rec = { w: 5, l: 1, d: 0, nc: 0, koW: 2, subW: 1, decW: 2, koL: 0, subL: 0, decL: 1 };
      g.am = { w: 6, l: 2, d: 0, nc: 0, koW: 2, subW: 2, decW: 2, koL: 0, subL: 1, decL: 1 };
    } else if (cf.start === "debut") {
      g.am = { w: 4, l: 1, d: 0, nc: 0, koW: 1, subW: 1, decW: 2, koL: 0, subL: 0, decL: 1 };
    }
    g.amateur = cf.start === "amateur";
    const tier = cf.start === "amateur" ? "amateur" : cf.start === "debut" ? "local" : "regional";
    // The home region's show, or the nearest one that runs the weight.
    g.promo = promoWith(region, tier, cf.div)!.id;
    g.contract = contractFor(g.promo!, g, w.day, rng, { fights: tier === "amateur" ? 99 : 3 });
    g.elo = entryElo(g.promo!, ovrOf(g.attrs), 1200);
    g.lastFight = cf.start === "amateur" ? null : w.day - 60;
    g.pop = cf.start === "regional" ? 8 : 2;
    g.joined = w.day;
    g.best = Math.round(ovrOf(g.attrs));
    return g;
  });
  // The styles they came up with: as deep as the start level allows, deeper for their own background's.
  if (cf.strike) switchStyle(f, cf.strike);
  if (cf.wrestle) switchStyle(f, cf.wrestle);
  if (cf.grapple) switchStyle(f, cf.grapple);
  const st = f.style!;
  // The attributes: as New Career showed them, from the background, the body, the picked styles and the edits.
  const expect = expectedAttrs({ div: cf.div, ovr: level, art: cf.art, age: cf.age, height: cf.height, walk: f.walk, build: cf.build });
  f.attrs = createdAttrs(expect, [st.s, st.w, st.g], level, o.difficulty === "easy" ? cf.edits : undefined, f.attrs) as Fighter["attrs"];
  f.best = Math.round(ovrOf(f.attrs));
  f.elo = entryElo(f.promo!, ovrOf(f.attrs), 1200);
  // A fighter far ahead of the record knows the styles deeper too.
  const ahead = Math.round((level - START_OVR[cf.start]) * 0.8);
  const startAt = (kind: StyleKind, id: StyleId) => Math.min(80, startMastery(cf.start, kind, styleFit(f.attrs, id), stylesForArt(cf.art, kind).includes(id)) + ahead);
  st.sm = startAt("strike", st.s);
  st.wm = startAt("wrestle", st.w);
  st.gm = startAt("grapple", st.g);
  st.known = undefined;
  grantStyleTech(f);
  // The body clock: standard, a late bloomer for a style built to last, or built to last when picked (the fighter's page shows it).
  f.hid.aging = createdClock(f);
  // A signature trait, and what it costs.
  if (cf.signature) applyPick(f, cf.signature);
  // A background at the top of another sport: the points it built, and the doors it opens.
  const sport = cf.pedigree ? sportOfArt(cf.art) : null;
  if (cf.pedigree && sport) applyPedigree(f, { sport, level: cf.pedigree, medal: cf.pedigree === "national" ? "gold" : "bronze" });
  w.fighters[f.id] = f;
  touchRoster(w, f);
  return f;
}

/**
 * After a retirement, in the same world: a new fighter made on the same screens as a new
 * career. The savings carry over; the retired fighter stays in the record books.
 */
export function startNextFighter(w: World, cf: CreatedFighter): Fighter {
  // The last career's messages are kept, filed under its name: the new inbox starts empty.
  const was = w.career.retiredFighter ? w.fighters[w.career.retiredFighter] : undefined;
  fileAway(w, was ? `${fullName(was)}'s career` : "An earlier career");
  const o: NewGameOptions = { name: w.career.name, seed: w.seed, mode: "fighter", difficulty: "normal", created: cf };
  const f = createPlayerFighter(w, cf, o);
  addControlled(w, f);
  const c = w.career;
  if (cf.start !== "regional") c.fc[f.id].dayJob = true;
  keepDoor(w, f, cf);
  c.living = cf.start === "amateur" ? 1100 : cf.start === "debut" ? 1500 : 2200;
  c.name = fullName(f);
  welcome(w, o, true);
  touch(w);
  return f;
}

/** What you said at the gym door is what the coach has of you from the first day (story/talks/coach.ts brings it up). */
function keepDoor(w: World, f: Fighter, cf: CreatedFighter): void {
  if (!cf.door) return;
  w.career.fc[f.id].door = { ...cf.door, day: w.day, gym: f.gym };
  stateOf(w, f, "coach").mem.unshift({ day: w.day, text: `The first night you said: "${cf.door.said}"`, tag: "door" });
}

function welcome(w: World, o: NewGameOptions, next = false): void {
  const c = w.career;
  const f = c.fighters[0] ? w.fighters[c.fighters[0]] : undefined;
  if (o.mode === "fighter" && f) {
    const p = f.promo ? PROMOTIONS[f.promo] : null;
    w.inbox.unshift({
      id: nextId(w, "m"),
      day: w.day,
      from: coachOf(w.gyms[f.gym]),
      subject: "Welcome to the team",
      body: `${o.created?.door ? `"${o.created.door.said}" ${o.created.door.far === "phenom" ? "It's on the wall by the office, with the date." : "I wrote it down the night you said it."} So: good` : "Good"} to have you at ${w.gyms[f.gym]?.name ?? "the gym"}. ${p ? `You're signed to ${p.name}. ` : ""}Set your training week on the Training page, watch Messages for fight offers, and press Continue to move the calendar on. When a fight is signed, the camp starts: plan the cut, pick the sparring partners and build the game plan.`,
      kind: "info",
      read: false,
      fighter: f.id,
    });
  } else {
    w.inbox.unshift({ id: nextId(w, "m"), day: w.day, from: OFFICE, ...officeOpens(w), kind: "info", read: false });
  }
  if (!next) {
    rebrandAhead(w);
    addNews(w, { kind: "other", text: `A new season of MMA is under way. The UFC, ${the("pfl")} and promotions in eight regions have cards on the calendar.` });
  }
}

const OFFICE = "Agency office";

/** The agency's first message: who it is and how it earns. */
function officeOpens(w: World): { subject: string; body: string } {
  const c = w.career;
  return {
    subject: `${c.agency?.name ?? "The agency"} opens its doors`,
    body: `You manage ${c.fighters.length} fighter${c.fighters.length === 1 ? "" : "s"}. You take ${c.agency?.cut ?? 15}% of every purse and 20% of sponsorship deals. Negotiate their contracts, choose their fights and camps, find them sponsors, and sign more talent from the Scouting page. A good stable builds your reputation; a bad deal costs you clients.`,
  };
}

/** The agency as it was named, with the first clients picked in its own world (New career's agency screen). */
export function openAgency(w: World, o: { name: string; person: string; clients: string[]; guide: boolean }): void {
  const c = w.career;
  if (!c.agency) return;
  c.agency.name = o.name.trim() || "New Agency";
  c.name = o.person.trim() || "You";
  for (const id of o.clients) if (w.fighters[id]) addControlled(w, w.fighters[id]);
  const hello = w.inbox.find((m) => m.from === OFFICE);
  if (hello) Object.assign(hello, officeOpens(w));
  if (o.guide) startGuide(w);
  touch(w);
}

/** Fighters a new manager can sign at the start: young talent outside the top level. */
export function starterClients(w: World, n = 24): Fighter[] {
  const pool = Object.values(w.fighters).filter(
    (f) => f.status === "active" && !f.ctrl && f.promo && ["regional", "local", "league"].includes(PROMOTIONS[f.promo].tier) && f.hid.pot >= 70,
  );
  pool.sort((a, b) => b.hid.pot + ovrOf(b.attrs) * 0.3 - (a.hid.pot + ovrOf(a.attrs) * 0.3));
  const out: Fighter[] = [];
  const seen = new Set<string>();
  for (const f of pool) {
    const key = `${f.promo}:${f.div}`;
    if (seen.has(key) && out.length < n * 0.7) continue;
    seen.add(key);
    out.push(f);
    if (out.length >= n) break;
  }
  return out;
}

export { pickCountry };
