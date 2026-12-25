// After this: the first time somebody puts a whistle in your hand. For the last years of a career.

import type { Arc, Ctx, Talk } from "../types";
import { made, r } from "../say";

export const AFTER_ARC: Arc = {
  id: "after",
  title: "After this",
  about: "Tuesday evenings, a room full of beginners, and a whistle.",
  mode: "fighter",
  start: (c) => (c.age >= 32.5 && c.level >= 1 && !c.w.career.coach ? 1.4 : 0),
};

const lean = (c: Ctx, k: "teach" | "talk" | "out", n: number) => c.set(k, Number(c.get(k) ?? 0) + n);
const top = (c: Ctx) => (["teach", "talk", "out"] as const).map((k) => ({ k, v: Number(c.get(k) ?? 0) })).sort((a, b) => b.v - a.v)[0].k;

export const AFTER: Talk[] = [
  {
    id: "after-0",
    who: "coach",
    theirs: true,
    arc: { id: "after", step: 0 },
    about: "Tuesdays",
    place: "Coach is holding a whistle out to you by the string, the way you'd hold out a fish.",
    when: (c) => (c.days > 12 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => ["I need somebody for the Tuesday beginners. Eight weeks. Nobody good comes. It's accountants.", made(c) ? "I'm not saying anything by it. I'm saying it's Tuesdays, and my hip's bad." : "I'm not saying anything by it. I'm saying it's Tuesdays."],
        replies: [
          r("warm", "Give me the whistle.", "yes", (c) => { lean(c, "teach", 2); c.trust(4, "Took the Tuesdays"); }),
          r("honest", "Is this you telling me something?", "telling"),
          r("cold", "I'm still fighting. Ask somebody who isn't.", "no", (c) => { lean(c, "out", 1); c.trust(-1, "Said no to the Tuesdays"); }),
        ],
      },
      telling: { say: ["> Coach thinks about lying, and you both see it.", "A bit. It's me telling you that you'll be good at it, and that you should find out before you need to."], replies: [r("warm", "Eight weeks, then.", "yes", (c) => { lean(c, "teach", 2); c.trust(5, "Took the Tuesdays"); }), r("firm", "Not yet.", "no", (c) => lean(c, "out", 1))] },
      yes: { say: "Six o'clock. One of them's called Gerald. You'll know which one.", do: (c) => c.on(30, "Coach held out a whistle. Tuesdays, beginners, eight weeks. You took it.") },
      no: { say: "Fair enough. It'll be on the hook.", do: (c) => c.on(60, "Coach held out a whistle. You weren't ready to take it. It's on the hook.") },
    },
  },
  {
    id: "after-1",
    who: "coach",
    theirs: true,
    arc: { id: "after", step: 1 },
    about: "What happened on Tuesday",
    place: (c) => (Number(c.get("teach") ?? 0) ? "Tuesday, twenty to eight. Eleven beginners are putting their shoes on, and none of them want to go home." : "The whistle's still on the hook. Somebody has polished it."),
    when: (c) => (c.days > 9 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (Number(c.get("teach") ?? 0) ? ["I was in the office. I wasn't watching.", "You showed Gerald how to breathe. I've been trying to show Gerald how to breathe since the spring."] : ["I had to take the Tuesdays myself. One of them asked where you were. He's got your walkout song on his phone.", "I told him you were busy fighting. He said he could wait."]),
        replies: (c) =>
          Number(c.get("teach") ?? 0)
            ? [r("warm", "I drove home and I'd forgotten I was tired.", "home", (x) => { lean(x, "teach", 2); x.morale(5, "Gerald breathes"); x.grow("fightIQ", 0.1, "Fight IQ"); }), r("honest", "I liked explaining it. More than the doing, even. That scared me.", "explain", (x) => { lean(x, "talk", 3); x.trust(3, "Said the frightening thing"); x.grow("fightIQ", 0.1, "Fight IQ"); }), r("joke", "Gerald's got better cardio than me.", "home", (x) => { lean(x, "teach", 1); x.morale(4, "Gerald breathes"); })]
            : [r("honest", "All right. One Tuesday.", "one", (x) => { lean(x, "teach", 2); x.trust(3, "One Tuesday"); }), r("firm", "Let him wait. I've got something left.", "wait", (x) => { lean(x, "out", 2); x.morale(2, "Something left"); })],
      },
      home: { say: "I know. It's a dirty trick, isn't it?", do: (c) => c.on(75, "You taught Gerald how to breathe. You drove home and you'd forgotten you were tired.") },
      explain: { say: "Then there's a chair somewhere with your name on it and a headset. Not everybody can say what they're seeing. You did it for eleven accountants.", do: (c) => c.on(75, "You taught Gerald how to breathe, and found out that you liked explaining it more than doing it.") },
      one: { say: "One. That's how it starts. That's how it started with everybody who's got a key to this place.", do: (c) => c.on(75, "You said: one Tuesday.") },
      wait: { say: "Good. I hoped you'd say that, and I hoped you wouldn't.", do: (c) => c.on(75, "Somebody's waiting for you on a Tuesday. You've got something left.") },
    },
  },
  {
    id: "after-2",
    who: "manager",
    theirs: true,
    arc: { id: "after", step: 2 },
    about: "A conversation that isn't about the next fight",
    place: "Somewhere quiet. For once, nobody's phone is on the table.",
    when: (c) => (c.days > 6 ? 1 : 0),
    nodes: {
      start: {
        say: ["I'd like to have the other conversation. Not when. What.", "People think there's a drop at the end, like a cliff. It's more of a corridor. It helps to know which door you're walking to."],
        replies: [
          r("warm", "A gym. This one, or one like it. With a crooked list on the door.", "gym", (c) => lean(c, "teach", 3)),
          r("honest", "A microphone. I'd like to say what I see.", "mic", (c) => lean(c, "talk", 3)),
          r("firm", "Out. All the way out. A garden, and nobody asks me to flex.", "out", (c) => lean(c, "out", 4)),
          r("quiet", "I don't know yet.", "dunno"),
        ],
      },
      gym: { say: "Then every camp from now on, you're not just training. You're stealing how it's done.", do: (c) => finish(c) },
      mic: { say: "Then after every fight you watch it back once with the sound off, and you talk. To the wall, to me, to Gerald. You'll be terrible for a year. Everybody is.", do: (c) => finish(c) },
      out: { say: "Good. That's the one people are ashamed to say. We'll put the money where nobody can flex at it.", do: (c) => finish(c) },
      dunno: { say: "That's an answer too, as long as it isn't the last one. Ask yourself on a day when you've won.", do: (c) => finish(c) },
    },
  },
];

function finish(c: Ctx): void {
  const k = top(c);
  c.morale(4, "Something after this");
  c.trust(4, "The other conversation");
  c.legacy(1);
  if (k === "teach") c.end("gym", "There's a door with a crooked list on it at the end of this. You know which way you're walking.");
  else if (k === "talk") c.end("booth", "One day there'll be a headset, and you'll say what you see. For now you practise on the wall.");
  else c.end("garden", "A garden, and nobody asks you to flex. It's a plan. Most people don't have one.");
  c.remember(k === "teach" ? "After this: a gym." : k === "talk" ? "After this: a microphone." : "After this: a garden, and nobody asks you to flex.", "after", 1);
}
