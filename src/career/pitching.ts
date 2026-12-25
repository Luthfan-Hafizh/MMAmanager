// Pitching a fighter to a promotion. The manager (the player in an agency career, the
// fighter's manager in a fighter career) calls a promotion's matchmakers and makes the
// case. The promotion reads the fighter against its roster and what it needs, and
// answers one of four ways: an offer (a contract, or a one-fight "show me" deal on a
// coming card), "not yet" with the bar to clear, or no. The UFC answers through its real
// routes: a Contender Series place this season or on next summer's list, Road to UFC for
// Asia and Oceania, and a straight contract only for the ones it would sign anyway.
//
// A pitch can ask for more than a deal: a place on the list for late replacements, a card
// at home, a named opponent, or the next weight. Pitch the same promotion too often and
// the matchmakers tire of it; pitch a rival while under contract and the current
// promotion hears about it (and pays a little more at renewal). An agency can start a
// bidding war for a free agent, or pitch two clients together.

import type { Rng } from "../core/rng";
import { ageAt, ageYears, dayOf, fmtDate, ymd } from "../core/time";
import { capital, clamp, plural, WithA, lowerStart } from "../core/util";
import { countryOf, landOf } from "../data/countries";
import { DIVISIONS, neighbourDivisions, type DivisionId } from "../data/divisions";
import { PROMOTIONS, RTU_DIVS, TIER_RANK, promoWith, type PromoId, the, The, brandOn } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Fighter, PitchAskKind, PitchEntry, PromoNeed, World } from "../model/types";
import { addNews, fullName, isChampion, nextId, rankOf, rosterOf, sceneOf, touch } from "../world/core";
import { needsFor } from "../world/needs";
import { elitePedigree, pedigreeText, prospectValue, straightToRegional } from "../world/pedigree";
import { amRankOf, bestMedal, medalTitle } from "../world/amateur";
import { canMove, moveDivision } from "./moves";
import { mayHeadline } from "./homenight";
import { notify } from "./inbox";
import { exclusiveDeal, makeContractOffer, ufcInterest } from "./offers";
import { adjustRapport, adjustTies, rapport, RAPPORT_START, ties, TIES_START } from "./promoter";
import { bestReign } from "./standing";
import { nextSeason, pitchedInvite } from "./tryout";
import { moraleShift } from "./trust";
import { managerQuality } from "../story/standing";
import { youOr, youAre } from "./clientwords";

// ---------- who can be pitched where ----------

/** The level a promotion signs at (overall). */
const WANT: Record<string, number> = { major: 66, league: 63, regional: 55, local: 47 };

/** Promotions worth calling for this fighter: the levels above, the region's shows, and the fighter's own. */
export function pitchTargets(w: World, f: Fighter): PromoId[] {
  const region = sceneOf(w, f);
  const out = new Set<PromoId>();
  if (f.promo && PROMOTIONS[f.promo].tier !== "amateur") out.add(f.promo);
  const tier = f.promo ? PROMOTIONS[f.promo].tier : null;
  if (f.amateur || tier === "amateur") {
    for (const p of [promoWith(region, "local", f.div), promoWith(region, "regional", f.div)]) if (p) out.add(p.id);
    return [...out];
  }
  out.add("ufc");
  out.add("pfl");
  const reg = promoWith(region, "regional", f.div);
  if (reg) out.add(reg.id);
  if (tier === "local" || !f.promo) {
    const local = promoWith(region, "local", f.div);
    if (local) out.add(local.id);
  }
  return [...out].filter((id) => PROMOTIONS[id].divisions.includes(f.div));
}

/** What can be asked of a promotion. */
export function asksFor(w: World, f: Fighter, promo: PromoId): PitchAskKind[] {
  const own = f.promo === promo;
  const out: PitchAskKind[] = [];
  if (own) {
    // A ranked fighter asks for more than a place on the card: the main event (career/homenight.ts).
    out.push("opponent", ...(mayHeadline(w, f) ? [] : ["home" as const]), "weight");
    if (f.contract && f.contract.left <= 1) out.push("deal");
    return out;
  }
  out.push("deal");
  const tier = PROMOTIONS[promo].tier;
  if (tier === "regional" || tier === "local") out.push("onefight");
  if (promo === "ufc" && !f.amateur) {
    out.push("dwcs");
    if (rtuRegion(f)) out.push("rtu");
  }
  if (!f.amateur && TIER_RANK[tier] > TIER_RANK[f.promo ? PROMOTIONS[f.promo].tier : "local"]) out.push("late");
  out.push("weight");
  return out;
}

const rtuRegion = (f: Fighter) => {
  const r = countryOf(f.country).region;
  return (r === "ea" || r === "oc") && RTU_DIVS.includes(f.div);
};

export const ASK_NAME: Record<PitchAskKind, string> = {
  deal: "A contract",
  onefight: "A one-fight deal",
  weight: "At another weight",
  opponent: "A named opponent",
  home: "A card at home",
  late: "The late-replacement list",
  dwcs: "The Contender Series",
  rtu: "Road to UFC",
};

// ---------- reading a pitch ----------

export interface PitchReason {
  text: string;
  tone: "good" | "bad" | "warn";
}

export interface PitchRead {
  p: number;
  why: PitchReason[];
  /** Why it can't be made now. */
  blocked?: string;
  /** Pitches left at International Fight Week, when it is on. */
  fightWeek?: boolean;
  needs: PromoNeed[];
  /** What a yes would bring. */
  yes: string;
}

export interface PitchOpts {
  div?: DivisionId;
  opp?: string;
  partner?: string;
}

/** The last pitch to a promotion for this fighter. */
function lastPitch(w: World, f: Fighter, promo: PromoId): PitchEntry | undefined {
  const log = w.career.pitchLog ?? [];
  for (let i = log.length - 1; i >= 0; i--) if (log[i].fighter === f.id && log[i].promo === promo) return log[i];
  return undefined;
}

/** The day a promotion can be pitched again for this fighter (75 days, 90 after a no). */
export function nextPitchDay(w: World, f: Fighter, promo: PromoId): number | null {
  const last = lastPitch(w, f, promo);
  if (!last) return null;
  const wait = last.answer === "no" ? 90 : 75;
  return last.day + wait > w.day ? last.day + wait : null;
}

/** International Fight Week this week, and the agency (or the manager) there. */
export function atFightWeek(w: World): boolean {
  const i = w.career.ifw;
  return !!i && i.going === true && w.day >= i.from && w.day <= i.to && i.meetings > 0;
}

/** Who makes the pitch: the agency, or the fighter's manager. Null when nobody can. */
function pitcher(w: World, f: Fighter): { name: string; quality: number } | null {
  if (w.career.mode === "manager") return w.career.agency ? { name: w.career.agency.name, quality: w.career.agency.rep } : null;
  const m = w.career.fc[f.id]?.manager;
  return m ? { name: m.name, quality: managerQuality(w, f) } : null;
}

export function readPitch(w: World, f: Fighter, promo: PromoId, ask: PitchAskKind, opts: PitchOpts = {}): PitchRead {
  const why: PitchReason[] = [];
  const good = (text: string) => why.push({ text, tone: "good" });
  const bad = (text: string) => why.push({ text, tone: "bad" });
  const warn = (text: string) => why.push({ text, tone: "warn" });
  const p = PROMOTIONS[promo];
  const year = ymd(w.day).y;
  const age = ageAt(f.birth, w.day);
  const o = ovrOf(f.attrs);
  const own = f.promo === promo;
  const div = ask === "weight" ? opts.div ?? f.div : f.div;
  const needs = needsFor(w, f, promo, div);
  const res = (pp: number, yes: string, blocked?: string): PitchRead => ({ p: blocked ? 0 : clamp(pp, 0.02, 0.92), why, blocked, needs, yes, fightWeek: atFightWeek(w) });

  // ---- what stops a pitch ----
  const who = pitcher(w, f);
  if (!who) return res(0, "", "A fighter career needs a manager to make the calls: hire one on the Contracts page.");
  if (f.status !== "active") return res(0, "", "Retired.");
  const fw = atFightWeek(w);
  const next = nextPitchDay(w, f, promo);
  if (next && !fw) return res(0, "", `Pitched to ${p.short} on ${fmtDate(lastPitch(w, f, promo)!.day, { year: false })}: the matchmakers take calls about the same fighter again from ${fmtDate(next, { year: false })}.`);
  if ((f.amateur || (f.promo && PROMOTIONS[f.promo].tier === "amateur")) && (p.tier === "major" || p.tier === "league")) return res(0, "", `${The(p.id)} doesn't sign amateurs: turn pro first.`);
  if (promo === "ufc" && age > 36) return res(0, "", "The UFC doesn't sign fighters over 36.");
  const c = f.contract;
  if (!own && c && f.promo && c.left > 0 && exclusiveDeal(f.promo) && !(c.outClause || c.left <= 1 || c.end - w.day <= 120)) {
    return res(0, "", `Under an exclusive ${PROMOTIONS[f.promo].short} deal (${plural(c.left, "fight")} left): talks with other promotions open in the last fight or the last four months.`);
  }
  if (ask === "opponent") {
    const t = opts.opp ? w.fighters[opts.opp] : null;
    if (!t || t.promo !== promo || t.div !== f.div || t.status !== "active") return res(0, "", "Pick an opponent on the roster at the weight.");
  }
  if (ask === "weight") {
    if (!opts.div || opts.div === f.div) return res(0, "", "Pick the weight to move to.");
    const chk = canMove(w, f, opts.div);
    if (!chk.ok) return res(0, "", chk.why);
  }
  if (ask === "rtu" && !rtuRegion(f)) return res(0, "", "Road to UFC is for prospects from Asia and Oceania, at flyweight to lightweight.");

  // ---- the case ----
  let s = 0;
  const want = WANT[p.tier] ?? 50;
  const gap = o - want;
  s += clamp(gap / 9, -0.45, 0.35);
  if (gap >= 4) good(`At ${Math.round(o)} overall, above what ${the(p.id)} signs`);
  else if (gap <= -4) bad(`At ${Math.round(o)} overall, below what ${the(p.id)} signs (about ${want})`);
  // The record and the run.
  if (!f.amateur) {
    const recd = clamp((f.rec.w - f.rec.l * 1.6) * 0.025, -0.25, 0.2);
    s += recd + clamp(f.streak, -3, 4) * 0.04;
    if (f.streak >= 3) good(`${f.streak} wins in a row`);
    else if (f.streak <= -2) bad(`${-f.streak} losses in a row`);
    if (f.rec.w + f.rec.l < 3 && p.tier !== "local") bad(`Only ${f.rec.w + f.rec.l} pro fight${f.rec.w + f.rec.l === 1 ? "" : "s"}`);
  }
  // Belts and rankings at the level below.
  if (f.promo && !own) {
    if (isChampion(w, f)) {
      s += 0.25;
      good(`${PROMOTIONS[f.promo].short} champion`);
    } else {
      const r = rankOf(w, f);
      if (r !== null && r <= 5) {
        s += 0.1;
        good(`#${r} in ${the(f.promo)}`);
      }
    }
  }
  const run = bestReign(w, f);
  if (run && !own && run.promo !== f.promo && TIER_RANK[PROMOTIONS[run.promo].tier] >= TIER_RANK.regional) {
    s += 0.08;
    good(`${WithA(PROMOTIONS[run.promo].short)} title reign on the record`);
  }
  // The amateur career and a background in another sport.
  const pv = prospectValue(f, year);
  if (pv > 0 && (p.tier === "regional" || p.tier === "local" || f.rec.w + f.rec.l < 8)) {
    s += pv * 0.45;
    const m = bestMedal(f);
    if (m) good(`Amateur pedigree: ${medalTitle(m)}`);
    if (f.pedigree) good(pedigreeText(f.pedigree));
  }
  if (f.amateur) {
    const r = amRankOf(w, f);
    if (r) {
      s += (11 - r.rank) * 0.02;
      good(r.champ ? `${PROMOTIONS[r.promo].name} champion` : `#${r.rank} on the ${PROMOTIONS[r.promo].name} rankings`);
    }
    if (p.tier === "regional" && !straightToRegional(f, year, age)) {
      s -= 0.35;
      bad("A regional show signs an amateur only with a world medal, a circuit title or an elite background");
    }
    if (p.tier === "local" && f.am.w < 3 && !elitePedigree(f.pedigree)) {
      s -= 0.2;
      bad(`${f.am.w}-${f.am.l} as an amateur: the local shows like a few more wins first`);
    }
  }
  // Selling tickets.
  s += f.pop / 220;
  if (f.pop >= 35) good(`A name: ${Math.round(f.pop)} popularity`);
  // Age.
  if (age >= 34 && p.tier !== "local") {
    s -= (age - 33) * 0.05;
    bad(`${ageYears(f.birth, w.day)} years old`);
  } else if (age <= 25 && !f.amateur && f.rec.l <= 1 && f.rec.w >= 4) {
    s += 0.08;
    good(`${ageYears(f.birth, w.day)} and ${f.rec.w}-${f.rec.l}: a prospect`);
  }
  // Fit and form.
  if (f.injury && f.injury.until > w.day + 21) {
    s -= 0.12;
    warn("Hurt: they'll want to see the fighter fit first");
  }
  // The relationships.
  const rap = rapport(w, f.id, promo);
  if (rap !== RAPPORT_START) {
    s += (rap - RAPPORT_START) / 220;
    if (rap >= 62) good(`The matchmakers like working with ${youOr(w, f, false)}`);
    else if (rap <= 38) bad(`The matchmakers remember the fights turned down`);
  }
  if (w.career.mode === "manager") {
    const t = ties(w, promo);
    s += (t - TIES_START) / 160 + (who.quality - 40) / 260;
    if (t >= 62) good(`${who.name} is on good terms with ${the(p.id)}`);
    else if (t <= 40) bad(`${The(p.id)} matchmakers have tired of ${who.name}'s calls`);
    const liaison = w.career.agency?.roles?.liaison ?? 0;
    if (liaison) {
      s += 0.05 * liaison;
      good(`${The(p.id)} matchmakers listen to your matchmaking liaison`);
    }
  } else {
    s += (who.quality - 50) / 200;
    if (who.quality >= 70) good(`${who.name} knows the matchmakers`);
  }
  // What the promotion needs this month.
  if (needs.length) {
    s += 0.18;
    good(`Fits what ${the(p.id)} is looking for: ${needs[0].why.replace(/^[^:]*needs /, "").replace(/^[^:]*wants /, "")}`);
  }
  // A no lately: pestering.
  const last = lastPitch(w, f, promo);
  if (last && last.answer === "no" && w.day - last.day < 180) {
    s -= 0.15;
    bad(`${The(p.id)} said no on ${fmtDate(last.day, { year: false })}`);
  }
  if (fw) {
    s += 0.12;
    good("International Fight Week: every matchmaker in one place");
  }

  // ---- the ask ----
  let yes = "A contract offer";
  if (ask === "onefight") {
    s += 0.1;
    yes = "A one-fight deal on a coming card: win and the full deal follows";
  } else if (ask === "late") {
    s += 0.18;
    yes = `A place on the ${p.short} list for late replacements for four months`;
  } else if (ask === "home") {
    const ev = homeEvent(w, f, promo);
    if (ev) {
      s += 0.12;
      good(`${The(p.id)} has a card in ${landOf(f.country)}: ${ev.name}, ${fmtDate(ev.day, { year: false })}`);
      yes = own ? `A fight on ${ev.name} in ${ev.city}` : `A contract, with the debut on ${ev.name} in ${ev.city}`;
    } else {
      s -= 0.3;
      bad(`${The(p.id)} has nothing booked in ${landOf(f.country)}`);
      yes = own ? "The next card in the country, when there is one" : "A contract";
    }
  } else if (ask === "opponent") {
    const t = w.fighters[opts.opp!];
    const ra = rankOf(w, f);
    const rb = rankOf(w, t);
    const step = (ra ?? 18) - (rb ?? 18);
    s += step > 6 ? -0.3 : step > 3 ? -0.12 : 0.08;
    if (step > 6) bad(`${fullName(t)} is far above: the matchmakers want it earned`);
    else good(`${fullName(t)} makes sense at this point`);
    yes = `The fight with ${fullName(t)} on a coming card`;
  } else if (ask === "weight") {
    const to = opts.div!;
    yes = own ? `Booked at ${DIVISIONS[to].name.toLowerCase()} from the next fight` : `A contract at ${DIVISIONS[to].name.toLowerCase()}`;
    if (!needs.length && rosterOf(w, promo, to).length >= (promo === "ufc" ? 60 : 20)) s -= 0.06;
  } else if (ask === "dwcs" || (promo === "ufc" && ask === "deal")) {
    const ufc = ufcInterest(w, f);
    if (ask === "deal" && ufc) {
      s += 0.15;
      yes = "A UFC contract";
      good(ufc.note);
    } else {
      yes = inSeason(w) ? "A Contender Series place this season" : "A place on next summer's Contender Series list";
      if (ask === "deal") warn("Most fighters reach the UFC through the Contender Series: that's what a yes would be");
      if (f.rec.w < 4) {
        s -= 0.3;
        bad("Fewer than four pro wins");
      }
      if (age > 33) {
        s -= 0.4;
        bad("The Contender Series takes fighters of 33 or younger");
      }
      s += 0.08;
    }
  } else if (ask === "rtu") {
    yes = "A place in next year's Road to UFC bracket";
    s += 0.1;
  } else if (own && ask === "deal") {
    yes = "A new deal now";
  }
  return res(0.32 + s, yes);
}

/** The Contender Series invitations still to come this season. */
function inSeason(w: World): boolean {
  for (const id of w.upcoming) {
    const e = w.events[id];
    if (e?.promo === "dwcs" && e.status === "planned" && e.day - w.day > 49 && e.day - w.day < 110) return true;
  }
  return false;
}

/** The promotion's next card in the fighter's country, within five months. */
export function homeEvent(w: World, f: Fighter, promo: PromoId) {
  for (const id of w.upcoming) {
    const e = w.events[id];
    if (!e || e.promo !== promo || e.country !== f.country || e.status === "done") continue;
    if (e.day - w.day < 28) continue;
    if (e.day - w.day > 150) break;
    return e;
  }
  return null;
}

/** What is missing for a promotion to say yes: the bar, in the matchmakers' words. */
export function barFor(w: World, f: Fighter, promo: PromoId): string {
  const p = PROMOTIONS[promo];
  const o = Math.round(ovrOf(f.attrs));
  const want = WANT[p.tier] ?? 50;
  const parts: string[] = [];
  if (f.amateur) {
    if (p.tier === "local") return `More amateur wins: four, and twice as many as the losses (now ${f.am.w}-${f.am.l}), or a medal.`;
    return "A world medal, a circuit title, or turn pro at the local level first.";
  }
  // The UFC's door for the regional scene is the Contender Series, at a 62 overall.
  const bar = promo === "ufc" && !ufcInterest(w, f) ? 62 : want;
  if (o < bar) parts.push(`an overall of ${bar} (now ${o})`);
  if (promo === "ufc") {
    if (f.rec.w < 5) parts.push(`${5 - f.rec.w} more pro win${5 - f.rec.w === 1 ? "" : "s"}`);
    if (!isChampion(w, f) && f.streak < 3) parts.push(f.promo ? `the ${PROMOTIONS[f.promo].short} title or three wins in a row` : "three wins in a row");
  } else if (promo === "pfl") {
    if (!isChampion(w, f) && f.streak < 3) parts.push("a regional title or three wins in a row");
  } else if (p.tier === "regional") {
    if (f.rec.w < 4) parts.push(`${4 - f.rec.w} more pro win${4 - f.rec.w === 1 ? "" : "s"}`);
    if (f.streak < 2) parts.push("two wins in a row");
  } else if (f.streak < 1) parts.push("a win");
  if (f.streak <= -2) parts.push("an end to the losing run");
  return parts.length ? `Come back with ${parts.slice(0, 3).join(", ")}.` : "Keep winning: the next card's spots are taken.";
}

// ---------- making the pitch ----------

function log(w: World, e: Omit<PitchEntry, "id" | "day">): PitchEntry {
  const entry: PitchEntry = { ...e, id: nextId(w, "pitch"), day: w.day };
  w.career.pitchLog = [...(w.career.pitchLog ?? []), entry].slice(-150);
  return entry;
}

function useMeeting(w: World): void {
  const i = w.career.ifw;
  if (i && atFightWeek(w)) i.meetings = Math.max(0, i.meetings - 1);
}

/** Make the pitch: the promotion's answer, and what follows from it. */
export function sendPitch(w: World, rng: Rng, f: Fighter, promo: PromoId, ask: PitchAskKind, opts: PitchOpts = {}): string {
  const read = readPitch(w, f, promo, ask, opts);
  if (read.blocked) return read.blocked;
  const p = PROMOTIONS[promo];
  const fc = w.career.fc[f.id];
  useMeeting(w);
  const roll = rng.next();
  const yes = roll < read.p;
  const close = !yes && roll < read.p + (1 - read.p) * 0.55;
  const answer: PitchEntry["answer"] = yes ? routeOf(w, f, promo, ask) : close ? "notyet" : "no";
  let text = "";
  let note = "";
  // A rival pitched while under contract: the current promotion hears of it.
  if (f.promo && f.promo !== promo && f.contract && f.contract.left > 0 && PROMOTIONS[f.promo].tier !== "amateur") {
    adjustRapport(w, f, f.promo, -2, `Shopped to ${the(p.id)}`);
    if (yes && fc) fc.leverage = w.day;
  }
  if (answer === "notyet") {
    note = barFor(w, f, promo);
    text = `${p.short}: not yet. ${note}`;
    if (fc) moraleShift(w, f, 2, `${p.short}: not yet`);
  } else if (answer === "no") {
    // The biggest point against, so a no says why.
    const against = read.why.find((x) => x.tone === "bad");
    note = `${The(p.id)} isn't interested${against ? `: ${lowerStart(against.text)}` : ""}.`;
    text = `${The(p.id)} says no.`;
    adjustTies(w, promo, -1);
    if (fc) moraleShift(w, f, -(f.pers.temperament <= 7 || f.pers.ambition >= 15 ? 7 : 4), `${The(p.id)} said no`);
  } else {
    note = deliver(w, rng, f, promo, ask, answer, opts);
    text = `${The(p.id)} says yes: ${note}`;
    adjustTies(w, promo, 1);
    if (fc) moraleShift(w, f, 5, `${The(p.id)} said yes`);
  }
  log(w, { fighter: f.id, promo, ask, answer, note, with: opts.partner });
  // A package: the second client rides on the first one's yes.
  if (yes && opts.partner && w.career.mode === "manager") {
    const g = w.fighters[opts.partner];
    if (g && g.id !== f.id && w.career.fighters.includes(g.id)) {
      const pr = readPitch(w, g, promo, "deal");
      const lift = clamp(f.pop / 100 + ovrOf(f.attrs) / 400, 0.15, 0.4);
      if (!pr.blocked && rng.chance(clamp(pr.p + lift, 0, 0.9))) {
        const one = PROMOTIONS[promo].tier === "regional" || PROMOTIONS[promo].tier === "local";
        makeContractOffer(w, rng, g, promo, { note: `Part of the package with ${fullName(f)}.`, ...(one ? { fights: 1, trial: true } : {}) });
        log(w, { fighter: g.id, promo, ask: "deal", answer: one ? "onefight" : "contract", note: `With ${fullName(f)}, as a package`, with: f.id });
        text += ` And ${fullName(g)} comes with the package.`;
      } else text += ` ${The(p.id)} passes on ${fullName(g)} for now.`;
    }
  }
  // Popular fighters being shopped to the big shows make the news.
  if (f.pop >= 30 && (promo === "ufc" || promo === "pfl" || promo === "one") && f.promo !== promo) {
    addNews(w, { kind: "other", promo, fighters: [f.id], text: `${fullName(f)}'s management is shopping ${f.sex === "F" ? "her" : "him"} to ${the(p.id)}${answer === "no" ? ", without luck so far" : answer === "notyet" ? ": the door isn't shut" : ""}.` });
  }
  notify(w, {
    kind: "contract",
    fighter: f.id,
    from: `${p.short} matchmakers`,
    subject: `Pitch to ${the(p.id)}: ${answer === "no" ? "no" : answer === "notyet" ? "not yet" : "yes"}`,
    body: `${pitcher(w, f)?.name ?? "Your manager"} pitched you to ${the(p.id)} (${ASK_NAME[ask].toLowerCase()}). ${capital(note)}`,
    facts: [
      { k: "The ask", v: ASK_NAME[ask] },
      { k: "Chance it had", v: `${Math.round(read.p * 100)}%` },
      { k: "Answer", v: answer === "no" ? "No" : answer === "notyet" ? "Not yet" : "Yes", tone: answer === "no" ? "bad" : answer === "notyet" ? "warn" : "good" },
      { k: "Pitch again from", v: fmtDate(w.day + (answer === "no" ? 90 : 75), { year: false }) },
    ],
  });
  touch(w);
  return text;
}

/** What a yes turns into, for this promotion and this ask. */
function routeOf(w: World, f: Fighter, promo: PromoId, ask: PitchAskKind): PitchEntry["answer"] {
  if (ask === "late") return "late";
  if (ask === "home") return f.promo === promo ? "home" : "contract";
  if (ask === "opponent") return "opponent";
  if (ask === "onefight") return "onefight";
  if (ask === "rtu") return "rtu";
  if (promo === "ufc" && (ask === "dwcs" || (ask === "deal" && !ufcInterest(w, f)))) return rtuRegion(f) && ask !== "dwcs" && !inSeason(w) ? "rtu" : "dwcs";
  return "contract";
}

/** Carry out a yes; the words for the message. */
function deliver(w: World, rng: Rng, f: Fighter, promo: PromoId, ask: PitchAskKind, answer: PitchEntry["answer"], opts: PitchOpts): string {
  const p = PROMOTIONS[promo];
  const fc = w.career.fc[f.id];
  const own = f.promo === promo;
  if (answer === "late") {
    if (fc) fc.lateList = { promo, until: w.day + 120 };
    return `${youAre(w, f)} on ${the(p.id)}'s list for late replacements until ${fmtDate(w.day + 120, { year: false })}: when a fight falls through, the phone rings here first.`;
  }
  if (answer === "home") {
    if (fc) fc.homeAsk = { promo, until: w.day + 150 };
    const ev = homeEvent(w, f, promo);
    return ev ? `the matchmakers will put ${youOr(w, f, false)} on ${ev.name} in ${ev.city} (${fmtDate(ev.day, { year: false })}) if the fight is there.` : `the next ${p.short} card in ${landOf(f.country)} has a place for ${youOr(w, f, false)}.`;
  }
  if (answer === "opponent") {
    const t = w.fighters[opts.opp!];
    if (fc) {
      fc.callout = { target: t.id, until: w.day + 120, ok: true };
      fc.asked = true;
    }
    return `the matchmakers like ${youOr(w, f, false)} against ${fullName(t)}: the offer comes when the next card is made.`;
  }
  if (ask === "weight" && own) {
    const msg = moveDivision(w, f, opts.div!);
    return `booked at ${DIVISIONS[opts.div!].name.toLowerCase()} from here. ${msg}`;
  }
  if (answer === "dwcs") {
    if (pitchedInvite(w, f)) return "the Contender Series invitation is in Messages.";
    const season = nextSeason(w);
    if (fc) fc.dwcsList = Math.max(season, ymd(w.day).y - 2016 + 1);
    return `${youAre(w, f)} on next summer's Contender Series list: the invitation comes in the summer if the record holds.`;
  }
  if (answer === "rtu") {
    const y = ymd(w.day).y + (w.day > dayOf(ymd(w.day).y, 1, 1) ? 1 : 0);
    if (fc) fc.rtuNom = y;
    return `${youAre(w, f)} put forward for Road to UFC ${y}: the field is named about three months before the opening round in May.`;
  }
  if (ask === "weight") {
    if (fc) fc.divAsk = opts.div;
    makeContractOffer(w, rng, f, promo, { note: `${w.career.mode === "manager" ? `You pitched ${fullName(f)} at` : "You asked for"} ${DIVISIONS[opts.div!].name.toLowerCase()}, and ${the(p.id)} bit.` });
    return `a contract offer, to fight at ${DIVISIONS[opts.div!].name.toLowerCase()}. It's in Messages.`;
  }
  if (answer === "onefight") {
    makeContractOffer(w, rng, f, promo, { fights: 1, trial: true, note: `A one-fight deal: win and the full deal follows.` });
    return "a one-fight deal on a coming card. Win, and the full deal follows. It's in Messages.";
  }
  const home = ask === "home" ? homeEvent(w, f, promo) : null;
  if (home && fc) fc.homeAsk = { promo, until: w.day + 150 };
  makeContractOffer(w, rng, f, promo, { note: home ? `${w.career.mode === "manager" ? `You pitched ${fullName(f)} for` : "You asked for"} ${home.name} in ${home.city}, and ${the(p.id)} wants the debut there.` : `${w.career.mode === "manager" ? `You pitched ${fullName(f)}` : "You made your pitch"}, and ${the(p.id)} bit.` });
  return `a contract offer${home ? `, with the debut on ${home.name}` : ""}. It's in Messages.`;
}

// ---------- a bidding war ----------

/**
 * A free agent (or a fighter whose deal is done) pitched to several promotions at once:
 * each that bites makes an offer knowing the others are in, so each goes further. The ones
 * left at the altar remember being used.
 */
export function sendAuction(w: World, rng: Rng, f: Fighter, promos: PromoId[]): string {
  if (w.career.mode !== "manager") return "A bidding war is an agency's game.";
  const c = f.contract;
  if (c && c.left > 0 && f.promo && exclusiveDeal(f.promo) && !(c.outClause || c.left <= 1 || c.end - w.day <= 120)) return "Under an exclusive deal: no bidding war until it's nearly done.";
  const reads = promos.map((id) => ({ id, r: readPitch(w, f, id, "deal") })).filter((x) => !x.r.blocked);
  if (reads.length < 2) return "A bidding war needs two promotions that can be pitched now.";
  const bit: PromoId[] = [];
  for (const { id, r } of reads) if (rng.chance(clamp(r.p + 0.05, 0, 0.9))) bit.push(id);
  for (const { id } of reads) {
    const yes = bit.includes(id);
    log(w, { fighter: f.id, promo: id, ask: "deal", answer: yes ? (id === "ufc" && !ufcInterest(w, f) ? "notyet" : "contract") : "no", note: yes ? `A bidding war: ${bit.length} promotions in` : "Passed on the bidding war", auction: true });
  }
  const real = bit.filter((id) => id !== "ufc" || ufcInterest(w, f));
  for (const id of real) {
    const o = makeContractOffer(w, rng, f, id, { rivals: real.length - 1, note: `A bidding war: ${real.map((x) => PROMOTIONS[x].short).join(", ")} want ${fullName(f)}.` });
    if (o) o.auction = true;
  }
  touch(w);
  if (!real.length) return "Nobody bit. The calls are logged; try again in a few months.";
  return `${real.length === 1 ? `Only ${PROMOTIONS[real[0]].short} bit` : `${real.length} promotions bit`}: ${real.map((x) => PROMOTIONS[x].short).join(", ")}. The offers are in Messages, each going further for knowing about the others.`;
}

// ---------- for the screens ----------

/** A fighter's pitches, the latest first. */
export function pitchesOf(w: World, f: Fighter): PitchEntry[] {
  return (w.career.pitchLog ?? []).filter((e) => e.fighter === f.id).reverse();
}

/** The tape a promoter sees: the best wins, the finishes, the bonuses, the medals. */
export function tapeOf(w: World, f: Fighter): string[] {
  const out: string[] = [];
  const wins = f.bouts
    .map((id) => w.bouts[id])
    .filter((b) => b && b.status === "done" && b.res?.winner && (b.res.winner === "a" ? b.a : b.b) === f.id)
    .map((b) => {
      const opp = w.fighters[b.a === f.id ? b.b : b.a];
      return { b, opp, score: (opp ? ovrOf(opp.attrs) : 40) + (b.res!.method !== "DEC" ? 4 : 0) };
    })
    .sort((x, y) => y.score - x.score)
    .slice(0, 3);
  for (const { b, opp } of wins) out.push(`Beat ${opp ? fullName(opp) : "an opponent"} by ${b.res!.method === "DEC" ? "decision" : b.res!.method === "SUB" ? "submission" : "knockout"} (${brandOn(b.promo, b.day).short}, ${fmtDate(b.day, { year: false })} ${ymd(b.day).y})`);
  const fin = f.rec.w ? Math.round(((f.rec.koW + f.rec.subW) / f.rec.w) * 100) : 0;
  if (f.rec.w >= 3) out.push(`${fin}% of ${f.rec.w} pro wins by finish`);
  const m = bestMedal(f);
  if (m) out.push(`Amateur: ${medalTitle(m)}${(f.medals?.length ?? 0) > 1 ? ` (${f.medals!.length} medals)` : ""}`);
  if (f.pedigree) out.push(pedigreeText(f.pedigree));
  return out;
}

/** Neighbouring weights a fighter could be pitched at. */
export function pitchWeights(w: World, f: Fighter): DivisionId[] {
  const nb = neighbourDivisions(f.div);
  return [nb.down, nb.up].filter((d): d is DivisionId => !!d && canMove(w, f, d).ok);
}

/** Opponents worth naming: the same weight at the fighter's own promotion, near in the rankings. */
export function pitchOpponents(w: World, f: Fighter): Fighter[] {
  if (!f.promo) return [];
  const me = rankOf(w, f) ?? 18;
  const ps = w.promos[f.promo];
  return rosterOf(w, f.promo, f.div)
    .filter((x) => x.id !== f.id && x.status === "active" && x.id !== ps.champs[f.div])
    .map((x) => ({ x, r: rankOf(w, x) ?? 18 }))
    .filter(({ x, r }) => Math.abs(r - me) <= 6 || Math.abs(ovrOf(x.attrs) - ovrOf(f.attrs)) <= 4)
    .sort((a, b) => a.r - b.r)
    .slice(0, 12)
    .map(({ x }) => x);
}
