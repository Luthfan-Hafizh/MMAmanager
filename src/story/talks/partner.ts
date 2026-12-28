// The main sparring partner: the one who hits you every week and drives you home.

import type { Ctx, Talk } from "../types";
import { signedFight } from "../../world/core";
import { attrName, edges, koed, num, r } from "../say";

const place = (c: Ctx) => c.one(["The car park after training. Two bags on one bonnet.", "The steps outside the gym. Somebody's sharing chips.", "The changing room. Everyone else has gone."]);

/** The partner's own next fight, when it's a made-up fighter with one. */
const theirs = (c: Ctx) => (c.p.fighter ? signedFight(c.w, c.p.fighter) : undefined);
const daysTo = (c: Ctx) => { const b = theirs(c); return b ? b.day - c.w.day : 999; };

export const PARTNER: Talk[] = [
  {
    id: "pt-hard",
    who: "partner",
    theirs: true,
    about: "Yesterday's sparring",
    every: 200,
    place,
    when: (c) => (c.bout && c.days >= 14 && c.days <= 50 && !c.injured ? 26 : 0),
    nodes: {
      start: {
        say: (c) =>
          c.one([
            ["Yesterday. The last round.", "That stopped being sparring somewhere around the second minute. I've still got the ear."],
            ["Can we talk about Thursday?", "I've been hit harder, but not by somebody I give lifts to."],
            ["I told my physio it was you. She's got a picture of you on the wall now.", "She's going to throw things at it."],
            ["Three rounds, I'm your partner. The fourth one, I don't know who that was.", "I don't think you do either."],
          ]),
        replies: [
          r("warm", "I lost my head. I'm sorry.", "sorry", (c) => c.trust(4, "Said sorry for the sparring")),
          r("firm", "That's the only way it helps me.", "helps", undefined, { hint: "Harder rounds; it'll cost you with them" }),
          r("joke", "You've got another ear.", "joke"),
        ],
      },
      sorry: { say: "I know. It's fine. I just didn't want to start being afraid of Thursdays.", replies: [r("firm", "Then we set a pace, and we call it out loud.", "end", (c) => { c.trust(3, "Set a pace together"); c.sharp(0.02); c.remember("We call the pace out loud before a round.", "pace", 1); }), r("joke", "I'll buy the ice.", "end", (c) => c.trust(2, "Bought the ice"))] },
      helps: { say: "It helps you until I stop turning up. And then who hits you?", replies: [r("honest", "You're right. I'm wound up.", "sorry", (c) => c.trust(2, "Came round")), r("cold", "Somebody will.", "end", (c) => { c.sharp(0.02); c.tired(3); c.trust(-8, "\"Somebody will\""); c.remember("\"Somebody will.\" That's what you said.", "somebody", -1); })] },
      joke: { say: "It's always the same one. That's what worries me.", replies: [r("warm", "I'll go easier on it.", "end", (c) => c.trust(3, "Went easier"))] },
    },
  },
  {
    id: "pt-rounds",
    who: "partner",
    theirs: true,
    about: "Their fight",
    every: 160,
    place,
    when: (c) => (c.p.fighter && daysTo(c) >= 10 && daysTo(c) <= 45 && c.days > 20 && !c.injured ? 40 : 0),
    nodes: {
      start: {
        say: (c) => { const b = theirs(c)!; const o = c.w.fighters[b.a === c.p.fighter!.id ? b.b : b.a]; return [`${o?.surname ?? "The other corner"} is a ${o?.stance === "southpaw" ? "southpaw" : "nightmare"}, and nobody here will throw me what I need.`, "Three extra rounds a week, until the fight. I'll owe you."]; },
        replies: [
          r("warm", "Mondays, Wednesdays, Fridays. After the class.", "yes", (c) => { c.trust(8, "Gave you the extra rounds"); c.tired(5); c.remember("You stayed after class for me.", "rounds", 1); }, { hint: "Fatigue +5; they won't forget it" }),
          r("honest", "One a week. I'm saving my own legs.", "one", (c) => { c.trust(4, "Gave you a round a week"); c.tired(2); }, { hint: "Fatigue +2" }),
          r("cold", "Ask somebody else. I've got my own.", "no", (c) => c.trust(-6, "Said no to the extra rounds")),
        ],
      },
      yes: { say: "You're the only one who didn't look at the clock when I asked." },
      one: { say: "One's one more than I had this morning." },
      no: { say: ["> They nod for a bit too long.", "Yeah. No. Makes sense."] },
    },
  },
  {
    id: "pt-won",
    who: "partner",
    theirs: true,
    about: "How it went",
    every: 60,
    place,
    when: (c) => { const l = lastOf(c); return l && l.ago <= 6 && l.won ? (c.mem("rounds") ? 80 : 30) : 0; },
    nodes: {
      start: {
        say: (c) => (c.mem("rounds") ? ["I had my hand up and all I could think was: Wednesdays.", "Those rounds. That was you in there."] : ["Did you see it? Tell me you saw it."]),
        replies: [
          r("warm", "I shouted so much they moved my seat.", "seat", (c) => { c.trust(4, "Shouted for you"); c.morale(3, "A partner's win"); }),
          r("joke", "Your hands were low.", "low", (c) => c.trust(2, "\"Your hands were low\"")),
          r("honest", "I'm a bit jealous, if I'm honest.", "jealous", (c) => c.trust(3, "Honest about it")),
        ],
      },
      seat: { say: "I heard you. Everybody heard you. The other corner heard you." },
      low: { say: "They were low because I was busy winning." },
      jealous: { say: "Good. Come and get one, then. I'll shout till they move me." },
    },
  },
  {
    id: "pt-lost",
    who: "partner",
    theirs: true,
    about: "They haven't been in all week",
    every: 60,
    place: "Their front door. They're in a dressing gown at three in the afternoon.",
    when: (c) => { const l = lastOf(c); return l && l.ago >= 2 && l.ago <= 12 && l.lost ? 45 : 0; },
    nodes: {
      start: {
        say: (c) => [`${c.p.fighter!.streak <= -3 ? `That's ${num(-c.p.fighter!.streak)} now.` : "I don't want to talk about it."}`, "I've been looking at jobs. Real ones. With a chair."],
        replies: [
          r("warm", "Get dressed. We're going to eat something and not talk about it.", "eat", (c) => c.trust(7, "Came round after the loss")),
          r("firm", "You can have a week. Then I'm coming back with the gloves.", "week", (c) => c.trust(5, "Gave you a week")),
          r("honest", "What if the chair's the right idea?", "chair", (c) => c.trust(3, "Took the question seriously")),
        ],
      },
      eat: { say: ["> It takes a while. There's a lot of looking for socks.", "You're paying, though."], do: (c) => c.morale(2, "An afternoon off") },
      week: { say: "Eight days.", replies: [r("joke", "Seven, and you're shaving.", "end", (c) => c.trust(1, "Seven, and you're shaving"))] },
      chair: { say: ["Then it'll still be there when I'm thirty-five.", "> They look at the gloves on the hook for a second.", "I'll be in on Monday. Don't make a thing of it."] },
    },
  },
  {
    id: "pt-door",
    who: "partner",
    theirs: true,
    about: "They're at your door with food",
    every: 200,
    waits: 5,
    place: "Your front door. Two carrier bags and no announcement.",
    when: (c) => (c.last?.lost && c.last.ago >= 2 && c.last.ago <= 6 ? 50 : 0),
    nodes: {
      start: {
        say: (c) => [koed(c) ? "You're not supposed to look at screens, so I'm here to be boring in person." : "I'm not here to talk about it. I brought too much rice."],
        replies: [
          r("warm", "Come in. I'm glad it's you.", "in", (c) => { c.morale(4, "Somebody at the door"); c.trust(4, "Let you in"); }),
          r("quiet", "I'd rather be on my own tonight.", "alone"),
          r("joke", "Is that a card from everybody?", "card", (c) => c.morale(3, "The card")),
        ],
      },
      in: { say: ["> You eat on the floor. Something is on the television, and neither of you could say what it's about."] },
      alone: { say: "Fair enough. Then the rice is yours, and I was never here.", do: (c) => c.trust(1, "The rice") },
      card: { say: ["> It is. Everybody has signed it. Somebody has drawn you taller than you are, holding a flag.", "The flag was a group decision."] },
    },
  },
  {
    id: "pt-away",
    who: "partner",
    theirs: true,
    about: "The two of you, lately",
    every: 300,
    place,
    when: (c) => (c.p.mood <= 38 ? 40 : 0),
    nodes: {
      start: {
        say: (c) => [c.mem("somebody") ? "\"Somebody will.\" You remember that? I do." : "You've stopped saying hello. I don't know if you noticed.", "I'll keep doing the rounds. I'd just rather do them with somebody I like."],
        replies: [
          r("honest", "You're right. I've been a wall.", "wall", (c) => { c.trust(10, "Owned up to it"); c.forget("somebody"); }),
          r("warm", "Saturday. My place. I'll cook, badly.", "sat", (c) => { c.trust(8, "Asked you over"); c.morale(2, "Friends again"); }),
          r("cold", "We're not here to be friends.", "no", (c) => c.trust(-6, "\"We're not here to be friends\"")),
        ],
      },
      wall: { say: "A wall with a decent left hook, to be fair." },
      sat: { say: "I'll bring food, then. For after." },
      no: { say: "No. I suppose we aren't." },
    },
  },

  // ---------- your questions ----------
  {
    id: "ask-game",
    who: "partner",
    about: "Ask what they'd attack",
    every: 90,
    place,
    when: () => 1,
    nodes: {
      start: {
        say: "In you? Do you want the nice answer, or the one I use on Thursdays?",
        replies: [r("ask", "Thursdays.", "thu"), r("joke", "The nice one, then the other one.", "nice")],
      },
      nice: { say: (c) => `The nice one: I wear the big headgear because of your ${attrName(edges(c).best)}.`, replies: [r("ask", "And the other one?", "thu", (c) => c.morale(1, "The nice answer"))] },
      thu: {
        say: (c) => { const e = edges(c); return [`Your ${attrName(e.worst)}. Every time. When I'm losing a round, that's where I go, and it works about half the time.`, c.f.attrs.discipline <= 9 ? "Also you smile just before you do something stupid." : "I shouldn't have told you that. Now you'll fix it and I'll have to think of something."]; },
        do: (c) => c.fact("What they'd attack", attrName(edges(c).worst)),
        replies: [r("firm", "Do it to me all month. Until it stops working.", "end", (c) => { c.trust(3, "Asked for the truth"); if (c.fc.camp) c.sharp(0.02); else c.morale(1, "Something to work on"); }), r("warm", "Thanks. I mean it.", "end", (c) => c.trust(2, "Asked for the truth"))],
      },
    },
  },
  {
    id: "ask-stay",
    who: "partner",
    about: "Ask for extra rounds",
    every: 60,
    place: "The end of the last class. The timer's still running.",
    when: (c) => (c.fc.camp && c.bout && c.days >= 12 && !c.injured && c.f.fatigue < 72 ? 2 : 0),
    nodes: {
      start: {
        say: (c) => (c.p.mood >= 45 ? (c.mem("rounds") ? "After what you did for me? Shut the door." : "How many?") : "Now? I've got a thing."),
        replies: (c) => (c.p.mood >= 45
          ? [r("firm", (x) => `Three. And be ${x.opp?.surname ?? "the other one"}.`, "three", (x) => { x.sharp(0.04); x.tired(5); x.trust(1, "Extra rounds"); }, { hint: "Plan +4, fatigue +5" }), r("honest", "One good one.", "one", (x) => { x.sharp(0.02); x.tired(2); }, { hint: "Plan +2, fatigue +2" })]
          : [r("warm", "It'd mean a lot. I know I haven't been easy.", "ok", (x) => { x.trust(4, "Asked nicely"); x.sharp(0.02); x.tired(2); }, { hint: "Plan +2, fatigue +2" }), r("quiet", "Never mind.", "end")]),
      },
      three: { say: (c) => [`> They put in the other mouthguard and shuffle their feet the way ${c.opp?.surname ?? "the opponent"} does. It's a bit too good.`] },
      one: { say: "One good one. Nobody ever does just the one." },
      ok: { say: "...One. And I'm still annoyed." },
    },
  },
];

function lastOf(c: Ctx): { ago: number; won: boolean; lost: boolean } | null {
  const x = c.p.fighter;
  if (!x || x.lastFight === null) return null;
  const id = x.bouts[x.bouts.length - 1];
  const b = c.w.bouts[id];
  if (!b?.res?.winner) return null;
  const won = b.res.winner === (b.a === x.id ? "a" : "b");
  return { ago: c.w.day - b.day, won, lost: !won };
}
