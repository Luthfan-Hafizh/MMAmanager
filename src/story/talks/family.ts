// Home. Only for a fighter the player made: a sister or a brother, a kitchen, a phone that rings
// on Sundays.

import type { Ctx, Talk } from "../types";
import { fmtDate } from "../../core/time";
import { money } from "../../core/util";
import { PROMOTIONS } from "../../data/promotions";
import { easeOff, koed, num, r, weekday } from "../say";

const kitchen = (c: Ctx) => c.one(["Sunday. The phone's propped up against a teapot.", "Sunday. Somebody's cooking behind the voice.", "Sunday evening. A bad line and a good mood."]);
const visitCost = (c: Ctx) => { const g = c.w.gyms[c.f.gym]; return g && g.country !== c.f.country ? 1400 : 250; };
const atHome = (c: Ctx) => { const ev = c.bout ? c.w.events[c.bout.ev] : undefined; return !!ev && ev.country === c.f.country; };

export const FAMILY: Talk[] = [
  {
    id: "fam-sunday",
    who: "family",
    theirs: true,
    about: "Sunday",
    every: 75,
    waits: 6,
    place: kitchen,
    // It rings on a Sunday, and it can be rung back for days after.
    cast: (c) => c.set("rang", 1),
    when: (c) => (weekday(c.w) === 6 || c.get("rang") ? 34 : 0),
    missed: (c) => { c.trust(-3, "Didn't pick up on Sunday"); c.remember("You didn't pick up on Sunday.", "nopick", -1); },
    nodes: {
      start: {
        say: (c) => [
          c.mem("nopick") ? "You picked up. I had a whole speech ready for your voicemail." : c.one([
            "You sound tired. Is it real tired or gym tired?",
            "I'm calling so that you know what day it is.",
            "Mum says hello. She's also asking if you're eating, so say yes.",
            "Nothing's wrong. Why does everybody think something's wrong when I ring?",
            "I've got eleven minutes before the oven goes. Talk.",
            "The neighbour asked what you do. I said logistics. Don't laugh, it was easier.",
            "It's Sunday, so I'm ringing. That's the whole reason.",
            "You're on speaker. Don't say anything rude.",
            "I dreamt you'd lost a tooth. Have you lost a tooth?",
            "I'm sitting in the car outside the shop. I didn't want to go in yet. How are you?",
          ]),
          c.mem("home") && c.w.day - c.mem("home")!.day < 200 ? "They still talk about your visit. The neighbours got the long version." : "",
        ],
        do: (c) => c.forget("nopick"),
        replies: [
          r("honest", "It's been a hard month, actually.", "hard", (c) => c.trust(4, "Told them the truth")),
          r("warm", "Tell me about you first.", "you", (c) => c.trust(5, "Asked about them")),
          r("firm", "All good. Can't talk long.", "short", (c) => c.trust(-1, "Cut the call short")),
          r("joke", "I'm eating. I'm eating right now. Listen.", "eat", (c) => { c.trust(2, "A good Sunday"); c.morale(1, "A good Sunday"); }),
        ],
      },
      hard: {
        say: (c) => [c.run <= -2 ? "I know. I watch them, you know. I pretend I don't, but I do." : "Do you want me to say something clever, or do you want me to just stay on the line?"],
        replies: [
          r("quiet", "Just stay on the line.", "stay", (c) => c.morale(4, "Somebody on the line")),
          r("ask", "Say something clever.", "clever", (c) => c.morale(2, "Something clever")),
          r("warm", "I might come home for a few days.", "visit", undefined, { if: (c) => c.days > 35 }),
        ],
      },
      stay: { say: ["> Somebody does the washing up. A door closes. The line stays open.", "Still here."] },
      clever: { say: "It's only ever a month. There. That's all I had." },
      you: {
        say: (c) => c.one(["Me? I got the promotion. I was going to wait for you to ask. I had a bet on with myself.", "The car's finally dead. I held a small service in the car park.", "I'm learning to swim. At my age. There's a seven-year-old who overtakes me."]),
        replies: [r("warm", "I should have asked sooner.", "end", (c) => { c.morale(2, "News from home"); c.trust(2, "Listened"); }), r("joke", "I need all of the details.", "end", (c) => { c.morale(3, "News from home"); c.trust(2, "Listened"); })],
      },
      short: { say: "You never can. Sunday after next, then. I'm writing it down." },
      eat: { say: "That's cereal. That's a cereal noise." },
      visit: { say: "Don't say that if you're not going to. She'll start cooking tonight.", replies: [r("firm", "Then tell her to start.", "end", (c) => { c.vow("home", 45, "come home for a few days", {}); c.trust(3, "Said you'd come home"); }, { hint: "Come home within six weeks: ask them when you can" }), r("honest", "Then don't tell her yet.", "end")] },
    },
  },
  {
    id: "fam-ko",
    who: "family",
    theirs: true,
    about: "The fight",
    every: 90,
    waits: 5,
    place: "The phone, at a time she never calls.",
    when: (c) => (koed(c) && c.last!.ago >= 1 && c.last!.ago <= 5 ? 120 : 0),
    missed: (c) => c.trust(-5, "Didn't call back after the knockout"),
    nodes: {
      start: {
        say: (c) => [c.last!.b.res!.method === "KO" ? "You didn't move for eleven seconds. I counted, because I couldn't do anything else." : "I saw the referee jump in. I've watched it three times now, and every time I want to jump in before him.", "Mum left the room. Say something, please. Anything, so I know it's you."],
        replies: [
          r("warm", "It's me. I'm here. I remember everything after the lights.", "here", (c) => c.trust(6, "Rang them back")),
          r("honest", (c) => (c.last!.b.res!.method === "KO" ? "I don't remember it. That scared me too." : "My legs just went. That scared me too."), "scared", (c) => c.trust(7, "Told them the truth")),
          r("firm", "It's the job. I'm fine.", "job", (c) => c.trust(-4, "\"It's the job\"")),
        ],
      },
      here: { say: "Okay. Okay. Then I'm going to be angry with you for a minute, and then I'm going to put her on.", replies: [r("warm", "Be angry. Then put her on.", "end", (c) => c.morale(4, "A voice from home"))] },
      scared: { say: ["> Neither of you says anything for a while.", "Will you get the scan? The real one, not the one where they shine a torch at you."], replies: [r("firm", "I'll get the scan.", "end", (c) => { c.morale(3, "A voice from home"); c.vow("rest", 21, "stay out of sparring for three weeks", { was: easeOff(c, 0) }); }, { hint: "Light training for three weeks" }), r("cold", "They'd have told me.", "end", (c) => c.trust(-3, "\"They'd have told me\""))] },
      job: { say: "It's the job. All right. I'll tell her that. That'll help." },
    },
  },
  {
    id: "fam-belt",
    who: "family",
    theirs: true,
    about: "Everybody's here",
    every: 300,
    waits: 6,
    place: "A video call. There are at least nine people in a kitchen for four.",
    when: (c) => (c.last?.won && c.last.belt && c.last.ago <= 4 ? 130 : 0),
    nodes: {
      start: {
        say: ["Everybody shout on three. One, two...", "> Nothing you could call a word. A pan lid. A dog.", "Show us! Hold it up! No, the other way, it's upside down."],
        replies: [
          r("warm", "It's for all of you.", "all", (c) => { c.trust(5, "Shared it with them"); c.morale(4, "A kitchen full of people"); }),
          r("joke", "Who let the dog in?", "dog", (c) => { c.trust(3, "Shared it with them"); c.morale(4, "A kitchen full of people"); }),
          r("quiet", "(Don't say anything. You can't, for a second.)", "quiet", (c) => { c.trust(6, "Couldn't speak"); c.morale(5, "A kitchen full of people"); }),
        ],
      },
      all: { say: "She's crying. She says she isn't. She's crying into the rice." },
      dog: { say: "We don't have a dog. We've been trying to work it out since the second round." },
      quiet: { say: "Take your time. We've got you on the big screen. We can wait." },
    },
  },
  {
    id: "fam-tickets",
    who: "family",
    theirs: true,
    about: "Tickets",
    every: 200,
    waits: 8,
    place: kitchen,
    when: (c) => (c.bout && atHome(c) && c.days >= 10 && c.days <= 40 && c.level >= 1 ? 45 : 0),
    nodes: {
      start: {
        say: (c) => [`${c.w.events[c.bout!.ev]?.city ?? "Home"}. That's practically the kitchen, and you were going to tell us when?`, c.mem("front") ? "She's kept the shoes from last time. She's coming whether you like it or not, so this is just manners." : "Mum wants to come. She's never been. I don't know if it's a good idea, so I'm asking you."],
        replies: [
          r("warm", "Bring her. Front row, on my side.", "bring", (c) => { c.pay(-ticketCost(c), "Family tickets"); c.trust(6, "Front row"); c.morale(4, "Family in the front row"); c.remember("She saw you fight, from the front row.", "front", 1); }, { hint: (c) => `${money(ticketCost(c))}, morale up`, if: (c) => c.afford(ticketCost(c)) }),
          r("honest", "Not in the arena. I'd be looking for her face the whole time.", "no", (c) => c.trust(3, "Honest about the tickets")),
          r("firm", "You come. She watches from the sofa.", "you", (c) => { c.trust(4, "One ticket"); c.morale(2, "Somebody in your corner"); }),
        ],
      },
      bring: { say: "She's bought shoes. For a cage fight. I'm sending you a photo." },
      no: { say: "I'd worked that out. I just wanted you to be the one who said it." },
      you: { say: "I'll text her every round. I'll lie about at least one of them." },
    },
  },
  {
    id: "fam-many",
    who: "family",
    theirs: true,
    about: "How many more",
    every: 420,
    place: "A walk. Nobody's phone is out.",
    when: (c) => (c.age >= 32 && (c.f.rec.koL >= 2 || c.age >= 35) && !c.bout ? 22 : 0),
    nodes: {
      start: {
        say: (c) => ["I'm not going to tell you to stop. I promised myself that on the way here.", c.f.rec.koL >= 2 ? `But how many more? I've got ${num(c.f.rec.koL)} of them in my head already, and I don't get to stop watching those.` : "But how many more? I used to look at your face first when you came through the door. Now I look at your hands."],
        replies: [
          r("honest", "I don't know. I tell myself two, and then I tell myself two again.", "two", (c) => c.trust(5, "Didn't pretend")),
          r("firm", "Until I'm not getting better.", "better", (c) => c.trust(1, "A straight answer")),
          r("warm", "You'll be the first to know. Before Coach. Before anyone.", "first", (c) => { c.trust(7, "You'd be the first to know"); c.remember("You'll tell me first, when it's time.", "first", 1); }),
        ],
      },
      two: { say: "Two. All right. I'll tell her two, and then I'll tell her two again." },
      better: { say: "And who tells you that? You, I suppose. That's the bit I don't like." },
      first: { say: ["> A long hug, the kind that's a bit too tight on the ribs.", "Sorry. Is that one of the bad ones?"], do: (c) => c.morale(3, "Said it to family") },
    },
  },
  {
    id: "fam-distance",
    who: "family",
    theirs: true,
    about: "You've gone quiet",
    every: 260,
    place: kitchen,
    when: (c) => (c.p.mood <= 40 ? 45 : 0),
    nodes: {
      start: {
        say: ["I read about you more than I hear from you. I know what you weigh. I don't know how you are."],
        replies: [
          r("honest", "I've been hiding from everybody. It isn't you.", "hiding", (c) => c.trust(10, "Told them the truth")),
          r("warm", "Come and stay. Next month. See it for yourself.", "come", (c) => { c.trust(9, "Asked them to come"); c.pay(-Math.min(600, visitCost(c)), "A visit from home", "living"); c.morale(3, "A visit from home"); }, { hint: (c) => money(Math.min(600, visitCost(c))), if: (c) => c.afford(600) }),
          r("cold", "I've got a career to run.", "career", (c) => c.trust(-6, "\"I've got a career to run\"")),
        ],
      },
      hiding: { say: "I know. You did it when you were nine, too. You were in the wardrobe for four hours and you'd taken a sandwich." },
      come: { say: "I'm bringing food. Don't argue. They'll stop me at the airport again." },
      career: { say: ["> The line stays quiet long enough for you to check it's still open.", "Yes. I read about it."] },
    },
  },

  // ---------- yours ----------
  {
    id: "ask-home",
    who: "family",
    about: (c) => `Go home for a few days (${money(visitCost(c))})`,
    every: 120,
    place: "The kitchen. Your chair is still your chair.",
    when: (c) => (c.days > 28 && !(c.last && c.last.ago < 2) && c.afford(visitCost(c)) ? 1 : 0),
    nodes: {
      start: {
        say: ["Mum\tYou're thin. Sit down. Don't tell me it's on purpose.", "She's been cooking since you rang. I've been told to act surprised."],
        do: (c) => c.pay(-visitCost(c), "A few days at home", "living"),
        replies: [
          r("warm", "I'm staying till Thursday. Put me to work.", "work", (c) => { c.tired(-10); c.morale(5, "A few days at home"); c.trust(6, "Came home"); c.remember("You came home and fixed the gate.", "home", 1); }, { hint: "Fatigue −10, morale up" }),
          r("honest", "I just want to sleep in my old bed.", "bed", (c) => { c.tired(-14); c.morale(3, "A few days at home"); c.trust(4, "Came home"); c.remember("You slept for fourteen hours in your old bed.", "home", 1); }, { hint: "Fatigue −14, morale up" }),
        ],
      },
      work: { say: ["Mum\tThe gate. It's been waiting for you since the spring.", "There's no hurry. There's been no hurry since the spring."] },
      bed: { say: ["Mum\tIt's made. It's always made.", "She tells people it's a guest room. We've never had a guest."] },
    },
  },
  {
    id: "ask-family",
    who: "family",
    about: "Ring home",
    every: 28,
    place: "The phone rings twice. It never gets to three.",
    when: () => 1,
    nodes: {
      start: {
        say: (c) => c.one(["Who died?", "It's not Sunday. What's happened?", "Hang on, I'm on a ladder. It's fine. Go on."]),
        replies: [
          r("joke", "Nobody. I just wanted to hear you panic.", "nobody", (c) => c.trust(3, "Rang for no reason")),
          r("warm", "Nothing. I miss you.", "miss", (c) => { c.trust(4, "Rang to say so"); c.morale(2, "Rang home"); }),
          r("honest", (c) => (c.bout ? `It's the fight. ${c.days <= 21 ? "It's close now." : "I keep thinking about it."}` : "I don't know what I'm doing next."), "talk", (c) => c.trust(3, "Rang to talk")),
        ],
      },
      nobody: { say: "Well, it worked. What are you eating?" , do: (c) => c.morale(1, "Rang home") },
      miss: { say: ["...Right. Well. Same.", "> A cough. A cupboard door.", "Don't get used to it."] },
      talk: { say: (c) => (c.bout ? `Then think about it out loud. I've got until ${fmtDate(c.bout.day, { year: false })}, same as you.` : "You didn't know when you were sixteen, either. You turned up at the gym with the wrong shoes. It went all right."), do: (c) => c.morale(2, "Talked it out") },
    },
  },
];

/** Tickets for the family, by the size of the stage. */
const ticketCost = (c: Ctx): number => ({ amateur: 40, local: 60, regional: 120, tryout: 200, league: 500, major: 1200 })[c.f.promo ? PROMOTIONS[c.f.promo].tier : "local"] ?? 100;
