// The people on the fighter's own payroll: each talks about their own thing.

import type { Ctx, Talk } from "../types";
import { plural } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { boutLimit, cutCheck } from "../../career/shortnotice";
import type { AttrKey } from "../../model/attributes";
import { attrName, cap, r } from "../say";

const is = (c: Ctx, role: string) => c.p.key === `staff:${role}`;
const over = (c: Ctx) => Math.round(c.f.walk - (c.bout ? boutLimit(c.bout) : DIVISIONS[c.f.div].limit));
const COACHES = ["striking", "wrestling", "grappling"];
const isCoach = (c: Ctx) => COACHES.some((x) => is(c, x));
/** What a coach would spend the extra hour on: the thing in their own field that's furthest behind. */
const behind = (c: Ctx): AttrKey => {
  const list: AttrKey[] = is(c, "wrestling") ? ["takedowns", "tdd", "clinchControl", "topControl"] : is(c, "grappling") ? ["passing", "bottomGame", "subs", "subDef"] : ["boxing", "kicks", "strikeDef", "footwork", "counters"];
  return [...list].sort((a, b) => c.f.attrs[a] - c.f.attrs[b])[0];
};

export const STAFF: Talk[] = [
  {
    id: "st-weight",
    who: "staff",
    theirs: true,
    about: "The scale",
    every: 60,
    waits: 7,
    place: "The scale in the corner of the changing room. Somebody has drawn a face on it.",
    when: (c) => (is(c, "nutrition") && c.bout && c.days >= 12 && c.days <= 45 && cutCheck(c.f, boutLimit(c.bout), c.days).pct >= 0.06 ? 55 : 0),
    nodes: {
      start: {
        say: (c) => [`${over(c)} pounds over, with ${plural(c.days, "day")} to go. I can get you there. I'd like you to still be a fighter when you arrive.`, "What did you eat last night? And I'm asking because I already know."],
        replies: [
          r("honest", "Half a cake. It was somebody's birthday.", "cake", (c) => c.trust(3, "Owned up to the cake")),
          r("firm", "What's on the list. Only what's on the list.", "list"),
          r("joke", "Define \"eat\".", "define", (c) => c.trust(1, "\"Define eat\"")),
        ],
      },
      cake: { say: "Whose?", replies: [r("honest", "...Mine.", "end", (c) => { c.trust(3, "Owned up to the cake"); c.vow("diet", c.days, "make the weight", { bout: c.bout!.id }); }, { hint: "You'll be held to it on the scale" })] },
      list: { say: "Good. Then we're on time, and Friday's going to be boring. I love a boring Friday.", replies: [r("firm", "Boring Friday. You have my word.", "end", (c) => { c.vow("diet", c.days, "make the weight", { bout: c.bout!.id }); c.trust(2, "Sticks to the list"); }, { hint: "You'll be held to it on the scale" })] },
      define: { say: "Things that go in your face and aren't a mouthguard." , replies: [r("honest", "Then yes. A lot.", "cake"), r("firm", "The list. I'm sticking to it.", "list")] },
    },
  },
  {
    id: "st-sleep",
    who: "staff",
    theirs: true,
    about: "What the watch says",
    every: 120,
    place: "The stretching corner. A tablet with a graph on it that isn't going the right way.",
    when: (c) => (is(c, "sc") && c.f.fatigue >= 48 && !c.injured ? 40 : 0),
    nodes: {
      start: {
        say: ["Your watch says five hours. Four of them bad. I can write you the best programme in the country and it won't matter if you do it on five hours."],
        replies: [
          r("honest", "I lie there and fight people.", "fight", (c) => c.trust(3, "Told the truth about the nights")),
          r("firm", "I'll sleep when it's over.", "over", (c) => c.trust(-2, "\"I'll sleep when it's over\"")),
          r("ask", "What do I do?", "do", (c) => c.trust(2, "Asked about the nights")),
        ],
      },
      fight: { say: "Do you win?", replies: [r("joke", "It's about even.", "do", (c) => c.morale(1, "It's about even"))] },
      do: { say: "Phone in the kitchen. Cold room. And I'm taking the Wednesday evening session away. You can have it back when the graph's nicer.", replies: [r("firm", "Take it.", "end", (c) => { c.tired(-6); c.trust(3, "Gave up Wednesdays"); }, { hint: "Fatigue −6" }), r("cold", "Not the Wednesdays.", "end", (c) => c.tired(-2), { hint: "Fatigue −2" })] },
      over: { say: "That's what they put on the T-shirts. Do you know what's on mine? \"Eight.\"" },
    },
  },
  {
    id: "st-hour",
    who: "staff",
    theirs: true,
    about: "One extra hour",
    every: 170,
    place: "After class. The pads are still on.",
    when: (c) => (isCoach(c) && !c.injured && c.f.fatigue < 60 && c.days > 9 ? 24 : 0),
    nodes: {
      start: {
        say: (c) => [`You know what annoys me? Your ${attrName(behind(c))}. So nearly good.`, "Give me an hour on Thursdays, just the two of us. Four Thursdays."],
        replies: [
          r("firm", "Four Thursdays.", "yes", (c) => { c.grow(behind(c), 0.15, cap(attrName(behind(c)))); c.tired(4); c.trust(4, "Four Thursdays"); }, { hint: (c) => `${cap(attrName(behind(c)))} up a little, fatigue +4` }),
          r("honest", "I haven't got a Thursday left in me.", "no", (c) => c.trust(1, "Honest about being tired")),
          r("joke", "\"Nearly good.\" I'll have it framed.", "framed"),
        ],
      },
      framed: { say: "You should. I've said it to three people.", replies: [r("firm", "Fine. Four Thursdays.", "yes", (c) => { c.grow(behind(c), 0.15, cap(attrName(behind(c)))); c.tired(4); c.trust(4, "Four Thursdays"); }, { hint: "Up a little, fatigue +4" }), r("warm", "Another month.", "end")] },
      yes: { say: "Bring water. And the other shoes, the ones that don't squeak." },
      no: { say: "Then sleep on Thursdays. That's training too, whatever the others tell you." },
    },
  },
  {
    id: "st-press",
    who: "staff",
    theirs: true,
    about: "The next time there's a microphone",
    every: 200,
    waits: 8,
    place: "A list of clips on a laptop. You're in most of them.",
    when: (c) => (is(c, "pr") && c.bout && c.days >= 12 && c.days <= 50 && Object.values(c.fc.rivals ?? {}).some((x) => x.heat >= 45) ? 40 : 0),
    nodes: {
      start: {
        say: ["It sells. I won't pretend it doesn't. But there are two people upstairs who sign off sponsors, and they've started forwarding me things with no text in the email.", "Can you do one fight week without it?"],
        replies: [
          r("firm", "One clean week. Done.", "clean", (c) => { c.vow("calm", c.days, "keep it clean with the press until the fight", {}); c.trust(3, "Agreed to a clean week"); }, { hint: "No trash talk with the press until the fight" }),
          r("honest", "I don't plan it. It just comes out.", "comes", (c) => c.trust(2, "Honest about the temper")),
          r("cold", "They bought me. They can have all of me.", "all", (c) => { c.trust(-4, "\"They can have all of me\""); c.morale(1, "All of me"); }),
        ],
      },
      clean: { say: "I'm going to put that on a card and hold it up behind the cameras." },
      comes: { say: "Then drink something. Every time you want to say it, drink. People will think you're very calm and slightly dehydrated.", replies: [r("joke", "Slightly dehydrated. I can do that.", "end", (c) => { c.vow("calm", c.days, "keep it clean with the press until the fight", {}); c.trust(3, "Agreed to a clean week"); }, { hint: "No trash talk with the press until the fight" }), r("honest", "I'll try. No promises.", "end")] },
      all: { say: "All right. I'll get the other statement ready. I've got a folder." },
    },
  },
  {
    id: "st-tape",
    who: "staff",
    theirs: true,
    about: "Something on the tape",
    every: 40,
    waits: 6,
    place: "A dark room and a paused fight. There's a sandwich on the keyboard.",
    when: (c) => (is(c, "scout") && c.bout && c.fc.camp && c.days >= 10 && c.days <= 45 ? 34 : 0),
    nodes: {
      start: {
        say: (c) => [`Watch the feet. Not the hands. Everybody watches the hands.`, `There. And there. ${c.opp!.surname} does it every time, and I don't think anybody's told ${c.opp!.sex === "F" ? "her" : "him"}.`],
        replies: [
          r("ask", "Show me again. Slower.", "again", (c) => { c.sharp(0.03); c.trust(3, "Watched it slowly"); }, { hint: "Plan +3" }),
          r("firm", "Send it to Coach.", "coach", (c) => { c.sharp(0.02); c.trust(1, "Passed it on"); }, { hint: "Plan +2" }),
          r("joke", "Is that my sandwich?", "sandwich"),
        ],
      },
      again: { say: ["> You watch it nineteen times. By the end you're doing it yourself, in the chair, with your own feet."] },
      coach: { say: "Already did. I just wanted to see your face when you saw it." },
      sandwich: { say: "It was. Watch the feet.", replies: [r("honest", "...Oh.", "end", (c) => { c.sharp(0.03); c.trust(3, "Saw it"); }, { hint: "Plan +3" })] },
    },
  },
  {
    id: "st-low",
    who: "staff",
    theirs: true,
    about: "Whether to stay",
    every: 200,
    place: "They've cleared their corner of the desk, a bit.",
    when: (c) => (c.p.mood < 33 ? 60 : 0),
    missed: (c) => c.trust(-4, "Never came to talk"),
    nodes: {
      start: {
        say: ["I've had a message from another camp. I haven't answered it, and I'm not saying it to get anything out of you.", "I'd just like to know if you'd notice."],
        replies: [
          r("warm", "I'd notice on the first morning.", "stay", (c) => c.trust(12, "\"I'd notice on the first morning\"")),
          r("honest", "I've treated you like furniture. I'm sorry.", "stay", (c) => c.trust(14, "Said sorry")),
          r("cold", "Do what's best for you.", "go", (c) => c.trust(-6, "\"Do what's best for you\"")),
        ],
      },
      stay: { say: ["> A drawer opens. The mug goes back on the desk.", "Right. Then I'll tell them the timing's bad."] },
      go: { say: "That's fair. That's what I'd say, too, if I didn't mind." },
    },
  },
  {
    id: "ask-staff",
    who: "staff",
    about: "Ask how it's going",
    every: 60,
    when: () => 1,
    nodes: {
      start: {
        say: (c) =>
          is(c, "nutrition") ? [`You walk around at ${Math.round(c.f.walk)}. ${over(c) > 0 ? `That's ${over(c)} over the limit${over(c) >= 18 ? ", and it's a lot" : ", which I can do in my sleep"}.` : "That's inside the limit. You're making me redundant."}`]
          : is(c, "sc") ? [c.f.fatigue >= 55 ? "You're running on the smell of petrol. I'd like that to stop." : c.f.fatigue >= 30 ? "Loaded, not broken. That's where I want you in the middle of a block." : "Fresh. Suspiciously fresh. What are you hiding?"]
          : is(c, "scout") ? [c.opp ? `${c.opp.surname}'s on my screen most nights. I know more about that person than about my neighbours.` : "Nobody to watch. I've started scouting the pigeons."]
          : is(c, "pr") ? [`You're at about ${Math.round(c.f.pop)} out of a hundred, if I had to put a number on how many people would stop you in a supermarket.`]
          : [`Honestly? The slow part is your ${attrName(behind(c))}. Everything else moves when I push it.`],
        replies: [
          r("warm", "And you? How are you?", "you", (c) => c.trust(4, "Asked how they were")),
          r("firm", "Tell me what you need from me.", "need", (c) => c.trust(3, "Asked what they needed")),
          r("joke", "I'll allow it.", "end", (c) => c.trust(1, "\"I'll allow it\"")),
        ],
      },
      you: { say: (c) => c.one(["Me? ...Fine. Thanks. Nobody asks. It's a bit alarming.", "My daughter beat me at chess on Sunday. She's six. I've told people she's nine.", "Tired. Good tired. Ask me in February."]) },
      need: { say: (c) => (c.f.fatigue >= 50 ? "One evening where you don't do anything. Not \"active recovery\". Nothing." : "Turn up when you say, and tell me when it hurts. That's the entire list."), replies: [r("firm", "I can do that.", "end", (c) => { if (c.f.fatigue >= 50) c.tired(-3); c.morale(1, "A good talk with the team"); }), r("honest", "One of those I can do.", "end", (c) => c.trust(1, "Honest about it"))] },
    },
  },
];
