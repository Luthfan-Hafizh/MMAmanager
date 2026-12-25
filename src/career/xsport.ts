// The other combat sports: a jiu-jitsu superfight, a wrestling match, the sambo worlds, a night of
// boxing. Invitations come in the inbox (the yearly championships for fighters good enough, the
// national team for a sambo country, surprises through the year, a crossover for the stars), and a
// fighter under contract with a big promotion has to ask first. Grappling is usually allowed;
// anything with strikes rarely is, as in the real sport (Islam Makhachev was cleared for the
// combat sambo worlds in 2016; McGregor's boxing night was the UFC's own business). Going without
// asking is possible, and costs: a fine, the promotion's goodwill, and for a striking bout a
// suspension or the contract.
//
// A match uses only that sport's part of the fighter's game and sharpens it: wrestling feeds the
// takedowns and the defence, jiu-jitsu the guard and the submissions, sambo the throws and the
// leg locks, boxing the hands. An elite opponent teaches more, even in a loss. It costs too:
// fatigue, an injury now and then (more with strikes), a knockout on the chin.

import type { Rng } from "../core/rng";
import { ageAt, dayOf, fmtDate, ymd } from "../core/time";
import { clamp, lowerStart, money, plural, withA, WithA, chanceOf } from "../core/util";
import { countryOf, COUNTRY_LIST } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import { INJURY } from "../data/injuries";
import { makeName } from "../data/names";
import { PROMOTIONS, the, The } from "../data/promotions";
import { CROSSOVER, INVITATIONALS, SAMBO_NATIONS, theComp, XNAMES, XSPORTS, YEARLY, type XComp, type XSport } from "../data/xsports";
import { ATTR_INFO, type AttrKey } from "../model/attributes";
import type { Fighter, Message, World, XMatch, XPlan } from "../model/types";
import { addLegacy, addNews, fullName, rankOf, touch, withRng } from "../world/core";
import { notify } from "./inbox";
import { playerInjured } from "./injury";
import { ledger } from "./money";
import { toFreeAgency } from "./offers";
import { adjustRapport, rapport } from "./promoter";
import { addHeat, addMoment, addPop, heatOf, stageMul } from "./rivals";
import { surpriseOk, surpriseSent } from "./surprise";
import { moraleShift } from "./trust";
import { cutOf } from "./share";
import { youOr, youAre } from "./clientwords";

// ---------------------------------------------------------------- how good a fighter is at it

const FAMILY: Record<XSport, string> = { bjj: "grapple", nogi: "grapple", wrestling: "wrestle", sambo: "sambo", judo: "sambo", combatSambo: "sambo", boxing: "box", kickboxing: "kick", muaythai: "kick" };
const ART_OF: Partial<Record<XSport, string[]>> = { bjj: ["bjj"], nogi: ["bjj"], wrestling: ["wrestling", "greco"], sambo: ["sambo", "judo"], judo: ["judo", "sambo"], combatSambo: ["sambo"], boxing: ["boxing"], kickboxing: ["kickboxing", "muaythai", "karate", "taekwondo"], muaythai: ["muaythai", "kickboxing"] };
const PED_OF: Partial<Record<XSport, string[]>> = { bjj: ["bjj"], nogi: ["bjj"], wrestling: ["wrestling"], sambo: ["sambo", "judo"], judo: ["judo"], combatSambo: ["sambo"], boxing: ["boxing"], kickboxing: ["kickboxing", "muaythai", "karate", "taekwondo"], muaythai: ["muaythai", "kickboxing"] };

/** A fighter's level at another sport, on the 1-20 scale: the attributes it uses, and a background in it. */
export function xskill(f: Fighter, sport: XSport): number {
  const def = XSPORTS[sport];
  let s = 0;
  for (const [k, wt] of Object.entries(def.uses) as [AttrKey, number][]) s += f.attrs[k] * wt;
  // Someone who grew up in the sport knows its rules and its habits.
  if (ART_OF[sport]?.includes(f.base)) s += 0.8;
  if (f.pedigree && PED_OF[sport]?.includes(f.pedigree.sport)) s += { national: 0.6, continental: 1, world: 1.5, olympic: 2 }[f.pedigree.level];
  // Grappling against grapplers is not grappling in a cage: a pure MMA fighter gives a little away.
  if (def.risk !== "striking" && !ART_OF[sport]?.includes(f.base)) s -= 0.4;
  return Math.round(s * 10) / 10;
}

// ---------------------------------------------------------------- opponents

interface XOpp {
  name: string;
  level: number;
  country: string;
  id?: string;
  /** A name at the top of the sport. */
  star?: boolean;
}

const near = (a: Fighter["div"], b: Fighter["div"]) => DIVISIONS[a].sex === DIVISIONS[b].sex && Math.abs(DIVISIONS[a].order - DIVISIONS[b].order) <= 1;

function generated(rng: Rng, f: Fighter, sport: XSport, level: number): XOpp {
  const sex = DIVISIONS[f.div].sex;
  const pool = FAMILY[sport] === "sambo" ? COUNTRY_LIST.filter((c) => SAMBO_NATIONS.has(c.code)) : FAMILY[sport] === "kick" ? COUNTRY_LIST.filter((c) => ["TH", "NL", "MA", "FR", "GB", "CN", "JP", "BR"].includes(c.code)) : FAMILY[sport] === "wrestle" ? COUNTRY_LIST.filter((c) => ["US", "RU", "IR", "GE", "AZ", "TR", "JP", "IN", "KZ", "MN"].includes(c.code)) : COUNTRY_LIST.filter((c) => ["BR", "US", "AU", "GB", "PT", "JP", "SE"].includes(c.code));
  const c = pool.length ? rng.pick(pool) : countryOf(f.country);
  const n = makeName(rng, c.culture, sex);
  return { name: `${n.first} ${n.last}`, level: Math.round(level * 10) / 10, country: c.code };
}

/** The opponents through a bracket (or the one for a superfight), toughest last. */
/**
 * Who may meet whom outside MMA, as the promotions have it: two fighters of the same promotion only
 * on its own card (UFC BJJ, the Fight Pass Invitational, ONE's grappling); fighters of rival
 * promotions only in grappling, on a neutral show; a striking bout never across promotions.
 */
export function mayMeet(f: Fighter, x: Fighter, own: XPlan["own"], sport: XSport): boolean {
  const big = (p: Fighter["promo"]) => !!p && (PROMOTIONS[p].tier === "major" || PROMOTIONS[p].tier === "league");
  const fp = big(f.promo) && f.contract ? f.promo : null;
  const xp = big(x.promo) && x.contract ? x.promo : null;
  if (own) return xp === own || !xp; // a promotion's own card: its fighters, and those under no big contract
  if (fp && fp === xp) return false; // two of the same promotion: only on its own card
  if (fp && xp && XSPORTS[sport].risk !== "grappling") return false;
  return true;
}

function opponents(w: World, rng: Rng, f: Fighter, plan: Pick<XPlan, "sport" | "kind" | "rounds" | "comp" | "own" | "vs">): XOpp[] {
  const me = xskill(f, plan.sport);
  const used = new Set<string>();
  const fam = FAMILY[plan.sport];
  const stars = XNAMES.filter(([, s, d]) => FAMILY[s] === fam && near(d, f.div));
  const worldPool = XSPORTS[plan.sport].risk === "grappling" || plan.own
    ? Object.values(w.fighters).filter((x) => x.id !== f.id && !x.ctrl && x.status === "active" && near(x.div, f.div) && !!x.promo && PROMOTIONS[x.promo].tier !== "amateur" && xskill(x, plan.sport) >= 15 && mayMeet(f, x, plan.own, plan.sport))
    : [];
  if (plan.vs && w.fighters[plan.vs]) {
    const x = w.fighters[plan.vs];
    return [{ name: fullName(x), level: xskill(x, plan.sport), country: x.country, id: x.id }];
  }
  const pickOne = (target: number, last: boolean): XOpp => {
    // A world fighter known for it, now and then: the MMA world on the mats.
    if (worldPool.length && rng.chance(plan.own ? (last ? 0.7 : 0.5) : last ? 0.3 : 0.18)) {
      const x = rng.weighted(worldPool.filter((p) => !used.has(p.id)), (p) => Math.max(0.05, 3 - Math.abs(xskill(p, plan.sport) - target)) * (1 + p.pop / 50));
      if (x) {
        used.add(x.id);
        return { name: fullName(x), level: xskill(x, plan.sport), country: x.country, id: x.id };
      }
    }
    // A name at the top of the sport, when the level is there.
    const st = stars.filter(([n, , , lv]) => !used.has(n) && Math.abs(lv - target) <= 1.6);
    if (st.length && rng.chance(last ? 0.75 : 0.4)) {
      const [n, , , lv, c] = rng.pick(st);
      used.add(n);
      return { name: n, level: lv, country: c, star: true };
    }
    return generated(rng, f, plan.sport, target);
  };
  if (plan.kind === "crossover") {
    const box = XNAMES.filter(([, s, d]) => s === "boxing" && near(d, f.div));
    if (box.length && rng.chance(0.6)) {
      const [n, , , lv, c] = rng.pick(box);
      return [{ name: n, level: lv, country: c, star: true }];
    }
    return [generated(rng, f, "boxing", rng.range(14, 16.5))];
  }
  if (plan.rounds <= 1) {
    // A promoter matches a name to the name: a little above the guest, never a walkover.
    return [pickOne(clamp(me + rng.range(-0.6, 1.6), 12.5, 19.6), true)];
  }
  const base = plan.kind === "worlds" ? (plan.comp === "adcc" ? 16.3 : 15.4) : 14.4;
  return Array.from({ length: plan.rounds }, (_, i) => pickOne(base + i * 0.9 + rng.range(-0.8, 0.8), i === plan.rounds - 1));
}

// ---------------------------------------------------------------- a match

const SUBS_GI = ["a rear-naked choke", "an armbar", "a bow-and-arrow choke", "a triangle", "a cross-collar choke", "a kimura", "an Ezekiel choke"];
const SUBS_NOGI = ["a heel hook", "a rear-naked choke", "an arm-triangle", "a guillotine", "a d'Arce choke", "a kneebar", "a straight ankle lock", "an armbar"];
const SUBS_SAMBO = ["a kneebar", "an armbar", "a straight ankle lock", "a toe hold", "a kimura"];
const THROWS = ["a hip throw", "a lateral drop", "an uchi mata", "a seoi nage", "a suplex", "a double-leg to the back"];

interface Bout {
  won: boolean | null;
  how: string;
  finish: boolean;
  ko: boolean;
  lines: string[];
}

function match(rng: Rng, f: Fighter, me: number, o: XOpp, sport: XSport): Bout {
  const p = 1 / (1 + Math.exp(-(me - o.level) / 1.35));
  const striking = XSPORTS[sport].risk !== "grappling";
  if (striking && rng.chance(0.03)) return { won: null, how: "a draw on the scorecards", finish: false, ko: false, lines: [`${f.surname} and ${o.name} go the distance.`, "The cards come back level."] };
  const won = rng.chance(p);
  const w = won ? f.surname : o.name.split(" ").slice(-1)[0];
  const l = won ? o.name.split(" ").slice(-1)[0] : f.surname;
  const gap = Math.abs(me - o.level);
  const r = rng.next();
  let how: string;
  let finish = false;
  let ko = false;
  const lines: string[] = [];
  const subsW = won ? f.attrs.subs : o.level;
  switch (sport) {
    case "bjj":
    case "nogi": {
      const subP = clamp(0.32 + (subsW - 13) * 0.04 + gap * 0.05, 0.15, 0.75);
      lines.push(rng.pick([`${w} pulls guard and goes straight for the legs.`, `${l} takes it down early; ${w} is comfortable underneath.`, `A long grip fight before anyone commits.`]));
      if (r < subP) {
        const s = rng.pick(sport === "bjj" ? SUBS_GI : SUBS_NOGI);
        how = `by ${s.replace(/^an? /, "")}`;
        finish = true;
        lines.push(rng.pick([`${w} passes, takes the back and never gives it up.`, `A sweep, and ${w} is on top.`, `${l} attacks a leg and leaves the neck open.`]), `${l} taps to ${s}${rng.chance(0.5) ? ` at ${rng.int(1, 9)}:${String(rng.int(0, 59)).padStart(2, "0")}` : ""}.`);
      } else {
        const pts = `${rng.int(2, 9)}–${rng.int(0, 2)}`;
        how = rng.chance(0.25) ? "on advantages" : rng.chance(0.2) ? "by referee's decision" : `on points, ${pts}`;
        lines.push(`${w} wins the scramble that matters and holds the position.`, `Time: ${w} ${how}.`);
      }
      break;
    }
    case "wrestling": {
      lines.push(rng.pick([`${w} hand-fights for the inside tie and gets in on a single leg.`, `${l} shoots first and is sprawled on.`, `A slow first period: one push-out point.`]));
      if (r < 0.12 + gap * 0.03) {
        how = "by fall";
        finish = true;
        lines.push(`A cradle, both shoulders on the mat: ${w} pins ${l}.`);
      } else if (r < 0.34 + gap * 0.06) {
        how = "by technical superiority, 10–0";
        finish = true;
        lines.push(`Gut wrench after gut wrench: ${w} turns ${l} until the referee stops it.`);
      } else {
        how = `on points, ${rng.int(4, 9)}–${rng.int(0, 3)}`;
        lines.push(`${w} scores on the edge and defends the last thirty seconds.`, `${w} wins ${how}.`);
      }
      break;
    }
    case "sambo":
    case "judo": {
      lines.push(rng.pick([`${w} wins the grips and turns in for a throw.`, `${l} attacks first; ${w} counters on the edge.`, `Both looking for the jacket: a tense opening minute.`]));
      if (r < 0.3 + gap * 0.05) {
        const t = rng.pick(THROWS);
        how = sport === "judo" ? `by ippon (${t.replace(/^an? /, "")})` : `by total victory (${t.replace(/^an? /, "")})`;
        finish = true;
        lines.push(`${w} lands ${t}, flat on the back: it's over.`);
      } else if (sport === "sambo" && r < 0.58 + gap * 0.05) {
        const s = rng.pick(SUBS_SAMBO);
        how = `by ${s.replace(/^an? /, "")}`;
        finish = true;
        lines.push(`On the mat ${w} dives on a leg: ${l} taps to ${s}.`);
      } else {
        how = sport === "judo" ? "by waza-ari" : `on points, ${rng.int(2, 8)}–${rng.int(0, 2)}`;
        lines.push(`${w} scores with a trip and holds on: ${how}.`);
      }
      break;
    }
    case "combatSambo": {
      lines.push(rng.pick([`${w} throws ${l} and follows with punches.`, `${l} lands a right hand and eats a throw for it.`, `A clinch war: knees and trips.`]));
      if (r < 0.28 + gap * 0.05) {
        how = rng.chance(0.4) ? "by knockout" : "by stoppage (strikes)";
        finish = ko = true;
        lines.push(`${w} lands clean on the way in, and the referee waves it off.`);
      } else if (r < 0.5 + gap * 0.05) {
        const s = rng.pick(SUBS_SAMBO);
        how = `by ${s.replace(/^an? /, "")}`;
        finish = true;
        lines.push(`${w} takes it down and finds ${s}.`);
      } else {
        how = `on points, ${rng.int(3, 9)}–${rng.int(0, 3)}`;
        lines.push(`${w} wins the throws and the exchanges: ${how}.`);
      }
      break;
    }
    default: {
      const rounds = sport === "boxing" ? rng.pick([6, 8, 10]) : sport === "muaythai" ? 5 : 3;
      const powW = won ? f.attrs.power : o.level;
      lines.push(rng.pick([`${w} works the jab and controls the distance.`, `${l} comes forward and walks onto counters.`, `A feeling-out round: the crowd wants more.`]));
      if (r < clamp(0.22 + (powW - 13) * 0.04 + gap * 0.05, 0.1, 0.7)) {
        const rd = rng.int(1, rounds);
        how = `by ${rng.chance(0.45) ? "knockout" : "stoppage"} in round ${rd}`;
        finish = ko = true;
        lines.push(rng.pick([`${w} lands ${sport === "muaythai" ? "an elbow" : sport === "kickboxing" ? "a head kick" : "a left hook"} and ${l} doesn't beat the count.`, `${l} is hurt against the ropes and the referee jumps in.`]));
      } else {
        how = rng.chance(0.25) ? `by split decision over ${rounds} rounds` : `by unanimous decision over ${rounds} rounds`;
        lines.push(`${w} edges the late rounds.`, `The decision: ${w}, ${how.replace(/^by /, "")}.`);
      }
    }
  }
  return { won, how, finish, ko, lines };
}

// ---------------------------------------------------------------- the promotion's say

const needsAsk = (f: Fighter) => !!f.contract && !!f.promo && (PROMOTIONS[f.promo].tier === "major" || PROMOTIONS[f.promo].tier === "league");
const PROMO_EASE: Record<string, number> = { ufc: 1, pfl: 1.5, one: 1.35 };

/** How a promotion answers: yes or no, why, and the cut of a crossover it lets through. */
/** Weeks a fight has to be away for a promotion to consider it: a match on the mat asks less than one with strikes. */
const roomFor = (plan: XPlan) => (plan.kind !== "crossover" && XSPORTS[plan.sport].risk === "grappling" ? 42 : 90);

/** How often a promotion allows it, by the sport, the promotion and how it gets on with the fighter; nothing with a fight too close. */
export function askChance(w: World, f: Fighter, plan: XPlan): number {
  const promo = f.promo!;
  const risk = plan.kind === "crossover" ? "crossover" : XSPORTS[plan.sport].risk;
  const b = f.booked ? w.bouts[f.booked] : null;
  if (f.injury || (b && b.status === "booked" && b.day - plan.day < roomFor(plan))) return 0;
  const r = rapport(w, f.id, promo);
  const ease = PROMO_EASE[promo] ?? 1.5;
  const p =
    risk === "grappling" ? 0.82 + (r - 50) / 220
    : risk === "combat" ? (0.08 + (f.base === "sambo" || f.pedigree?.sport === "sambo" ? 0.14 : 0) + (plan.team ? 0.1 : 0) + (r - 50) / 300) * ease
    : risk === "crossover" ? (f.pop >= 82 ? 0.38 : f.pop >= 72 ? 0.14 : 0.05)
    : 0.03 * ease;
  return clamp(p, 0.01, 0.97);
}

/** What going without a yes costs. */
const defyPrice = (plan: XPlan) =>
  plan.kind === "crossover" || XSPORTS[plan.sport].risk === "striking" ? "for a striking fight that means a suspension at best, the contract at worst" : XSPORTS[plan.sport].risk === "combat" ? "a fine, a suspension and a promotion that remembers" : "a fine and a promotion that remembers";

export function permission(w: World, rng: Rng, f: Fighter, plan: XPlan): { yes: boolean; why: string; cut?: number } {
  const promo = f.promo!;
  const risk = plan.kind === "crossover" ? "crossover" : XSPORTS[plan.sport].risk;
  const b = f.booked ? w.bouts[f.booked] : null;
  const gap = b && b.status === "booked" ? b.day - plan.day : Infinity;
  if (f.injury) return { yes: false, why: `Not while ${youAre(w, f, false)} injured.` };
  if (gap < roomFor(plan)) return { yes: false, why: `There's a fight ${b?.pending ? "on offer" : "booked"} ${plural(Math.max(0, Math.round(gap / 7)), "week")} after it: ${the(promo)} won't risk the card.` };
  const yes = rng.chance(askChance(w, f, plan));
  if (risk === "grappling") return { yes, why: yes ? `${The(promo)} is fine with it: no strikes, no risk to the next card. Good publicity, even.` : `${The(promo)} says not now: they'd rather ${youOr(w, f, false)} focused on MMA this year.` };
  if (risk === "combat") return { yes, why: yes ? `Cleared, like Islam Makhachev's combat sambo worlds in 2016: ${the(promo)} lets it go${plan.team ? " for the national team" : ""}. Don't get hurt.` : `${The(promo)} says no. Combat sambo has strikes: one bad night and a main event is gone. Makhachev's clearance in 2016 was the exception, not the rule.` };
  if (risk === "crossover") return yes ? { yes, cut: 0.5, why: `${The(promo)} agrees, on its terms: it co-promotes the night and takes half the purse. That's how McGregor boxed Mayweather.` } : { yes, why: `${The(promo)} says no. Under contract means under contract: the boxing world will have to wait.` };
  return { yes, why: yes ? `A rare yes from ${the(promo)}: one night of ${XSPORTS[plan.sport].name.toLowerCase()}, and then back to MMA.` : `${The(promo)} says no. A striking fight outside the promotion is the one thing it almost never allows.` };
}

// ---------------------------------------------------------------- invitations

const purseFor = (f: Fighter, c: XComp) => (c.kind === "superfight" ? Math.round((c.purse * clamp(0.6 + f.pop / 45, 0.6, 3)) / 500) * 500 : c.purse);
const crossoverPurse = (f: Fighter) => Math.round((1500000 + Math.max(0, f.pop - 60) * 140000) / 100000) * 100000;

function invite(w: World, f: Fighter, c: XComp, day: number, purse: number, team = false, why = "", vs?: string): void {
  const fc = w.career.fc[f.id];
  if (!fc) return;
  fc.xsLast = w.day;
  surpriseSent(w, fc);
  const ask = needsAsk(f) && c.own !== f.promo;
  const def = XSPORTS[c.sport];
  const plan: XPlan = { comp: c.id, name: c.name, sport: c.sport, kind: c.kind, rounds: c.rounds, day, purse, ok: c.own && c.own === f.promo ? "own" : ask ? "yes" : "free", team, city: c.city, own: c.own, vs };
  const them = f.promo ? the(f.promo) : "";
  const odds = ask ? askChance(w, f, plan) : 1;
  const risk = c.kind === "crossover" ? "a boxing match: almost never allowed, unless the money and the name are huge" : def.risk === "grappling" ? "grappling only: usually allowed" : def.risk === "combat" ? "combat sambo has strikes: rarely allowed" : "a striking fight: almost never allowed";
  const what = c.kind === "crossover" ? "one night in a boxing ring, against a name" : c.rounds > 1 ? `a bracket of eight, ${def.name.toLowerCase()}` : `one match, ${def.name.toLowerCase()}`;
  notify(w, {
    kind: "info",
    fighter: f.id,
    from: team ? `${countryOf(f.country).name} national team` : c.kind === "crossover" ? "Your manager" : c.name,
    subject: team ? `Called to the team: ${c.name}` : c.kind === "crossover" ? `A boxing crossover: ${money(purse)}` : `Invitation: ${c.name}`,
    body: `${why}${why ? " " : ""}${c.name}, ${c.city}, ${fmtDate(day)}: ${what}.${c.kind === "crossover" ? ` ${money(purse)} for the night.` : purse ? ` ${c.rounds > 1 ? "Prize money" : "Purse"}: ${money(purse)}.` : ""} It sharpens ${def.grows.slice(0, 3).map((k) => lowerStart(ATTR_INFO[k].name)).join(", ")}, and costs fatigue${def.risk === "grappling" ? "" : ", with a real chance of getting hurt"}.${plan.ok === "own" ? ` It's ${them}'s own event: no permission needed.` : ask ? ` Under contract with ${them}, you have to ask first (${risk}). Going without asking is possible, and costly.` : ""}`,
    needs: true,
    actions: plan.ok === "yes"
      ? [
          { id: "xs:ask", label: `Ask ${them}`, primary: true, hint: odds ? `${chanceOf(odds)} they allow it${c.kind === "crossover" ? ", for half the purse" : ""}. A no leaves the choice open.` : "They'll say no: a fight stands too close to it." },
          { id: "xs:defy", label: "Go without asking", danger: true, hint: `They find out: ${defyPrice(plan)}.` },
          { id: "xs:no", label: "Decline", hint: "Nothing changes." },
        ]
      : [
          { id: "xs:go", label: "Accept", primary: true, hint: `${purse ? `${money(purse)} ${c.rounds > 1 ? "for the winner" : "for the night"}, and sharper` : "Sharper"} ${def.grows.slice(0, 2).map((k) => lowerStart(ATTR_INFO[k].name)).join(" and ")}.` },
          { id: "xs:no", label: "Decline", hint: "Nothing changes." },
        ],
    facts: [
      { k: "Sport", v: def.name },
      { k: "When", v: `${fmtDate(day)}, ${c.city}` },
      { k: "Format", v: c.rounds > 1 ? "Tournament, 3 rounds to win" : c.kind === "crossover" ? "Boxing, 8 to 10 rounds" : "Superfight" },
      ...(purse ? [{ k: c.rounds > 1 ? "Prize" : "Purse", v: money(purse), tone: "good" as const }] : []),
      ...(ask ? [{ k: f.promo ? The(f.promo) : "", v: def.risk === "grappling" && c.kind !== "crossover" ? "Usually says yes" : "Rarely says yes", tone: def.risk === "grappling" && c.kind !== "crossover" ? undefined : ("warn" as const) }] : []),
    ],
    data: { xs: JSON.stringify(plan) },
  });
  touch(w);
}

/** Can this fighter take on something outside MMA now? */
function free(w: World, f: Fighter): boolean {
  const fc = w.career.fc[f.id];
  if (!fc || f.status !== "active" || f.injury || fc.xs || fc.boxing) return false;
  const b = f.booked ? w.bouts[f.booked] : null;
  return !(b && b.status === "booked" && b.day - w.day < 56);
}

/** Monthly: the championships coming up, a surprise invitation, a crossover for a star; and the world's own fighters. */
export function xsportMonthly(w: World, rng: Rng): void {
  const t = ymd(w.day);
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc || !free(w, f) || !surpriseOk(w, f, fc, 14)) continue;
    // The year's championships, five to seven weeks out.
    let asked = false;
    for (const c of YEARLY) {
      const y = c.month < t.m ? t.y + 1 : t.y;
      if (c.every2 !== undefined && y % 2 !== c.every2) continue;
      const day = dayOf(y, c.month, c.day);
      if (day - w.day < 28 || day - w.day > 62) continue;
      const key = `${c.id}:${y}`;
      if (fc.xsAsked?.includes(key)) continue;
      const lv = xskill(f, c.sport);
      // The sambo countries send their best MMA grapplers: a call-up, not an invitation.
      const team = (c.sport === "sambo" || c.sport === "combatSambo") && SAMBO_NATIONS.has(f.country) && (f.base === "sambo" || f.base === "judo" || f.pedigree?.sport === "sambo" || lv >= c.bar + 0.5);
      if (lv < c.bar && !team) continue;
      fc.xsAsked = [...(fc.xsAsked ?? []).slice(-20), key];
      invite(w, f, c, day, c.purse, team, team ? `${countryOf(f.country).name}'s federation wants you on the team.` : `Your level is good enough to be asked.`);
      asked = true;
      break;
    }
    if (asked || w.day - (fc.xsLast ?? -9999) < 100) continue;
    // A star: the boxing world calls.
    if (f.pop >= 70 && rng.chance(0.05)) {
      invite(w, f, CROSSOVER, w.day + rng.int(56, 84), crossoverPurse(f), false, `A boxing promoter wants you for one night, against a name.`);
      continue;
    }
    // A surprise: the invitations that fit the fighter's game.
    const fits = INVITATIONALS.map((c) => ({ c, lv: xskill(f, c.sport) })).filter(({ c, lv }) => lv >= (XSPORTS[c.sport].risk === "grappling" || (c.own && c.own === f.promo) ? 13.5 : 15) && (!c.only || c.own === f.promo) && (c.id !== "sambo-cup" && c.id !== "csambo-cup" ? true : SAMBO_NATIONS.has(f.country) || f.base === "sambo"));
    if (!fits.length || !rng.chance(0.1 + Math.min(0.12, f.pop / 600))) continue;
    const { c } = rng.weighted(fits, ({ lv }) => Math.pow(Math.max(0.1, lv - 12), 2));
    invite(w, f, c, w.day + rng.int(28, 49), purseFor(f, c));
  }
  worldMonthly(w, rng);
}

export function answerXs(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const fc = f ? w.career.fc[f.id] : undefined;
  const raw = m.data?.xs;
  if (!f || !fc || typeof raw !== "string") return "";
  const plan = JSON.parse(raw) as XPlan;
  if (action === "xs:no") {
    return "Declined, politely. Maybe next time.";
  }
  if (fc.xs) return `You already have ${fc.xs.name} on ${fmtDate(fc.xs.day)}.`;
  if (action === "xs:go") {
    fc.xs = plan;
    return `${plan.name} it is: ${fmtDate(plan.day)}, ${plan.city}.`;
  }
  if (action === "xs:defy") {
    fc.xs = { ...plan, ok: "defied" };
    return `You go without asking. ${The(f.promo!)} will hear about it on the night.`;
  }
  if (action === "xs:ask") {
    const r = withRng(w, (rng) => permission(w, rng, f, plan));
    if (r.yes) {
      fc.xs = { ...plan, ok: "yes", cut: r.cut };
      adjustRapport(w, f, f.promo, 1, "Asked before competing outside MMA");
      return `${r.why} ${plan.name}: ${fmtDate(plan.day)}.`;
    }
    // A no: decline, or go anyway.
    notify(w, {
      kind: "info",
      fighter: f.id,
      from: PROMOTIONS[f.promo!].short,
      subject: `No to ${plan.name}`,
      body: `${r.why} You can still go, without ${the(f.promo!)}'s blessing: ${defyPrice(plan)}.`,
      needs: true,
      actions: [
        { id: "xs:no", label: "Respect the decision", primary: true, hint: "Nothing changes: no trip, no trouble." },
        { id: "xs:defy", label: "Go anyway", danger: true, hint: `${defyPrice(plan).charAt(0).toUpperCase()}${defyPrice(plan).slice(1)}.` },
      ],
      data: { xs: JSON.stringify(plan) },
    });
    return r.why;
  }
  return "";
}

// ---------------------------------------------------------------- the day

/** Daily: an accepted event on its day. */
export function xsportDaily(w: World): void {
  for (const id of w.career.fighters) {
    const fc = w.career.fc[id];
    const f = w.fighters[id];
    if (!fc?.xs || !f || fc.xs.day > w.day) continue;
    const plan = fc.xs;
    fc.xs = undefined;
    const b = f.booked ? w.bouts[f.booked] : null;
    if (f.injury || f.status !== "active" || (b && b.status === "booked" && b.day - w.day < 14)) {
      notify(w, { kind: "info", fighter: f.id, from: plan.name, subject: `Out of ${plan.name}`, body: `${f.injury ? `You can't compete with the ${lowerStart(f.injury.name)}` : "You have an MMA fight too close to it"}: out of ${theComp(plan.name)}. No harm done.` });
      continue;
    }
    withRng(w, (rng) => compete(w, rng, f, plan));
  }
}

const STAGES = ["Final", "Semifinal", "Quarterfinal"];

function compete(w: World, rng: Rng, f: Fighter, plan: XPlan): void {
  const fc = w.career.fc[f.id]!;
  const def = XSPORTS[plan.sport];
  const opps = opponents(w, rng, f, plan);
  const me0 = xskill(f, plan.sport);
  const recs: XMatch[] = [];
  const lines: string[] = [];
  const gains: Partial<Record<AttrKey, number>> = {};
  let hurt = false;
  let koLoss = false;
  let beatStar: XOpp | null = null;
  const age = ageAt(f.birth, w.day);
  for (let i = 0; i < opps.length; i++) {
    const o = opps[i];
    // Tired later in a bracket.
    const me = me0 - i * 0.25 - Math.max(0, f.fatigue - 40) / 40;
    const m = match(rng, f, me, o, plan.sport);
    const stage = opps.length > 1 ? STAGES[opps.length - 1 - i] : undefined;
    recs.push({ day: w.day, sport: plan.sport, comp: plan.name, opp: o.name, oppId: o.id, won: m.won, how: m.how, stage });
    lines.push(`${stage ? `${stage}: ` : ""}${m.won === true ? "beat" : m.won === false ? "lost to" : "drew with"} ${o.name}${o.star ? " (a name at the top of the sport)" : o.id ? " (an MMA fighter)" : ""} ${m.how}.`, ...m.lines.map((l) => `  · ${l}`));
    // What it teaches: more against the best, a little less in a loss, less with age.
    const teach = 0.13 * (1 + clamp(o.level - me0, -3, 4) * 0.14) * (m.won === false ? 0.8 : 1) * (age < 27 ? 1.2 : age > 33 ? 0.7 : 1);
    for (const k of def.grows) gains[k] = (gains[k] ?? 0) + teach * rng.range(0.6, 1.2);
    f.fatigue = clamp(f.fatigue + def.tiring * (i ? 0.7 : 1), 0, 100);
    f.sharp = clamp(f.sharp + 6, 0, 100);
    if (!hurt && rng.chance(def.hurt * (m.won === false ? 1.4 : 0.8) * (o.level >= 18 ? 1.2 : 1))) hurt = true;
    if (m.won && o.star && o.level >= 17.5) beatStar = o;
    if (m.won === false && m.ko) koLoss = true;
    // The MMA world on the mats: a rival, or a future opponent.
    if (o.id) {
      const x = w.fighters[o.id];
      if (x) {
        (x.xrec ??= []).push({ day: w.day, sport: plan.sport, comp: plan.name, opp: fullName(f), oppId: f.id, won: m.won === null ? null : !m.won, how: m.how, stage });
        const nextOpp = f.booked && (w.bouts[f.booked]?.a === x.id || w.bouts[f.booked]?.b === x.id);
        if (heatOf(w, f.id, x.id) > 0 || nextOpp) addHeat(w, f, x, m.won ? 6 : 10, `Met on the mats at ${theComp(plan.name)}: ${m.won ? "won" : "lost"} ${m.how}`);
        if (nextOpp) lines.push(`  · ${x.surname} is the next MMA opponent: both camps now know a lot more about each other.`);
      }
    }
    if (m.won !== true) break;
  }
  const won = recs.filter((r) => r.won === true).length;
  const lostLast = recs[recs.length - 1].won === false;
  const medal: XMatch["medal"] = opps.length > 1 ? (won === opps.length ? "gold" : won === opps.length - 1 ? "silver" : won === opps.length - 2 ? "bronze" : undefined) : undefined;
  if (medal) recs[recs.length - 1].medal = medal;
  (f.xrec ??= []).push(...recs);
  if (f.xrec.length > 60) f.xrec.splice(0, f.xrec.length - 60);
  if (plan.sport === "boxing") {
    const br = (fc.boxRec ??= { w: 0, l: 0 });
    if (won) br.w++;
    else if (lostLast) br.l++;
  }

  // The gains.
  const grew: string[] = [];
  for (const [k, g] of Object.entries(gains) as [AttrKey, number][]) {
    f.attrs[k] = clamp(Math.round((f.attrs[k] + g) * 1000) / 1000, 1, 20);
    if (g >= 0.1) grew.push(`${ATTR_INFO[k].name} +${g.toFixed(2)}`);
  }

  // The costs.
  let hurtText = "";
  if (hurt) {
    const ids = def.risk === "grappling" ? ["ribs-bruised", "shoulder-strain", "elbow", "mcl", "back-strain", "ankle"] : ["hand", "eye-cut", "nose", "rib-crack", "concussion", "ribs-bruised"];
    const inj = INJURY[rng.pick(ids)];
    if (inj) {
      playerInjured(w, rng, f, inj, "fight", `at ${theComp(plan.name)}`);
      hurtText = ` It cost something: ${lowerStart(inj.name)}.`;
    }
  }
  if (koLoss) {
    f.attrs.chin = clamp(f.attrs.chin - rng.range(0.12, 0.3), 1, 20);
    f.dmg += 8;
    f.susp = Math.max(f.susp, w.day + 30);
    f.suspWhy = `a knockout in ${def.match}`;
  }
  const finishedLoss = lostLast && /knockout|stoppage|choke|lock|bar|tap|by fall|technical|ippon|total/.test(recs[recs.length - 1].how);
  const mood = won ? 6 + won * 2 : finishedLoss ? -8 : -3;
  moraleShift(w, f, mood, won ? `Won ${won} at the ${def.name.toLowerCase()} event` : `Lost at the ${def.name.toLowerCase()} event`);

  // Money and the name.
  const champion = medal === "gold" || (opps.length === 1 && won === 1);
  let pay = 0;
  if (plan.kind === "crossover") pay = Math.round(plan.purse * (1 - (plan.cut ?? 0)));
  else if (plan.rounds > 1) pay = (medal === "gold" ? plan.purse : medal === "silver" ? Math.round(plan.purse / 2) : 0) + (plan.purse ? 2000 : 0);
  else pay = plan.purse;
  if (plan.team && medal === "gold") pay += 5000;
  if (pay) payX(w, f, pay, `${plan.name}${medal ? ` (${medal})` : ""}`);
  const popGain = (plan.kind === "crossover" ? (won ? 6 : 1.5) : medal === "gold" ? (plan.kind === "worlds" ? 3 : 2) : medal ? 1 : won ? (beatStar ? 3 : 1.2) : 0.4) * stageMul(f);
  addPop(f, popGain);
  const legacy = plan.kind === "worlds" ? (medal === "gold" ? (plan.comp === "adcc" ? 4 : 3) : medal === "silver" ? 1.5 : medal === "bronze" ? 0.8 : 0) : plan.kind === "crossover" ? (won ? 2 : 0) : beatStar ? 1 : 0;
  if (legacy) addLegacy(f, { xsport: legacy });

  // Without the promotion's blessing: the bill comes now.
  const penalty = plan.ok === "defied" ? defiance(w, rng, f, plan) : "";

  // The word.
  const head = medal ? `${medal === "gold" ? "Gold" : medal === "silver" ? "Silver" : "Bronze"} at ${plan.name}` : opps.length > 1 ? `Out of ${plan.name} in the ${(recs[recs.length - 1].stage ?? "first round").toLowerCase()}` : `${won ? "Won" : recs[0].won === null ? "Drew" : "Lost"} at ${plan.name}`;
  const who = youOr(w, f);
  const at = theComp(plan.name);
  const summary = medal === "gold" ? `${who} won ${at}${plan.kind === "worlds" ? `: world champion in ${def.name.toLowerCase()}` : ""}.` : medal ? `${who} took ${medal} at ${at}.` : opps.length === 1 ? `${who} ${won ? "beat" : recs[0].won === null ? "drew with" : "lost to"} ${recs[0].opp} ${recs[0].how} at ${at}.` : `${who} went out of ${at} in the ${(recs[recs.length - 1].stage ?? "first round").toLowerCase()}.`;
  notify(w, {
    kind: "result",
    fighter: f.id,
    from: plan.name,
    subject: `${head}${champion && plan.kind === "worlds" ? " · world champion" : ""}`,
    body: `${summary}\n\n${lines.join("\n")}\n\n${grew.length ? `What it sharpened: ${grew.join(", ")}.` : "Not much to learn this time."}${hurtText}${koLoss ? " A knockout loss: the chin takes a little damage, and 30 days without contact." : ""}${penalty ? `\n\n${penalty}` : ""}`,
    facts: [
      { k: "Result", v: medal ? medal[0].toUpperCase() + medal.slice(1) : won ? "Win" : recs[0].won === null ? "Draw" : "Loss", tone: won ? "good" : lostLast ? "bad" : undefined },
      ...(grew.length ? [{ k: "Sharpened", v: grew.slice(0, 3).join(", "), tone: "good" as const }] : []),
      { k: "Fatigue", v: `${Math.round(f.fatigue)}`, tone: f.fatigue >= 70 ? ("warn" as const) : undefined },
      ...(pay ? [{ k: "Paid", v: money(pay), tone: "good" as const }] : []),
    ],
  });
  addMoment(w, f, "life", summary);
  const notable = medal || plan.kind === "crossover" || beatStar || f.pop >= 40 || rankOf(w, f) !== null;
  if (notable) addNews(w, { kind: "other", promo: f.promo ?? undefined, fighters: [f.id, ...recs.map((r) => r.oppId).filter((x): x is string => !!x)], big: plan.kind === "crossover" || (medal === "gold" && plan.kind === "worlds") || !!beatStar, text: summary });
  touch(w);
}

function payX(w: World, f: Fighter, amount: number, what: string): void {
  if (w.career.mode === "fighter") ledger(w, { amount, what, cat: "purse", fighter: f.id });
  else {
    const cut = cutOf(w, f.id);
    ledger(w, { amount: Math.round((amount * cut) / 100), what: `${cut}% of ${fullName(f)}'s ${what}`, cat: "commission", fighter: f.id });
  }
}

/** The bill for going without asking. */
function defiance(w: World, rng: Rng, f: Fighter, plan: XPlan): string {
  const promo = f.promo;
  if (!promo || !f.contract) return "";
  const short = PROMOTIONS[promo].short;
  const show = f.contract.show ?? 10000;
  const risk = plan.kind === "crossover" ? "striking" : XSPORTS[plan.sport].risk;
  if (risk === "grappling") {
    const fine = clamp(Math.round(show * 0.25), 2500, 50000);
    if (w.career.mode === "fighter") ledger(w, { amount: -fine, what: `${short} fine: competed without permission`, cat: "fine", fighter: f.id });
    adjustRapport(w, f, promo, -12, "Competed outside MMA without asking");
    return `${The(promo)} wasn't asked, and fines ${youOr(w, f, false)} ${money(fine)}. The relationship takes a knock.`;
  }
  if (risk === "combat") {
    const fine = clamp(Math.round(show * 0.5), 5000, 150000);
    if (w.career.mode === "fighter") ledger(w, { amount: -fine, what: `${short} fine: combat sambo without permission`, cat: "fine", fighter: f.id });
    adjustRapport(w, f, promo, -25, "Fought combat sambo without permission");
    f.susp = Math.max(f.susp, w.day + 60);
    f.suspWhy = "competing without the promotion's permission";
    return `${The(promo)} is furious: ${withA(money(fine))} fine, and no MMA bookings for two months.`;
  }
  adjustRapport(w, f, promo, -40, "Fought a striking bout without permission");
  if (rng.chance(0.5)) {
    toFreeAgency(w, f);
    addNews(w, { kind: "release", promo, fighters: [f.id], big: true, text: `${fullName(f)} is released by ${the(promo)} after ${def(plan)} without permission.` });
    return `${The(promo)} has had enough: ${youAre(w, f, false)} released. A free agent now.`;
  }
  const fine = Math.round(show);
  if (w.career.mode === "fighter") ledger(w, { amount: -fine, what: `${short} fine: a striking bout without permission`, cat: "fine", fighter: f.id });
  f.susp = Math.max(f.susp, w.day + 180);
  f.suspWhy = "a striking bout without the promotion's permission";
  return `${The(promo)} suspends ${youOr(w, f, false)} for six months and fines ${money(fine)}. Close to the end of the contract.`;
}

const def = (plan: XPlan) => (plan.kind === "crossover" ? "a boxing match" : XSPORTS[plan.sport].match);

// ---------------------------------------------------------------- the world's fighters

/** Monthly: the world's grapplers compete too, and the big results make the news. */
function worldMonthly(w: World, rng: Rng): void {
  if (!rng.chance(0.55)) return;
  const pool = Object.values(w.fighters).filter((f) => !f.ctrl && f.status === "active" && !f.injury && !!f.promo && (f.promo === "ufc" || f.promo === "pfl" || f.promo === "one") && !(f.booked && w.bouts[f.booked]?.day - w.day < 60));
  if (!pool.length) return;
  const t = ymd(w.day);
  const sambo = t.m === 10;
  const cands = pool
    .map((f) => {
      const sports: XSport[] = sambo && SAMBO_NATIONS.has(f.country) ? ["combatSambo", "sambo"] : ["nogi", "wrestling", "bjj"];
      const s = sports.reduce((a, b) => (xskill(f, b) > xskill(f, a) ? b : a));
      return { f, s, lv: xskill(f, s) };
    })
    .filter((x) => x.lv >= (x.s === "combatSambo" ? 14 : 15.5));
  if (!cands.length) return;
  const { f, s } = rng.weighted(cands, (x) => Math.pow(x.lv - 13, 2) * (1 + x.f.pop / 40));
  const c = sambo && (s === "sambo" || s === "combatSambo") ? YEARLY.find((y) => y.sport === s)! : rng.pick(INVITATIONALS.filter((i) => (i.sport === s || (s === "bjj" && i.sport === "nogi")) && (!i.own || i.own === f.promo))) ?? INVITATIONALS[0];
  const plan = { sport: c.sport, kind: c.kind, rounds: c.rounds, comp: c.id, own: c.own };
  const opps = opponents(w, rng, f, plan).filter((o) => o.id !== f.id && !w.fighters[o.id ?? ""]?.ctrl);
  const me = xskill(f, c.sport);
  let won = 0;
  const recs: XMatch[] = [];
  for (let i = 0; i < opps.length; i++) {
    const m = match(rng, f, me - i * 0.25, opps[i], c.sport);
    recs.push({ day: w.day, sport: c.sport, comp: c.name, opp: opps[i].name, oppId: opps[i].id, won: m.won, how: m.how, stage: opps.length > 1 ? STAGES[opps.length - 1 - i] : undefined });
    if (m.won !== true) break;
    won++;
  }
  const medal = opps.length > 1 ? (won === opps.length ? "gold" : won === opps.length - 1 ? "silver" : won === opps.length - 2 ? "bronze" : undefined) : undefined;
  if (medal) recs[recs.length - 1].medal = medal;
  (f.xrec ??= []).push(...recs);
  if (medal === "gold" && c.kind === "worlds") addLegacy(f, { xsport: 3 });
  const last = recs[recs.length - 1];
  const at = theComp(c.name);
  const text = medal === "gold" ? `${fullName(f)} wins ${at}${c.kind === "worlds" ? `: a world title in ${XSPORTS[c.sport].name.toLowerCase()} for the ${PROMOTIONS[f.promo!].short} fighter` : ""}.` : medal ? `${fullName(f)} takes ${medal} at ${at}.` : opps.length === 1 ? `${fullName(f)} ${last.won ? "beats" : "loses to"} ${last.opp} ${last.how} at ${at}.` : `${fullName(f)} goes out of ${at} in the ${(last.stage ?? "first round").toLowerCase()}.`;
  if (f.pop >= 35 || medal || rankOf(w, f) !== null) addNews(w, { kind: "other", promo: f.promo ?? undefined, fighters: [f.id], big: medal === "gold" && f.pop >= 50, text });
}

// ---------------------------------------------------------------- for the pages

export interface XSummary {
  sport: XSport;
  w: number;
  l: number;
  d: number;
  medals: XMatch[];
}

/** A fighter's record in the other sports, sport by sport. */
export function xsummary(f: Fighter): XSummary[] {
  const by = new Map<XSport, XSummary>();
  for (const m of f.xrec ?? []) {
    const s = by.get(m.sport) ?? { sport: m.sport, w: 0, l: 0, d: 0, medals: [] };
    if (m.won === true) s.w++;
    else if (m.won === false) s.l++;
    else s.d++;
    if (m.medal) s.medals.push(m);
    by.set(m.sport, s);
  }
  return [...by.values()].sort((a, b) => b.w + b.l - (a.w + a.l));
}

/** World titles in other sports, for a Hall of Fame plaque: "world champion in combat sambo (2027)". */
export function xtitles(f: Fighter): string[] {
  return (f.xrec ?? []).filter((m) => m.medal === "gold" && /World/i.test(m.comp)).map((m) => `${m.comp.replace(/\s*\(.*\)$/, "")} gold (${ymd(m.day).y})`);
}

// ---------------------------------------------------------------- a challenge on the mats

const bigDeal = (f: Fighter) => (!!f.contract && !!f.promo && (PROMOTIONS[f.promo].tier === "major" || PROMOTIONS[f.promo].tier === "league") ? f.promo : null);

/** Where a grappling match between the two could happen, if anywhere: a promotion's own card or a neutral show. */
export function matsVenue(f: Fighter, x: Fighter): { comp: XComp | null; why: string } {
  const fp = bigDeal(f);
  const xp = bigDeal(x);
  const byId = (id: string) => INVITATIONALS.find((c) => c.id === id)!;
  if (fp && fp === xp) {
    if (fp === "ufc") return { comp: byId("fpi"), why: "Both are UFC fighters: it can only happen on the UFC's own card, the Fight Pass Invitational." };
    if (fp === "one") return { comp: byId("one-grappling"), why: "Both are with ONE: a submission grappling match on a ONE card." };
    return { comp: null, why: `${The(fp)} has no grappling events of its own, and its contracts keep two of its fighters from meeting anywhere else.` };
  }
  if (fp && xp) return { comp: byId("wno"), why: `${WithA(PROMOTIONS[fp].short)} fighter and ${withA(PROMOTIONS[xp].short)} fighter: only on a neutral grappling show, with both promotions' blessing. Never a striking bout.` };
  if (fp === "ufc" || fp === "one") return { comp: byId(fp === "ufc" ? "fpi" : "one-grappling"), why: `On ${the(fp)}'s own card: ${x.surname} isn't under a big contract, so ${the(fp)} can book it.` };
  return { comp: byId("wno"), why: "On a neutral grappling show." };
}

/** Your fighter challenges another to a grappling match: the promotion (or the show) and the other fighter decide. */
export function challengeOnMats(w: World, f: Fighter, x: Fighter): string {
  const fc = w.career.fc[f.id];
  if (!fc) return "";
  if (x.status !== "active") return `${x.surname} is retired.`;
  if (!free(w, f)) return f.injury ? `Not while ${youAre(w, f, false)} injured.` : fc.xs ? `${w.career.mode === "manager" ? `${f.surname} already has` : "You already have"} ${fc.xs.name} coming up.` : "Not with an MMA fight this close.";
  if (w.day - (fc.xsCh ?? -9999) < 60) return `${youOr(w, f)} challenged someone ${plural(Math.round((w.day - fc.xsCh!) / 7), "week")} ago: give it time.`;
  if (DIVISIONS[f.div].sex !== DIVISIONS[x.div].sex || Math.abs(DIVISIONS[f.div].order - DIVISIONS[x.div].order) > 2) return "Too far apart in weight: not a match anyone will book.";
  const v = matsVenue(f, x);
  if (!v.comp) return v.why;
  fc.xsCh = w.day;
  const heat = heatOf(w, f.id, x.id);
  addHeat(w, f, x, 5, `Challenged ${x.surname} to a grappling match`);
  return withRng(w, (rng) => {
    const xb = x.booked ? w.bouts[x.booked] : null;
    if (x.injury || (xb && xb.status === "booked" && xb.day - w.day < 70)) return `${x.surname} has ${x.injury ? "an injury" : "a fight coming up"}: not now.`;
    // The other fighter: a name with heat, a talker and a confident grappler say yes.
    const theirs = clamp(0.3 + heat / 140 + (f.pop - x.pop) / 160 + (x.pers.controversy - 10) / 40 + (xskill(x, "nogi") - xskill(f, "nogi")) / 12, 0.05, 0.9);
    if (!rng.chance(theirs)) {
      addPop(f, 0.3);
      return `${x.surname} isn't interested${heat > 30 ? `, and says so in public: "Fight me in the cage."` : "."} The fans saw the challenge, at least.`;
    }
    // The promotion books it on its card, or the neutral show takes it.
    const book = clamp(0.5 + (f.pop + x.pop) / 400 + heat / 200, 0.3, 0.95);
    if (!rng.chance(book)) return `${x.surname} says yes, but ${v.comp!.own ? `${the(v.comp!.own)}` : v.comp!.name} doesn't have a spot for it this time.`;
    invite(w, f, v.comp!, w.day + rng.int(28, 49), purseFor(f, v.comp!), false, `${x.surname} accepted the challenge. ${v.why}`, x.id);
    addNews(w, { kind: "other", promo: f.promo ?? undefined, fighters: [f.id, x.id], text: `${fullName(f)} and ${fullName(x)} will grapple at ${theComp(v.comp!.name)}.` });
    return `${x.surname} accepts. ${v.why} The invitation is in Messages.`;
  });
}
