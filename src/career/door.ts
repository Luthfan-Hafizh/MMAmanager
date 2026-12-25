// The talk at the gym door: a new career made by answering a coach instead of filling in a form
// (ui/start/door.tsx shows it). Each answer sets one thing about the fighter (career/made.ts), and
// everything can still be changed by hand before the first day. The coach keeps one of the answers:
// how far you said this goes. It comes back years later (story/talks/coach.ts).

import { hashString } from "../core/rng";
import { lowerStart, heightText, plural } from "../core/util";
import { BUILDS, type Build } from "../data/body";
import { countryOf } from "../data/countries";
import { DIVISIONS, DIVISION_IDS, typicalWalk, type DivisionId, type Sex } from "../data/divisions";
import { FIGHT_STYLES, STYLE_KINDS, styleFit, stylesForArt, type StyleId, type StyleKind } from "../data/fightstyles";
import { ART_IDS, ARTS, COUNTRY_ARTS, type BaseArt } from "../data/styles";
import type { SceneLine } from "../story/types";
import type { CreatedFighter, StartLevel, Talent } from "../world/create";
import { SIGNATURES, SIGNATURE_PICKS, type SignatureId } from "../world/traits";
import { ART_LEAN, blankFighter, inches, leavesOpen, openWords, previewOf, START, startPromo, stylesLine, TALENT, townOf, withAge, withArt, withDivision, withSex } from "./made";

export type DoorStep = "name" | "home" | "age" | "scale" | "wall" | "before" | "hit" | "win" | "fought" | "far" | "nick" | "end";

/** The talk as it stands. Answers make a new one, so the last answer can always be taken back. */
export interface Door {
  seed: number;
  step: DoorStep;
  log: SceneLine[];
  cf: CreatedFighter;
}

export interface DoorMove {
  key: string;
  text: string;
  hint?: string;
}

/** The steps that need words of your own, and get a form. */
export const TYPED: DoorStep[] = ["name", "home"];

const one = <T>(d: { seed: number }, salt: string, list: T[]): T => list[hashString(`${d.seed}:${salt}`) % list.length];
const them = (text: string): SceneLine => ({ by: "them", text });
const you = (text: string): SceneLine => ({ by: "you", text });
const scene = (text: string): SceneLine => ({ by: "scene", text });

export function openDoor(seed: number): Door {
  const d = { seed };
  return {
    seed,
    step: "name",
    cf: blankFighter(),
    log: [
      scene(one(d, "room", [
        "A gym on a side street, a weekday evening. Somebody is skipping rope in the corner; the radio is on.",
        "A gym above a tyre shop. The stairs smell of rubber and the bags are still swinging.",
        "The end of the evening class. Shoes in a row by the door, tape on the floor, steam on the windows.",
      ])),
      them(one(d, "in", ["You've been standing in that doorway for a while. In or out.", "The class is over. But you're not here for the class, are you.", "If you're selling something, no. If you want to fight, shoes off."])),
      them("What do they call you?"),
    ],
  };
}

// ---------- the answers ----------

const HIT: { id: SignatureId | "none"; t: string; back: string }[] = [
  { id: "granite", t: "I don't feel it.", back: "Everybody feels it. Some people just don't tell their legs." },
  { id: "heavyHands", t: "They don't do it twice.", back: "We'll see. In here you hold back, and I mean it." },
  { id: "cardio", t: "I'm still there when they're tired.", back: "Good. Tired people make my job easy." },
  { id: "fastStarter", t: "I've usually hit them first.", back: "And on the nights that doesn't end it? Then we'll be working on minute eleven." },
  { id: "diesel", t: "I wake up. It takes me a round.", back: "A round is five minutes. Some of them you won't get back." },
  { id: "comeback", t: "I get up.", back: "That's worth more than a good jab. It's also a bad habit to need." },
  { id: "thinker", t: "I work out why.", back: "Think quickly, then. They don't wait." },
  { id: "ironMan", t: "I'm back the next morning.", back: "I believe that one. It's in how you walked in." },
  { id: "none", t: "It hurts, same as anybody.", back: "That's the first honest answer I've had this week." },
];

/** How you want to win, and the styles that go with it: your background's own first, else the best fit of these. */
const WIN: { key: string; t: string; back: string; lead: StyleKind; s: StyleId[]; w: StyleId[]; g: StyleId[] }[] = [
  { key: "range", lead: "strike", t: "On my feet, from a distance. They can't hit what they can't reach.", back: "Then your feet and I are going to spend a lot of time together.", s: ["outBoxer", "femur", "point", "distance", "straight", "longShort", "flash", "rhythm", "feint", "sniper"], w: ["sprawl", "functional", "timing", "kneeShot", "escape"], g: ["getup", "standup", "backTaker"] },
  { key: "close", lead: "strike", t: "Up close, until they fold.", back: "That costs. We'll make sure it costs them more.", s: ["pressure", "dutch", "bodySnatcher", "bouk", "khao", "calfPressure", "k1", "kyokushin"], w: ["clincher", "grinder", "wrestleBoxer", "bodyLock", "sprawl"], g: ["elbows", "positional", "getup"] },
  { key: "shot", lead: "strike", t: "One shot, and everybody goes home early.", back: "Everybody's favourite. We'll build the rest for the nights it doesn't land.", s: ["slugger", "finisher", "powerCounter", "brawler", "peekaboo", "mat", "boxerPuncher", "feint"], w: ["blast", "slam", "sprawl", "kneeShot"], g: ["elbows", "crucifix", "guillotine", "getup"] },
  { key: "top", lead: "wrestle", t: "On top of them, until they're sick of me.", back: "Nobody claps for that. They pay for it, though.", s: ["basic", "calfPressure", "feint", "pressure"], w: ["chain", "rider", "grinder", "pounder", "blast", "thrower", "pacePusher", "bodyLock"], g: ["positional", "smother", "elbows", "passer", "catchWrestler"] },
  { key: "neck", lead: "grapple", t: "With my arm round somebody's neck.", back: "Then we get you to the ground in one piece first.", s: ["basic", "feint", "volume", "unorthodox"], w: ["scrambler", "frontHead", "bodyLock", "functional", "chain"], g: ["subHunter", "backTaker", "guillotine", "legLocker", "guard", "judoFinisher", "catchWrestler"] },
  { key: "anywhere", lead: "strike", t: "Wherever they don't want to be.", back: "That's the hardest one to teach. Good.", s: ["adaptive", "feint", "volume", "unorthodox", "longShort"], w: ["timing", "wrestleBoxer", "functional", "scrambler"], g: ["strategic", "backTaker", "sweeper", "positional"] },
];

/** The fighter as that answer would make them. */
function wantsToWin(cf: CreatedFighter, key: string): CreatedFighter {
  const x = WIN.find((v) => v.key === key)!;
  const attrs = previewOf(cf);
  const best = (ids: StyleId[]) => [...ids].sort((a, b) => styleFit(attrs, b) - styleFit(attrs, a))[0] as StyleId | undefined;
  const pick = (kind: StyleKind, list: StyleId[]) => best(list.filter((id) => stylesForArt(cf.art, kind).includes(id))) ?? (kind === x.lead ? best(list) : undefined);
  return { ...cf, strike: pick("strike", x.s) as CreatedFighter["strike"], wrestle: pick("wrestle", x.w) as CreatedFighter["wrestle"], grapple: pick("grapple", x.g) as CreatedFighter["grapple"] };
}

const BEFORE: Record<BaseArt, { t: string; back: string }> = {
  wrestling: { t: "I wrestled.", back: "Then you know what tired is, and the rest can be taught." },
  greco: { t: "Greco-Roman. Everything above the belt.", back: "No legs. In here somebody will want yours on the first day." },
  sambo: { t: "Combat sambo.", back: "Jacket off, then. The rest of it travels well." },
  judo: { t: "Judo.", back: "Nobody in here wears a collar to hold on to. You'll miss it for about a month." },
  bjj: { t: "Jiu-jitsu.", back: "Patient people, jiu-jitsu people. Nobody in a cage lets you be patient." },
  mma: { t: "This. I grew up in a gym like yours.", back: "Then you already know where the mop is." },
  boxing: { t: "I boxed.", back: "Good hands. Nobody is going to agree to only use those." },
  kickboxing: { t: "Kickboxing.", back: "Then the first person who shoots on you will be a surprise. We'll do that this week." },
  muaythai: { t: "Muay Thai.", back: "Good. You'll stand too tall for a while. They all do." },
  karate: { t: "Karate.", back: "In and out. I like that. Out is the part that wins." },
  taekwondo: { t: "Taekwondo.", back: "Your feet will be famous in here by Friday." },
  brawler: { t: "Nothing with a belt or a bell. I've been in fights.", back: "At least you say so. We'll start with how to stand." },
};
const BEFORE_ORDER: BaseArt[] = ["wrestling", "greco", "sambo", "judo", "bjj", "mma", "boxing", "kickboxing", "muaythai", "karate", "taekwondo", "brawler"];

const AGES: { n: number; t: string; back: string }[] = [
  { n: 17, t: "Seventeen.", back: "Then somebody at home signs a paper first, and it's amateurs until your birthday." },
  { n: 19, t: "Nineteen.", back: "Nineteen. Nothing's broken yet. Good." },
  { n: 21, t: "Twenty-one.", back: "A good age for it. Old enough to listen, some days." },
  { n: 24, t: "Twenty-four.", back: "Then we don't waste a year of it." },
  { n: 27, t: "Twenty-seven.", back: "You're late. Not too late." },
  { n: 30, t: "Thirty.", back: "I won't lie to you. We'd be in a hurry." },
  { n: 33, t: "Thirty-three.", back: "Then you've thought about it, at least. The clock's loud at that age." },
];

/** What a coach says to a country, by the art it's best known for in a cage. */
const LAND: Partial<Record<BaseArt, string>> = {
  wrestling: "They take their wrestling seriously there. We'll see if any of it rubbed off.",
  boxing: "Good hands come out of there.",
  bjj: "Then you've been choked by somebody's cousin at least once.",
  sambo: "They start you young there, and nobody asks if you'd like to.",
  karate: "Good. Then you know how to bow, and I won't have to explain the shoes.",
  taekwondo: "Then you've kicked something higher than your own head.",
  kickboxing: "Good kickboxers come out of there. Loud ones.",
  muaythai: "Children fight on Saturdays there. So you know what a shin is for.",
  mma: "I've had a few from there. They don't complain enough.",
};

const FOUGHT: Record<StartLevel, { t: string; back: (p: string) => string }> = {
  amateur: { t: "None that count.", back: (p) => `Then you start where everybody should. The ${p} circuit: no money, good lessons.` },
  debut: { t: "Five as an amateur. I won four.", back: (p) => `Then somebody should be paying you. ${p} runs shows, and I know who to ring.` },
  regional: { t: "Six as a professional. I won five.", back: (p) => `Five and one, and you're standing in my doorway. ${p} has you signed, so there's work already.` },
};

const FAR: Record<Talent, { t: string; back: SceneLine[] }> = {
  average: { t: "I don't know. But I'll be here every morning.", back: [them("That's the answer that still has people in here after ten years.")] },
  prospect: { t: "As far as the good ones go, if I'm taught right.", back: [them("Taught right. That's me told.")] },
  phenom: { t: "I'm going to be the champion of the world.", back: [scene("The coach finds a pencil and writes it on the wall by the office, with the date."), them("I've had forty people say that. We'll look at it again in a few years.")] },
};

/** Something for the announcer to say, by what you said happens when you're hit. */
const NICKS: Record<SignatureId | "none", [string, string]> = {
  granite: ["Cobblestone", "Old Brick"], heavyHands: ["Goodnight", "Night Shift"], cardio: ["Overtime", "Long Road"], fastStarter: ["First Bell", "Ten Seconds"],
  diesel: ["Slow Burn", "Cold Engine"], comeback: ["Still Here", "Nine Count"], thinker: ["Homework", "Second Look"], ironMan: ["Scaffold", "Every Morning"], none: ["Monday", "Nobody's Favourite"],
} as Record<SignatureId | "none", [string, string]>;

/** The bodies that can stand against the doorframe, for a weight. */
function bodies(div: DivisionId): { key: string; h: number; r: number; build: Build; t: string }[] {
  const h = Math.round(DIVISIONS[div].height);
  const arms = Math.round(DIVISIONS[div].reach) - h;
  const at = (dh: number, extra: number) => ({ h: h + dh, r: h + dh + arms + extra });
  return [
    { key: "short", ...at(-3, 0), build: "stocky", t: `${heightText(h - 3)}. Short for the weight.` },
    { key: "same", ...at(0, 0), build: "athletic", t: `${heightText(h)}. Same as everybody.` },
    { key: "tall", ...at(4, 1), build: "lean", t: `${heightText(h + 4)}. People ask about the weather.` },
    { key: "arms", ...at(0, 5), build: "athletic", t: `${heightText(h)}, and no shirt fits my arms.` },
    { key: "strong", ...at(-1, 0), build: "muscular", t: `${heightText(h - 1)}. I lift.` },
  ];
}
const WALL_BACK: Record<string, string> = {
  short: "Low to the ground. They'll hate getting under you.",
  same: "Then nobody will see you coming.",
  tall: "All that reach, and I'd bet you've never used it. We'll use it.",
  arms: "Those I can work with. Just don't let anybody inside them.",
  strong: "It shows. Muscle drinks, though. We'll see how you breathe in the third.",
};

/** The replies to what's been asked; none while the answer has to be typed. */
export function doorMoves(d: Door): DoorMove[] {
  const { cf } = d;
  switch (d.step) {
    case "age":
      return AGES.map((a) => ({ key: String(a.n), text: a.t, ...(a.n < 18 ? { hint: "Amateur until 18" } : {}) }));
    case "scale":
      return DIVISION_IDS.filter((x) => DIVISIONS[x].sex === cf.sex).map((x) => ({ key: x, text: `${typicalWalk(x)} pounds.`, hint: `${DIVISIONS[x].name.replace("Women's ", "")}, ${DIVISIONS[x].limit}` }));
    case "wall":
      return bodies(cf.div).map((b) => ({ key: b.key, text: b.t, hint: b.key === "arms" ? `${inches(b.r)} reach` : BUILDS[b.build].sub }));
    case "before":
      return BEFORE_ORDER.map((a) => ({ key: a, text: BEFORE[a].t, hint: a === "brawler" ? `${ARTS[a].name}: ${lowerStart(ART_LEAN[a])}` : ART_LEAN[a] }));
    case "hit":
      return HIT.map((x) => ({ key: x.id, text: x.t, hint: x.id === "none" ? "No trait, no cost" : `${SIGNATURES[x.id].name}; ${SIGNATURE_PICKS.find((p) => p.id === x.id)!.costText}` }));
    case "win":
      return WIN.map((x) => ({ key: x.key, text: x.t, hint: stylesLine(wantsToWin(cf, x.key)) }));
    case "fought":
      return START.map((s) => ({ key: s.v, text: FOUGHT[s.v].t, hint: `${s.record}, ${startPromo(cf, s.v).short}` }));
    case "far":
      return TALENT.map((t) => ({ key: t.v, text: FAR[t.v].t, hint: `${t.label}: potential about ${t.pot}` }));
    case "nick": {
      const own = NICKS[cf.signature ?? "none"] ?? NICKS.none;
      const town = townOf(cf);
      return [
        ...own.map((n) => ({ key: n, text: `"${n}."` })),
        ...(town.length <= 12 ? [{ key: `The Pride of ${town}`, text: `"The Pride of ${town}."` }] : []),
        { key: "", text: "Nothing. The name's enough." },
      ];
    }
    default:
      return [];
  }
}

/** What's asked at a step. */
function asks(d: Door, step: DoorStep): SceneLine[] {
  switch (step) {
    case "home": return [them("Where are you from?")];
    case "age": return [them("And how old?")];
    case "scale": return [scene("An old scale by the lockers, the kind with the sliding weights."), them("Shoes off. Step on that. What does it say?")];
    case "wall": return [them("Now stand against the doorframe.")];
    case "before": return [them("What did you do before you walked in here?")];
    case "hit": return [them("What happens when somebody hits you?")];
    case "win": return [scene("Three minutes on the bag. Then three on the mat, with somebody who doesn't say much."), them("I've seen how you move. How do you want to win?")];
    case "fought": return [them("Had any fights?")];
    case "far": return [them("One more, and it's the one I write down. How far does this go?")];
    case "nick": return [them("The announcer will want something between your names.")];
    case "end": return [scene("The radio goes back up. Nobody looks round. In a month they will."), them("Monday, six o'clock. Bring your own towel.")];
    default: return [];
  }
}

const on = (d: Door, cf: CreatedFighter, said: string, back: SceneLine[], step: DoorStep): Door => {
  const next = { ...d, cf, step };
  return { ...next, log: [...d.log, you(said), ...back, ...asks(next, step)] };
};

export function tellName(d: Door, first: string, surname: string, sex: Sex): Door {
  const cf = { ...withSex(d.cf, sex), first: first.trim(), surname: surname.trim() };
  return on(d, cf, `${cf.first} ${cf.surname}.`, [them(one(d, "name", [`${cf.first}. I'll learn it properly if you're still here in a month.`, `${cf.surname}. That'll fit on a pair of shorts.`, `${cf.first} ${cf.surname}. All right. I've had worse to shout from a corner.`]))], "home");
}

export function tellHome(d: Door, country: string, town: string): Door {
  const cf = { ...d.cf, country, hometown: town.replace(/\s+/g, " ").trim() || undefined };
  const c = countryOf(country);
  const arts = COUNTRY_ARTS[country];
  const best = arts ? [...arts].sort((a, b) => b[1] - a[1])[0][0] : undefined;
  const back = (best && LAND[best]) ?? `I've never had anybody from ${townOf(cf)} in here. Somebody has to be the first.`;
  return on(d, cf, `${townOf(cf)}${townOf(cf) === c.name ? "" : `, ${c.name}`}.`, [them(back)], "age");
}

/** One of the replies on offer. */
export function answerDoor(d: Door, key: string): Door {
  const m = doorMoves(d).find((x) => x.key === key);
  if (!m) return d;
  const { cf } = d;
  switch (d.step) {
    case "age": {
      const a = AGES.find((x) => String(x.n) === key)!;
      return on(d, withAge(cf, a.n), m.text, [them(a.back)], "scale");
    }
    case "scale": {
      const div = key as DivisionId;
      const name = DIVISIONS[div].name.replace("Women's ", "").toLowerCase();
      const back = DIVISIONS[div].limit >= 265 ? "Heavyweight. No cutting, no excuses, and you buy your own lunch." : `${typicalWalk(div)}. That's a ${name}, once the water's out of you.`;
      return on(d, withDivision(cf, div), m.text, [them(back)], "wall");
    }
    case "wall": {
      const b = bodies(cf.div).find((x) => x.key === key)!;
      return on(d, { ...cf, height: b.h, reach: b.r, build: b.build, walk: undefined }, m.text, [them(WALL_BACK[key])], "before");
    }
    case "before": {
      const art = key as BaseArt;
      const holes = leavesOpen(art);
      return on(d, withArt(cf, art), m.text, [them(`${BEFORE[art].back}${holes.length ? ` It leaves you with ${openWords(holes)}. That part's my job.` : ""}`)], "hit");
    }
    case "hit": {
      const x = HIT.find((v) => v.id === key)!;
      return on(d, { ...cf, signature: x.id === "none" ? undefined : x.id }, m.text, [them(x.back)], "win");
    }
    case "win": {
      const made = wantsToWin(cf, key);
      const back = [them(WIN.find((v) => v.key === key)!.back)];
      // Under eighteen there's only one answer to the next question.
      if (cf.age >= 18) return on(d, made, m.text, back, "fought");
      return on(d, { ...made, start: "amateur" }, m.text, [...back, them(`At ${cf.age === 17 ? "seventeen" : cf.age} it's the ${startPromo(made, "amateur").short} circuit. Nobody pays you, and you'll learn more than the ones who get paid.`)], "far");
    }
    case "fought": {
      const start = key as StartLevel;
      return on(d, { ...cf, start }, m.text, [them(FOUGHT[start].back(startPromo(cf, start).short))], "far");
    }
    case "far": {
      const talent = key as Talent;
      return on(d, { ...cf, talent, ability: undefined, arc: undefined, early: undefined, door: { said: m.text, far: talent } }, m.text, FAR[talent].back, "nick");
    }
    case "nick":
      return on(d, { ...cf, nick: key }, key ? m.text : m.text, [them(key ? one(d, "nick", ["Fine. I won't be calling you that.", "I've heard worse. Not often."]) : "Good. Cheaper on the shorts.")], "end");
    default:
      return d;
  }
}

/** The card as it fills in: what the answers have made so far. */
export function doorCard(d: Door): { k: string; v: string }[] {
  const { cf } = d;
  const past = (s: DoorStep) => ORDER.indexOf(d.step) > ORDER.indexOf(s);
  const out: { k: string; v: string }[] = [];
  if (past("name")) out.push({ k: "Name", v: `${cf.first} ${cf.nick ? `"${cf.nick}" ` : ""}${cf.surname}` });
  if (past("home")) out.push({ k: "From", v: `${townOf(cf)}, ${countryOf(cf.country).name}` });
  if (past("age")) out.push({ k: "Age", v: String(cf.age) });
  if (past("scale")) out.push({ k: "Fights at", v: past("wall") ? `${DIVISIONS[cf.div].name}, ${heightText(cf.height)}, ${inches(cf.reach)} reach` : DIVISIONS[cf.div].name });
  if (past("before")) out.push({ k: "Background", v: ARTS[cf.art].name });
  if (past("hit") && cf.signature) out.push({ k: "Known for", v: SIGNATURES[cf.signature].name });
  if (past("win")) out.push({ k: "Fights as", v: STYLE_KINDS.map((k) => cf[k]).filter(Boolean).length ? stylesLine(cf) : FIGHT_STYLES.basic.name });
  if (past("fought")) out.push({ k: "Starts", v: `${START.find((s) => s.v === cf.start)!.label}, ${startPromo(cf).short}` });
  if (past("far")) out.push({ k: "Talent", v: TALENT.find((t) => t.v === cf.talent)!.label });
  return out;
}
const ORDER: DoorStep[] = ["name", "home", "age", "scale", "wall", "before", "hit", "win", "fought", "far", "nick", "end"];

/** "3 questions left", for the foot of the talk. */
export function doorLeft(d: Door): string {
  const n = ORDER.indexOf("end") - ORDER.indexOf(d.step) - (d.cf.age < 18 && ORDER.indexOf(d.step) <= ORDER.indexOf("fought") ? 1 : 0);
  return n <= 0 ? "" : `${plural(n, "question")} left`;
}

/** Every background can be told at the door (scripts/exchanges.ts walks them all). */
export const DOOR_ARTS = BEFORE_ORDER.length === ART_IDS.length;
