// Sitting down with a fighter the agency wants. They ask about what matters to them (what you take, who
// you know, how you treat the others, what happens when they lose), three things of the ones that fit,
// and what you answer is held against what's true: the matchmakers do pick up for you or they don't, and
// your clients are asked. Every answer moves the chance they sign. Then the papers, a promise, a lower
// cut, or another day.
//
// A real fighter is told about and never given words. Nothing here touches the world's own dice: what
// they ask is drawn from the day and the name, and only the signature itself is rolled (agency.pitch).

import { hashString, type Rng } from "../core/rng";
import { lowerStart, clamp, plural } from "../core/util";
import { ageYears } from "../core/time";
import { ATTR_INFO, ATTRS } from "../model/attributes";
import { PROMOTIONS, type PromoId, the } from "../data/promotions";
import type { Fighter, World } from "../model/types";
import { pron } from "../story/say";
import type { SceneLine } from "../story/types";
import { agencyStables, rivalFor } from "../world/agencies";
import { bestMedal } from "../world/amateur";
import { firstName, fullName } from "../world/core";
import { clientCapacity, pitch, pitchChance } from "./agency";
import { PROMISE, type PromiseKind } from "./promises";
import { ties } from "./promoter";
import { SHARE_LOW } from "./share";

export interface Sitting {
  fighter: string;
  day: number;
  /** What's been said. */
  log: SceneLine[];
  /** The questions of this meeting, and how many have been answered. */
  asks: string[];
  at: number;
  /** What the answers have moved, 0-1. */
  lift: number;
  /** The cut on the table. */
  cut: number;
  promise?: PromiseKind;
  end?: "yes" | "no" | "left";
}

export interface SitMove {
  key: string;
  text: string;
  hint?: string;
  off?: string;
}

/** Days before somebody sits down with you again after a meeting left open, and after a no. */
const LEFT_WAIT = 10;
const NO_WAIT = 60;

interface Room {
  w: World;
  f: Fighter;
  s: Sitting;
  first: string;
  p: ReturnType<typeof pron>;
  /** The door they dream of: the UFC, or a belt there. */
  dream: PromoId;
  tie: number;
  n: number;
  mood: number;
  rep: number;
}

const roomOf = (w: World, f: Fighter, s: Sitting): Room => {
  const list = w.career.fighters.map((id) => w.fighters[id]).filter(Boolean);
  return { w, f, s, first: firstName(f), p: pron(f.sex), dream: "ufc", tie: ties(w, "ufc"), n: list.length, mood: list.length ? list.reduce((a, x) => a + x.morale, 0) / list.length : 55, rep: w.career.agency?.rep ?? 0 };
};

/** What an answer does: how much, what comes back (their words, and how it's told of a real fighter). */
interface Back {
  d: number;
  say: string;
  told: string;
  /** Something that happens in the room first. */
  set?: string;
  cut?: number;
}

interface Answer {
  key: string;
  text: (r: Room) => string;
  hint: (r: Room) => string;
  if?: (r: Room) => boolean;
  run: (r: Room) => Back;
}

interface Question {
  id: string;
  /** How much it matters to them; 0 isn't asked. */
  w: (r: Room) => number;
  say: (r: Room) => string;
  told: (r: Room) => string;
  answers: Answer[];
}

const known = (r: Room, soft = 0) => r.tie + (r.w.career.agency?.roles?.liaison ?? 0) * 5 + soft;

const QUESTIONS: Question[] = [
  {
    id: "cut",
    w: (r) => 5 + r.f.pers.greed * 0.55,
    say: (r) => (r.f.pers.greed > 13 ? "Before the coffee comes. What do you take?" : "I'm supposed to ask what you take. So: what do you take?"),
    told: (r) => `${r.first} wants to know what you take, before anything else.`,
    answers: [
      {
        key: "straight",
        text: (r) => `${r.s.cut}% of the purse. Nothing until you fight.`,
        hint: (r) => (r.s.cut > 17 ? "The truth, and it's a lot" : "The truth, straight out"),
        run: (r) => (r.s.cut > 17 && r.f.pers.greed > 10 ? { d: -0.04, say: "That's a lot of my face.", told: `${r.first} thinks that's a lot.` } : { d: r.f.pers.professionalism > 11 ? 0.05 : 0.03, say: "Okay. Most people take a run-up before they say the number.", told: `${r.first} nods. Most people take a run-up to the number.` }),
      },
      {
        key: "less",
        text: (r) => `For you, ${Math.max(SHARE_LOW, r.s.cut - 3)}%.`,
        hint: (r) => `${plural(Math.min(3, r.s.cut - SHARE_LOW), "point")} less of every purse, for as long as they're with you`,
        if: (r) => r.s.cut > SHARE_LOW,
        run: (r) => ({ d: r.f.pers.greed > 13 ? 0.04 : 0, cut: Math.max(SHARE_LOW, r.s.cut - 3), say: r.f.pers.controversy > 13 ? "And if I'd frowned, ten?" : "That's kind. I'd have paid the other one, you know.", told: `${r.first} hadn't expected that, and doesn't hide it.` }),
      },
      {
        key: "worth",
        text: () => "Ask me what I'll make you, not what I take.",
        hint: (r) => (r.rep >= 45 ? "Your name can carry that line" : "A big line for a small name"),
        run: (r) => (r.rep >= 45 ? { d: 0.06, say: "Fine. What will you make me? ...No, don't. I've read who's with you.", told: `${r.first} has read who's with you, and lets the line stand.` } : { d: -0.05, say: "I asked what you take.", told: `${r.first} asks again what you take.` }),
      },
    ],
  },
  {
    id: "phone",
    w: (r) => 3 + r.f.pers.ambition * 0.6,
    say: (r) => (r.f.promo === r.dream ? "When you ring upstairs, who picks up?" : `Who picks up when you ring ${the(r.dream)}?`),
    told: (r) => `${r.first} asks who picks up when you ring ${the(r.dream)}.`,
    answers: [
      {
        key: "ring",
        text: () => "Let's find out. (Ring the matchmaker, on speaker.)",
        hint: (r) => (known(r) >= 62 ? "They usually pick up for you" : known(r) >= 45 ? "It could go either way" : "They seldom pick up for you"),
        run: (r) => {
          const up = known(r) + (hashString(`${r.f.id}:${r.s.day}:ring`) % 30) - 15 >= 52;
          return up ? { d: 0.1, set: "Two rings. \"Is this about the short-notice thing?\" It isn't, and you say so, and there's a laugh at the other end.", say: "Okay. That was good. I'm not going to pretend that wasn't good.", told: `${r.first} is trying not to look impressed.` } : { d: -0.08, set: "Six rings, and then a voice that says the mailbox is full.", say: "Busy night over there.", told: `${r.first} looks at the phone for as long as it rings, and then at the menu.` };
        },
      },
      {
        key: "yet",
        text: () => "Not everybody. Not yet.",
        hint: (r) => (r.f.pers.professionalism > 11 ? "The truth, to somebody who likes it" : "The truth"),
        run: (r) => (r.f.pers.professionalism > 11 ? { d: 0.06, say: "Everybody else this week had the boss's private number.", told: `${r.first} says everybody else this week had somebody's private number.` } : { d: 0.01, say: "Right. So who does?", told: `${r.first} wonders aloud who does have the number.` }),
      },
      {
        key: "fights",
        text: (r) => `They don't pick up for agents. They pick up for ${r.f.rec.w >= 6 ? "records like yours" : "records"}.`,
        hint: () => "Turns it back on them: the ambitious like it, the careful don't",
        run: (r) => (r.f.pers.ambition > 12 ? { d: 0.06, say: "Then I'd better get one. A better one.", told: `${r.first} sits up a little.` } : { d: -0.03, say: "So what are you for?", told: `${r.first} asks what you're for, then.` }),
      },
    ],
  },
  {
    id: "others",
    w: (r) => (r.n ? 7 + r.f.pers.loyalty * 0.45 : 0),
    say: () => "How are you with the others? The ones you've got.",
    told: (r) => `${r.first} asks how you are with the ones you've got.`,
    answers: [
      {
        key: "ask",
        text: (r) => (r.n === 1 ? "Ask them. Here's the number." : "Ask any of them. Here are the numbers."),
        hint: (r) => (r.mood >= 62 ? "Your clients are happy: it helps" : r.mood >= 48 ? "Your clients are all right: it might help" : "Your clients aren't happy: it won't help"),
        run: (r) => (r.mood >= 62 ? { d: 0.1, set: "A message goes out under the table. The answer's back before the bill.", say: "It says: \"Rings too much. Sign.\"", told: `The answer ${r.p.he} get${r.p.s} back is short, and it's a good one.` } : r.mood >= 48 ? { d: 0.03, set: "A message goes out under the table.", say: "It says: \"They're fine.\" Fine's all right.", told: `The answer ${r.p.he} get${r.p.s} back is "fine".` } : { d: -0.1, set: "A message goes out under the table. The answer takes a while, and it's long.", say: "I'm going to read that again at home.", told: `The answer ${r.p.he} get${r.p.s} back is long, and ${r.p.he} read${r.p.s} it twice.` }),
      },
      {
        key: "names",
        text: (r) => (r.n <= 3 ? `There ${r.n === 1 ? "is one" : `are ${r.n}`}. I know what they had for breakfast.` : `There are ${r.n}. I know every one of them by the voice.`),
        hint: (r) => (r.n <= 5 ? "Few enough that they'd count" : "A crowded stable: they'll wonder where they come"),
        run: (r) => (r.n <= 5 ? { d: 0.05, say: "Small's good. I've been number forty somewhere.", told: `${r.first} likes that there aren't many.` } : { d: -0.03, say: `So I'd be number ${r.n + 1}.`, told: `${r.first} works out what number that would make ${r.p.him}.` }),
      },
      {
        key: "worst",
        text: () => "You want the worst one? I once forgot a weigh-in. I've never forgotten one since.",
        hint: () => "Something true and not flattering: calm people like it",
        run: (r) => (r.f.pers.temperament >= 10 ? { d: 0.06, say: "Nobody ever says the bad one.", told: `${r.first} says nobody ever tells ${r.p.him} the bad one.` } : { d: -0.04, say: "You forgot a weigh-in?", told: `${r.first} gets no further than the weigh-in.` }),
      },
    ],
  },
  {
    id: "lose",
    w: (r) => 8 + (r.f.streak < 0 ? 6 : 0) + (r.f.pers.temperament < 9 ? 3 : 0),
    say: (r) => (r.f.streak < 0 ? "You've seen the last one. Everybody's seen the last one. So what happens when I lose?" : "What happens when I lose?"),
    told: (r) => `${r.first} asks what happens when ${r.p.he} lose${r.p.s}.`,
    answers: [
      {
        key: "first",
        text: () => "I ring first. Before your aunt does.",
        hint: () => "Nobody has ever minded hearing it",
        run: (r) => ({ d: r.f.pers.loyalty > 10 ? 0.07 : 0.04, say: "My aunt's fast.", told: `${r.first} says the aunt is fast.` }),
      },
      {
        key: "plan",
        text: () => "Then we find out why, and you're booked again before it stops hurting.",
        hint: () => "Work, not comfort: professionals like it",
        run: (r) => (r.f.pers.professionalism > 10 ? { d: 0.07, say: "Good. I hate the weeks after.", told: `It's the weeks after that ${r.first} hates, and ${r.p.he} say${r.p.s} so.` } : { d: 0.02, say: "Before it stops hurting?", told: `${r.first} isn't sure about the timing.` }),
      },
      {
        key: "wont",
        text: () => "You won't.",
        hint: () => "Flattery: the cocky take it, most don't",
        run: (r) => (r.f.pers.controversy > 13 || (r.f.pers.ambition > 15 && r.f.rec.l === 0) ? { d: 0.05, say: "That's the right answer.", told: `${r.first} says that's the right answer.` } : { d: -0.06, say: "Everybody loses. I wanted to know what you do.", told: `Everybody loses, ${r.first} says. The question was what you do.` }),
      },
    ],
  },
  {
    id: "coach",
    w: (r) => (r.f.pers.loyalty > 11 ? 5 + r.f.pers.loyalty * 0.5 : 0),
    say: () => "My coach has always done this for me. For nothing.",
    told: (r) => `${r.first}'s coach has always done this, and for nothing.`,
    answers: [
      {
        key: "room",
        text: () => "Then bring them in. I'd rather say all of it in front of them.",
        hint: () => "Slower, and nobody's gone behind anybody's back",
        run: () => ({ d: 0.08, say: "They're in the car. ...They told me not to say they were in the car.", told: "It turns out the coach is in the car." }),
      },
      {
        key: "corner",
        text: () => "They keep the corner. I keep the envelopes.",
        hint: () => "Everybody keeps their job",
        run: () => ({ d: 0.05, say: "They'd like that. They hate the envelopes.", told: "The coach has never liked the envelopes, it turns out." }),
      },
      {
        key: "free",
        text: () => "And it's been worth every penny.",
        hint: () => "Funny, and about the wrong person",
        run: (r) => (r.f.pers.controversy > 15 ? { d: 0.03, say: "Ha. I'm telling them you said that.", told: `${r.first} laughs, and is going to tell the coach.` } : { d: -0.09, say: "Don't do that.", told: `The room gets a little colder. ${r.first} doesn't like that.` }),
      },
    ],
  },
  {
    id: "rival",
    w: (r) => (rivalFor(r.w, r.f) ? 14 : 0),
    say: (r) => `${rivalFor(r.w, r.f)?.a.name} ${rivalFor(r.w, r.f)?.managing ? "look after me now" : "have rung as well"}. They have a brochure.`,
    told: (r) => `${rivalFor(r.w, r.f)?.a.name} ${rivalFor(r.w, r.f)?.managing ? "have the contract now" : "have called too"}, and they have a brochure.`,
    answers: [
      {
        key: "count",
        text: (r) => `Did it say how many are in it? I make it ${agencyStables(r.w).get(rivalFor(r.w, r.f)?.a.id ?? "")?.n ?? 0}.`,
        hint: (r) => ((agencyStables(r.w).get(rivalFor(r.w, r.f)?.a.id ?? "")?.n ?? 0) > r.n * 3 ? "They're a big office: it lands" : "They aren't that much bigger than you: it doesn't land"),
        run: (r) => ((agencyStables(r.w).get(rivalFor(r.w, r.f)?.a.id ?? "")?.n ?? 0) > r.n * 3 ? { d: 0.08, say: "It said \"family\". That's a big table.", told: `The brochure said "family", and ${r.first} does the sum.` } : { d: -0.02, say: "And you've got a room full of nobody. No offence.", told: `${r.first} looks round your office, politely.` }),
      },
      {
        key: "after",
        text: () => "They'll ring until you sign. I'll ring after.",
        hint: () => "What everybody is afraid of, said out loud",
        run: (r) => ({ d: r.f.pers.loyalty > 9 ? 0.07 : 0.04, say: "Somebody told me that would happen.", told: `Somebody has warned ${r.p.him} about that already.` }),
      },
      {
        key: "go",
        text: () => "Go and see them. Then come back and tell me what they got wrong.",
        hint: () => "Confident. It can lose you the day",
        run: (r) => (r.f.pers.professionalism > 12 || r.rep >= 55 ? { d: 0.08, say: "You're the first one who's said that.", told: `You're the first to say that, says ${r.first}.` } : { d: -0.05, say: "Maybe I will.", told: `${r.first} might just do that.` }),
      },
    ],
  },
  {
    id: "years",
    w: (r) => 5 + r.f.pers.ambition * 0.3 + (ageYears(r.f.birth, r.w.day) <= 23 ? 3 : 0),
    say: (r) => (ageYears(r.f.birth, r.w.day) >= 32 ? "I haven't got ten years. What do we do with the ones I've got?" : "Where am I in two years? Not the poster. Really."),
    told: (r) => `${r.first} wants to know where this goes, without the poster.`,
    answers: [
      {
        key: "weak",
        text: (r) => `That depends on your ${weakest(r.f)}. I've watched the tape.`,
        hint: (r) => (r.f.pers.professionalism > 10 ? "The weak spot, named: they'd rather hear it" : "The weak spot, named: not everybody likes that"),
        run: (r) => (r.f.pers.professionalism > 10 ? { d: 0.08, say: "Nobody's watched the tape. They all say they've watched the tape.", told: `Nobody else had watched the tape, and ${r.first} can tell you have.` } : { d: -0.05, say: "What's wrong with it?", told: `${r.first} wasn't expecting to hear that today.` }),
      },
      {
        key: "steps",
        text: (r) => (r.f.promo === "ufc" ? "Inside the ranking, if we choose the fights." : r.f.amateur ? "A professional, with a record nobody can laugh at." : "One floor up. And ready for it, which most aren't."),
        hint: () => "Modest, and about right",
        run: () => ({ d: 0.04, say: "I can picture that one.", told: "It's something they can picture." }),
      },
      {
        key: "poster",
        text: () => "Honestly? The poster.",
        hint: () => "A dream, sold as one",
        run: (r) => (r.f.pers.ambition > 14 ? { d: 0.05, say: "I said not the poster. ...What colour?", told: `${r.first} had asked for anything but the poster, and wants to know the colour.` } : { d: -0.05, say: "I did say not the poster.", told: `${r.first} did say not the poster.` }),
      },
    ],
  },
];

const byId = new Map(QUESTIONS.map((q) => [q.id, q]));

/** The attribute that lets them down, in words. */
function weakest(f: Fighter): string {
  const inborn = ["chin", "power", "strength", "speed", "toughness", "heart"];
  const k = ATTRS.filter((x) => !inborn.includes(x)).reduce((a, b) => (f.attrs[b] < f.attrs[a] ? b : a));
  return lowerStart(ATTR_INFO[k].name);
}

const PLACES = [
  "A café two streets from the gym. The good table is taken, so it's the one by the door.",
  "The gym, after the last class. Somebody's mopping round the chairs.",
  "Your office. You've moved the plant so it looks like there are two.",
  "A petrol station with a coffee machine, halfway between your two towns. It was the fair thing to do.",
  "A bench outside a sports hall. The bag says more about the week than the fighter does.",
];

/** How somebody with nothing special to say about the week sits down: their words, and how it's told. */
const HELLO: [string, (r: Room) => string][] = [
  ["I've got an hour. I told my mother it was the dentist.", (r) => `${r.first} has an hour, and puts the phone face down.`],
  ["You're earlier than me. I'm always earlier than everybody.", (r) => `${r.first} is early, and you were earlier.`],
  ["Can I say something first? I don't like meetings. This is fine so far.", (r) => `${r.first} doesn't like meetings, and says so.`],
  ["I ate already. I didn't know if we were eating.", (r) => `${r.first} has eaten already, in case it wasn't that sort of meeting.`],
  ["My coach said to say nothing and nod. So I'll try that for a bit.", (r) => `${r.first} has been told to say little, and is good at it.`],
  ["You look different from your picture. Better. Different.", (r) => `${r.first} takes a moment to match you to your picture.`],
];

const opener = (r: Room): SceneLine => {
  const m = bestMedal(r.f);
  const hello = HELLO[hashString(`${r.f.id}:${r.s.day}:hello`) % HELLO.length];
  const text = r.f.streak >= 4 ? `Everybody has been nice this week. It's strange. They weren't nice in ${ageYears(r.f.birth, r.w.day) > 24 ? "spring" : "school"}.` : m ? "You're not going to ask to see the medal, are you? Everybody asks to see the medal." : r.f.streak <= -2 ? "I'll save you the trouble: yes, I know what the record says." : hello[0];
  const told = r.f.streak >= 4 ? `${r.first} has had a lot of calls this week, and sits down as if it might be a trick.` : r.f.streak <= -2 ? `${r.first} brings up the record first, so that nobody else has to.` : hello[1](r);
  return r.f.real ? { by: "scene", text: told } : { by: "them", text };
};

/** Three of the questions that fit, the ones that matter most to them first. */
function asksFor(r: Room): string[] {
  return QUESTIONS.map((q) => ({ id: q.id, v: q.w(r) * (0.6 + (hashString(`${r.f.id}:${r.s.day}:${q.id}`) % 80) / 100), on: q.w(r) > 0 }))
    .filter((x) => x.on)
    .sort((a, b) => b.v - a.v)
    .slice(0, 3)
    .map((x) => x.id);
}

const asked = (r: Room, id: string): SceneLine => {
  const q = byId.get(id)!;
  return r.f.real ? { by: "scene", text: q.told(r) } : { by: "them", text: q.say(r) };
};

/** The last meeting with somebody, if there was one. */
export const lastSitting = (w: World, f: Fighter): Sitting | undefined => (w.career.sittings ?? []).filter((s) => s.fighter === f.id).pop();
/** A meeting still going on: it lasts the day. */
export const openSitting = (w: World, f: Fighter): Sitting | undefined => {
  const s = lastSitting(w, f);
  return s && !s.end && s.day === w.day ? s : undefined;
};

/** Why nobody sits down with you now, or null. */
export function cantSit(w: World, f: Fighter): string | null {
  if (w.career.mode !== "manager" || !w.career.agency) return "Only an agency signs clients.";
  if (f.status !== "active") return `${f.surname} has retired.`;
  if (f.ctrl) return `${f.surname} is with you already.`;
  if (w.career.fighters.length >= clientCapacity(w)) return "The agency is full: another agent makes room for two more.";
  const no = w.career.pitches.find((x) => x.fighter === f.id && !x.ok && w.day - x.day < NO_WAIT);
  if (no) return `${f.surname} said no ${w.day === no.day ? "today" : `${plural(w.day - no.day, "day")} ago`}. Give it ${plural(NO_WAIT - (w.day - no.day), "more day", "more days")}.`;
  const s = lastSitting(w, f);
  if (s && (s.end === "left" || (!s.end && s.day !== w.day)) && w.day - s.day < LEFT_WAIT) return `You left it open ${w.day === s.day ? "today" : `${plural(w.day - s.day, "day")} ago`}. Let them think: ${plural(LEFT_WAIT - (w.day - s.day), "more day", "more days")}.`;
  return null;
}

/** A meeting as it begins, before anything is said: nothing is kept until the first answer. */
export function freshSitting(w: World, f: Fighter): Sitting {
  const s: Sitting = { fighter: f.id, day: w.day, log: [], asks: [], at: 0, lift: 0, cut: w.career.agency?.cut ?? 15 };
  const r = roomOf(w, f, s);
  s.asks = asksFor(r);
  s.log = [{ by: "scene", text: PLACES[hashString(`${f.id}:${w.day}:where`) % PLACES.length] }, opener(r), asked(r, s.asks[0])];
  return s;
}

/** The chance they sign as things stand, with the reasons. */
export function sitChance(w: World, f: Fighter, s: Sitting): { p: number; why: { text: string; good: boolean }[] } {
  const c = pitchChance(w, f, s.cut, s.promise);
  const why = c.why.map((text, i) => ({ text, good: c.tones[i] === "good" }));
  if (Math.abs(s.lift) >= 0.02) why.unshift({ text: s.lift > 0 ? "What you've said in this room" : "How this meeting has gone", good: s.lift > 0 });
  return { p: clamp(c.p + s.lift, 0.02, 0.95), why };
}

/** What can be promised to this fighter before the signature. */
export function promisesFor(f: Fighter): PromiseKind[] {
  return (Object.keys(PROMISE) as PromiseKind[]).filter((k) => !(k === "title" && (!f.promo || PROMOTIONS[f.promo].rankSize === 0)) && !(k === "ufc" && (f.promo === "ufc" || f.amateur)) && !(k === "bigger" && (f.promo === "ufc" || f.promo === "pfl" || f.promo === "one")));
}

const PROMISE_SAY: Record<PromiseKind, string> = { ufc: "The UFC inside eighteen months. I'll put it in writing.", bigger: "A bigger promotion inside a year. In writing.", title: "A title fight inside a year. In writing.", active: "Three fights in twelve months. No sitting around." };

/** What you can say now. */
export function sitMoves(w: World, f: Fighter, s: Sitting): SitMove[] {
  if (s.end) return [];
  const r = roomOf(w, f, s);
  const now = sitChance(w, f, s).p;
  const pc = Math.round(now * 100);
  const with_ = (x: Partial<Sitting>) => {
    const d = Math.round((sitChance(w, f, { ...s, ...x }).p - now) * 100);
    return d >= 2 ? `${plural(d, "point")} likelier` : "They're about as sure as they'll get";
  };
  if (s.at < s.asks.length)
    return [
      ...byId.get(s.asks[s.at])!.answers.filter((a) => !a.if || a.if(r)).map((a) => ({ key: a.key, text: a.text(r), hint: a.hint(r) })),
      { key: "skip", text: s.at ? "Shall we look at the papers?" : "You're busy, so I'll be quick. Here are the papers.", hint: `${s.at ? "No more questions" : "No small talk"}: on to the papers, at ${pc}%` },
    ];
  const lower = Math.max(SHARE_LOW, s.cut - 2);
  return [
    { key: "sign", text: "(Turn the papers round, and put the pen on top.)", hint: `${pc}% they sign. A no is a no for two months` },
    ...(s.promise ? [] : promisesFor(f).slice(0, 2).map((k) => ({ key: `promise:${k}`, text: PROMISE_SAY[k], hint: `${with_({ promise: k })}. Kept, it's loyalty; broken, they may leave` }))),
    ...(lower < s.cut ? [{ key: "lower", text: `${lower}%, then.`, hint: `${with_({ cut: lower })}, and ${plural(s.cut - lower, "point")} less of every purse` }] : []),
    { key: "leave", text: "Think about it. You've got my number.", hint: `Nothing lost: you can sit down again in ${LEFT_WAIT} days` },
  ];
}

/** Say it. The signature alone rolls the world's dice. */
export function sitDown(w: World, rng: Rng, f: Fighter, key: string): void {
  let s = openSitting(w, f);
  if (!s) {
    if (cantSit(w, f)) return;
    s = freshSitting(w, f);
    w.career.sittings = [...(w.career.sittings ?? []).filter((x) => x.fighter !== f.id), s].slice(-12);
  }
  const r = roomOf(w, f, s);
  const line = (say: string, told: string): SceneLine => (f.real ? { by: "scene", text: told } : { by: "them", text: say });
  if (s.at < s.asks.length && key === "skip") {
    s.log.push({ by: "you", text: s.at ? "Shall we look at the papers?" : "You're busy, so I'll be quick. Here are the papers." }, line("Oh. Straight in. Okay.", `${r.first} hadn't expected the folder yet.`));
    s.at = s.asks.length;
    return;
  }
  if (s.at < s.asks.length) {
    const a = byId.get(s.asks[s.at])!.answers.find((x) => x.key === key);
    if (!a) return;
    s.log.push({ by: "you", text: a.text(r) });
    const b = a.run(r);
    if (b.set) s.log.push({ by: "scene", text: b.set });
    s.log.push(line(b.say, b.told));
    s.lift = clamp(s.lift + b.d, -0.2, 0.2);
    if (b.cut !== undefined) s.cut = b.cut;
    s.at++;
    if (s.at < s.asks.length) s.log.push(asked(r, s.asks[s.at]));
    else s.log.push(sitChance(w, f, s).p >= 0.45 ? line("So. Is there a bit where I sign something?", `${r.first} looks at the folder, and then at you.`) : line("Well. Thanks for the coffee.", `${r.first} reaches for the jacket, and doesn't put it on yet.`));
    return;
  }
  if (key === "leave") {
    s.log.push({ by: "you", text: "Think about it. You've got my number." }, line("I'll think about it. I really will, I'm not saying it.", `${r.first} is going to think about it.`));
    s.end = "left";
    return;
  }
  if (key === "lower") {
    const to = Math.max(SHARE_LOW, s.cut - 2);
    s.log.push({ by: "you", text: `${to}%, then.` }, line("You just did that in front of me.", `${r.first} watches you change the number by hand.`));
    s.cut = to;
    return;
  }
  if (key.startsWith("promise:")) {
    const k = key.slice(8) as PromiseKind;
    if (s.promise || !promisesFor(f).includes(k)) return;
    s.promise = k;
    s.log.push({ by: "you", text: PROMISE_SAY[k] }, line("You know I'm going to remember that. The exact words.", `${r.first} asks you to say it again, slower.`));
    return;
  }
  if (key !== "sign") return;
  s.log.push({ by: "you", text: "(You turn the papers round, and put the pen on top.)" });
  const had = f.agent;
  pitch(w, rng, f, s.cut, s.promise, s.lift);
  if (f.ctrl) {
    s.end = "yes";
    s.log.push({ by: "scene", text: `${fullName(f)} signs, reads it, and signs the other one.` }, line("That's it? I thought there'd be a bell.", `${r.first} is with the agency, at ${s.cut}% of the purses.`));
  } else {
    s.end = "no";
    const gone = f.agent && f.agent !== had ? (w.agencies ?? []).find((a) => a.id === f.agent)?.name : undefined;
    s.log.push(line(gone ? "I should have said when I came in. I signed this morning." : "Not this time. I'm sorry, I'm bad at this part.", gone ? `${r.first} had signed with ${gone} this morning.` : `${r.first} pushes the pen back across the table. Not this time.`));
    if (gone && !f.real) s.log.push({ by: "scene", text: `With ${gone}. The brochure's in the bag.` });
  }
}
