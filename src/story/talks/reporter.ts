// The reporter who follows this career: the same one all along. What's said on the record is in
// the news the next morning; what's said off it depends on how you've treated each other.

import type { Ctx, Talk } from "../types";
import { fullName, isChampion } from "../../world/core";
import { cap, num, pron, r } from "../say";

const place = (c: Ctx) => c.one(["A corridor, a phone held out, a red light on.", "A call you nearly didn't take.", "The gym door. A notebook, a coat still wet from the rain."]);
const me = (c: Ctx) => fullName(c.f);
const o = (c: Ctx) => c.opp!.surname;

/** In print the next morning. */
const print = (c: Ctx, text: string, title = "In print") => {
  c.news(text);
  c.fact(title, text);
};

export const REPORTER: Talk[] = [
  {
    id: "rep-opp",
    who: "reporter",
    theirs: true,
    about: (c) => (c.opp ? `Two minutes about ${o(c)}` : "Two minutes"),
    every: 110,
    waits: 5,
    place,
    when: (c) => (c.bout && c.opp && c.days >= 10 && c.days <= 45 && c.level >= 2 ? 32 : 0),
    nodes: {
      start: {
        say: (c) => [c.one([`Two minutes. ${fullName(c.opp!)}. What do you see when you watch ${pron(c.opp!.sex).him}?`, `Everybody's asked you if you're ready. I'd rather know what you think of ${o(c)}.`])],
        replies: [
          r("warm", "Somebody I'd pay to watch.", "respect"),
          r("firm", "Somebody who's never been in there with me.", "firm"),
          r("cold", "Gaps. Big ones.", "gaps"),
          r("joke", "Mostly the back of my own eyelids.", "sleep"),
        ],
      },
      respect: {
        say: "That's a nice line. Do you mean it, or is it easier than the other one?",
        replies: [
          r("honest", (c) => `I mean it. You don't get to ${c.level >= 5 ? "the UFC" : "here"} by accident.`, "end", (c) => { c.pop(0.4); c.heat(c.opp!, -4, "Spoke well of you in print"); print(c, `"Somebody I'd pay to watch": ${me(c)} on ${fullName(c.opp!)}.`); c.trust(3, "A straight answer"); }, { hint: "Popularity up, heat down" }),
          r("joke", "Ask me again the day after.", "end", (c) => { c.pop(0.5); c.trust(2, "A good quote"); print(c, `${me(c)} on ${fullName(c.opp!)}: "Ask me again the day after."`); }, { hint: "Popularity up" }),
        ],
      },
      firm: {
        say: (c) => `Can I ask it another way? ${cap(num(c.opp!.rec.w))} people have been in there with ${pron(c.opp!.sex).him} and lost. What do you know that they didn't?`,
        replies: [
          r("firm", "How the third round feels.", "end", (c) => { c.pop(0.8); c.heat(c.opp!, 4, "Said you'd be there in the third"); print(c, `${me(c)} says ${fullName(c.opp!)} "won't like the third round".`); }, { hint: "Popularity and heat up" }),
          r("honest", "Nothing. I just think it's my night.", "end", (c) => { c.pop(0.4); c.trust(3, "A straight answer"); print(c, `"I just think it's my night": ${me(c)} before ${o(c)}.`); }),
        ],
      },
      gaps: {
        say: "Big ones. Can I print that?",
        replies: [
          r("firm", "Print it. Spell it right.", "end", (c) => { c.pop(1.0); c.heat(c.opp!, 10, "\"Gaps. Big ones.\""); print(c, `"Gaps. Big ones": ${me(c)} isn't impressed with ${fullName(c.opp!)}.`); }, { hint: "Popularity up, heat up a lot" }),
          r("honest", "No. That one was for you.", "keep"),
        ],
      },
      keep: { say: (c) => (c.p.mood >= 38 ? "Then I never heard it. I'll have something else off you before the fight, though." : "You know that isn't how it works. You say it first, and then you say it."), do: (c) => { if (c.p.mood >= 38) c.trust(3, "Kept it off the record"); else { c.heat(c.opp!, 6, "\"Gaps. Big ones.\""); print(c, `${me(c)} sees "big gaps" in ${fullName(c.opp!)}.`); c.trust(-3, "Printed what wasn't for print"); } } },
      sleep: { say: "I'll take that as \"no comment\", with jokes.", replies: [r("joke", "Put that on the poster.", "end", (c) => { c.pop(0.5); c.trust(2, "Made them laugh"); }), r("honest", "Fine. I watch everything. I just don't like saying it.", "end", (c) => { c.trust(4, "A straight answer"); c.pop(0.3); })] },
    },
  },
  {
    id: "rep-loss",
    who: "reporter",
    theirs: true,
    about: "A line about the loss",
    every: 60,
    waits: 4,
    place: "A message, at a decent hour, with a question mark at the end.",
    when: (c) => (c.last?.lost && c.last.ago >= 1 && c.last.ago <= 5 && c.level >= 2 ? 60 : 0),
    missed: (c) => print(c, `${me(c)} has nothing to say about the loss to ${fullName(c.last?.opp ?? c.f)}.`),
    nodes: {
      start: {
        say: (c) => [`I've got to write something about ${c.last!.opp.surname} by six. I can write that you didn't want to talk, or I can write what you say.`],
        replies: [
          r("honest", "I got beaten by the better one. On the night, that was obvious.", "honest"),
          r("firm", "I want it again.", "again"),
          r("cold", "Write that I didn't want to talk.", "end", (c) => { print(c, `${me(c)} declined to speak after the loss to ${fullName(c.last!.opp)}.`); c.trust(-2, "Didn't want to talk"); }),
          r("quiet", "Off the record? I'm a mess.", "off"),
        ],
      },
      honest: { say: "Thank you. You've no idea how rarely I get to type that sentence.", do: (c) => { c.pop(0.8); c.trust(4, "Took the loss straight"); c.heat(c.last!.opp, -5, "Gave you the credit"); print(c, `"The better one on the night": ${me(c)} gives ${fullName(c.last!.opp)} the credit.`); } },
      again: { say: (c) => (c.last!.close ? "It was close enough to ask. I'll lead with it." : "I'll write it. They'll ask me why, though."), do: (c) => { c.heat(c.last!.opp, 7, "Wants it again"); c.pop(0.4); print(c, `${me(c)} wants a rematch with ${fullName(c.last!.opp)}.`); } },
      off: {
        say: ["> The red light goes off. You can hear a cup being put down.", "Off, then. I'm not writing. Do you want to talk, or do you want me to tell you about my day? It was worse than you'd think."],
        replies: [r("warm", "Tell me about your day.", "end", (c) => { c.trust(6, "Off the record"); c.morale(3, "A cup of tea with a reporter"); c.remember("You talked after the loss, off the record.", "offrec", 1); }), r("honest", "I don't know if I can do it again.", "end", (c) => { c.trust(5, "Off the record"); if (c.p.mood >= 35) { c.morale(2, "Said it to somebody"); c.remember("You talked after the loss, off the record.", "offrec", 1); } else { c.morale(-2, "It got out"); print(c, `Those close to ${me(c)} say the loss has raised questions.`); } })],
      },
    },
  },
  {
    id: "rep-champ",
    who: "reporter",
    theirs: true,
    about: "The best in the division",
    every: 240,
    waits: 6,
    place,
    when: (c) => (c.level >= 3 && c.rank !== null && c.rank >= 1 && c.rank <= 12 && !!champOf(c) && !c.bout ? 16 : 0),
    nodes: {
      start: {
        say: (c) => [`I'm doing one of those pieces where I ask ten people the same thing.`, `Is ${fullName(champOf(c)!)} the best at your weight?`],
        replies: [
          r("honest", (c) => `Today, yes. That's what the belt's for.`, "yes", (c) => { c.pop(0.3); c.heat(champOf(c)!, -2, "Gave you your due"); }),
          r("firm", "No. I am. They just haven't asked me on the right night.", "me", (c) => { c.pop(1.0); c.heat(champOf(c)!, 9, "\"No. I am.\""); }, { hint: "Popularity up, heat with the champion" }),
          r("joke", "Who were the other nine?", "nine", (c) => c.trust(2, "Made them laugh")),
        ],
      },
      yes: { say: "That's eight out of eight so far. You were my hope for an argument.", do: (c) => print(c, `${me(c)} calls ${fullName(champOf(c)!)} "the best, today".`) },
      me: { say: "There it is. You're the only one of the ten who said it, and I'd been getting worried about my headline.", do: (c) => print(c, `"No. I am": ${me(c)} won't call ${fullName(champOf(c)!)} the best.`) },
      nine: { say: "Two of them said you, actually. I'm not telling you which two.", do: (c) => c.morale(2, "Two of the ten") },
    },
  },
  {
    id: "rep-rumour",
    who: "reporter",
    theirs: true,
    about: "Something I've heard",
    every: 300,
    waits: 6,
    place: "A bar with no television. It was their idea.",
    when: (c) => (c.level >= 3 && (c.f.morale <= 40 || (c.p.mood >= 60 && c.f.contract && c.f.contract.left <= 1)) ? 24 : 0),
    nodes: {
      start: {
        say: (c) => [c.f.contract && c.f.contract.left <= 1 ? `I've heard your deal's nearly up and that nobody's in a hurry. I haven't written it. I wanted to ask you first.` : "I've heard you haven't been yourself lately. I haven't written it. I wanted to ask you first."],
        replies: [
          r("honest", "It's true. Off the record.", "off"),
          r("firm", "Write what you like. You will anyway.", "write", (c) => c.trust(-5, "\"You will anyway\"")),
          r("warm", "Thank you for asking first.", "thanks", (c) => c.trust(5, "Asked first")),
        ],
      },
      off: { say: (c) => (c.p.mood >= 45 ? "Then it stays here. But the next person who hears it won't ring you." : "Off the record. Sure. Off the record."), do: (c) => { if (c.p.mood >= 45) { c.trust(4, "Kept it off the record"); c.remember("What you said in that bar stayed there.", "bar", 1); } else { c.trust(-4, "It got out"); c.morale(-2, "It got out"); print(c, `${me(c)} is "not in a good place", a source close to the camp says.`); } } },
      write: { say: ["> The notebook closes.", "I might not have. Now I've got to."], do: (c) => print(c, `All isn't well in ${me(c)}'s camp, by all accounts.`) },
      thanks: { say: "Asking first costs me about one story a month. It's bought me every good one I've ever had." },
    },
  },
  {
    id: "rep-kid",
    who: "reporter",
    theirs: true,
    about: "A question for the back page",
    every: 400,
    waits: 8,
    place,
    when: (c) => (c.level >= 2 && !c.bout ? 10 : 0),
    nodes: {
      start: {
        say: ["It's the back page. It's the one people cut out.", "What would you tell somebody who walks into a gym for the first time tomorrow?"],
        replies: [
          r("honest", "That everybody in there was scared on the first day, and most of them still are.", "good", (c) => { c.pop(0.7); print(c, `"Most of them still are": ${me(c)} on the first day in a gym.`); }),
          r("firm", "Come back the second day. That's the whole thing.", "good", (c) => { c.pop(0.7); print(c, `"Come back the second day": ${me(c)}'s advice for beginners.`); }),
          r("joke", "Wash your shorts.", "shorts", (c) => { c.pop(0.6); print(c, `${me(c)}'s advice for beginners: "Wash your shorts."`); }),
        ],
      },
      good: { say: ["> The pen stops.", "That's the headline. I came here with a different one."], do: (c) => c.trust(4, "The back page") },
      shorts: { say: "I'm printing that. In large type.", do: (c) => c.trust(3, "The back page") },
    },
  },

  // ---------- yours ----------
  {
    id: "ask-interview",
    who: "reporter",
    about: "Offer an interview",
    every: 75,
    place: "A table by the window. Two chairs, one recorder.",
    when: (c) => (c.level >= 1 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (c.p.mood >= 62 ? "For you I'll clear the afternoon. What are we talking about?" : "I've got half an hour and half a page. What are we talking about?"),
        replies: [
          r("firm", (c) => `${c.opp?.surname}, and what I'm going to do.`, "fight", undefined, { if: (c) => !!c.opp }),
          r("warm", "The people in the gym nobody writes about.", "gym"),
          r("honest", "What it's like the week after you lose.", "lose", undefined, { if: (c) => c.f.rec.l > 0 }),
          r("ask", "You choose. Anything you want.", "any", (c) => c.trust(3, "\"Anything you want\"")),
        ],
      },
      fight: { say: (c) => `Then tell me something about it that isn't on the poster.`, replies: [r("honest", "I haven't slept through since I signed.", "end", (c) => { c.pop(0.9); c.trust(3, "A real interview"); print(c, `"I haven't slept through since I signed": ${me(c)} before ${o(c)}.`); }), r("firm", (c) => `${pron(c.opp!.sex).He}'ll be looking for the door by the second.`, "end", (c) => { c.pop(1.0); c.heat(c.opp!, 9, "\"Looking for the door by the second\""); print(c, `${me(c)}: ${o(c)} will be "looking for the door by the second".`); }, { hint: "Popularity and heat up" })] },
      gym: { say: ["Go on.", "> You talk about the one who opens up at five. You talk for twenty minutes, and the coffee goes cold."], do: (c) => { c.pop(0.6); c.morale(2, "Talked about the gym"); c.trust(3, "A real interview"); print(c, `The people behind ${me(c)}: a visit to the gym that opens at five.`); } },
      lose: { say: ["You can stop whenever you like.", "> You don't. The recorder runs for an hour."], do: (c) => { c.pop(1.1); c.trust(5, "A real interview"); print(c, `${me(c)} on the week after a loss: "The phone's the worst part. It's so quiet."`); } },
      any: { say: "Anything? Then: what are you afraid of, that isn't a person?", replies: [r("honest", "Being remembered for one bad night.", "end", (c) => { c.pop(1.0); c.trust(3, "A real interview"); print(c, `${me(c)}'s one fear: "Being remembered for one bad night."`); }), r("joke", "Stairs, the morning after.", "end", (c) => { c.pop(0.7); print(c, `What scares ${me(c)}? "Stairs, the morning after."`); }), r("cold", "Next question.", "end", (c) => { c.pop(0.2); c.trust(-2, "\"Next question\""); })] },
    },
  },
];

function champOf(c: Ctx) {
  const id = c.f.promo ? c.w.promos[c.f.promo].champs[c.f.div] : null;
  const x = id ? c.w.fighters[id] : undefined;
  return x && x.id !== c.f.id && isChampion(c.w, x) ? x : undefined;
}
