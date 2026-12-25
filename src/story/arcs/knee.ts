// The knee: something small that you haven't told anybody. It can end as nothing at all, or on an
// operating table, and that's mostly up to who you tell and when.

import type { Arc, Ctx, Talk } from "../types";
import { INJURY } from "../../data/injuries";
import { playerInjured } from "../../career/injury";
import { plural } from "../../core/util";
import { easeOff, r } from "../say";

export const KNEE_ARC: Arc = {
  id: "knee",
  title: "The knee",
  about: "It clicks on the stairs. You haven't told anybody.",
  mode: "fighter",
  start: (c) => (!c.injured && !c.bout && !c.w.career.coach && c.age >= 24 && c.f.bouts.length >= 4 ? 1 : 0),
};

const hide = (c: Ctx) => c.set("hid", Number(c.get("hid") ?? 0) + 1);

export const KNEE: Talk[] = [
  {
    id: "knee-0",
    who: "partner",
    theirs: true,
    arc: { id: "knee", step: 0 },
    about: "The way you came down the stairs",
    place: "The stairs down from the changing room. Your partner's behind you, and has stopped.",
    when: (c) => (!c.injured && c.days > 12 ? 1 : 0),
    nodes: {
      start: {
        say: ["You went down those sideways.", "Left knee? Don't. I've sparred you four hundred times. I know what your knee sounds like, and it doesn't sound like that."],
        replies: [
          r("honest", "It's been a week. It clicks.", "clicks"),
          r("firm", "It's nothing. And you didn't see it.", "secret", (c) => hide(c), { hint: "Train on; it could go" }),
          r("joke", "That was the stairs.", "stairs"),
        ],
      },
      stairs: { say: "The stairs are concrete.", replies: [r("honest", "...It clicks.", "clicks"), r("firm", "Leave it.", "secret", (c) => hide(c), { hint: "Train on; it could go" })] },
      clicks: {
        say: "Have you told Coach?",
        replies: [
          r("firm", "I'm going up there now.", "told", (c) => { c.set("told", 1); c.trust(3, "Told somebody about the knee"); }, { hint: "Light training for two weeks" }),
          r("honest", "If I tell Coach, I lose the next one.", "lose"),
        ],
      },
      lose: { say: "If you don't, you might lose the next four. But it's your knee. I'm just the one who has to spar it.", replies: [r("firm", "All right. I'll tell Coach.", "told", (c) => { c.set("told", 1); c.trust(4, "Told somebody about the knee"); }, { hint: "Light training for two weeks" }), r("quiet", "Two weeks. If it isn't better, I'll say.", "secret", (c) => hide(c), { hint: "Train on; it could go" })] },
      told: { say: ["> It takes four minutes, and nobody shouts. A physio bends it one way, then the other, and says a word you've never heard, twice."], do: (c) => { const was = easeOff(c, 0); c.vow("rest", 14, "keep it light for two weeks", { was }); c.on(16, "It clicked on the stairs. Your partner heard it, and you told Coach the same day."); } },
      secret: { say: "I didn't see it. Okay. I'll go right on not seeing it, and I'll keep my weight off that side. That's the best I can do.", do: (c) => { c.trust(-2, "Asked to keep quiet about the knee"); c.on(18, "It clicked on the stairs. Your partner heard it. You asked for it to stay between you."); } },
    },
  },
  {
    id: "knee-1",
    who: "coach",
    theirs: true,
    arc: { id: "knee", step: 1 },
    about: (c) => (c.get("told") ? "The physio's piece of paper" : "Two good rounds and a bad one"),
    place: (c) => (c.get("told") ? "Coach has the physio's piece of paper, and is reading it at arm's length." : "Coach has stopped the round. You were winning it."),
    when: (c) => (!c.injured && c.days > 8 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (c.get("told") ? ["\"Irritated.\" That's what it says here. I could have told them that for free, about you.", "Three more weeks of this and it's nothing. A normal week tomorrow, and it's a hospital car park. What do you want?"] : ["You switched stance. You never switch stance.", "You've done it all week, every time you had to push off the left. Is there something you'd like to tell me?"]),
        replies: (c) =>
          c.get("told")
            ? [r("firm", "Three weeks. I'll swim.", "swim", undefined, { hint: "Normal training at most; no more" }), r("cold", "It's fine. I've got things to do.", "push", (x) => hide(x), { hint: "It could go" })]
            : [r("honest", "The knee. Two weeks now.", "late", (x) => x.trust(2, "Told the truth, late")), r("firm", "I'm working on something new.", "new", (x) => hide(x), { hint: "It could go" })],
      },
      swim: { say: "Swim. Good. You'll hate it. Everybody hates it, and then it works, and then they hate it a bit less.", do: (c) => { easeOff(c, 1); c.tired(-5); c.set("good", 1); c.on(22, "\"Irritated\", it said on the paper. You swam for three weeks."); } },
      push: { say: ["> The paper is folded in half, and in half again.", "Then you'll sign the back of this. I want it in writing that I told you."], do: (c) => c.on(12, "\"Irritated\", it said on the paper. You had things to do.") },
      late: { say: ["Two weeks. And who else knew?", "> You don't answer, and your partner becomes very interested in a water bottle.", "Right. Physio, now. And you two are both doing the mats tonight."], do: (c) => { const was = easeOff(c, 0); c.vow("rest", 14, "keep it light for two weeks", { was }); c.set("good", c.rng.chance(0.75) ? 1 : 0); c.on(18, "You'd switched stance for two weeks. Coach noticed, and you told the truth."); } },
      new: { say: ["Something new.", "> Coach lets the round go on. You win it. It hurts all the way home."], do: (c) => c.on(12, "You'd switched stance for two weeks. \"Something new\", you said.") },
    },
  },
  {
    id: "knee-2",
    who: "coach",
    theirs: true,
    arc: { id: "knee", step: 2 },
    about: "The knee",
    place: (c) => (goes(c) ? "The mats. Everybody's standing still, and nobody's standing near you." : "The stairs again. You're halfway down before you notice how you're doing it."),
    when: (c) => (!c.injured && c.days > 5 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (goes(c) ? ["Don't get up. Don't. Look at me.", "I heard it from the desk."] : ["Straight down, one foot at a time, like a person.", "I'm not going to say anything about it. I'm just going to stand here and enjoy it."]),
        do: (c) => {
          if (!goes(c)) return;
          const inj = playerInjured(c.w, c.rng, c.f, INJURY.mcl, "training");
          c.fact("Injury", `${inj.name}, about ${plural(Math.max(1, Math.round((inj.until - c.w.day) / 7)), "week")}`, "bad");
        },
        replies: (c) =>
          goes(c)
            ? [r("honest", "You told me. In writing.", "hurt", (x) => x.trust(3, "\"You told me\"")), r("quiet", "(Say nothing. Hold the sleeve.)", "hurt", (x) => x.trust(1, "Held on"))]
            : [r("joke", "It was the stairs all along.", "fine"), r("warm", "Thanks for making me swim.", "fine", (x) => x.trust(4, "The knee held"))],
      },
      hurt: { say: "I'm not going to say it. You know I'm not going to say it. Somebody get the door.", do: (c) => c.end("tore", "It went, on an ordinary afternoon, on the left side. Everybody in the room had heard it.") },
      fine: { say: "Mm. Put the knee sleeve back on.", do: (c) => { c.grow("toughness", 0.1, "Toughness"); c.morale(3, "The knee held"); c.end("held", "Straight down the stairs, one foot at a time. It turned out to be nothing, which is what telling somebody buys you."); } },
    },
  },
];

/** Whether it goes: twice hidden is very likely, once is a gamble, told in time never. */
function goes(c: Ctx): boolean {
  if (c.get("good")) return false;
  const hid = Number(c.get("hid") ?? 0);
  const roll = ((c.arc?.start ?? 0) * 7 + c.f.bouts.length * 13) % 10;
  return hid >= 2 ? roll < 9 : hid === 1 ? roll < 5 : roll < 2;
}
