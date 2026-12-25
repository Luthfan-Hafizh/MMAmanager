// The rival. A real fighter is never given words here: what happens between you is told, not
// quoted. A fighter the game made speaks for themself.

import type { Ctx, Talk } from "../types";
import { fullName, resultFor } from "../../world/core";
import { heatOf } from "../../career/rivals";
import { makePeace } from "../../career/social";
import { nextDay, pron, r } from "../say";

const x = (c: Ctx) => c.p.fighter!;
const says = (c: Ctx, line: string, told: string) => (x(c).real ? `> ${told}` : line);
const n = (c: Ctx) => x(c).surname;
const P = (c: Ctx) => pron(x(c).sex);

const peace = (c: Ctx) => {
  const before = heatOf(c.w, c.f.id, x(c).id);
  makePeace(c.w, c.f, x(c));
  c.fact(`Heat with ${n(c)}`, `${before} → ${heatOf(c.w, c.f.id, x(c).id)}`);
  c.remember("You shook hands on it.", "peace", 1);
};

export const RIVAL: Talk[] = [
  {
    id: "rv-lobby",
    who: "rival",
    theirs: true,
    about: "The hotel lobby",
    every: 20,
    waits: 3,
    place: (c) => c.one(["Fight week. The lift opens, and there's only one other person in it.", "The hotel lobby, half past six in the morning. Two people who can't sleep, one coffee machine."]),
    when: (c) => (c.bout && c.opp && x(c).id === c.opp.id && c.days >= 2 && c.days <= 5 ? 115 : 0),
    nodes: {
      start: {
        say: (c) => [says(c, "They gave us the same hotel. Somebody upstairs thinks that's funny.", `${n(c)} looks up, sees who it is, and doesn't look away.`)],
        replies: [
          r("cold", "(Look back. Say nothing. Don't blink first.)", "stare", undefined, { hint: "Heat up" }),
          r("warm", (c) => `Good luck on ${nextDay(c)}. I mean it.`, "luck", undefined, { hint: "Heat down" }),
          r("joke", "Milk's off.", "milk"),
          r("firm", (c) => `You won't sleep after ${nextDay(c)} either.`, "sleep", undefined, { hint: "Heat up a lot; the cameras will hear about it" }),
        ],
      },
      stare: { say: (c) => [`> Eleven seconds. Somebody's assistant takes a picture. ${c.f.attrs.composure >= 11 ? `${n(c)} looks at the floor first.` : "You're not sure who looked away first. Everybody online will be."}`], do: (c) => { c.heat(x(c), 6, "Stared each other down in the hotel"); c.morale(c.f.attrs.composure >= 11 ? 3 : -1, "The hotel lobby"); } },
      luck: { say: (c) => [says(c, "...Yeah. You too.", `A nod. It's a real one. ${P(c).He} hold${P(c).s} the door.`)], do: (c) => { c.heat(x(c), -8, "Wished each other luck"); c.pop(0.2); c.morale(1, "Nothing left to say"); } },
      milk: { say: (c) => [says(c, "I know. I've had two.", `${n(c)} almost smiles, and hates it.`)], do: (c) => { c.heat(x(c), -3, "The milk was off"); c.morale(3, "The milk was off"); } },
      sleep: { say: (c) => [says(c, "Say that again when there's a door between us.", `${n(c)} takes one step, and four people get in between. The lobby has never been so full.`)], do: (c) => { c.heat(x(c), 12, "Words in the hotel lobby"); c.pop(0.7); c.tired(2); c.news(`${fullName(c.f)} and ${fullName(x(c))} had to be kept apart in the hotel lobby.`); } },
    },
  },
  {
    id: "rv-after",
    who: "rival",
    theirs: true,
    about: "The corridor, after",
    every: 20,
    waits: 5,
    place: "A corridor behind the arena. Ice, tape, two people with nothing left to prove tonight.",
    when: (c) => (c.last && c.last.opp.id === x(c).id && c.last.ago >= 1 && c.last.ago <= 3 ? 118 : 0),
    nodes: {
      start: {
        say: (c) => [c.last!.won ? says(c, "I've got nothing clever. You were better.", `${n(c)} is sitting on an equipment box with a towel over ${P(c).his} head. ${P(c).He} look${P(c).s} up.`) : says(c, "You hit like a truck. I want you to know that. I can't chew.", `${n(c)} stops on the way past. ${P(c).He} could have walked on.`)],
        replies: [
          r("warm", "(Hold out your hand.)", "hand", undefined, { hint: "Ends it, as far as it can be ended" }),
          r("firm", (c) => (c.last!.won ? "You know where to find me." : "We're not finished."), "again", undefined, { hint: "Keeps it alive" }),
          r("quiet", "(Sit down next to them.)", "sit"),
        ],
      },
      hand: { say: (c) => [`> ${P(c).He} take${P(c).s} it. It lasts a second longer than it needs to.`], do: (c) => { peace(c); c.morale(3, "Shook hands"); } },
      again: { say: (c) => [says(c, c.last!.won ? "Oh, I know." : "Good. I'd have been insulted.", "A look. You both know there'll be a poster for this one day.")], do: (c) => { c.heat(x(c), 8, "Not finished"); c.morale(1, "Not finished"); } },
      sit: { say: (c) => [`> Neither of you says a word. After a while somebody brings two bottles of water, and ${n(c)} opens yours, because your hands are still taped.`], do: (c) => { peace(c); c.morale(4, "Sat with it together"); c.tell(`${n(c)}, in the corridor`, "Two bottles of water, and nobody said a word."); } },
    },
  },
  {
    id: "rv-text",
    who: "rival",
    theirs: true,
    about: "A message at one in the morning",
    every: 160,
    waits: 4,
    place: "Your phone lights the ceiling. An unknown number that isn't unknown for long.",
    when: (c) => (!x(c).real && !c.bout && heatOf(c.w, c.f.id, x(c).id) >= 42 ? 26 : 0),
    nodes: {
      start: {
        say: (c) => c.one([["you awake", "course you are"], ["watched your last one again", "you still drop your left"], ["my mum follows you now", "says you seem nice", "fix that"]]),
        replies: [
          r("joke", "How did you get this number?", "number"),
          r("firm", "Sign the paper and tell me in person.", "paper"),
          r("cold", "(Screenshot it. Post it.)", "post", undefined, { hint: "Popularity and heat up; they won't text again" }),
          r("quiet", "(Put the phone face down.)", "down"),
        ],
      },
      number: { say: ["you gave it to my cousin", "he says you were very polite"], replies: [r("joke", "Tell your cousin he owes me a taxi.", "end", (c) => { c.heat(x(c), -6, "The cousin's taxi"); c.morale(3, "One in the morning"); }), r("cold", "Delete it.", "end", (c) => c.heat(x(c), 3, "\"Delete it\""))] },
      paper: { say: ["send it", "ill sign it on the kitchen table"], do: (c) => { c.heat(x(c), 6, "\"Send it\""); if (c.f.promo && x(c).promo === c.f.promo && x(c).div === c.f.div && !c.champ) { c.fc.callout = { target: x(c).id, until: c.w.day + 180, ok: true }; c.fact("The matchmaker", `Knows you both want it: ${n(c)}`); } } },
      post: { say: ["> Forty thousand likes by breakfast. The number has been changed by lunch."], do: (c) => { c.pop(1.0); c.heat(x(c), 14, "Posted the messages"); c.remember("You posted private messages.", "posted", -1); c.news(`${fullName(c.f)} posts ${fullName(x(c))}'s late-night messages.`); } },
      down: { say: ["ok", "night then"], do: (c) => c.heat(x(c), -2, "Let it go quiet") },
    },
  },

  // ---------- yours ----------
  {
    id: "ask-peace",
    who: "rival",
    about: "Offer to bury it",
    every: 120,
    place: "You write it four times. The fourth one is one line long.",
    when: (c) => (!c.bout || c.opp?.id !== x(c).id ? 1 : 0),
    nodes: {
      start: {
        say: (c) => {
          const yes = willing(c);
          return [yes ? says(c, "took you long enough", "The answer comes the same evening: a thumbs-up. From this one, that's a speech.") : says(c, "is this a joke", "It's marked as read. Nothing else.")];
        },
        replies: (c) => (willing(c)
          ? [r("warm", "No hard feelings. Good luck out there.", "end", (k) => { peace(k); k.pop(0.2); k.morale(2, "Buried it"); }), r("firm", "Good. Then if we fight, it's just a fight.", "end", (k) => peace(k))]
          : [r("honest", "No. I'm tired of it, that's all.", "end", (k) => { k.heat(x(k), -5, "Tired of it"); }), r("cold", "Have it your way.", "end", (k) => k.heat(x(k), 5, "Turned down your hand"))]),
      },
    },
  },
  {
    id: "ask-needle",
    who: "rival",
    about: "Get under their skin",
    every: 45,
    when: (c) => (x(c).status === "active" ? 1 : 0),
    place: "A camera, a gym wall, and a thing you've been meaning to say.",
    nodes: {
      start: {
        say: (c) => [`> What goes out to everybody, about ${fullName(x(c))}?`],
        replies: [
          r("cold", (c) => (beat(c) ? "The end of your last fight. No caption." : "Their last loss, in slow motion."), "clip", undefined, { hint: "Heat up a lot, popularity up" }),
          r("joke", "An empty chair with their name on it.", "chair", undefined, { hint: "Heat up, popularity up" }),
          r("firm", (c) => (c.bout && c.opp?.id === x(c).id ? "A date. Nothing else." : "\"Any time, any weight.\""), "date", undefined, { hint: "A little heat; hard to laugh at" }),
        ],
      },
      clip: { say: (c) => [`> It goes everywhere. ${c.f.pop > x(c).pop + 12 ? "Some people say you're punching down." : "The comments pick sides before you've put the phone away."}`], do: (c) => { c.heat(x(c), 12, "Posted the clip"); c.pop(c.f.pop > x(c).pop + 12 ? 0.2 : 0.9); } },
      chair: { say: (c) => [says(c, "nice chair. is that where you sit in round two", `${n(c)} doesn't answer. Two of ${P(c).his} teammates do, at length.`)], do: (c) => { c.heat(x(c), 8, "The empty chair"); c.pop(0.7); } },
      date: { say: ["> No jokes, no music. It's the one people share."], do: (c) => { c.heat(x(c), 4, "\"Any time\""); c.pop(0.6); } },
    },
  },
];

/** Whether the last meeting went your way. */
function beat(c: Ctx): boolean {
  const o = x(c);
  for (let k = c.f.bouts.length - 1; k >= 0; k--) {
    const b = c.w.bouts[c.f.bouts[k]];
    if (b && (b.a === o.id || b.b === o.id) && b.status === "done") return resultFor(b, c.f.id) === "W";
  }
  return false;
}

/** Whether they'd take the hand: less heat and a cooler head make it likelier; the same answer each time it's read. */
function willing(c: Ctx): boolean {
  return heatOf(c.w, c.f.id, x(c).id) < 35 + x(c).pers.temperament * 2.2 && !c.mem("posted");
}
