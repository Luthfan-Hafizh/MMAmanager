// After the lights: the weeks after a knockout, when the head is fine and something else isn't.

import type { Arc, Ctx, Talk } from "../types";
import { koed, made, r } from "../say";

export const LIGHTS_ARC: Arc = {
  id: "lights",
  title: "After the lights",
  about: "The scan was clear. Something else isn't.",
  mode: "fighter",
  start: (c) => (koed(c) && c.last!.ago >= 14 && c.last!.ago <= 80 && !c.w.career.coach ? 8 : 0),
};

const face = (c: Ctx, n: number) => c.set("face", Number(c.get("face") ?? 0) + n);

export const LIGHTS: Talk[] = [
  {
    id: "lights-0",
    who: "coach",
    theirs: true,
    arc: { id: "lights", step: 0 },
    about: "What your eyes did",
    place: "Pads, half speed. Coach has just lowered them.",
    when: (c) => (koed(c) || c.arc ? 1 : 0),
    nodes: {
      start: {
        say: ["You closed your eyes.", "Just now. On the right hand. I wasn't even throwing it."],
        replies: [
          r("honest", "I know. It's been like that since the fight.", "since", (c) => { face(c, 2); c.trust(5, "Said it about the eyes"); }),
          r("firm", "Something in my eye.", "eye", (c) => face(c, -1)),
          r("quiet", "(Take the gloves off.)", "gloves", (c) => face(c, 1)),
        ],
      },
      since: { say: ["Good. Then I'm not imagining it, and you're not doing it on your own.", "It isn't your chin. It's the bit of you that would like to stay alive. We've got to teach it that this is a gym."], replies: [r("firm", "How?", "how"), r("honest", "What if it doesn't learn?", "learn")] },
      learn: { say: "Then you'll have found out in here, with me, and not out there with fifteen thousand people. But it usually does.", replies: [r("firm", "How do we start?", "how")] },
      how: { say: "Slowly, and with somebody who likes you. Two weeks from now. Tennis balls first.", do: (c) => c.on(14, "Coach saw you close your eyes on a right hand that wasn't thrown. You told the truth about it.") },
      eye: { say: ["> Coach throws it again, slower. Your eyes close.", "Both of them, then."], do: (c) => c.on(16, "Coach saw you close your eyes on a right hand that wasn't thrown. You said there was something in them.") },
      gloves: { say: (c) => ["> Coach sits down on the edge of the ring next to you and starts undoing the other glove.", made(c) ? "Happened to me. It took me eleven years to say it to anybody. You're ten years and eleven months ahead." : "It happens to nearly everybody who's been where you've been. Most of them never tell a soul. So you're ahead already."], do: (c) => { c.trust(4, "Sat down with the gloves off"); c.on(14, "Coach saw you close your eyes on a right hand that wasn't thrown. You took the gloves off, and Coach sat down.") ; } },
    },
  },
  {
    id: "lights-1",
    who: "partner",
    theirs: true,
    arc: { id: "lights", step: 1 },
    about: "The first round back",
    place: "Headgear, big gloves, nobody else in the building. Your partner has checked the door twice.",
    when: (c) => (!c.injured && c.days > 7 ? 1 : 0),
    nodes: {
      start: {
        say: ["So how do you want this?", "I can miss you. I'm very good at missing people. Ask anyone."],
        replies: [
          r("honest", "Touch me. Lightly. The right hand, over and over.", "touch", (c) => { face(c, 3); c.tired(2); }, { hint: "The hard way, gently" }),
          r("firm", "Normal. If it goes, it goes.", "normal", (c) => { face(c, 1); c.tired(3); }, { hint: "Risky for the head and for the nerves" }),
          r("quiet", "Miss me. Just today.", "miss", (c) => face(c, 0)),
        ],
      },
      touch: { say: ["> The first twenty, you blink. Somewhere in the thirties you notice what colour the glove is.", "It's red, if you were wondering. Everybody always says it's bigger than they remember."], replies: [r("warm", "Again.", "end", (c) => { c.trust(6, "The first round back"); c.morale(3, "The colour of the glove"); c.on(18, "Your partner touched you with the right hand, lightly, over and over, until you saw what colour the glove was."); })] },
      normal: { say: (c) => [c.f.attrs.composure >= 11 ? "> One gets through in the second minute. You're still standing there afterwards, a bit surprised to be." : "> One gets through in the second minute. You go down on one knee without being told to, and stay there.", "You okay? Look at me. What day is it?"], replies: [r("joke", "The day you finally hit me.", "end", (c) => { c.morale(1, "Got hit, and stayed"); c.trust(3, "The first round back"); c.on(18, "You asked for a normal round. One got through."); }), r("honest", "Thursday. Give me a minute.", "end", (c) => { face(c, 1); c.trust(4, "The first round back"); c.on(20, "You asked for a normal round. One got through, and you needed a minute."); })] },
      miss: { say: ["Then I miss you. I'll miss you beautifully.", "> It's three minutes of theatre, and it's kinder than either of you will ever admit."], do: (c) => { c.trust(4, "Missed you beautifully"); c.morale(2, "Three kind minutes"); c.on(20, "Your partner spent three minutes missing you on purpose. You'd asked."); } },
    },
  },
  {
    id: "lights-2",
    who: "coach",
    theirs: true,
    arc: { id: "lights", step: 2 },
    about: "The tape you haven't watched",
    place: "The film room. The screen's off. There's one file on the desk, with a date on it.",
    when: (c) => (c.days > 6 ? 1 : 0),
    nodes: {
      start: {
        say: ["You haven't watched it. I can tell, because you talk about it like it happened to somebody you met.", "Eleven seconds. We can do it now, or we can not do it, and I'll never bring it up again."],
        replies: [
          r("firm", "Now. Before I think about it.", "now", (c) => face(c, 3)),
          r("ask", "You first. Tell me what's on it.", "first", (c) => face(c, 1)),
          r("honest", "Not now.", "not", (c) => face(c, -1)),
        ],
      },
      now: { say: ["> You watch it. Then you watch it again. By the fifth time it's a person making a mistake with their feet.", "There. See? It's just feet."], replies: [r("joke", "I've never liked those feet.", "end", (c) => { c.morale(4, "It was just feet"); c.sharp(0.02); c.on(25, "You watched it with Coach. By the fifth time, it was only a mistake with the feet."); }), r("honest", "I thought it'd be worse.", "end", (c) => { c.morale(3, "It was just feet"); c.trust(3, "Watched it together"); c.on(25, "You watched it with Coach. You'd thought it would be worse."); })] },
      first: { say: "You step left. You've always stepped left. Somebody noticed. That's the whole film: somebody did their homework.", replies: [r("firm", "All right. Put it on.", "now", (c) => face(c, 2)), r("honest", "That's enough for today.", "end", (c) => { c.trust(2, "Heard what was on it"); c.on(28, "Coach told you what was on the tape. You step left. You've always stepped left."); })] },
      not: { say: ["Then not.", "> The file goes into the drawer. It isn't locked, and you both know that."], do: (c) => c.on(30, "The tape is in Coach's drawer. You haven't watched it.") },
    },
  },
  {
    id: "lights-3",
    who: "coach",
    theirs: true,
    arc: { id: "lights", step: 3 },
    about: "Did you notice",
    place: "The gym on a Tuesday. Nothing special about it.",
    when: (c) => (c.days > 6 && !c.injured ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (Number(c.get("face") ?? 0) >= 4 ? ["Did you notice?", "The third round just now. Right hand, clean, on the forehead. You looked at it the whole way in, like it owed you money."] : ["Did you notice?", "You leaned back again. You still do it. Less. But you do it, and somebody's going to find it."]),
        replies: (c) =>
          Number(c.get("face") ?? 0) >= 4
            ? [r("joke", "It does owe me money.", "end", (x) => healed(x)), r("quiet", "(You hadn't noticed.)", "end", (x) => healed(x))]
            : [r("honest", "Then we keep going. As long as it takes.", "end", (x) => { x.grow("heart", 0.12, "Heart"); x.trust(4, "As long as it takes"); x.end("carried", "It still comes along to the gym some mornings. You train with it."); }), r("firm", "I can work around it.", "end", (x) => { x.grow("footwork", 0.1, "Footwork"); x.end("around", "You lean back a little now, and you've learned to make it work. Coach doesn't love it."); })],
      },
    },
  },
];

function healed(c: Ctx): void {
  c.grow("composure", 0.2, "Composure");
  c.grow("heart", 0.12, "Heart");
  c.morale(5, "Eyes open");
  c.trust(5, "Eyes open");
  c.end("open", "A right hand, clean, on the forehead, and you watched it the whole way in.");
}
