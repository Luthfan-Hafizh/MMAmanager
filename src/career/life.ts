// Life between the fights: the things a training week doesn't plan for. Fans
// who want a picture, a teammate who takes sparring too far, the promotion
// asking you to sit cageside where the champion can see you (and call you into
// the cage), a clip that goes everywhere, a podcast, a sponsor nobody should
// take, a knee that pops in camp, a rival calling you out, a split decision
// the fans think you lost, a stranger offering money to lose, a drunk man outside a
// restaurant, a gym shut by a burst pipe, a seminar tour, a hacked account, a YouTube
// channel asking "natural or not?", nights without sleep, a fight at altitude or across
// the world, floods back home. Each one is a decision, and each answer costs or
// earns something real: popularity, morale, money, sharpness, heat, or the
// next fight. About one every five or six weeks, none in fight week.

import { cleanFinish } from "../engine/sim";
import type { Rng } from "../core/rng";
import { clamp, money } from "../core/util";
import { ageAt, fmtDate, ymd } from "../core/time";
import { altitudeOf, metres } from "../data/altitude";
import { countryOf } from "../data/countries";
import { DIVISIONS, neighbourDivisions } from "../data/divisions";
import { makeName } from "../data/names";
import { INJURY } from "../data/injuries";
import { PROMOTIONS } from "../data/promotions";
import type { Bout, Fact, Fighter, FighterCareer, Gym, MMAEvent, Message, World } from "../model/types";
import { addNews, coachOf, fullName, gymMembers, rankOf, recordText, touch, touchRoster, withRng } from "../world/core";
import { cancelBout, orderCard, withdraw } from "../world/matchmaking";
import { makeInjury, trainingInjury } from "../data/injuries";
import { roundsFor } from "../data/promotions";
import { isBeltFight } from "../world/belts";
import { positiveTest, toNoContest } from "../world/testing";
import { cutPlayer } from "./job";
import { notify } from "./inbox";
import { ledger } from "./money";
import { playerInjured, postponeBout } from "./injury";
import { adjustRapport } from "./promoter";
import { askFirst, askMove, canMove, countrymen, isUfcPI, moveDivision, settleDays } from "./moves";
import { hireStaff } from "./staff";
import { addHeat, addMoment, addPop, followers, compact, rivalsOf, stageMul } from "./rivals";
import { callOut } from "./social";
import { calloutTargets } from "./fightweek";
import { boutLimit } from "./shortnotice";
import { scheduleBoxing } from "./brand";
import { surpriseOk, surpriseSent } from "./surprise";
import { farewellSet } from "./farewell";
import { moraleBump, teamTrust } from "./trust";

/** Life events that look to a next fight: none once the farewell is set. */
const FAREWELL_SKIP = new Set(["aicallout", "cageside", "champface"]);

interface Ctx {
  f: Fighter;
  fc: FighterCareer;
  tier: string;
  rank: number | null;
  /** Days to the booked fight, if there is one. */
  days: number | null;
  inCamp: boolean;
  mates: Fighter[];
  last?: Bout;
}

interface Made {
  subject: string;
  from: string;
  body: string;
  facts?: Fact[];
  options: { id: string; label: string; primary?: boolean; danger?: boolean; hint?: string; gain?: boolean }[];
  data?: Record<string, string | number>;
}

/** Kinds of event, which take turns: two of a kind don't come close together. */
type LifeFamily = "body" | "team" | "business" | "spotlight" | "life" | "career";

interface LifeDef {
  id: string;
  family?: LifeFamily;
  /** Only in fight week (two to six days out); everything else never in fight week. */
  fightWeek?: boolean;
  /** Career-defining, and rare. */
  rare?: boolean;
  cooldown: number;
  /** Said or done in public: it goes in the fighter's media log. */
  pub?: boolean;
  weight: (w: World, c: Ctx) => number;
  make: (w: World, rng: Rng, c: Ctx) => Made | null;
  resolve: (w: World, rng: Rng, c: Ctx, opt: string, data: Record<string, string | number>) => string;
}

function pick<T>(rng: Rng, list: T[]): T {
  return list[Math.floor(rng.next() * list.length)];
}

/** A teammate in one team event sits out the next ones for three years: a gym has more than one story. */
const MATE_GAP = 1095;
/** Each recent repeat of an event: its wait grows by three quarters of the cooldown plus four
 *  months, and its chance shrinks by this. */
const REPEAT_WAIT = 0.75;
const REPEAT_GAP = 120;
const REPEAT_ODDS = 0.55;
/** A repeat is forgotten after this many days without the event. */
const REPEAT_FADE = 730;

type LifeRec = NonNullable<FighterCareer["life"]>;

/** How often an event has happened lately: one less for every two years it hasn't, never more than four. */
function repeats(w: World, life: LifeRec, id: string): number {
  const n = life.n?.[id] ?? 0;
  if (!n) return 0;
  return Math.max(0, Math.min(4, n - Math.floor((w.day - (life.seen[id] ?? w.day)) / REPEAT_FADE)));
}

/** Teammates who haven't been part of a team event for a while. */
function freshMates(w: World, c: Ctx): Fighter[] {
  const seen = c.fc.life?.mates ?? {};
  return c.mates.filter((m) => w.day - (seen[m.id] ?? -99999) >= MATE_GAP);
}

function pay(w: World, f: Fighter, amount: number, what: string, cat: "other" | "fine" | "travel" | "sponsor" = "other"): void {
  if (w.career.mode === "fighter" && amount) ledger(w, { amount, what, cat, fighter: f.id });
}

function morale(c: Ctx, d: number): void {
  moraleBump(c.f, c.fc, d);
}

function sharp(f: Fighter, d: number): void {
  f.sharp = clamp(f.sharp + d, 0, 100);
}

function tired(f: Fighter, d: number): void {
  f.fatigue = clamp(f.fatigue + d, 0, 100);
}

function lastBout(w: World, f: Fighter): Bout | undefined {
  for (let i = f.bouts.length - 1; i >= 0; i--) {
    const b = w.bouts[f.bouts[i]];
    if (b?.status === "done" && b.res) return b;
  }
  return undefined;
}

function wonLast(c: Ctx): boolean {
  const b = c.last;
  return !!b?.res && b.res.winner === (b.a === c.f.id ? "a" : "b");
}

function travelCost(tier: string): number {
  return tier === "major" ? 3000 : tier === "league" ? 2200 : 1200;
}

/** The champion's fight, or a big card, coming up in the fighter's promotion: a reason to be cageside. */
function cagesideEvent(w: World, f: Fighter): { ev: MMAEvent; title?: Bout } | null {
  if (!f.promo) return null;
  for (const id of w.upcoming) {
    const ev = w.events[id];
    if (!ev || ev.promo !== f.promo || ev.status === "done") continue;
    const d = ev.day - w.day;
    if (d < 6 || d > 24) continue;
    const bouts = ev.bouts.map((x) => w.bouts[x]).filter((b) => b && b.status === "booked" && !b.pending);
    if (bouts.some((b) => b.a === f.id || b.b === f.id)) continue;
    const title = bouts.find((b) => b.div === f.div && (b.kind === "title" || b.kind === "vacant"));
    if (title || ev.kind === "numbered") return { ev, title };
  }
  return null;
}

/** Fighters who would call out the player's fighter: same division and promotion, near in the rankings, and loud. */
function loudRivals(w: World, f: Fighter): Fighter[] {
  if (!f.promo || PROMOTIONS[f.promo].tier === "amateur") return [];
  const ps = w.promos[f.promo];
  const r = rankOf(w, f) ?? 17;
  const pool = (ps.ranks[f.div] ?? []).map((id) => w.fighters[id]).filter(Boolean);
  const extra = Object.values(w.fighters).filter((x) => x.promo === f.promo && x.div === f.div && x.status === "active" && rankOf(w, x) === null && x.pop >= 12);
  return [...pool, ...extra.slice(0, 30)].filter((x) => x.id !== f.id && !x.ctrl && x.status === "active" && x.gym !== f.gym && x.pers.controversy >= 11 && Math.abs((rankOf(w, x) ?? 17) - r) <= 5 && x.booked !== f.booked);
}

/** What the events remember between them: a feud, an ignored warning, a surgery waiting, a home card. */
function flagsOf(c: Ctx): Record<string, string | number> {
  const life = (c.fc.life = c.fc.life ?? { last: -999, seen: {} });
  return (life.flags = life.flags ?? {});
}

function pron(f: Fighter): string {
  return f.sex === "F" ? "she" : "he";
}

/** The retired great of the fighter's weight (or the next one over) with the biggest legacy, for a guest camp. */
function legendFor(w: World, f: Fighter): Fighter | null {
  const n = neighbourDivisions(f.div);
  const near = new Set([f.div, n.up, n.down].filter(Boolean));
  let best: Fighter | null = null;
  for (const x of Object.values(w.fighters)) {
    if (x.status !== "retired" || x.sex !== f.sex || !near.has(x.div) || (x.legacy ?? 0) < 55) continue;
    if (!best || (x.legacy ?? 0) > (best.legacy ?? 0)) best = x;
  }
  return best;
}

/** A teammate holding the belt at the fighter's own weight. */
function gymChamp(w: World, c: Ctx): Fighter | null {
  if (!c.f.promo) return null;
  const id = w.promos[c.f.promo]?.champs[c.f.div];
  const ch = id ? w.fighters[id] : null;
  return ch && ch.id !== c.f.id && ch.gym === c.f.gym ? ch : null;
}

/** The gym of the fighter's hottest rival, for a training partner to defect to. */
function rivalGym(w: World, c: Ctx): { rival: Fighter; gym: Gym } | null {
  const top = rivalsOf(w, c.f)
    .filter((x) => x.f.gym !== c.f.gym && w.gyms[x.f.gym] && !w.gyms[x.f.gym].owner)
    .sort((a, b) => b.r.heat - a.r.heat)[0];
  return top ? { rival: top.f, gym: w.gyms[top.f.gym] } : null;
}

/** A big card three to seven months out that could move to the fighter's country. */
function homeEvent(w: World, c: Ctx): MMAEvent | null {
  if (!c.f.promo) return null;
  for (const id of w.upcoming) {
    const ev = w.events[id];
    // A real card stays where it really is.
    if (!ev || ev.promo !== c.f.promo || ev.status !== "planned" || ev.kind === "fightnight" || ev.real) continue;
    const d = ev.day - w.day;
    if (d >= 90 && d <= 220 && ev.country !== c.f.country) return ev;
  }
  return null;
}

function homeCity(f: Fighter): string {
  const cities = countryOf(f.country).cities ?? [];
  return cities.includes(f.hometown) ? f.hometown : cities[0] ?? f.hometown;
}

/** The booked fight's trip, 18 to 45 days out: high above the sea, or to another part of the world. */
function tripOf(w: World, c: Ctx): { b: Bout; ev: MMAEvent; high: number } | null {
  if (c.days === null || c.days < 18 || c.days > 45) return null;
  const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
  const ev = b ? w.events[b.ev] : undefined;
  if (!b || !ev || b.am) return null;
  const high = altitudeOf(ev.city);
  // Living up there, or a camp already up there: the air is nothing new.
  if (high) return altitudeOf(c.f.hometown) || c.fc.camp?.site === "altitude" ? null : { b, ev, high };
  return ev.country !== c.f.country && countryOf(ev.country).region !== countryOf(c.f.country).region ? { b, ev, high: 0 } : null;
}

/** Preparation on the night, on the edge the fight-week twists use (career/twists.ts twistEdge). */
function nightPrep(b: Bout, f: Fighter, d: number): void {
  const side = b.a === f.id ? "a" : "b";
  const e = ((b.tw ??= {})[side] ??= {});
  e.prep = clamp((e.prep ?? 0) + d, -0.4, 0.3);
}

const LIFE: LifeDef[] = [
  {
    // The UFC and the PFL test at random (world/testing.ts); the player only risks a positive by choosing to.
    id: "supplement",
    family: "body",
    cooldown: 300,
    weight: (w, c) => (c.f.promo === "ufc" || c.f.promo === "pfl" || c.f.promo === "one" ? 0.9 : 0),
    make: (w, rng, c) => ({
      subject: "A supplement from a training partner",
      from: "Training partner",
      body: `A training partner swears by a recovery powder from an online shop: ${c.days !== null && c.days < 60 ? "\"you'll feel it before the fight\"" : "faster recovery, better sessions"}. Nobody has had it tested, and the label is in a language nobody at the gym reads. The ${PROMOTIONS[c.f.promo!].short} tests at random, any month.`,
      facts: [
        { k: "Tested by a lab", v: "No", tone: "bad" },
        { k: "Random tests", v: "Any month" },
      ],
      options: [
        { id: "test", label: "Send it to a lab first ($400)", primary: true },
        { id: "take", label: "Take it", danger: true },
        { id: "no", label: "Leave it" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt === "test") {
        pay(w, c.f, -400, "Lab test of a supplement");
        return rng.chance(0.5) ? "The lab finds a banned substance in it. Good thing it never went near the blood." : "The lab finds nothing banned in it. Fine to take, if it does anything at all.";
      }
      if (opt === "take") {
        c.fc.tainted = w.day + 120;
        c.f.attrs.recovery = clamp(c.f.attrs.recovery + 0.3, 1, 20);
        morale(c, 2);
        return "Recovery does feel quicker. Whether it shows up in a test is another matter: the next four months are a gamble.";
      }
      return "Better safe than sorry.";
    },
  },
  {
    id: "fans",
    family: "spotlight",
    cooldown: 60,
    pub: true,
    weight: (w, c) => (c.f.pop >= 8 ? 2.4 : 0),
    make: (w, rng, c) => ({
      subject: "Fans want to meet you",
      from: "Fan club",
      body: `${c.f.pop > 50 ? "A fan club with thousands of members" : `A fan club back home in ${c.f.hometown}`} wants a meet-and-greet this weekend: photos, signed gloves, an hour or two. ${c.inCamp ? "It's the middle of camp, though." : ""}`,
      facts: [{ k: "Followers", v: compact(followers(c.f.pop)) }, { k: "When", v: "Saturday afternoon" }],
      options: [
        { id: "go", label: "Meet the fans", primary: true },
        { id: "glove", label: "Send signed gloves" },
        { id: "no", label: "Not this time" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      const tm = stageMul(c.f);
      if (opt === "go") {
        addPop(c.f, 1.4 * tm);
        morale(c, 5);
        tired(c.f, c.inCamp ? 4 : 2);
        return "The line goes round the block. Good for the soul, and the clips do well online.";
      }
      if (opt === "glove") {
        addPop(c.f, 0.4 * tm);
        pay(w, c.f, -200, "Signed gloves for the fan club");
        return "The gloves go up on the fan club's page. A nice gesture.";
      }
      if (c.f.pop >= 40) addPop(c.f, -0.3);
      return "They understand. Mostly.";
    },
  },
  {
    // The first months at a camp abroad: a long way from home. People from home in the room make
    // it rarer, the young feel it more, and every answer costs something: money, a week of
    // training, or the morale and the time it takes to settle.
    id: "homesick",
    family: "life",
    cooldown: 150,
    weight: (w, c) => {
      const g = w.gyms[c.f.gym];
      if (!g || g.owner || g.country === c.f.country || c.fc.gymSince === undefined) return 0;
      const days = w.day - c.fc.gymSince;
      if (days < 28 || days > 300) return 0;
      const from = countrymen(w, c.f, g.id);
      const far = countryOf(g.country).region !== countryOf(c.f.country).region;
      return (far ? 3.2 : 1.6) * (from >= 3 ? 0.2 : from >= 1 ? 0.5 : 1) * (ageAt(c.f.birth, w.day) <= 21 ? 1.3 : 1);
    },
    make: (w, rng, c) => {
      const g = w.gyms[c.f.gym]!;
      const far = countryOf(g.country).region !== countryOf(c.f.country).region;
      const fly = far ? 3500 : 1500;
      const trip = far ? 2200 : 900;
      const months = Math.max(1, Math.round((w.day - (c.fc.gymSince ?? w.day)) / 30));
      const from = countrymen(w, c.f, g.id);
      const settled = clamp((w.day - (c.fc.gymSince ?? w.day)) / settleDays(w, c.f, g), 0, 1);
      const them = w.career.mode === "manager" ? c.f.first : "you";
      return {
        subject: "Missing home",
        from: coachOf(g),
        body: `${months} month${months === 1 ? "" : "s"} in ${g.city || countryOf(g.country).name}, a long way from ${homeCity(c.f)}. The food is wrong, the calls home come at odd hours, and it's starting to show: ${w.career.mode === "manager" ? `${c.f.first} is` : "you're"} quieter in the room and slower to the mat in the mornings.${from ? ` The ${from === 1 ? "one fighter" : `${from} fighters`} from home in the room help, but it's not the same.` : ""}${c.inCamp ? " And there's a fight to get ready for." : ""} Something has to give, or it gets worse before it gets better for ${them}.`,
        facts: [
          { k: "Settled in", v: `${Math.round(settled * 100)}%`, tone: "warn" },
          { k: "From home in the room", v: String(from) },
        ],
        options: [
          { id: "family", label: `Fly the family over (${money(fly)})`, primary: true, hint: "Morale up, and the gym feels like home sooner" },
          { id: "trip", label: `A week at home (${money(trip)})`, hint: "Morale up, but a week of training lost" },
          { id: "push", label: "Push through it", hint: "Morale down, and slower to settle in" },
        ],
        data: { fly, trip },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      if (opt === "family") {
        pay(w, c.f, -Number(data.fly), "Flights for the family", "travel");
        morale(c, 6);
        c.fc.gymSince = (c.fc.gymSince ?? w.day) - 45;
        return "The family lands on Saturday: a home-cooked meal and familiar voices in the flat, and on Monday the work looks lighter.";
      }
      if (opt === "trip") {
        pay(w, c.f, -Number(data.trip), "A week at home", "travel");
        morale(c, 4);
        sharp(c.f, -4);
        c.fc.adapt = (c.fc.adapt ?? 0) + 1;
        return "A week at home: old friends, the old gym, a mother's cooking. Back on the plane a little rusty, and a lot lighter.";
      }
      morale(c, -5);
      c.fc.gymSince = Math.min(w.day, (c.fc.gymSince ?? w.day) + 20);
      return "Head down, more rounds. It doesn't go away, but the work gets done.";
    },
  },
  {
    id: "hospital",
    family: "spotlight",
    cooldown: 200,
    pub: true,
    weight: (w, c) => (c.f.pop >= 25 ? 1 : 0),
    make: (w, rng, c) => ({
      subject: "A children's hospital asks for a visit",
      from: "Community team",
      body: `A children's hospital in ${c.f.hometown} asks whether you'd come and spend an afternoon on the ward. A lot of the kids watch your fights.`,
      options: [
        { id: "visit", label: "Visit", primary: true },
        { id: "donate", label: `Send a donation (${money(c.f.pop >= 60 ? 5000 : 1500)})` },
        { id: "no", label: "Decline" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      const tm = stageMul(c.f);
      if (opt === "visit") {
        addPop(c.f, 1.8 * tm);
        morale(c, 8);
        sharp(c.f, -2);
        return "A day off the mats, worth every minute. The pictures travel.";
      }
      if (opt === "donate") {
        pay(w, c.f, -(c.f.pop >= 60 ? 5000 : 1500), "Donation to the children's hospital");
        addPop(c.f, 0.8 * tm);
        morale(c, 3);
        return "The hospital thanks you publicly.";
      }
      return "You stay in the gym.";
    },
  },
  {
    id: "sparclash",
    family: "team",
    cooldown: 240,
    weight: (w, c) => (freshMates(w, c).length ? 1.0 : 0),
    make: (w, rng, c) => {
      const pool = freshMates(w, c);
      if (!pool.length) return null;
      const near = pool.filter((m) => Math.abs(DIVISIONS[m.div].limit - DIVISIONS[c.f.div].limit) <= 25);
      const mate = pick(rng, near.length ? near : pool);
      return {
        subject: `Sparring got heated with ${mate.surname}`,
        from: coachOf(w.gyms[c.f.gym]),
        body: `Hard rounds with ${fullName(mate)} turned personal: words after the bell, then more shots than anyone asked for. The whole gym is watching how you handle it.`,
        facts: [{ k: "Teammate", v: `${fullName(mate)} (${recordText(mate)})` }, { k: "Gym", v: w.gyms[c.f.gym]?.name ?? "Your gym" }],
        options: [
          { id: "talk", label: "Talk it out", primary: true },
          { id: "spar", label: "Settle it in sparring", danger: true },
          { id: "coach", label: "Let the coach handle it" },
          { id: "leave", label: "Look for another gym" },
        ],
        data: { mate: mate.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const mate = w.fighters[String(data.mate)];
      if (opt === "talk") {
        morale(c, -1);
        return `You and ${mate?.surname ?? "your teammate"} clear the air over a coffee. The gym moves on.`;
      }
      if (opt === "spar" || opt === "leave") {
        flagsOf(c).feud = String(data.mate);
        flagsOf(c).feudDay = w.day;
      }
      if (opt === "spar") {
        if (rng.chance(0.12)) {
          const def = INJURY[pick(rng, ["ribs-bruised", "eye-cut"])];
          playerInjured(w, rng, c.f, def, "training", "settling it in sparring");
          return `Five rounds, no holding back, and you come out of it with a ${def.name.toLowerCase()}.`;
        }
        sharp(c.f, 4);
        morale(c, 6);
        return "Five hard rounds, then a hug. Everyone trains harder for a week.";
      }
      if (opt === "coach") {
        morale(c, 1);
        return "The coach splits you up for a fortnight. Quietly sorted.";
      }
      morale(c, -4);
      return "Your manager starts asking around. Other gyms are on the Moves page.";
    },
  },
  {
    id: "matediv",
    family: "team",
    cooldown: 300,
    pub: true,
    weight: (w, c) => (freshMates(w, c).some((m) => m.promo === c.f.promo && m.div === c.f.div && (rankOf(w, m) !== null || m.pop >= 20)) ? 0.9 : 0),
    make: (w, rng, c) => {
      const mate = freshMates(w, c).find((m) => m.promo === c.f.promo && m.div === c.f.div && (rankOf(w, m) !== null || m.pop >= 20));
      if (!mate) return null;
      return {
        subject: `Would you fight ${mate.surname}?`,
        from: "Media requests",
        body: `${fullName(mate)} trains with you and is climbing the same division. Every interview ends with the same question: would you two ever fight?`,
        options: [
          { id: "never", label: "We'd never fight", primary: true },
          { id: "business", label: "Business is business" },
          { id: "later", label: "Maybe one day" },
        ],
        data: { mate: mate.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const mate = w.fighters[String(data.mate)];
      if (opt === "never") {
        morale(c, 4);
        addPop(c.f, 0.2);
        return "The gym loves it. Loyalty counts for something.";
      }
      if (opt === "business") {
        addPop(c.f, 0.8 * stageMul(c.f));
        if (mate) addHeat(w, c.f, mate, 15, "Said a fight between teammates is just business");
        morale(c, -3);
        return "It makes the headlines. Training gets awkward.";
      }
      addPop(c.f, 0.3);
      return "A diplomatic answer. The question will come back.";
    },
  },
  {
    id: "cageside",
    family: "career",
    cooldown: 90,
    pub: true,
    weight: (w, c) => {
      if (!["major", "league", "regional"].includes(c.tier)) return 0;
      if (!(c.f.pop >= 20 || (c.rank !== null && c.rank <= 15))) return 0;
      if (c.days !== null && c.days < 21) return 0;
      const x = cagesideEvent(w, c.f);
      return x ? (x.title && c.rank !== null && c.rank > 0 && c.rank <= 5 ? 3 : 1.6) : 0;
    },
    make: (w, rng, c) => {
      const x = cagesideEvent(w, c.f);
      if (!x) return null;
      const t = x.title;
      const champId = t ? w.promos[t.promo].champs[t.div] : null;
      const champ = champId ? w.fighters[champId] : null;
      const contender = !!t && c.rank !== null && c.rank > 0 && c.rank <= 5;
      const cost = travelCost(c.tier);
      return {
        subject: `${PROMOTIONS[x.ev.promo].short} wants you cageside at ${x.ev.name}`,
        from: `${PROMOTIONS[x.ev.promo].short} matchmaker`,
        body: `The promotion has a seat for you at ${x.ev.name} in ${x.ev.city} on ${fmtDate(x.ev.day)}${t ? `, where ${champ ? `${champ.surname} defends` : "they fight for"} the ${DIVISIONS[t.div].name.toLowerCase()} title` : ""}. Be seen, do the interviews, raise your value.${contender ? " And be ready: if the winner calls you into the cage, the face-off will be everywhere." : ""}`,
        facts: [
          { k: "Event", v: `${x.ev.name}, ${fmtDate(x.ev.day)}` },
          { k: "Where", v: `${x.ev.city}, ${countryOf(x.ev.country).name}` },
          ...(t ? [{ k: "Main attraction", v: `${fullName(w.fighters[t.a])} vs ${fullName(w.fighters[t.b])}` }] : []),
          { k: "Your cost", v: w.career.mode === "fighter" ? `${money(cost)} travel` : "The promotion pays" },
        ],
        options: [
          { id: "go", label: "Fly in", primary: true },
          { id: "no", label: "Watch at home" },
        ],
        data: { event: x.ev.id, title: t?.id ?? "" },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      if (opt !== "go") return "Maybe next time.";
      pay(w, c.f, -travelCost(c.tier), "Travel to sit cageside", "travel");
      addPop(c.f, 1 * stageMul(c.f));
      tired(c.f, 3);
      const contender = !!data.title && c.rank !== null && c.rank > 0 && c.rank <= 5;
      c.fc.cageside = { ev: String(data.event), champ: contender ? String(data.title) : undefined };
      return contender ? "Front row. If the winner calls you into the cage, be ready." : "Front row, interviews all night. The promotion is pleased.";
    },
  },
  {
    id: "champface",
    family: "career",
    cooldown: 0,
    pub: true,
    weight: () => 0,
    make: () => null,
    resolve: (w, rng, c, opt, data) => {
      const champ = w.fighters[String(data.champ)];
      if (!champ || !c.f.promo) return "";
      const ps = w.promos[c.f.promo];
      const r = rankOf(w, c.f);
      const tm = stageMul(c.f);
      if (opt === "sit") {
        addPop(c.f, -0.3);
        return "You stay in your seat. The moment passes.";
      }
      const hot = opt === "in";
      addHeat(w, c.f, champ, hot ? 20 : 6, hot ? "Face-off in the cage" : "Respectful face-off in the cage");
      addPop(c.f, (hot ? 2.5 : 1.5) * tm);
      const chance = r !== null && r > 0 && r <= 3 ? (hot ? 0.45 : 0.35) : 0.12;
      const next = rng.chance(chance);
      if (next && ps.champs[c.f.div] === champ.id) ps.contender[c.f.div] = c.f.id;
      addNews(w, { kind: "booking", promo: c.f.promo, fighters: [champ.id, c.f.id], text: `${fullName(champ)} calls ${fullName(c.f)} into the cage${hot ? ", and it gets heated" : " for a face-off"}.${next ? " The promotion says the fight is next." : ""}` });
      return `${hot ? "Nose to nose, words, security in between." : "A long stare and a handshake."} The arena goes wild.${next ? " The promotion says you're next for the belt." : ""}`;
    },
  },
  {
    id: "viral",
    family: "spotlight",
    cooldown: 45,
    pub: true,
    weight: (w, c) => {
      const b = c.last;
      const recent = b && w.day - b.day <= 14 && wonLast(c) && cleanFinish(b.res!.method, b.res!.detail);
      return recent ? 3 : c.f.pop >= 30 ? 0.4 : 0;
    },
    make: (w, rng, c) => {
      const b = c.last;
      const how = b?.res && wonLast(c) && cleanFinish(b.res.method, b.res.detail) ? (b.res.method === "SUB" ? "submission" : "knockout") : "training clip";
      const views = compact(Math.round(followers(c.f.pop) * (6 + rng.next() * 20)));
      return {
        subject: `Your ${how} is everywhere`,
        from: "Social media",
        body: `The clip of ${c.f.surname}'s ${how} has ${views} views and counting. Strike while it's hot?`,
        facts: [{ k: "Views", v: views, tone: "good" }, { k: "Followers", v: compact(followers(c.f.pop)) }],
        options: [
          { id: "post", label: "Post a challenge", primary: true },
          { id: "thank", label: "Thank the fans" },
          { id: "merch", label: "Drop a T-shirt" },
        ],
      };
    },
    resolve: (w, rng, c, opt) => {
      if (opt === "post") {
        const t = calloutTargets(w, c.f)[0];
        if (t) return callOut(w, rng, c.f, t, "callout", { viaTalk: true }).text;
        addPop(c.f, 1 * stageMul(c.f));
        return "\"Whoever's next, I'm ready.\" The post does numbers.";
      }
      if (opt === "thank") {
        addPop(c.f, 1 * stageMul(c.f));
        morale(c, 3);
        return "The fans love it. Followers up.";
      }
      const amount = Math.round((followers(c.f.pop) / 1000) * 6 + 1500);
      pay(w, c.f, amount, "T-shirt sales after the viral clip", "sponsor");
      addPop(c.f, 0.3);
      return `The shirts sell out in a day: ${money(amount)}.`;
    },
  },
  {
    id: "podcast",
    family: "spotlight",
    cooldown: 120,
    pub: true,
    weight: (w, c) => (c.f.pop >= 20 ? 1.3 : 0),
    make: (w, rng, c) => {
      const show = pick(rng, ["The Ground Game", "Sweat Equity", "Corner Talk Live", "Off the Cage", "The Long Round"]);
      return {
        subject: `${show} wants you on`,
        from: "Media requests",
        body: `${show}, one of the biggest fight podcasts, wants you for two hours. A big audience, and the host likes to push.`,
        options: [
          { id: "open", label: "Go on and say what you think", primary: true },
          { id: "safe", label: "Go on, keep it about the fight" },
          { id: "no", label: "Decline" },
        ],
        data: { show },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const tm = stageMul(c.f);
      if (opt === "open") {
        addPop(c.f, 1.6 * tm);
        if (rng.chance(0.22 + c.f.pers.controversy / 80)) {
          const t = loudRivals(w, c.f)[0] ?? calloutTargets(w, c.f)[0];
          if (t) {
            addHeat(w, c.f, t, 12, `Said something about ${t.surname} on ${data.show}`);
            if (c.f.pop > 30 || t.pop > 30) addNews(w, { kind: "booking", promo: c.f.promo ?? undefined, fighters: [c.f.id, t.id], text: `${fullName(c.f)} takes aim at ${fullName(t)} on ${data.show}.` });
            return `Two hours, no filter. The clip of you on ${t.surname} is all over the internet.`;
          }
          addPop(c.f, -0.6);
          return "Two hours, no filter. One answer lands badly, and the sponsors call your manager.";
        }
        return "Two great hours. The episode does huge numbers.";
      }
      if (opt === "safe") {
        addPop(c.f, 0.7 * tm);
        return "A professional interview. Good for the profile.";
      }
      return "You stay in the gym.";
    },
  },
  {
    id: "shadysponsor",
    family: "business",
    cooldown: 240,
    weight: (w, c) => (c.f.pop >= 25 && w.career.mode === "fighter" ? 0.8 : 0),
    make: (w, rng, c) => {
      const brand = pick(rng, ["a crypto exchange nobody has heard of", "an offshore betting site", "a 'miracle' supplement company"]);
      const amount = Math.round((4000 + c.f.pop * 400) / 100) * 100;
      return {
        subject: "A sponsor with a reputation",
        from: "Your manager",
        body: `${brand.charAt(0).toUpperCase()}${brand.slice(1)} offers ${money(amount)} to wear its patch for the next fight. The money's real; the reputation is the problem.`,
        facts: [{ k: "Offer", v: money(amount), tone: "good" }, { k: "Risk", v: "A backlash if it goes wrong", tone: "warn" }],
        options: [
          { id: "take", gain: true, label: "Take the money" },
          { id: "no", label: "Turn it down", primary: true },
        ],
        data: { amount },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      if (opt === "take") {
        pay(w, c.f, Number(data.amount), "One-off sponsor deal", "sponsor");
        if (rng.chance(0.3)) {
          addPop(c.f, -2);
          return "The money lands, then the story does: fans aren't happy about the sponsor.";
        }
        return "The money lands and nobody notices. This time.";
      }
      morale(c, 2);
      return "Your manager approves. There will be better offers.";
    },
  },
  {
    id: "sparscare",
    family: "body",
    cooldown: 120,
    weight: (w, c) => (c.inCamp && c.days !== null && c.days > 10 ? 1.2 : 0),
    make: () => ({
      subject: "Something popped in sparring",
      from: "Team doctor",
      body: "Something popped in your knee during sparring. It doesn't feel terrible, but it doesn't feel right either.",
      options: [
        { id: "scan", label: "Get a scan ($800)", primary: true },
        { id: "push", label: "Train through it", danger: true },
        { id: "rest", label: "Rest it for a few days" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt === "scan") {
        pay(w, c.f, -800, "Knee scan");
        if (rng.chance(0.2)) {
          playerInjured(w, rng, c.f, INJURY.ankle, "training", "in sparring (caught early on the scan)");
          return "The scan finds a small sprain, caught early.";
        }
        return "Nothing torn: a bone bruise. Back to work.";
      }
      if (opt === "push") {
        if (rng.chance(0.45)) {
          playerInjured(w, rng, c.f, INJURY.mcl, "training", "training through a sore knee");
          return "It was something. The knee gives way a week later.";
        }
        sharp(c.f, 1);
        return "It settles down by itself. Lucky.";
      }
      sharp(c.f, -3);
      tired(c.f, -12);
      return "Three easy days and it settles.";
    },
  },
  {
    id: "cutwarning",
    family: "body",
    cooldown: 60,
    weight: (w, c) => {
      if (!c.inCamp || c.days === null || c.days > 28 || c.days < 8) return 0;
      const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
      if (!b) return 0;
      const lim = boutLimit(b);
      return (c.f.walk - lim) / lim >= 0.08 ? 1.3 : 0;
    },
    make: (w, rng, c) => ({
      subject: "The weight is behind schedule",
      from: "Nutritionist",
      body: `On the scale this morning you're heavier than the plan, with ${c.days} days to go. It can still come off, but not by hoping.`,
      options: [
        { id: "specialist", label: w.career.mode === "fighter" ? "Bring in a cut specialist ($2,000)" : "Bring in a cut specialist", primary: true },
        { id: "diet", label: "Diet harder" },
        { id: "ignore", label: "It'll come off" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      const camp = c.fc.camp;
      if (opt === "specialist") {
        pay(w, c.f, -2000, "Weight-cut specialist");
        if (camp) camp.nutrition = Math.min(2, camp.nutrition + 1) as 0 | 1 | 2;
        return "The specialist takes over the kitchen. The numbers start moving.";
      }
      if (opt === "diet") {
        tired(c.f, 6);
        sharp(c.f, -2);
        if (camp) camp.cut = "early";
        return "Smaller plates and more cardio. You're hungry, but the weight moves.";
      }
      if (camp) camp.cut = "late";
      flagsOf(c).cutIgnored = w.day;
      return "Your call. It'll be a hard last week.";
    },
  },
  {
    id: "family",
    family: "life",
    cooldown: 400,
    weight: () => 0.35,
    make: () => ({
      subject: "A call from home",
      from: "Family",
      body: "Your family needs you back home for a few days. Nothing that can't be fixed, but they want you there.",
      options: [
        { id: "home", label: "Fly home", primary: true },
        { id: "stay", label: "Stay in the gym" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt === "home") {
        sharp(c.f, -4);
        morale(c, 6);
        pay(w, c.f, -900, "Flights home", "travel");
        return "Family first. You'll make the time up.";
      }
      morale(c, -8);
      return "You stay. It weighs on you.";
    },
  },
  {
    id: "aicallout",
    family: "career",
    cooldown: 45,
    pub: true,
    weight: (w, c) => (c.f.pop >= 12 && loudRivals(w, c.f).length ? 1.6 : 0),
    make: (w, rng, c) => {
      const list = loudRivals(w, c.f).sort((a, b) => b.pers.controversy - a.pers.controversy);
      const t = list[Math.min(list.length - 1, Math.floor(rng.next() * 2))];
      if (!t) return null;
      const r = rankOf(w, t);
      const quote = pick(rng, [`${c.f.surname} has been avoiding me for months. Sign the contract.`, `Everyone thinks ${c.f.surname} is the real deal. I'll show them otherwise.`, `${c.f.surname}, you and me. Any time, any place.`, `I'd stop ${c.f.surname} in one round. The fans know it.`]);
      return {
        subject: `${t.surname} called you out`,
        from: "Social media",
        body: `${fullName(t)} (${recordText(t)}${r === 0 ? ", the champion" : r ? `, #${r}` : ""}) posted: "${quote}"`,
        facts: [{ k: "Followers", v: compact(followers(t.pop)) }, { k: "Ranking", v: r === 0 ? "Champion" : r ? `#${r}` : "Unranked" }],
        options: [
          { id: "accept", label: "Accept the fight", primary: true },
          { id: "fire", label: "Fire back" },
          { id: "ignore", label: "Ignore it" },
        ],
        data: { t: t.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const t = w.fighters[String(data.t)];
      if (!t) return "";
      const tm = stageMul(c.f);
      const bookable = !!c.f.promo && t.promo === c.f.promo && t.div === c.f.div;
      if (opt === "accept") {
        addHeat(w, c.f, t, 12, `${t.surname} called you out and you said yes`);
        addPop(c.f, 0.6 * tm);
        if (bookable) c.fc.callout = { target: t.id, until: w.day + 180, ok: true };
        addMoment(w, c.f, "reply", `To ${t.surname}: "You got it. Tell the matchmaker."`, t.id);
        return `"You got it." Both of you want it, and the matchmaker is listening.`;
      }
      if (opt === "fire") {
        addHeat(w, c.f, t, 20, `Traded insults with ${t.surname}`);
        addPop(c.f, 1.2 * tm);
        if (bookable) c.fc.callout = { target: t.id, until: w.day + 150 };
        if (c.f.pop > 30 || t.pop > 30) addNews(w, { kind: "booking", promo: c.f.promo ?? undefined, fighters: [c.f.id, t.id], text: `${fullName(c.f)} and ${fullName(t)} trade insults online.` });
        addMoment(w, c.f, "reply", `To ${t.surname}: "${pick(rng, ["You couldn't stop a cold. Get in line.", "Come and say it to my face.", "I don't fight people who need my name to sell tickets. Fine, I'll make an exception."])}"`, t.id);
        return "The back-and-forth goes viral. Heat rising.";
      }
      addHeat(w, c.f, t, 4);
      const above = (rankOf(w, c.f) ?? 17) < (rankOf(w, t) ?? 17);
      if (above) return `You don't answer. ${t.surname} needs you more than you need ${t.sex === "F" ? "her" : "him"}.`;
      addPop(c.f, -0.3);
      return "You don't answer. Some fans call it ducking.";
    },
  },
  {
    id: "robbery",
    family: "career",
    cooldown: 60,
    pub: true,
    weight: (w, c) => {
      const b = c.last;
      return b && w.day - b.day <= 14 && wonLast(c) && (b.res!.verdict === "split" || b.res!.verdict === "majority") ? 4 : 0;
    },
    make: (w, rng, c) => {
      const b = c.last!;
      const opp = w.fighters[b.a === c.f.id ? b.b : b.a];
      return {
        subject: "The fans think you lost",
        from: "Social media",
        body: `The ${b.res!.verdict} decision over ${opp.surname} has the internet arguing; plenty of media scorecards had it the other way.`,
        facts: [{ k: "Result", v: `Won by ${b.res!.verdict} decision` }, { k: "Judges", v: (b.res!.cards ?? []).map(([x, y]) => `${x}-${y}`).join(", ") || "-" }],
        options: [
          { id: "rematch", label: "Offer the rematch", primary: true },
          { id: "stand", label: "Say you won it fair" },
          { id: "quiet", label: "Say nothing" },
        ],
        data: { opp: opp.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const opp = w.fighters[String(data.opp)];
      const tm = stageMul(c.f);
      if (opt === "rematch") {
        addPop(c.f, 1 * tm);
        if (opp) {
          addHeat(w, c.f, opp, -5);
          if (c.f.promo && opp.promo === c.f.promo && opp.div === c.f.div) c.fc.callout = { target: opp.id, until: w.day + 180, ok: true };
        }
        return "Classy. The fans come round, and the matchmaker notes it.";
      }
      if (opt === "stand") {
        addPop(c.f, -0.4);
        if (opp) addHeat(w, c.f, opp, 8, "Argued about the decision");
        return "Half the comments agree with you. The other half don't.";
      }
      addPop(c.f, -0.2);
      return "It blows over in a week.";
    },
  },
  {
    id: "hometown",
    family: "life",
    cooldown: 500,
    pub: true,
    weight: (w, c) => {
      const b = c.last;
      const note = b?.res?.belt?.[b.a === c.f.id ? "a" : "b"];
      return b && w.day - b.day <= 30 && note && /Won the (title|vacant title|BMF)|Unified/.test(note) ? 5 : 0;
    },
    make: (w, rng, c) => ({
      subject: `${c.f.hometown} wants a parade`,
      from: "The mayor's office",
      body: `Your hometown wants to celebrate the belt: an open-top bus, the mayor, the whole thing.`,
      options: [
        { id: "go", label: "Go home for it", primary: true },
        { id: "later", label: "After the next defence" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt === "go") {
        addPop(c.f, 2 * stageMul(c.f));
        morale(c, 10);
        sharp(c.f, -3);
        return "Half the town turns out. Nobody will forget it.";
      }
      morale(c, -1);
      return "The town understands: there's work to do.";
    },
  },
  {
    id: "film",
    family: "business",
    cooldown: 300,
    pub: true,
    weight: (w, c) => (c.f.pop >= 55 && (c.days === null || c.days > 45) ? 0.6 : 0),
    make: (w, rng, c) => ({
      subject: "A film studio calls",
      from: "Your manager",
      body: `A small part in an action film: two weeks on set, ${money(Math.round(c.f.pop * 1000))}, and a lot of new fans. Two weeks out of the gym, too.`,
      options: [
        { id: "take", gain: true, label: "Take the part", primary: true },
        { id: "no", label: "Stay in the gym" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt === "take") {
        pay(w, c.f, Math.round(c.f.pop * 1000), "Film role", "sponsor");
        addPop(c.f, 2.5 * stageMul(c.f));
        sharp(c.f, -6);
        tired(c.f, -10);
        return "Two weeks of standing around and one great fight scene. The trailer does big numbers.";
      }
      morale(c, 1);
      return "The gym it is.";
    },
  },
  // ---------- the body ----------
  {
    id: "staph",
    family: "body",
    cooldown: 400,
    weight: (w, c) => (c.inCamp && c.days !== null && c.days >= 10 && c.days <= 40 ? 0.6 : 0),
    make: (w, rng, c) => ({
      subject: "Staph infection in camp",
      from: "Team doctor",
      body: `A hot, red patch on ${c.f.surname}'s forearm after a week of mat work: staph. Antibiotics clear it in about ten days, but it spreads on the mats, and it spreads fast if ${pron(c.f)} keeps rolling.`,
      facts: [{ k: "Fight in", v: `${c.days} days` }, { k: "With antibiotics", v: "About ten days of light work" }],
      options: [
        { id: "rest", label: "Antibiotics and light work ($300)", primary: true },
        { id: "train", label: "Train through it", danger: true },
        { id: "out", label: "Pull out of the fight" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
      if (opt === "rest") {
        pay(w, c.f, -300, "Antibiotics for a staph infection");
        sharp(c.f, -6);
        tired(c.f, -10);
        return "Ten quiet days, then back on the mats. The camp loses a little edge.";
      }
      if (opt === "train") {
        if (b && rng.chance(0.3)) {
          withdraw(w, rng, b, c.f.id, "a staph infection");
          return "It spreads up the arm. The doctor won't sign off: the fight is off.";
        }
        sharp(c.f, 2);
        return "It clears up on its own. A gamble that paid.";
      }
      if (b) withdraw(w, rng, b, c.f.id, "a staph infection");
      morale(c, -4);
      return "Out of the fight. The promotion understands; the fans less so.";
    },
  },
  {
    id: "cuthospital",
    family: "body",
    fightWeek: true,
    cooldown: 500,
    weight: (w, c) => {
      if (c.days === null || c.days < 2 || c.days > 5) return 0;
      const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
      if (!b) return 0;
      const cut = (c.f.walk - boutLimit(b)) / boutLimit(b);
      if (cut < 0.1) return 0;
      // Ignoring the nutritionist's warning makes it far likelier.
      const ignored = typeof flagsOf(c).cutIgnored === "number" && w.day - Number(flagsOf(c).cutIgnored) < 200;
      return (cut >= 0.13 ? 0.5 : 0.25) * (ignored ? 4 : 1);
    },
    make: (w, rng, c) => ({
      subject: "Rushed to hospital on the cut",
      from: "Team doctor",
      body: `${fullName(c.f)} went down in the sauna ${c.days} days out and spent the night on a drip. The commission won't clear the fight. What happens next is the decision.`,
      facts: [{ k: "The fight", v: "Off: the commission won't clear it", tone: "bad" }, { k: "Walking weight", v: `${Math.round(c.f.walk)} lb` }],
      options: [
        { id: "up", label: "Move up a weight for good", primary: true },
        { id: "nutrition", label: "Hire a nutritionist" },
        { id: "smarter", label: "Cut smarter next time" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
      if (b) withdraw(w, rng, b, c.f.id, "a weight cut that put them in hospital");
      flagsOf(c).cutIgnored = -1;
      morale(c, -6);
      if (opt === "up") {
        const up = neighbourDivisions(c.f.div).up;
        // In the UFC or the PFL the promotion has its say first (career/moves.ts).
        if (up && canMove(w, c.f, up).ok) return askFirst(c.f) ? `${askMove(w, c.f, up)} No more cuts like that one.` : `${moveDivision(w, c.f, up)} No more cuts like that one.`;
        return "There's no division above to move to. The cut will have to be managed.";
      }
      if (opt === "nutrition") {
        if (!c.fc.team?.nutrition) hireStaff(w, c.f, "nutrition", 60);
        return "A nutritionist runs the next cut. Never again like this.";
      }
      return "A lesson learned the hard way. The next camp starts lighter.";
    },
  },
  {
    id: "flu",
    family: "body",
    fightWeek: true,
    cooldown: 300,
    weight: (w, c) => (c.days !== null && c.days >= 2 && c.days <= 6 ? 0.45 : 0),
    make: (w, rng, c) => ({
      subject: "Flu in fight week",
      from: "Team doctor",
      body: `${fullName(c.f)} woke up with a fever ${c.days} days out: aching, no appetite, and a weight cut still to make. Fighters have fought through worse, and lost because of less.`,
      facts: [{ k: "Fight in", v: `${c.days} days` }],
      options: [
        { id: "doctor", label: "A doctor and an IV ($1,500)", primary: true },
        { id: "fight", label: "Fight through it" },
        { id: "out", label: "Pull out", danger: true },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt === "doctor") {
        pay(w, c.f, -1500, "A doctor and an IV in fight week");
        sharp(c.f, -5);
        return "The fever breaks by the weigh-ins. Not at the best, but close.";
      }
      if (opt === "fight") {
        sharp(c.f, -12);
        tired(c.f, 12);
        return "Fighting sick. The tank won't be full on the night.";
      }
      const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
      if (b) withdraw(w, rng, b, c.f.id, "illness");
      return "Out with the flu. Better a missed date than a bad loss.";
    },
  },
  {
    id: "concussion",
    family: "body",
    cooldown: 360,
    weight: (w, c) => (c.days === null || c.days > 14 ? (c.inCamp ? 0.5 : 0.25) : 0),
    make: (w, rng, c) => ({
      subject: "Rung in sparring",
      from: "Team doctor",
      body: `A clean shot in hard sparring, and ${c.f.surname} was slow to answer the questions afterwards: a concussion. The protocol says three weeks without contact; the camp says otherwise.`,
      options: [
        { id: "rest", label: "Three weeks without sparring", primary: true },
        { id: "specialist", label: "A specialist checks it ($2,000)" },
        { id: "spar", label: "Keep sparring", danger: true },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt === "rest") {
        sharp(c.f, -8);
        morale(c, -2);
        return "Three weeks of pads and drilling. The brain heals; the timing waits.";
      }
      if (opt === "specialist") {
        pay(w, c.f, -2000, "A concussion specialist");
        sharp(c.f, -4);
        return "The specialist clears contact after ten days. Money well spent.";
      }
      c.f.attrs.chin = clamp(c.f.attrs.chin - 0.15, 1, 20);
      sharp(c.f, 2);
      return "Back in the ring the next day. It feels fine; the chin may remember it.";
    },
  },
  {
    id: "oldtear",
    family: "body",
    cooldown: 500,
    weight: (w, c) => (c.days !== null && c.days >= 12 && c.days <= 35 && (c.tier === "major" || c.tier === "league") ? 0.3 : 0),
    make: (w, rng, c) => ({
      subject: "The pre-fight scan finds an old tear",
      from: "Team doctor",
      body: `The commission's scans show a tear in ${c.f.surname}'s shoulder that has been there a while. It hasn't stopped the training. Surgery would mean about two months out.`,
      options: [
        { id: "after", label: "Fight, fix it after", primary: true },
        { id: "now", label: "Pull out and fix it now" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt === "after") {
        flagsOf(c).fixAfter = w.day;
        return "The fight goes ahead. The surgery waits for after.";
      }
      const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
      if (b) withdraw(w, rng, b, c.f.id, "shoulder surgery");
      playerInjured(w, rng, c.f, INJURY.labrum, "training", "fixed on the surgeon's table");
      return "Out of the fight and into surgery. Back in about two months.";
    },
  },
  {
    id: "fixafter",
    family: "body",
    cooldown: 60,
    weight: (w, c) => (typeof flagsOf(c).fixAfter === "number" && c.days === null && c.last && c.last.day > Number(flagsOf(c).fixAfter) ? 3 : 0),
    make: (w, rng, c) => ({
      subject: "Time to fix the shoulder",
      from: "Team doctor",
      body: `The fight's done. The tear the scans found is still there: about two months out to fix it properly, or keep going on it and hope.`,
      options: [
        { id: "fix", label: "Surgery now", primary: true },
        { id: "wait", label: "Keep going on it", danger: true },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      delete flagsOf(c).fixAfter;
      if (opt === "fix") {
        playerInjured(w, rng, c.f, INJURY.labrum, "training", "fixed on the surgeon's table");
        return "Into surgery while there's no fight booked. Two months, then good as new.";
      }
      c.f.attrs.takedowns = clamp(c.f.attrs.takedowns - 0.2, 1, 20);
      c.f.attrs.clinchControl = clamp(c.f.attrs.clinchControl - 0.15, 1, 20);
      return "No surgery. The shoulder holds, mostly; the wrestling loses a little.";
    },
  },

  // ---------- the team ----------
  {
    id: "coachoffer",
    family: "team",
    cooldown: 700,
    weight: (w, c) => {
      const g = w.gyms[c.f.gym];
      // A real gym's named head coach is a real person: no story sends them elsewhere.
      return g && !g.owner && !(g.real && g.headCoach) && g.coaches.head >= 60 && c.f.pop >= 15 ? 0.5 : 0;
    },
    make: (w, rng, c) => {
      const g = w.gyms[c.f.gym];
      const cost = Math.round((g.coaches.head * 150 + c.f.pop * 100) / 500) * 500;
      // A real gym's head coach is named only where a source names them.
      const named = !!g.headCoach;
      const hc = named ? g.headCoach : "The head coach";
      return {
        subject: named ? `${hc} has an offer` : `${g.name}'s head coach has an offer`,
        from: coachOf(g),
        body: `Another gym wants ${named ? hc : "the head coach"} to run its room, and the money is good. ${named ? hc : "The coach"} would rather stay, with a reason to: ${money(cost)} toward a new contract would do it.`,
        facts: [{ k: "Head coach", v: named ? `${hc} (${g.coaches.head})` : `Level ${g.coaches.head}` }, { k: "To keep", v: money(cost) }],
        options: [
          { id: "pay", label: `Pay to keep ${named ? hc : "the head coach"} (${money(cost)})`, primary: true },
          { id: "go", label: "Let them go" },
        ],
        data: { cost },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const g = w.gyms[c.f.gym];
      if (!g) return "";
      if (opt === "pay") {
        pay(w, c.f, -Number(data.cost), `Keeping ${coachOf(g, false)} at ${g.name}`);
        morale(c, 3);
        return `${g.headCoach || "The head coach"} stays. The room notices who made it happen.`;
      }
      const was = g.headCoach || "The head coach";
      // A real gym gets no made-up head coach: the new one stays unnamed, as the sources leave it.
      if (!g.real) {
        const n = makeName(rng, countryOf(g.country).culture, "M");
        g.headCoach = `${n.first} ${n.last}`;
      } else g.headCoach = "";
      g.coaches.head = Math.max(35, g.coaches.head - 6);
      morale(c, -5);
      return `${was} leaves. ${g.headCoach || "A new head coach"} takes over the room, and it isn't quite the same.`;
    },
  },
  {
    id: "legendcamp",
    family: "team",
    rare: true,
    cooldown: 900,
    weight: (w, c) => (c.f.pop >= 30 && c.rank !== null && (c.days === null || c.days > 20) && legendFor(w, c.f) ? 0.3 : 0),
    make: (w, rng, c) => {
      const l = legendFor(w, c.f)!;
      const cost = c.tier === "major" ? 25000 : 10000;
      return {
        subject: `${fullName(l)} offers to help`,
        from: fullName(l),
        body: `${fullName(l)}, retired and in the Hall of Fame conversation, has watched ${c.f.surname}'s last fights and wants to spend a camp in the corner: the details only a champion sees. It comes at a price.`,
        facts: [{ k: "Legacy", v: `${Math.round(l.legacy ?? 0)}` }, { k: "Record", v: recordText(l) }, { k: "Cost", v: money(cost) }],
        options: [
          { id: "yes", label: `Bring ${l.surname} in (${money(cost)})`, primary: true },
          { id: "no", label: "Thanks, but no" },
        ],
        data: { legend: l.id, cost },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const l = w.fighters[String(data.legend)];
      if (opt !== "yes" || !l) return "Maybe another time.";
      pay(w, c.f, -Number(data.cost), `A camp with ${fullName(l)}`);
      c.f.attrs.fightIQ = clamp(c.f.attrs.fightIQ + 0.35, 1, 20);
      c.f.attrs.composure = clamp(c.f.attrs.composure + 0.3, 1, 20);
      morale(c, 6);
      addPop(c.f, 1);
      addMoment(w, c.f, "life", `Spent a camp learning from ${fullName(l)}.`, l.id);
      return `${l.surname} spends three weeks in the gym. ${c.f.surname} comes out of it seeing the fight differently.`;
    },
  },
  {
    id: "gymchamp",
    family: "team",
    cooldown: 500,
    weight: (w, c) => (gymChamp(w, c) ? 1.2 : 0),
    make: (w, rng, c) => {
      const ch = gymChamp(w, c)!;
      const up = neighbourDivisions(c.f.div).up;
      return {
        subject: `${ch.surname} holds your division's belt`,
        from: coachOf(w.gyms[c.f.gym]),
        body: `${fullName(ch)}, a teammate, is the ${DIVISIONS[c.f.div].name.toLowerCase()} champion. Teammates don't fight each other here, so the road to the belt runs through a decision: move weight, move gyms, or wait.`,
        options: [
          ...(up && canMove(w, c.f, up).ok ? [{ id: "up", label: `Move up to ${DIVISIONS[up].name.toLowerCase()}`, primary: true }] : []),
          { id: "gym", label: "Look for another gym" },
          { id: "wait", label: "Wait it out" },
        ],
        data: { champ: ch.id },
      };
    },
    resolve: (w, rng, c, opt) => {
      if (opt === "up") {
        const up = neighbourDivisions(c.f.div).up;
        if (up && canMove(w, c.f, up).ok) return askFirst(c.f) ? askMove(w, c.f, up) : moveDivision(w, c.f, up);
        return "There's no division up to go to.";
      }
      if (opt === "gym") {
        morale(c, -2);
        return "Your manager starts asking around. Other gyms are on the Moves page.";
      }
      morale(c, -4);
      return "You wait. Champions don't stay champions for ever.";
    },
  },
  {
    id: "managercut",
    family: "team",
    cooldown: 600,
    weight: (w, c) => (c.fc.manager && c.f.pop >= 20 && w.career.mode === "fighter" ? 0.45 : 0),
    make: (w, rng, c) => ({
      subject: `${c.fc.manager!.person ?? c.fc.manager!.name} wants a bigger cut`,
      from: c.fc.manager!.person ?? c.fc.manager!.name,
      body: `Your manager has done well by you, and knows it: ${c.fc.manager!.cut + 2}% from now on, up from ${c.fc.manager!.cut}%, or they start returning other fighters' calls first.`,
      options: [
        { id: "yes", label: `Agree to ${c.fc.manager!.cut + 2}%`, primary: true },
        { id: "no", label: "Refuse" },
        { id: "fire", label: "Find a new manager", danger: true },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      const m = c.fc.manager;
      if (!m) return "";
      if (opt === "yes") {
        m.cut += 2;
        morale(c, 2);
        return `${m.cut}% it is. Your manager is happy.`;
      }
      if (opt === "no") {
        if (rng.chance(0.4)) {
          c.fc.manager = null;
          return "Your manager walks. The Contracts page has others.";
        }
        return "Your manager grumbles, and stays.";
      }
      c.fc.manager = null;
      return "You part ways. The Contracts page has other managers.";
    },
  },
  {
    id: "partnerleaves",
    family: "team",
    cooldown: 400,
    weight: (w, c) => {
      const fl = flagsOf(c);
      const mate = typeof fl.feud === "string" ? w.fighters[fl.feud] : undefined;
      const rg = rivalGym(w, c);
      // The UFC's institutes take only its roster.
      return mate && mate.status === "active" && mate.gym === c.f.gym && w.day - Number(fl.feudDay ?? 0) >= 30 && rg && (!isUfcPI(rg.gym) || mate.promo === "ufc") ? 1.6 : 0;
    },
    make: (w, rng, c) => {
      const mate = w.fighters[String(flagsOf(c).feud)];
      const rg = rivalGym(w, c)!;
      return {
        subject: `${mate.surname} leaves for ${rg.gym.name}`,
        from: coachOf(w.gyms[c.f.gym]),
        body: `The sparring feud never really ended. ${fullName(mate)} has packed up and joined ${rg.gym.name}, where ${fullName(rg.rival)} trains: everything ${c.f.surname} showed in those rounds goes with ${mate.sex === "F" ? "her" : "him"}.`,
        options: [
          { id: "well", label: "Wish them well", primary: true },
          { id: "callout", label: `Call ${mate.surname} out` },
        ],
        data: { mate: mate.id, gym: rg.gym.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const mate = w.fighters[String(data.mate)];
      delete flagsOf(c).feud;
      if (!mate) return "";
      mate.gym = String(data.gym);
      touchRoster(w, mate);
      if (opt === "callout") {
        addHeat(w, c.f, mate, 18, "Left for a rival's gym");
        addNews(w, { kind: "other", promo: c.f.promo ?? undefined, fighters: [c.f.id, mate.id], text: `${fullName(c.f)} on former training partner ${fullName(mate)}: "Everything ${mate.sex === "F" ? "she" : "he"} knows, ${mate.sex === "F" ? "she" : "he"} learned from me."` });
        return `The quote is everywhere. ${mate.surname} and you are rivals now.`;
      }
      morale(c, 1);
      return "Gyms change. You keep working.";
    },
  },

  // ---------- business ----------
  {
    id: "poach",
    family: "business",
    cooldown: 700,
    weight: (w, c) => ((c.f.promo === "ufc" || c.f.promo === "pfl" || c.f.promo === "one") && c.rank !== null && c.rank <= 10 && (c.f.contract?.left ?? 0) >= 2 ? 0.45 : 0),
    make: (w, rng, c) => {
      const other = c.f.promo === "ufc" ? "pfl" : "ufc";
      return {
        subject: `The ${PROMOTIONS[other].short} calls your manager`,
        from: "Your manager",
        body: `The ${PROMOTIONS[other].name} has been in touch, quietly: when the ${PROMOTIONS[c.f.promo!].short} deal is done, they'd pay a lot more. It can be used now, or kept in the drawer.`,
        options: [
          { id: "leverage", label: "Use it as leverage", primary: true },
          { id: "loyal", label: `Stay loyal to the ${PROMOTIONS[c.f.promo!].short}` },
          { id: "press", label: "Tell the press" },
        ],
        data: { other },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const other = String(data.other) as keyof typeof PROMOTIONS;
      if (opt === "leverage") {
        c.fc.leverage = w.day;
        adjustRapport(w, c.f, c.f.promo, -3, `Talked to the ${PROMOTIONS[other].short}`);
        return `The ${PROMOTIONS[c.f.promo!].short} knows there's interest. The next deal it offers will be better for it.`;
      }
      if (opt === "loyal") {
        adjustRapport(w, c.f, c.f.promo, 4, "Turned down a quiet approach from a rival");
        return "Word gets back to the matchmaker. Loyalty counts.";
      }
      addPop(c.f, 1.5);
      adjustRapport(w, c.f, c.f.promo, -6, `Told the press about the ${PROMOTIONS[other].short}'s interest`);
      addNews(w, { kind: "other", promo: c.f.promo ?? undefined, fighters: [c.f.id], text: `${fullName(c.f)} says the ${PROMOTIONS[other].short} wants to sign ${c.f.sex === "F" ? "her" : "him"}.` });
      return "The headlines are everywhere. The promotion is not amused.";
    },
  },
  {
    id: "sponsorwar",
    family: "business",
    cooldown: 400,
    weight: (w, c) => (c.f.pop >= 30 ? 0.55 : 0),
    make: (w, rng, c) => {
      const cash = Math.round((5000 + c.f.pop * c.f.pop * 12) / 1000) * 1000;
      const [a, b] = [pick(rng, ["Apex Energy", "Iron Fuel", "Northline Sportsbook", "Kinetic Water"]), pick(rng, ["Valor Apparel", "Summit Watches", "Arcadia Motors", "Ridge Outdoor"])];
      return {
        subject: "Two sponsors want you",
        from: "Your manager",
        body: `${a} and ${b} both want ${c.f.surname} for the same slot. ${a} pays more up front; ${b} is the better name to be seen with.`,
        facts: [{ k: a, v: `${money(cash)} now` }, { k: b, v: "The better look" }],
        options: [
          { id: "money", gain: true, label: `${a}: the money`, primary: true },
          { id: "brand", label: `${b}: the name` },
          { id: "both", label: "Try for both", danger: true },
        ],
        data: { cash, a, b },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const cash = Number(data.cash);
      if (opt === "money") {
        pay(w, c.f, cash, `Signing bonus, ${data.a}`, "sponsor");
        return `${data.a} wires ${money(cash)}.`;
      }
      if (opt === "brand") {
        addPop(c.f, 2);
        morale(c, 2);
        return `${data.b}'s campaign puts ${c.f.surname} on billboards. The name grows.`;
      }
      if (rng.chance(0.45)) {
        addPop(c.f, -1);
        return "Both walk when they find out about each other. A lesson in business.";
      }
      pay(w, c.f, Math.round(cash * 0.7), `Signing bonus, ${data.a}`, "sponsor");
      addPop(c.f, 1);
      return "Both sign, on smaller terms. Your manager earns the commission.";
    },
  },
  {
    id: "documentary",
    family: "business",
    cooldown: 700,
    pub: true,
    weight: (w, c) => (c.f.pop >= 35 && (c.days === null || c.days > 20) ? 0.45 : 0),
    make: (w, rng, c) => {
      const fee = Math.round((10000 + c.f.pop * 900) / 1000) * 1000;
      return {
        subject: "A documentary crew wants your camp",
        from: "Your manager",
        body: `A streaming service wants to follow ${c.f.surname} through the next camp: the cuts, the sparring, the kitchen table. ${money(fee)}, and a lot of new eyes. Cameras in the gym change the gym, though.`,
        options: [
          { id: "camp", gain: true, label: `Let them film the camp (${money(fee)})`, primary: true },
          { id: "away", gain: true, label: "Film away from the gym" },
          { id: "no", label: "No cameras" },
        ],
        data: { fee },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const fee = Number(data.fee);
      if (opt === "camp") {
        pay(w, c.f, fee, "Documentary fee");
        addPop(c.f, 2.5 * stageMul(c.f));
        sharp(c.f, -3);
        return "The crew is everywhere for six weeks. The trailer gets a million views.";
      }
      if (opt === "away") {
        pay(w, c.f, Math.round(fee / 2), "Documentary fee");
        addPop(c.f, 1 * stageMul(c.f));
        return "Interviews at home and a day at the old school. A smaller film, a quieter camp.";
      }
      return "The gym stays the gym.";
    },
  },
  {
    id: "holdout",
    family: "business",
    cooldown: 800,
    weight: (w, c) => ((c.f.promo === "ufc" || c.f.promo === "pfl" || c.f.promo === "one") && c.rank !== null && c.rank <= 5 && c.f.pop >= 45 && (c.f.contract?.left ?? 0) >= 2 && !c.inCamp ? 0.35 : 0),
    make: (w, rng, c) => ({
      subject: "Hold out for a raise?",
      from: "Your manager",
      body: `${c.f.surname} is worth more than the deal pays: ${money(c.f.contract!.show)} to show. Your manager wants to sit out until the ${PROMOTIONS[c.f.promo!].short} pays it. Promotions have blinked before; they have also let fighters sit.`,
      facts: [{ k: "Show money now", v: money(c.f.contract!.show) }, { k: "Fights left", v: String(c.f.contract!.left) }],
      options: [
        { id: "quiet", label: "Honour the deal", primary: true },
        { id: "hold", label: "Hold out", danger: true },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      const k = c.f.contract;
      if (opt === "quiet" || !k) {
        adjustRapport(w, c.f, c.f.promo, 2, "Honoured the deal");
        return "The deal is the deal. The promotion notices.";
      }
      if (rng.chance(0.55)) {
        k.show = Math.round((k.show * 1.15) / 1000) * 1000;
        k.win = Math.round((k.win * 1.15) / 1000) * 1000;
        addNews(w, { kind: "other", promo: c.f.promo ?? undefined, fighters: [c.f.id], text: `${fullName(c.f)} gets a new deal from the ${PROMOTIONS[c.f.promo!].short} after a short holdout.` });
        return `The ${PROMOTIONS[c.f.promo!].short} blinks: 15% more a fight, starting now.`;
      }
      adjustRapport(w, c.f, c.f.promo, -10, "Held out for more money");
      addPop(c.f, -1);
      return "The promotion doesn't blink, and the matchmaker remembers.";
    },
  },
  {
    id: "visa",
    family: "business",
    fightWeek: true,
    cooldown: 400,
    weight: (w, c) => {
      if (c.days === null || c.days < 3 || c.days > 6) return 0;
      const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
      const ev = b ? w.events[b.ev] : undefined;
      return ev && ev.country !== c.f.country ? 0.35 : 0;
    },
    make: (w, rng, c) => {
      const ev = w.events[w.bouts[c.f.booked!].ev];
      return {
        subject: "Visa trouble",
        from: "Your manager",
        body: `The visa for ${ev.city} is stuck in an office somewhere, ${c.days} days before ${ev.name}. An expediter can probably get it moving; the promotion could also move the fight to a later card.`,
        options: [
          { id: "pay", label: "Pay an expediter ($3,000)", primary: true },
          { id: "move", label: "Ask to move the fight" },
          { id: "out", label: "Pull out", danger: true },
        ],
      };
    },
    resolve: (w, rng, c, opt) => {
      const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
      if (!b) return "";
      if (opt === "pay") {
        pay(w, c.f, -3000, "A visa expediter");
        if (rng.chance(0.85)) return "The visa comes through two days later. On the plane.";
        return postponeBout(w, rng, b, c.f);
      }
      if (opt === "move") return postponeBout(w, rng, b, c.f);
      withdraw(w, rng, b, c.f.id, "visa problems");
      return "Out of the fight. Paperwork has ended bigger nights than this.";
    },
  },

  // ---------- the spotlight ----------
  {
    id: "badclip",
    family: "spotlight",
    cooldown: 300,
    pub: true,
    weight: (w, c) => (c.f.pop >= 20 ? 0.45 * (c.f.pers.controversy >= 13 ? 1.6 : 1) : 0),
    make: (w, rng, c) => ({
      subject: "A clip goes viral, for the wrong reasons",
      from: "Your manager",
      body: `Twelve seconds of an interview, cut to look worse than it was, and it's everywhere. Sponsors are asking what ${c.f.surname} meant.`,
      options: [
        { id: "sorry", label: "Apologise", primary: true },
        { id: "double", label: "Double down", danger: true },
        { id: "quiet", label: "Say nothing" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt === "sorry") {
        addPop(c.f, -0.3);
        morale(c, -2);
        return "A short statement, and it blows over in days.";
      }
      if (opt === "double") {
        addPop(c.f, 1.5 * stageMul(c.f));
        const mine = w.career.sponsors.filter((s) => s.fighter === c.f.id && s.until > w.day);
        if (mine.length && rng.chance(0.35)) {
          const gone = pick(rng, mine);
          gone.until = w.day;
          return `The fans love it. ${gone.brand} doesn't, and ends the deal.`;
        }
        return "The fans love it, the sponsors grumble. The clip gets another million views.";
      }
      addPop(c.f, -1);
      return "Silence. The story fades, slowly.";
    },
  },
  {
    id: "celebrity",
    family: "spotlight",
    cooldown: 500,
    pub: true,
    weight: (w, c) => (c.f.pop >= 40 ? 0.45 : 0),
    make: (w, rng, c) => {
      const who = pick(rng, ["a Hollywood actor", "a Premier League striker", "a world-famous rapper", "an NBA star", "a Formula 1 driver"]);
      return {
        subject: `${who.charAt(0).toUpperCase()}${who.slice(1)} wants to train with you`,
        from: "Your manager",
        body: `${who.charAt(0).toUpperCase()}${who.slice(1)} is a fan and wants a session in the gym, cameras and all.${c.inCamp ? " It's the middle of camp." : ""}`,
        options: [
          { id: "yes", label: "Bring them in", primary: true },
          { id: "no", label: c.inCamp ? "After the fight" : "Not interested" },
        ],
        data: { who },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      if (opt === "yes") {
        addPop(c.f, 2 * stageMul(c.f));
        morale(c, 3);
        sharp(c.f, c.inCamp ? -3 : -1);
        return `The session goes everywhere: ${data.who} and ${c.f.surname}, gloves on.`;
      }
      return "The gym stays quiet.";
    },
  },
  {
    id: "crossover",
    family: "spotlight",
    rare: true,
    cooldown: 1500,
    pub: true,
    // Now career/xsport.ts: the crossover comes with the other sports' invitations.
    weight: () => 0,
    make: (w, rng, c) => {
      const purse = Math.round((1500000 + (c.f.pop - 60) * 120000) / 100000) * 100000;
      return {
        subject: "A boxing crossover offer",
        from: "Your manager",
        body: `A boxing promoter wants ${c.f.surname} in a ring for one night, against a name: ${money(purse)}, more than most MMA careers make. The ${PROMOTIONS[c.f.promo!].short} has to agree, and ten weeks would go to it.`,
        facts: [{ k: "Purse", v: money(purse), tone: "good" }, { k: "Time out", v: "About ten weeks" }],
        options: [
          { id: "ask", label: `Ask the ${PROMOTIONS[c.f.promo!].short}`, primary: true },
          { id: "no", label: "Stay in MMA" },
        ],
        data: { purse },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      if (opt !== "ask") {
        adjustRapport(w, c.f, c.f.promo, 2, "Stayed in MMA");
        return "MMA it is. The promotion is pleased.";
      }
      const yes = rng.chance(c.f.promo === "ufc" ? 0.25 : c.f.promo === "pfl" ? 0.7 : 0.5);
      if (!yes) {
        adjustRapport(w, c.f, c.f.promo, -2, "Asked to box");
        morale(c, -3);
        return "The promotion says no. Under contract means under contract.";
      }
      const purse = Number(data.purse);
      pay(w, c.f, purse, "Boxing crossover purse");
      scheduleBoxing(w, c.f, purse);
      addPop(c.f, 4);
      c.f.susp = Math.max(c.f.susp, w.day + 70);
      c.f.suspWhy = "a boxing match";
      addMoment(w, c.f, "life", "Crossed over for one night in a boxing ring.");
      addNews(w, { kind: "other", promo: c.f.promo ?? undefined, fighters: [c.f.id], text: `${fullName(c.f)} signs for a boxing crossover: ${money(purse)} for one night.` });
      return `It's on: ${money(purse)}, and ten weeks away from MMA. The fight is on ${fmtDate(w.day + 63)}.`;
    },
  },
  {
    id: "gamecover",
    family: "spotlight",
    rare: true,
    cooldown: 3000,
    pub: true,
    weight: (w, c) => (c.f.promo === "ufc" && c.rank === 0 && c.f.pop >= 70 ? 0.25 : 0),
    make: (w, rng, c) => ({
      subject: "The video game cover",
      from: "Your manager",
      body: `The next UFC video game wants its champion on the cover: ${fullName(c.f)}, gloves up, on every shelf in the world.`,
      options: [
        { id: "yes", gain: true, label: "Do it ($250,000)", primary: true },
        { id: "no", label: "Pass" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt !== "yes") return "Somebody else gets the cover.";
      pay(w, c.f, 250000, "Video game cover");
      addPop(c.f, 3);
      addNews(w, { kind: "other", promo: "ufc", fighters: [c.f.id], text: `${fullName(c.f)} is the cover athlete of the next UFC video game.` });
      return "The cover shoot takes a day. The game sells millions.";
    },
  },
  {
    id: "awards",
    family: "spotlight",
    cooldown: 300,
    pub: true,
    weight: (w, c) => (ymd(w.day).m === 11 && c.f.pop >= 30 && (c.days === null || c.days > 14) ? 1 : 0),
    make: (w, rng, c) => ({
      subject: "Invited to the awards night",
      from: "Your manager",
      body: `The year-end awards want ${c.f.surname} in the room: a suit, a red carpet, and every camera in the sport.`,
      options: [
        { id: "go", label: "Go ($1,000 travel)", primary: true },
        { id: "skip", label: "Skip it" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt !== "go") return "A night at home.";
      pay(w, c.f, -1000, "Travel to the awards", "travel");
      addPop(c.f, 1 * stageMul(c.f));
      morale(c, 3);
      return "A good suit and a good night. The photos travel.";
    },
  },

  // ---------- life ----------
  {
    id: "baby",
    family: "life",
    cooldown: 1800,
    pub: true,
    weight: (w, c) => (ageAt(c.f.birth, w.day) >= 23 && (c.days === null || c.days > 21) ? 0.22 : 0),
    make: (w, rng, c) => ({
      subject: "A child is born",
      from: "Home",
      body: `${fullName(c.f)} is a parent: a healthy baby, a tired family, and the gym can wait a little, or not.`,
      options: [
        { id: "home", label: "Two weeks at home", primary: true },
        { id: "gym", label: "Back in the gym" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      addMoment(w, c.f, "life", "Became a parent.");
      if (opt === "home") {
        morale(c, 15);
        sharp(c.f, -6);
        tired(c.f, -20);
        return "Two weeks of no sleep and the best days of the year.";
      }
      morale(c, 6);
      return "Back in the gym on Monday, with a new reason to win.";
    },
  },
  {
    id: "wedding",
    family: "life",
    cooldown: 99999,
    pub: true,
    weight: (w, c) => (ageAt(c.f.birth, w.day) >= 24 && (c.days === null || c.days > 40) ? 0.18 : 0),
    make: (w, rng, c) => {
      const cost = c.tier === "major" ? 60000 : c.tier === "league" ? 30000 : 12000;
      return {
        subject: "Wedding plans",
        from: "Home",
        body: `${c.f.surname} is getting married. The only question left is how big.`,
        options: [
          { id: "big", label: `A big wedding (${money(cost)})`, primary: true },
          { id: "small", label: `A small one (${money(Math.round(cost / 4))})` },
          { id: "later", label: "After the next fight" },
        ],
        data: { cost },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const cost = Number(data.cost);
      if (opt === "big") {
        pay(w, c.f, -cost, "The wedding");
        morale(c, 12);
        addPop(c.f, 1);
        addMoment(w, c.f, "life", "Got married.");
        return "A day nobody forgets. The photos make the news.";
      }
      if (opt === "small") {
        pay(w, c.f, -Math.round(cost / 4), "The wedding");
        morale(c, 9);
        addMoment(w, c.f, "life", "Got married.");
        return "Family, close friends, and the best food in town.";
      }
      morale(c, -1);
      return "After the fight, then. Your partner is understanding, mostly.";
    },
  },
  {
    id: "emergency",
    family: "life",
    fightWeek: true,
    rare: true,
    cooldown: 1000,
    weight: (w, c) => (c.days !== null && c.days >= 3 && c.days <= 6 ? 0.1 : 0),
    make: (w, rng, c) => ({
      subject: "A family emergency",
      from: "Home",
      body: `A call from home in fight week: a parent is in hospital. ${c.f.surname} can be on a plane tonight, or make weight and fight.`,
      options: [
        { id: "home", label: "Go home", primary: true },
        { id: "fight", label: "Stay and fight" },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt === "home") {
        const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
        if (b) withdraw(w, rng, b, c.f.id, "a family emergency");
        morale(c, 4);
        return "On the first flight home. The promotion understands, and the fans do too.";
      }
      morale(c, -10);
      sharp(c.f, -5);
      return "Fight week goes on, with a heavy heart and a phone that never leaves the table.";
    },
  },
  {
    id: "homecard",
    family: "life",
    rare: true,
    cooldown: 2000,
    pub: true,
    weight: (w, c) => ((c.f.promo === "ufc" || c.f.promo === "pfl" || c.f.promo === "one") && c.rank !== null && c.rank <= 3 && c.f.pop >= 55 && !c.f.booked && homeEvent(w, c) ? 0.25 : 0),
    make: (w, rng, c) => {
      const ev = homeEvent(w, c)!;
      const city = homeCity(c.f);
      return {
        subject: `${ev.name} in ${city}?`,
        from: `${PROMOTIONS[c.f.promo!].short} matchmaker`,
        body: `The ${PROMOTIONS[c.f.promo!].short} wants to take ${ev.name} to a stadium in ${city}, ${countryOf(c.f.country).name}, with ${fullName(c.f)} in the main event: a homecoming nobody in the country will miss.`,
        facts: [{ k: "Card", v: `${ev.name}, ${fmtDate(ev.day)}` }, { k: "Where", v: `${city}, ${countryOf(c.f.country).name}` }],
        options: [
          { id: "yes", label: "Headline at home", primary: true },
          { id: "no", label: "Not this time" },
        ],
        // Not "ev": that key names the life event itself (answerLife reads it).
        data: { event: ev.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const ev = w.events[String(data.event)];
      if (opt !== "yes" || !ev || ev.status !== "planned") return "Maybe next year.";
      const city = homeCity(c.f);
      ev.city = city;
      ev.country = c.f.country;
      ev.venue = `${city} National Stadium`;
      flagsOf(c).homeEv = ev.id;
      addPop(c.f, 3);
      morale(c, 10);
      addNews(w, { kind: "booking", promo: ev.promo, ev: ev.id, fighters: [c.f.id], big: true, text: `${ev.name} goes to ${city}: ${fullName(c.f)} headlines at home.` });
      return `It's official: ${ev.name}, ${city}. The fight offer for that night comes from the matchmaker.`;
    },
  },
  {
    // The main event falls out in camp, and the promotion moves the player's fight to the top.
    id: "headline",
    family: "career",
    cooldown: 365,
    weight: (w, c) => (headlineSpot(w, c) ? 1.5 : 0),
    make: (w, rng, c) => {
      const s = headlineSpot(w, c);
      if (!s) return null;
      const out = w.fighters[rng.chance(0.5) ? s.main.a : s.main.b];
      const opp = w.fighters[s.b.a === c.f.id ? s.b.b : s.b.a];
      const p = PROMOTIONS[s.ev.promo];
      const rounds = roundsFor(p, false, true);
      return {
        subject: "The main event is off: headline instead?",
        from: `${p.short} matchmaker`,
        body: `${fullName(out)} is hurt in camp, and the main event of ${s.ev.name} is off. The promotion wants your fight with ${opp.surname} at the top of the card${rounds > s.b.rounds ? `: ${rounds} rounds instead of ${s.b.rounds}, ${c.days} days out` : ""}, with a quarter more money for the bigger spot.`,
        facts: [
          { k: "Card", v: s.ev.name },
          { k: "Rounds", v: rounds > s.b.rounds ? `${s.b.rounds} → ${rounds}` : String(s.b.rounds) },
          { k: "Days to go", v: String(c.days) },
        ],
        options: [
          { id: "yes", label: "Take the main event", primary: true },
          { id: "no", label: "Stay where we are" },
        ],
        data: { main: s.main.id, out: out.id, bout: s.b.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const b = w.bouts[String(data.bout)];
      const main = w.bouts[String(data.main)];
      const out = w.fighters[String(data.out)];
      const ev = b ? w.events[b.ev] : undefined;
      if (!b || !ev || b.status !== "booked") return "The fight is off anyway.";
      // The injury is real either way: the main event is gone.
      if (main && main.status === "booked" && out) {
        out.injury = makeInjury(rng, trainingInjury(rng, new Set()), w.day, "training");
        if (out.injury.until < main.day + 14) out.injury.until = main.day + 14;
        cancelBout(w, main, `${fullName(out)} withdrew (${out.injury.name.toLowerCase()})`);
      }
      if (opt !== "yes") {
        adjustRapport(w, c.f, ev.promo, -2, "Turned down the main event");
        orderCard(w, ev);
        return "The promotion finds another fight to headline. Your spot stays where it was.";
      }
      b.headline = true;
      orderCard(w, ev);
      const side = b.a === c.f.id ? "a" : "b";
      const pu = b.purses?.[side];
      if (pu) {
        pu.show = Math.round((pu.show * 1.25) / 100) * 100;
        pu.win = Math.round((pu.win * 1.25) / 100) * 100;
      }
      addPop(c.f, 2 * stageMul(c.f));
      morale(c, 6);
      adjustRapport(w, c.f, ev.promo, 3, "Stepped up to headline");
      const opp = w.fighters[side === "a" ? b.b : b.a];
      addNews(w, { kind: "booking", promo: ev.promo, ev: ev.id, fighters: [c.f.id, opp.id], big: PROMOTIONS[ev.promo].tier === "major", text: `${fullName(c.f)} vs. ${fullName(opp)} is the new main event of ${ev.name}, after ${fullName(out)} withdrew.` });
      return `You're the main event: ${b.rounds} rounds${pu ? `, ${money(pu.show)} to show` : ""}. The camp should know it's five-round cardio now.`;
    },
  },
  {
    // A split decision lost: the team can appeal to the commission. It rarely works.
    id: "appeal",
    family: "career",
    cooldown: 120,
    weight: (w, c) => {
      const b = c.last;
      if (!b?.res || w.day - b.day > 14 || c.tier === "amateur") return 0;
      return b.res.winner && b.res.winner !== (b.a === c.f.id ? "a" : "b") && b.res.verdict === "split" ? 3 : 0;
    },
    make: (w, rng, c) => {
      const b = c.last!;
      const opp = w.fighters[b.a === c.f.id ? b.b : b.a];
      const fee = appealFee(c.tier);
      return {
        subject: "Appeal the split decision?",
        from: "Your manager",
        body: `The split decision to ${opp.surname} still stings, and plenty of media scorecards had it for you. The team can file an appeal with the athletic commission. Be honest about it: commissions almost never change a judgement call. They step in for a clear mistake, such as a scorecard added up wrong.`,
        facts: [{ k: "Judges", v: (b.res!.cards ?? []).map(([x, y]) => `${x}-${y}`).join(", ") || "-" }, ...(w.career.mode === "fighter" ? [{ k: "Lawyer and filing", v: money(fee) }] : [])],
        options: [
          { id: "appeal", label: w.career.mode === "fighter" ? `File the appeal (${money(fee)})` : "File the appeal", primary: true },
          { id: "loud", label: "Say it on every podcast" },
          { id: "accept", label: "Accept it and move on" },
        ],
        data: { bout: b.id, opp: opp.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const b = w.bouts[String(data.bout)];
      const opp = w.fighters[String(data.opp)];
      if (opt === "appeal" && b) {
        pay(w, c.f, -appealFee(c.tier), "Appeal to the athletic commission", "fine");
        if (rng.chance(0.1) && toNoContest(w, b, "Changed to a no contest on appeal: a scoring error")) {
          morale(c, 8);
          addNews(w, { kind: "result", promo: b.promo, fighters: [c.f.id, opp?.id ?? ""].filter(Boolean), text: `The athletic commission finds an error on a scorecard: ${fullName(c.f)}'s split decision loss${opp ? ` to ${fullName(opp)}` : ""} becomes a no contest.` });
          return "The commission finds a mistake on one card. The loss comes off the record: it's a no contest now.";
        }
        morale(c, -2);
        return "The commission upholds the result. The judges saw what they saw.";
      }
      if (opt === "loud") {
        addPop(c.f, 0.6);
        if (opp) addHeat(w, c.f, opp, 8, "Called the decision a robbery");
        adjustRapport(w, c.f, c.f.promo, -2, "Complained about the judging");
        return "The fans who agree share every clip. The promotion would rather you didn't.";
      }
      adjustRapport(w, c.f, c.f.promo, 1, "Took a close loss well");
      return "On to the next one. The promotion respects it.";
    },
  },
  {
    // A teammate's video shows the game plan on the whiteboard.
    id: "leak",
    family: "team",
    cooldown: 300,
    weight: (w, c) => (c.inCamp && c.days !== null && c.days >= 10 && c.days <= 35 && c.tier !== "amateur" && freshMates(w, c).length > 0 ? 0.7 : 0),
    make: (w, rng, c) => {
      const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
      if (!b) return null;
      const mate = pick(rng, freshMates(w, c));
      const opp = w.fighters[b.a === c.f.id ? b.b : b.a];
      return {
        subject: "The game plan is out",
        from: w.gyms[c.f.gym]?.headCoach || "Head coach",
        body: `${fullName(mate)} posted a clip from this morning's session. Behind you, on the whiteboard, is the whole game plan for ${opp.surname}. It was up for an hour before anyone noticed; you have to assume ${opp.surname}'s team has seen it.`,
        options: [
          { id: "change", label: "Change the game plan", primary: true },
          { id: "keep", label: "Keep it: it still works" },
          { id: "feed", label: "Post a fake plan on purpose" },
        ],
        data: { mate: mate.id, bout: b.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const b = w.bouts[String(data.bout)];
      if (!b || b.status !== "booked") return "The fight is off anyway.";
      const theirs = b.a === c.f.id ? "b" : "a";
      const edge = (d: number) => (b.mprep = { ...(b.mprep ?? {}), [theirs]: (b.mprep?.[theirs] ?? 0) + d });
      if (opt === "change") {
        const camp = c.fc.camp;
        if (camp) camp.study = Math.round(camp.study * 0.6 * 100) / 100;
        sharp(c.f, -1);
        return "A new plan, and some of the film work done again. Nothing they saw will help them.";
      }
      if (opt === "keep") {
        edge(0.04);
        return "Same plan. They know what's coming; the question is whether they can stop it.";
      }
      if (rng.chance(0.5)) {
        edge(-0.03);
        return "They bite: word is their camp has changed its sparring partners.";
      }
      edge(0.03);
      return "Nobody believes it, and now everyone knows the first clip was real.";
    },
  },
  {
    // A loss on a last chance, and the promotion offers to keep the fighter on less money (career/job.ts).
    id: "paycut",
    family: "career",
    cooldown: 0,
    weight: () => 0,
    make: () => null,
    resolve: (w, rng, c, opt) => {
      const k = c.f.contract;
      if (opt === "take" && k && c.f.promo) {
        k.show = Math.round((k.show * 0.75) / 100) * 100;
        k.win = Math.round((k.win * 0.75) / 100) * 100;
        morale(c, -4);
        return "You stay, on less money. The next fight is still the one that keeps the job.";
      }
      if (c.f.promo) cutPlayer(w, c.f, "turned down a pay cut");
      return "You walk away. Free agency: the other promotions are a phone call away.";
    },
  },
  {
    // A fixer. Betting on the lower cards draws them: the UFC and the Nevada commission
    // investigated a fight in 2022 over suspicious money. Reporting it is the only right answer;
    // saying nothing can come back when the investigators find the phone.
    id: "fixer",
    family: "career",
    cooldown: 1500,
    weight: (w, c) => {
      const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
      if (!b || c.days === null || c.days < 12 || c.days > 60 || b.am || b.rtu || b.order === 0 || isBeltFight(b)) return 0;
      const tier = PROMOTIONS[b.promo].tier;
      return tier === "major" || tier === "league" || tier === "regional" ? 0.22 : 0;
    },
    make: (w, rng, c) => {
      const b = w.bouts[c.f.booked!];
      const opp = w.fighters[b.a === c.f.id ? b.b : b.a];
      const tier = PROMOTIONS[b.promo].tier;
      const amount = Math.round(((tier === "major" ? 40000 : tier === "league" ? 25000 : 8000) * (0.8 + rng.next() * 0.5)) / 1000) * 1000;
      const short = PROMOTIONS[b.promo].short;
      return {
        subject: "A message from a number nobody knows",
        from: "Unknown number",
        body: `${money(amount)} in cash to lose to ${opp.surname}: "inside the first round, nobody gets hurt, nobody finds out." It came to ${c.f.first}'s own phone. Fixing a fight is a crime almost everywhere the ${short} runs cards, and the betting companies flag strange money on a fight within hours.`,
        facts: [
          { k: "Offer", v: money(amount), tone: "bad" },
          { k: "Fight in", v: `${c.days} days` },
        ],
        options: [
          { id: "report", label: `Report it to the ${short}`, primary: true },
          { id: "block", label: "Block the number and say nothing" },
        ],
        data: { promo: b.promo, opp: opp.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const promo = String(data.promo) as Fighter["promo"];
      const short = promo ? PROMOTIONS[promo].short : "promotion";
      if (opt === "report") {
        adjustRapport(w, c.f, promo, 2, "Reported an approach to fix a fight");
        morale(c, -1);
        addNews(w, { kind: "other", promo: promo ?? undefined, text: `The ${short} has passed an approach to fix one of its fights to the authorities. The fighter who reported it is not named.` });
        return "The integrity team keeps the phone for an afternoon and says thank you. The fight goes ahead, and somebody else is about to have a very bad month.";
      }
      return "Blocked. The fight goes ahead, and the message sits in a phone somewhere.";
    },
  },
  {
    // Trouble on a night out: a drunk man with his friends filming. Walking away is free.
    id: "barfight",
    family: "spotlight",
    cooldown: 400,
    pub: true,
    weight: (w, c) => (c.f.pop >= 15 ? 0.5 + c.f.pers.controversy / 60 : 0),
    make: (w, rng, c) => ({
      subject: "Trouble outside a restaurant",
      from: "Your phone",
      body: `A man who has had a few too many follows ${c.f.first} out of a restaurant in ${homeCity(c.f)}, shouting that he could take ${c.f.sex === "F" ? "her" : "him"}, easy. His friends have their phones out, waiting for something to happen.`,
      options: [
        { id: "walk", label: "Walk away", primary: true },
        { id: "photo", label: "Laugh it off and take a picture with him" },
        { id: "floor", label: "Put him on the floor", danger: true },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      const tm = stageMul(c.f);
      if (opt === "walk") {
        if (rng.chance(0.5)) {
          addPop(c.f, 0.6 * tm);
          return `The clip of ${c.f.surname} walking off, smiling, gets more views than the friends hoped. "Class," says the comments section.`;
        }
        return "A walk to the car, and nobody posts anything. That's how it should be.";
      }
      if (opt === "photo") {
        addPop(c.f, 1 * tm);
        morale(c, 1);
        return "The picture of the two of you, arm in arm, does the rounds. He's a fan now, apparently.";
      }
      if (rng.chance(0.55)) {
        const fine = c.tier === "major" ? 12000 : c.tier === "league" ? 8000 : 3000;
        pay(w, c.f, -fine, "Legal fees: a street fight on video", "fine");
        adjustRapport(w, c.f, c.f.promo, -2, "A street fight on video");
        addPop(c.f, -1);
        morale(c, -2);
        if (c.f.pop >= 30) addNews(w, { kind: "other", promo: c.f.promo ?? undefined, fighters: [c.f.id], text: `Police want to speak to ${fullName(c.f)} after a scuffle outside a restaurant in ${homeCity(c.f)} was filmed.` });
        return `One move and he's on the pavement, and it's online before you reach the car. The police want a statement, the lawyer wants ${money(fine)}, and the promotion wants a word.`;
      }
      addPop(c.f, 1.2 * tm);
      return "One move and he's on the pavement. He doesn't press charges, and half the internet loves it. The other half doesn't.";
    },
  },
  {
    // The gym is shut: a burst pipe, a fire in the wiring, a landlord who wants the rent.
    id: "gymshut",
    family: "team",
    cooldown: 700,
    weight: (w, c) => (w.gyms[c.f.gym] ? (c.inCamp ? 0.5 : 0.35) : 0),
    make: (w, rng, c) => {
      const g = w.gyms[c.f.gym];
      const cause = pick(rng, ["A burst pipe floods the mats overnight", "A fire in the wiring of the changing rooms (nobody hurt)", ...(g.owner ? [] : ["The landlord locks the doors over a rent dispute"])]);
      const guest = c.tier === "major" ? 1200 : c.tier === "league" ? 900 : 500;
      const rent = guest * 4;
      return {
        subject: `${g.name} is shut`,
        from: coachOf(g),
        body: `${cause} at ${g.name}, and the gym is shut for about two weeks while it's sorted out.${c.inCamp ? ` ${c.days} days to the fight, and camp can't stop.` : ""}`,
        facts: [
          { k: "Shut for", v: "About two weeks", tone: "warn" },
          ...(c.inCamp ? [{ k: "Fight in", v: `${c.days} days` }] : []),
        ],
        options: [
          { id: "guest", label: `Train at a friendly gym across town (${money(guest)})`, primary: true },
          { id: "rent", label: `Rent a space and bring the whole team (${money(rent)})` },
          { id: "home", label: "Train at home: roadwork and the bag in the garage" },
        ],
        data: { guest, rent },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      if (opt === "guest") {
        pay(w, c.f, -Number(data.guest), "Mat fees at another gym");
        sharp(c.f, -1);
        if (rng.chance(0.35)) {
          morale(c, 2);
          return "Two weeks as a guest, and a couple of new sparring partners who want to keep in touch. Not a bad fortnight.";
        }
        return "Two weeks on someone else's mats. Different faces, the same work.";
      }
      if (opt === "rent") {
        pay(w, c.f, -Number(data.rent), "A rented space while the gym is shut");
        teamTrust(w, c.f, 1, "Kept the team together while the gym was shut");
        return "A warehouse with borrowed mats and the whole team in it. The work doesn't miss a day.";
      }
      sharp(c.f, c.inCamp ? -5 : -3);
      tired(c.f, -10);
      morale(c, -1);
      return "Roadwork at dawn and the bag in the garage. Rested, but nobody to spar with for two weeks.";
    },
  },
  {
    // A week of seminars abroad: how fighters off the big cards pay the bills.
    id: "seminar",
    family: "business",
    cooldown: 300,
    weight: (w, c) => (c.f.pop >= 20 && (c.days === null || c.days > 50) ? 0.7 : 0),
    make: (w, rng, c) => {
      const where = pick(rng, ["Poland and Germany", "Japan", "Australia", "the Gulf", "Scandinavia", "Ireland and the UK", "Brazil", "Mexico", "South Korea", "Canada"]);
      const fee = Math.round((2500 + c.f.pop * 120) / 100) * 100;
      const half = Math.round((fee * 0.45) / 100) * 100;
      return {
        subject: "A seminar tour",
        from: "Your manager",
        body: `Gyms in ${where} want ${c.f.surname} for a week of seminars: two hours a night on the mats, then photos and signed gloves. ${money(fee)}, with flights and hotels paid. A week of airports, though, and nobody to train with.`,
        facts: [{ k: "Fee", v: money(fee), tone: "good" }],
        options: [
          { id: "go", gain: true, label: `Do the whole tour (${money(fee)})`, primary: true },
          { id: "short", gain: true, label: `Three nights only (${money(half)})` },
          { id: "no", label: "Stay home and train" },
        ],
        data: { fee, half, where },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const tm = stageMul(c.f);
      if (opt === "go") {
        pay(w, c.f, Number(data.fee), "Seminar tour");
        addPop(c.f, 1 * tm);
        tired(c.f, 12);
        sharp(c.f, -3);
        morale(c, 1);
        return `A week of strangers' mats, airport coffee and kids asking for pictures. Tired, paid, and a name in ${data.where} now.`;
      }
      if (opt === "short") {
        pay(w, c.f, Number(data.half), "Seminars, three nights");
        addPop(c.f, 0.4 * tm);
        tired(c.f, 5);
        sharp(c.f, -1);
        return "Three nights, three gyms, and home before the legs notice.";
      }
      return "The gym it is.";
    },
  },
  {
    // A hacked account: a fake giveaway, or insults at someone in the division.
    id: "hacked",
    family: "spotlight",
    cooldown: 900,
    pub: true,
    weight: (w, c) => (c.f.pop >= 15 ? 0.5 : 0),
    make: (w, rng, c): Made => {
      const t = calloutTargets(w, c.f)[0];
      const fans = compact(followers(c.f.pop));
      if (t && rng.chance(0.6))
        return {
          subject: "Somebody got into your accounts",
          from: "Your manager",
          body: `Somebody got into ${c.f.surname}'s accounts overnight and posted a string of insults at ${fullName(t)}, ${t.sex === "F" ? "her" : "his"} team and ${t.sex === "F" ? "her" : "his"} family. ${t.surname} has seen them. So have ${fans} followers.`,
          options: [
            { id: "sorry", label: `Get the account back and apologise to ${t.surname}`, primary: true },
            { id: "own", label: "Say you meant every word" },
            { id: "joke", label: "Make a joke of it" },
          ],
          data: { kind: "insult", t: t.id },
        };
      const refund = Math.round((800 + c.f.pop * 60) / 100) * 100;
      return {
        subject: "Somebody got into your accounts",
        from: "Your manager",
        body: `Somebody got into ${c.f.surname}'s accounts overnight and posted a "giveaway": send money, get double back. ${fans} followers saw it before the platform took it down, and some of them sent money.`,
        options: [
          { id: "sorry", label: "Get the account back and warn the fans", primary: true },
          ...(w.career.mode === "fighter" ? [{ id: "refund", label: `Pay back the fans who lost money (${money(refund)})` }] : []),
          { id: "joke", label: "Make a joke of it" },
        ],
        data: { kind: "scam", refund },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const tm = stageMul(c.f);
      const t = typeof data.t === "string" ? w.fighters[data.t] : undefined;
      if (opt === "sorry") {
        addPop(c.f, -0.2);
        morale(c, -1);
        if (t) {
          addHeat(w, c.f, t, -5);
          return `Back in control by lunchtime. ${t.surname} accepts the apology, more or less.`;
        }
        return "Back in control by lunchtime, with a warning pinned to the top: no giveaways, ever.";
      }
      if (opt === "own" && t) {
        addHeat(w, c.f, t, 18, "Hacked posts, owned");
        addPop(c.f, 1.5 * tm);
        if (t.div === c.f.div && t.promo === c.f.promo) c.fc.callout = { target: t.id, until: w.day + 200 };
        addMoment(w, c.f, "callout", `Stood by insults a hacker posted at ${t.surname}.`, t.id);
        return `"I meant every word." A hacker started a feud with ${t.surname}, and you kept it going. ${t.surname}'s team is furious, and the matchmaker is interested.`;
      }
      if (opt === "refund") {
        pay(w, c.f, -Number(data.refund), "Paid back fans after a hacked account");
        addPop(c.f, 1 * tm);
        morale(c, 1);
        return "Every fan who lost money gets it back, out of your pocket. The story becomes the refund, not the hack.";
      }
      if (rng.chance(0.6)) {
        addPop(c.f, 0.8 * tm);
        return `The joke lands: a video interrogating the cat about the password. ${t ? `Even ${t.surname} laughs.` : "Even the fans who lost money laugh, mostly."}`;
      }
      addPop(c.f, -0.5);
      return t ? "Half the internet decides the posts were real and the joke is a cover." : "Some fans lost real money, and they aren't laughing.";
    },
  },
  {
    // "Natural or not?": a big YouTube channel puts photos side by side. The extra tests a clean
    // fighter can sign up for are the answer, unless the untested supplement is still in the blood.
    id: "pedclaim",
    family: "spotlight",
    cooldown: 900,
    pub: true,
    weight: (w, c) => ((c.f.promo === "ufc" || c.f.promo === "pfl" || c.f.promo === "one") && c.f.pop >= 20 ? 0.4 : 0),
    make: (w, rng, c) => {
      const cost = 3000;
      const tainted = (c.fc.tainted ?? 0) > w.day;
      return {
        subject: `"${c.f.surname}: natural or not?"`,
        from: "Your manager",
        body: `A YouTube channel with millions of subscribers has put photos of ${c.f.surname} from two years ago next to ones from last month, and asks whether the change came from the gym or a needle. It's the most-watched MMA video of the week. The ${PROMOTIONS[c.f.promo!].short}'s testers can be joined by extra, independent tests, at the fighter's own cost, with every result published.`,
        facts: [
          { k: "Extra tests", v: `${money(cost)}, six months` },
          ...(tainted ? [{ k: "The supplement", v: "Still in the blood", tone: "bad" as const }] : []),
        ],
        options: [
          { id: "test", label: `Sign up for extra tests (${money(cost)})`, primary: !tainted, hint: tainted ? `${money(cost)}. A 50% chance the untested supplement shows up: a failed test and a suspension. Otherwise popularity and morale up.` : undefined },
          { id: "fire", label: "Fire back in a video of your own" },
          { id: "quiet", label: "Say nothing", primary: tainted },
        ],
        data: { cost },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const tm = stageMul(c.f);
      if (opt === "test") {
        pay(w, c.f, -Number(data.cost), "Independent drug tests");
        if ((c.fc.tainted ?? 0) > w.day && rng.chance(0.5)) {
          c.fc.tainted = undefined;
          positiveTest(w, rng, c.f, "the supplement nobody had checked, found by the extra tests");
          return "The extra tests find what the random ones never did.";
        }
        addPop(c.f, 1.5 * tm);
        morale(c, 2);
        return "Six months of extra tests, every result published, every one clean. The video quietly comes down.";
      }
      if (opt === "fire") {
        addPop(c.f, 0.8 * tm);
        if (rng.chance(0.4)) {
          addPop(c.f, -0.6);
          return "The reply gets more views than the original, which is exactly what the channel wanted. Round two is already online.";
        }
        return "A good reply: the training footage, the diet, the blood tests from the last fight. The comments turn.";
      }
      addPop(c.f, -0.4);
      return "Silence. Most people forget it in a week; some read it as an answer.";
    },
  },
  {
    // Burnout: not sleeping, training like it's a job. A sports psychologist is the modern answer.
    id: "burnout",
    family: "life",
    cooldown: 500,
    weight: (w, c) => (c.f.streak <= -2 || c.f.morale < 40 || c.f.fatigue > 70 ? 0.6 : 0.12),
    make: (w, rng, c) => ({
      subject: "The nights are long lately",
      from: coachOf(w.gyms[c.f.gym]),
      body: `${c.f.first} hasn't been sleeping. Training has started to feel like a job: late to sessions, quiet in the changing room, the phone off. Nobody can point to anything wrong, and that's what worries the coaches.`,
      facts: [{ k: "Morale", v: String(Math.round(c.f.morale)), tone: c.f.morale < 40 ? "bad" : undefined }],
      options: [
        { id: "psych", label: "See a sports psychologist ($1,500)", primary: true },
        { id: "rest", label: "A week away from the gym" },
        { id: "push", label: "Train through it", danger: true },
      ],
    }),
    resolve: (w, rng, c, opt) => {
      if (opt === "psych") {
        pay(w, c.f, -1500, "Sports psychologist");
        morale(c, 5);
        c.f.attrs.composure = clamp(c.f.attrs.composure + 0.2, 1, 20);
        return "Two sessions a week. Nothing dramatic, but the sleep comes back, and so does the hunger.";
      }
      if (opt === "rest") {
        tired(c.f, -25);
        sharp(c.f, -3);
        morale(c, 3);
        return "A week by the sea with the phone off. The gym looks different when you walk back in.";
      }
      if (rng.chance(0.45)) {
        morale(c, 1);
        return "The grind works this time: a good week of sparring, and the head lifts.";
      }
      morale(c, -4);
      sharp(c.f, -2);
      return "It gets worse before it gets better. The coaches send you home twice.";
    },
  },
  {
    // A fight at altitude (Mexico City, Denver, Bogotá) or across the world: how to arrive.
    id: "travel",
    family: "body",
    cooldown: 200,
    weight: (w, c) => {
      const x = tripOf(w, c);
      return !x ? 0 : x.high ? 1.4 : 0.45;
    },
    make: (w, rng, c): Made => {
      const x = tripOf(w, c)!;
      const town = x.ev.city.split(",")[0];
      const early = c.tier === "major" ? 6000 : c.tier === "league" ? 4500 : c.tier === "regional" ? 2500 : 1500;
      const camp = Math.ceil(c.days! / 7) * 1500;
      if (x.high)
        return {
          subject: `${town} is ${metres(x.high)} up`,
          from: coachOf(w.gyms[c.f.gym]),
          body: `The fight is in ${town}, ${metres(x.high)} above sea level. The air is thinner up there: the gas tank empties sooner, and a third round feels like a fifth. Fighters who live at altitude don't notice. Everyone else has to choose how to get ready.`,
          facts: [
            { k: "Altitude", v: metres(x.high), tone: "warn" },
            { k: "Fight in", v: `${c.days} days` },
          ],
          options: [
            { id: "early", label: `Fly out two weeks early (${money(early)})`, primary: true },
            { id: "camp", label: `Finish camp at altitude (${money(camp)})` },
            { id: "usual", label: "Fly in for fight week, as usual" },
          ],
          data: { bout: x.b.id, early, camp, high: x.high },
        };
      return {
        subject: "The fight is on the other side of the world",
        from: coachOf(w.gyms[c.f.gym]),
        body: `The fight is in ${town}, ${countryOf(x.ev.country).name}: a long flight, and a body clock turned upside down. Arrive in fight week and the body is still on home time on the night. Arriving early costs a fortnight of hotels.`,
        facts: [{ k: "Fight in", v: `${c.days} days` }],
        options: [
          { id: "early", label: `Fly out ten days early (${money(early)})`, primary: true },
          { id: "usual", label: "Fly in for fight week, as usual" },
        ],
        data: { bout: x.b.id, early, high: 0 },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const b = w.bouts[String(data.bout)];
      if (!b || b.status !== "booked") return "The fight is off anyway.";
      const opp = w.fighters[b.a === c.f.id ? b.b : b.a];
      const high = Number(data.high) > 0;
      // The opponent has the same air to breathe, unless they live up there.
      if (opp && !opp.ctrl && (high ? !altitudeOf(opp.hometown) : opp.country !== w.events[b.ev]?.country)) nightPrep(b, opp, high ? -0.02 : -0.01);
      if (opt === "early") {
        pay(w, c.f, -Number(data.early), high ? "Two weeks at altitude before the fight" : "Ten days early for the fight", "travel");
        nightPrep(b, c.f, high ? -0.01 : 0);
        return high ? "Two weeks of walks, light pads and headaches that fade. By fight week the lungs have mostly caught up." : "Ten days in the time zone. By fight night, the body knows what day it is.";
      }
      if (opt === "camp") {
        pay(w, c.f, -Number(data.camp), "Altitude camp for an altitude fight", "travel");
        tired(c.f, 6);
        return "The rest of camp up in the mountains. Hard sessions in thin air, and the fight will feel easier for it.";
      }
      nightPrep(b, c.f, high ? -0.05 : -0.03);
      return high ? "Fight week, as usual. The third round will tell whether it mattered." : "Fight week, as usual. Sleep will come when it comes.";
    },
  },
  {
    // Floods back home: the town where it started needs help.
    id: "homeflood",
    family: "life",
    cooldown: 1500,
    weight: () => 0.22,
    make: (w, rng, c) => {
      const amount = Math.max(2000, Math.round((2000 + c.f.pop * 150) / 100) * 100);
      return {
        subject: `Floods in ${c.f.hometown}`,
        from: "Family",
        body: `Heavy floods have hit ${c.f.hometown}. Streets under water, families out of their homes, and ${c.f.first}'s phone hasn't stopped: relatives, old friends, the school where it all started.${c.inCamp ? ` ${c.days} days to the fight.` : ""}`,
        options: [
          { id: "send", label: `Send money home (${money(amount)})`, primary: true },
          { id: "go", label: "Go home for a week and help" },
          { id: "auction", label: "Auction the fight gear for the relief fund" },
        ],
        data: { amount },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const tm = stageMul(c.f);
      if (opt === "send") {
        pay(w, c.f, -Number(data.amount), `Flood relief in ${c.f.hometown}`);
        morale(c, 2);
        addPop(c.f, 0.4);
        return "The money goes to the families who lost the most. The local paper runs the story.";
      }
      if (opt === "go") {
        sharp(c.f, c.inCamp ? -4 : -2);
        morale(c, 4);
        addPop(c.f, 0.8 * tm);
        return "A week in boots, carrying furniture out of houses. The town sees you there, not on a screen.";
      }
      addPop(c.f, 0.9 * tm);
      morale(c, 2);
      return "The gloves and shorts from the last fight go for more than anyone expected. Every cent goes home.";
    },
  },
];

/**
 * What each answer does, in a line under the choice: the cost, the chances and what can go
 * wrong, read from the event's own outcome above (so a change there should be made here too).
 */
const pct = (p: number) => `${Math.round(p * 100)}%`;
const HINTS: Record<string, (c: Ctx) => Record<string, string>> = {
  supplement: () => ({
    test: "$400. A 50% chance the lab finds something banned; either way, nothing is risked.",
    take: "A little faster recovery, but for four months any random test can come back positive.",
    no: "Nothing gained, nothing risked.",
  }),
  fans: (c) => ({
    go: `Popularity and morale up${c.inCamp ? "; a little tiring in camp" : ""}.`,
    glove: "$200. A little popularity.",
    no: c.f.pop >= 40 ? "A small popularity dip: big names are expected to show up." : "Nothing changes.",
  }),
  hospital: () => ({ visit: "The most popularity and morale; a little sharpness lost.", donate: "Popularity and morale, no time out of the gym.", no: "Nothing changes." }),
  sparclash: () => ({
    talk: "Morale down a touch. The safest way out.",
    spar: "A 12% chance of a cut or bruised ribs; otherwise sharper and happier. Starts a feud.",
    coach: "Morale up a touch. Quietly sorted.",
    leave: "Morale down; starts a feud. Other gyms are on the Moves page.",
  }),
  matediv: () => ({ never: "Morale up, a little popularity.", business: "Popularity up, morale down; rivalry heat with the teammate.", later: "A little popularity. The question comes back." }),
  cageside: (c) => ({
    go: `Travel paid by you, popularity up, a little tiring.${c.rank !== null && c.rank > 0 && c.rank <= 5 ? " A title contender may be called into the cage." : ""}`,
    no: "Nothing changes.",
  }),
  champface: (c) => {
    const top = c.rank !== null && c.rank > 0 && c.rank <= 3;
    return {
      in: `Big popularity and heat. ${pct(top ? 0.45 : 0.12)} chance the promotion makes you next for the belt.`,
      calm: `Popularity and some heat. ${pct(top ? 0.35 : 0.12)} chance you're named next.`,
      sit: "A small popularity dip.",
    };
  },
  viral: () => ({ post: "Calls out a fighter while the clip is hot: popularity and heat.", thank: "Popularity and morale up.", merch: "Money from T-shirt sales, a little popularity." }),
  podcast: (c) => ({
    open: `The most popularity. ${pct(0.22 + c.f.pers.controversy / 80)} chance something lands badly: heat with a rival, or a dip.`,
    safe: "Some popularity, no risk.",
    no: "Nothing changes.",
  }),
  shadysponsor: () => ({ take: "The money now. A 30% chance of a fan backlash (popularity down).", no: "Morale up a touch." }),
  sparscare: () => ({
    scan: "$800. A 20% chance it finds a sprain, caught early; otherwise back to work.",
    push: "A 45% chance the knee gives way: a torn MCL. Otherwise a little sharper.",
    rest: "Sharpness down, fatigue down. No injury risk.",
  }),
  cutwarning: () => ({ specialist: "Better nutrition for the rest of the camp: the safest cut.", diet: "Cut early: hungrier and a little less sharp, but on schedule.", ignore: "A late, hard cut, and a much bigger chance of a cut gone wrong in fight week." }),
  family: () => ({ home: "$900 flights. Morale up, a little sharpness lost.", stay: "Morale down a lot." }),
  aicallout: () => ({ accept: "Heat and a little popularity. The matchmaker may book it, if you're in the same promotion and division.", fire: "More heat and popularity, and it may make the news.", ignore: "A little heat. Fans call it ducking unless you're ranked above them." }),
  robbery: () => ({ rematch: "Popularity up, heat down. The matchmaker may book the rematch.", stand: "Popularity down a touch, heat up.", quiet: "A small popularity dip. It blows over." }),
  hometown: () => ({ go: "Big popularity and morale; a little sharpness lost.", later: "Morale down a touch." }),
  film: (c) => ({ take: `${money(Math.round(c.f.pop * 1000))} and a lot of popularity; two weeks out of the gym (sharpness down, rested).`, no: "Morale up a touch." }),
  staph: (c) => ({
    rest: "$300. Sharpness down, rested. The fight is safe.",
    train: c.days !== null ? "A 30% chance it spreads and the fight is off; otherwise a little sharper." : "A 30% chance it spreads; otherwise a little sharper.",
    out: "The fight is off. Morale down.",
  }),
  cuthospital: () => ({ up: "Moves up a division for good: no more cuts like this.", nutrition: "Hires a nutritionist for every cut from now on.", smarter: "Nothing else changes. The fight is off whichever you pick." }),
  flu: () => ({ doctor: "$1,500. Sharpness down a little; fights close to best.", fight: "Sharpness down a lot and tired on the night.", out: "The fight is off." }),
  concussion: () => ({ rest: "Sharpness and morale down. The safe choice.", specialist: "$2,000. Back to contact in ten days; less sharpness lost.", spar: "A little sharper, but the chin takes permanent damage." }),
  oldtear: () => ({ after: "Fights as booked; the surgery question comes back after.", now: "The fight is off; about two months out for surgery." }),
  fixafter: () => ({ fix: "About two months out, then good as new.", wait: "No time off, but takedowns and clinch control drop for good." }),
  coachoffer: () => ({ pay: "Pay to keep the head coach. Morale up.", go: "The gym's head coach gets weaker. Morale down." }),
  legendcamp: () => ({ yes: "Fight IQ and composure up for good, morale and popularity up.", no: "Nothing changes." }),
  gymchamp: () => ({ up: "Moves up a division, away from the teammate.", gym: "Morale down. Other gyms are on the Moves page.", wait: "Morale down. The belt changes hands sooner or later." }),
  managercut: () => ({ yes: "Your manager takes 2% more of every purse. Morale up a touch.", no: "A 40% chance your manager walks.", fire: "No manager until you sign a new one." }),
  partnerleaves: () => ({ well: "Morale up a touch.", callout: "Big heat: the old partner is a rival now, and it makes the news." }),
  poach: () => ({ leverage: "The next contract offer comes in higher. The promotion likes you a little less.", loyal: "The promotion likes you more.", press: "Popularity up; the promotion likes you a lot less." }),
  sponsorwar: () => ({ money: "The cash now.", brand: "Popularity and morale up, no money.", both: "A 45% chance both walk (popularity down); otherwise 70% of the cash and some popularity." }),
  documentary: () => ({ camp: "The full fee and a lot of popularity; the camp loses a little sharpness.", away: "Half the fee, some popularity, a quiet camp.", no: "Nothing changes." }),
  holdout: () => ({ quiet: "The promotion likes you more.", hold: "A 55% chance of 15% more a fight from now on; otherwise the promotion likes you a lot less and popularity dips." }),
  visa: () => ({ pay: "$3,000. An 85% chance it comes through; otherwise the fight moves to a later card.", move: "The fight moves to a later card.", out: "The fight is off." }),
  badclip: () => ({ sorry: "A small popularity and morale dip. It blows over.", double: "Popularity up, but a 35% chance a sponsor drops you.", quiet: "Popularity down." }),
  celebrity: (c) => ({ yes: `Popularity and morale up; ${c.inCamp ? "a little sharpness lost mid-camp" : "a day out of training"}.`, no: "Nothing changes." }),
  gamecover: () => ({ yes: "$250,000 and a lot of popularity.", no: "Nothing changes." }),
  awards: () => ({ go: "$1,000 travel. Popularity and morale up.", skip: "Nothing changes." }),
  baby: () => ({ home: "Morale up a lot, rested; sharpness down.", gym: "Morale up; no time lost." }),
  wedding: () => ({ big: "Morale and popularity up the most.", small: "Morale up, a quarter of the cost.", later: "Morale down a touch. It comes back." }),
  emergency: () => ({ home: "The fight is off. Morale up: the fans understand.", fight: "Fights as booked, but morale down a lot and a little less sharp." }),
  homecard: () => ({ yes: "The card moves to your country: popularity and morale up a lot.", no: "Nothing changes." }),
  headline: () => ({ yes: "Main event: purse up a quarter, popularity, and five rounds if it wasn't already.", no: "The promotion likes you a little less." }),
  appeal: () => ({ appeal: "The fee is spent either way. A 10% chance the commission finds a mistake and the loss becomes a no contest.", loud: "A little popularity and heat; the promotion likes it less.", accept: "The promotion likes you a little more." }),
  leak: () => ({ change: "Some of the film study is lost, a little sharpness too. They gain nothing.", keep: "They know what's coming: a small edge to them.", feed: "A 50% chance they bite and you get a small edge; otherwise the edge is theirs." }),
  fixer: () => ({ report: "The promotion likes you more; morale dips a little. The fight goes ahead.", block: "Nothing now. It can come back if the investigators find the phone." }),
  barfight: () => ({ walk: "Nothing lost; a 50% chance the clip makes you look good.", photo: "Popularity and morale up a little.", floor: "A 55% chance of a police complaint: legal fees, the promotion likes you less, popularity and morale down. Otherwise popularity up." }),
  gymshut: (c) => ({ guest: "Mat fees, a little sharpness lost; a 35% chance of new sparring partners (morale up).", rent: "Four times the cost; nothing lost, and the team trusts you more.", home: `Rested, but ${c.inCamp ? "a lot of" : "some"} sharpness lost; morale down a touch.` }),
  seminar: () => ({ go: "The fee, popularity and morale up; tiring, and sharpness down.", short: "Under half the fee and a little popularity; a little tiring.", no: "Nothing changes." }),
  hacked: () => ({ sorry: "Popularity and morale down a touch; anyone insulted cools off.", own: "A feud: heat and popularity up, and a call-out on the record.", joke: "A 60% chance popularity goes up; otherwise down.", refund: "Costs money; popularity and morale up." }),
  pedclaim: () => ({ test: "$3,000. Popularity and morale up: every test is clean.", fire: "Popularity up; a 40% chance the reply backfires a little.", quiet: "Popularity down a little." }),
  burnout: () => ({ psych: "$1,500. Morale up a lot, and a little more composure.", rest: "Rested and morale up; sharpness down.", push: "A 45% chance it works (morale up a little); otherwise morale and sharpness down." }),
  travel: () => ({ early: "Costs the hotels; the air or the time zone barely tells on the night.", camp: "Costs the camp and a little tiring; the altitude won't tell on the night.", usual: "Free, but the night feels it: the gas tank at altitude, the body clock far from home." }),
  homeflood: (c) => ({ send: "Costs money; morale up, a little popularity.", go: `Morale and popularity up; ${c.inCamp ? "a lot of" : "some"} sharpness lost.`, auction: "Popularity and morale up, at no cost." }),
};

/** The player's fight, near the top of a card whose main event could fall out: in camp, ten to five weeks out. */
function headlineSpot(w: World, c: Ctx): { b: Bout; ev: MMAEvent; main: Bout } | null {
  if (!c.inCamp || c.days === null || c.days < 10 || c.days > 35) return null;
  const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
  const ev = b ? w.events[b.ev] : undefined;
  if (!b || !ev || b.status !== "booked" || b.order === 0 || b.order > 3 || isBeltFight(b) || b.rtu || b.am) return null;
  const tier = PROMOTIONS[ev.promo].tier;
  if (tier === "amateur" || tier === "local") return null;
  const main = w.bouts[ev.bouts[0]];
  if (!main || main.id === b.id || main.status !== "booked" || isBeltFight(main) || main.farewell) return null;
  if (w.fighters[main.a]?.ctrl || w.fighters[main.b]?.ctrl) return null;
  return { b, ev, main };
}

function appealFee(tier: string): number {
  return tier === "major" ? 12000 : tier === "league" ? 7000 : 2500;
}



const BY_ID: Record<string, LifeDef> = Object.fromEntries(LIFE.map((d) => [d.id, d]));

function ctxOf(w: World, f: Fighter, fc: FighterCareer): Ctx {
  const b = f.booked ? w.bouts[f.booked] : undefined;
  const days = b && b.status === "booked" && !b.pending ? b.day - w.day : null;
  return {
    f,
    fc,
    tier: f.promo ? PROMOTIONS[f.promo].tier : "amateur",
    rank: rankOf(w, f),
    days,
    inCamp: !!fc.camp && days !== null,
    mates: gymMembers(w, f.gym).filter((m) => m.id !== f.id && m.status === "active" && !m.ctrl),
    last: lastBout(w, f),
  };
}

/** Weekly: now and then, something happens. */
export function lifeWeekly(w: World, rng: Rng): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc || f.status !== "active") continue;
    if (!surpriseOk(w, f, fc)) continue;
    const life = (fc.life = fc.life ?? { last: -999, seen: {} });
    if (w.day - life.last < 14) continue;
    const c = ctxOf(w, f, fc);
    // Fight week (two to six days out) has its own events, and fewer of them; the last day has none.
    const inWeek = c.days !== null && c.days <= 6;
    if (inWeek && c.days! < 2) continue;
    if (!rng.chance(inWeek ? 0.07 : w.career.mode === "manager" ? 0.08 : 0.24)) continue;
    const fams = (life.fam = life.fam ?? {});
    // An event that keeps happening waits longer each time and comes less often; a year
    // without it takes one repeat off.
    // With the farewell settled, nothing that looks to a next fight: no call-outs, no face-offs.
    const ending = farewellSet(w, c.f);
    const opts = LIFE.filter((d) => {
      if (ending && FAREWELL_SKIP.has(d.id)) return false;
      const r = repeats(w, life, d.id);
      return (life.seen[d.id] ?? -99999) + d.cooldown * (1 + REPEAT_WAIT * r) + REPEAT_GAP * r <= w.day && !!d.fightWeek === inWeek;
    })
      // Families take turns: one of the same kind within six weeks is far less likely.
      .map((d) => ({ d, wt: d.weight(w, c) * REPEAT_ODDS ** repeats(w, life, d.id) * (d.family && w.day - (fams[d.family] ?? -9999) < 45 ? 0.35 : 1) }))
      .filter((x) => x.wt > 0);
    if (!opts.length) continue;
    const chosen = rng.weighted(opts, (x) => x.wt).d;
    const made = chosen.make(w, rng, c);
    if (!made) continue;
    life.last = w.day;
    surpriseSent(w, fc);
    (life.n = life.n ?? {})[chosen.id] = repeats(w, life, chosen.id) + 1;
    life.seen[chosen.id] = w.day;
    if (chosen.family) fams[chosen.family] = w.day;
    // The teammate in it sits out the gym's next stories for a while.
    if (typeof made.data?.mate === "string") (life.mates = life.mates ?? {})[made.data.mate] = w.day;
    notify(w, {
      kind: "life",
      fighter: f.id,
      from: made.from,
      subject: made.subject,
      body: made.body,
      facts: made.facts,
      needs: true,
      actions: made.options.map((o) => ({ id: `life:${o.id}`, label: o.label, primary: o.primary, danger: o.danger, hint: o.hint ?? HINTS[chosen.id]?.(c)[o.id], gain: o.gain })),
      data: { ...(made.data ?? {}), ev: chosen.id },
    });
  }
}

/** After a card the player watched from cageside: the winner may call them into the cage. */
export function lifeAfterEvent(w: World, ev: MMAEvent): void {
  for (const id of w.career.fighters) {
    const fc = w.career.fc[id];
    const f = w.fighters[id];
    if (!fc?.cageside || fc.cageside.ev !== ev.id || !f) continue;
    const tid = fc.cageside.champ;
    fc.cageside = undefined;
    addMoment(w, f, "life", `Sat cageside at ${ev.name}.`);
    const t = tid ? w.bouts[tid] : undefined;
    if (!t?.res?.winner || !f.promo) continue;
    const champ = w.fighters[t.res.winner === "a" ? t.a : t.b];
    if (!champ || w.promos[f.promo].champs[f.div] !== champ.id) continue;
    const hint = HINTS.champface(ctxOf(w, f, fc));
    notify(w, {
      kind: "life",
      fighter: f.id,
      from: ev.name,
      subject: `${champ.surname} wins, and points at you`,
      body: `${fullName(champ)} wins the ${DIVISIONS[t.div].name.toLowerCase()} title fight at ${ev.name}, grabs the microphone and calls you into the cage. The cameras find you in the front row.`,
      needs: true,
      actions: [
        { id: "life:in", label: "Get in the cage, and in their face", primary: true, hint: hint.in },
        { id: "life:calm", label: "Step in for a respectful face-off", hint: hint.calm },
        { id: "life:sit", label: "Stay in your seat", hint: hint.sit },
      ],
      data: { ev: "champface", champ: champ.id },
    });
  }
}

/** The answer to an unexpected event. */
export function answerLife(w: World, m: Message, opt: string): string {
  const def = BY_ID[String(m.data?.ev ?? "")];
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const fc = f ? w.career.fc[f.id] : undefined;
  if (!def || !f || !fc) return "";
  const c = ctxOf(w, f, fc);
  const text = withRng(w, (rng) => def.resolve(w, rng, c, opt, m.data ?? {}));
  if (def.pub && text) addMoment(w, f, "life", `${m.subject}: ${text}`);
  touch(w);
  return text;
}

/** For the checks: the ids of every event in the catalogue. */
export const LIFE_IDS = LIFE.map((d) => d.id);

/** For the checks: make one event for a fighter if it can happen now. */
export function forceLife(w: World, f: Fighter, id: string): Message | null {
  const def = BY_ID[id];
  const fc = w.career.fc[f.id];
  if (!def || !fc) return null;
  const c = ctxOf(w, f, fc);
  if (def.weight(w, c) <= 0) return null;
  const made = withRng(w, (rng) => def.make(w, rng, c));
  if (!made) return null;
  return notify(w, {
    kind: "life",
    fighter: f.id,
    from: made.from,
    subject: made.subject,
    body: made.body,
    facts: made.facts,
    needs: true,
    actions: made.options.map((o) => ({ id: `life:${o.id}`, label: o.label, primary: o.primary, danger: o.danger, hint: o.hint ?? HINTS[id]?.(c)[o.id], gain: o.gain })),
    data: { ...(made.data ?? {}), ev: id },
  });
}
