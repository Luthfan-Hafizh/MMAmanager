// The agency's talks: a client who rings at midnight, and a matchmaker who wants something. Here
// "you" is the agency. A real fighter you manage isn't given words: what they say is told.

import type { Ctx, Talk } from "../types";
import { lowerStart, countWord, money, plural } from "../../core/util";
import { fullName, recordText } from "../../world/core";
import { cantPromise, makePromise, openPromise, PROMISE, type PromiseKind } from "../../career/promises";
import { nextWant } from "../../career/promoter";
import { askForFight } from "../../career/offers";
import { attrName, cap, easeOff, edges, fightDay, focusFor, leak, num, pron, r, setFocus, shine } from "../say";
import { cutOf } from "../../career/share";

/** What a client says; a real one is told about instead. */
const says = (c: Ctx, line: string, told: string): string => (c.real ? `> ${told}` : line);
const P = (c: Ctx) => pron(c.f.sex);
const office = (c: Ctx) => c.one(["Your office. Two chairs, and a plant somebody else waters.", `The phone. It's ten to midnight, and it's ${c.first}.`, `A bench outside ${c.w.gyms[c.f.gym]?.name ?? "the gym"}. ${c.first} still has the wraps on.`]);
const cut = (c: Ctx) => cutOf(c.w, c.f.id);

const offer = (c: Ctx): PromiseKind[] => (["ufc", "bigger", "title", "active"] as PromiseKind[]).filter((k) => !cantPromise(c.w, c.f, k)).slice(0, 3);
const PROMISE_SAY: Record<PromiseKind, string> = { ufc: "The UFC. Eighteen months.", bigger: "A bigger promotion, inside a year.", title: "A title fight, inside a year.", active: "Three fights in twelve months. No waiting." };

const promise = (kind: PromiseKind) => (c: Ctx) => {
  makePromise(c.w, c.f, kind);
  c.fact("Promised", lowerStart(PROMISE[kind].label));
  c.trust(6, "The agency made a promise");
  c.remember(`You promised: ${lowerStart(PROMISE[kind].label)}.`, "promise", 1);
};

export const AGENCY: Talk[] = [
  // ---------- the client comes to you ----------
  {
    id: "cl-hello",
    who: "client",
    theirs: true,
    once: true,
    waits: 14,
    about: "What this is for",
    place: (c) => `Your office. ${c.first} has read the contract twice, and put it down the right way round for you.`,
    when: (c) => (c.agency && c.f.bouts.length < 40 ? 32 : 0),
    nodes: {
      start: {
        say: (c) => [
          says(c, "I've had people tell me what they'd do for me. I'd rather tell you what I need, and you say if you can't.", `${c.first} would rather say what ${P(c).he} need${P(c).s}, and have you say if you can't.`),
          says(c, "I don't want to find things out from the internet. That's it. That's the list.", `It's a short list: no finding things out from the internet.`),
        ],
        replies: [
          r("honest", "Then you'll hear the bad calls first. From me, the same day.", "bad", (c) => { c.trust(5, "Bad news first, the same day"); c.remember("Bad news first, the same day. That's what you said.", "badnews", 1); }),
          r("firm", "Done. And I need you to pick up when I ring.", "ring", (c) => c.trust(3, "Pick up when I ring")),
          r("ask", "And what do you want out of it?", "want"),
        ],
      },
      bad: { say: (c) => says(c, "People say that.", `${c.first} has heard that one before, and says so without saying it.`), replies: [r("firm", "People do. I'm writing it on the contract.", "end", (c) => { c.trust(3, "Wrote it on the contract"); c.morale(2, "An agency that writes it down"); }), r("quiet", "(Hold out your hand.)", "end", (c) => { c.trust(2, "A handshake"); c.morale(1, "A handshake"); })] },
      ring: { say: (c) => says(c, "I don't always see it. I train.", `${c.first} trains. The phone's in a locker.`), replies: [r("joke", "Then I'll ring the locker.", "end", (c) => { c.trust(2, "Will ring the locker"); c.morale(1, "The locker"); }), r("honest", "Then I'll ring again.", "end", (c) => c.trust(3, "Will ring again"))] },
      want: {
        say: (c) => says(c, c.age < 27 ? "To find out how good I am. Before somebody else decides it." : "Two or three years that count. Then a life that isn't in a cage.", c.age < 27 ? `${c.first} wants to find out how good ${P(c).he} ${P(c).is}, before somebody else decides it.` : `${c.first} wants two or three years that count, and a life after them.`),
        replies: [r("warm", "That I can work with.", "end", (c) => { c.trust(4, "Asked what they want"); c.morale(3, "Somebody asked"); c.remember(c.age < 27 ? "To find out how good I am. That's what I told you." : "Two or three years that count. That's what I told you.", "want", 1); }), r("firm", "Then we don't waste a single one of them.", "end", (c) => { c.trust(3, "Asked what they want"); c.morale(3, "Not one wasted"); c.remember("Not a single year wasted. That's what we said.", "want", 1); })],
      },
    },
  },
  {
    id: "cl-loss",
    who: "client",
    theirs: true,
    every: 20,
    waits: 8,
    about: (c) => `After the ${c.last?.opp.surname ?? "last"} fight`,
    place: office,
    when: (c) => (c.last?.lost && c.last.ago >= 1 && c.last.ago <= 10 ? 105 + (c.run <= -2 ? 5 : 0) : 0),
    missed: (c) => { c.trust(-5, "Nobody rang after the fight"); c.morale(-3, "Nobody rang after the fight"); c.remember("I lost, and nobody rang.", "norang", -1); },
    nodes: {
      start: {
        say: (c) => [
          c.run <= -3 ? says(c, `That's ${num(-c.run)}. You can say it. I've been saying it since ${fightDay(c)}.`, `That's ${num(-c.run)} in a row. ${c.first} gets there before you do.`) : says(c, leak(c).own, `${c.first} knows what went wrong, and says it first.`),
          says(c, "What are they saying? The people you talk to.", `${c.first} asks what they're saying, the people you talk to.`),
        ],
        replies: [
          r("honest", (c) => (c.run <= -2 ? "That the next one matters. They're not wrong." : "That you lost a fight. Nothing worse than that."), "honest", (c) => c.trust(5, "Told the truth after a loss")),
          r("warm", "I haven't asked them. I rang to ask you.", "ask", (c) => { c.trust(6, "Rang to ask how it was"); c.morale(4, "Somebody rang"); }),
          r("firm", "They'll say something else after the next one. Here's what we do.", "plan"),
          r("cold", "They're saying I should have more clients.", "cold", (c) => { c.trust(-9, "A joke at the wrong time"); c.morale(-6, "A joke at the wrong time"); c.remember("I lost, and you made a joke about it.", "joke", -1); }),
        ],
      },
      honest: { say: (c) => says(c, "Okay. I can train with that. I can't train with \"they love you\".", `${c.first} nods. That's something to train with.`), replies: [r("firm", (c) => `Then it's ${leak(c).work}, first thing, for a month.`, "end", (c) => { setFocus(c, leak(c).focus); c.morale(2, "A plan by Monday"); }, { hint: (c) => `Training: ${leak(c).work}` }), r("warm", "A week off first.", "end", (c) => { const was = easeOff(c, 0); c.vow("rest", 7, "leave the training light for a week", { was }); c.morale(4, "A week off"); }, { hint: "Light training for a week" })] },
      ask: { say: (c) => says(c, "Oh. It's... I watched the washing go round for an hour. That's how it is.", `There's a long pause. Then ${c.first} talks for twenty minutes, and none of it's about fighting.`), replies: [r("warm", "Then I'll ring tomorrow, too.", "end", (c) => { c.trust(3, "Rang again the next day"); c.morale(3, "Somebody rang twice"); }), r("firm", "Get some air. We'll talk about the rest on Monday.", "end", (c) => { c.tired(-4); c.morale(2, "Some air"); })] },
      plan: {
        say: (c) => says(c, "Tell me it's a short list.", `${c.first} hopes it's a short list.`),
        replies: [
          r("honest", "The next one's a fight you should win.", "end", (c) => { if (c.f.promo) c.fc.want = { promo: c.f.promo, kind: "even", until: c.w.day + 180 }; c.fact("Next opponent", "A more even fight, if there is one"); c.trust(3, "A way back"); c.morale(3, "A way back"); }, { hint: "The next offer is a more even one", if: (c) => !!c.f.promo && !c.bout && c.level >= 1 }),
          r("firm", (c) => `One thing. ${cap(leak(c).work)}.`, "end", (c) => { setFocus(c, leak(c).focus); c.trust(3, "One thing, and no speeches"); }, { hint: (c) => `Training: ${leak(c).work}` }),
        ],
      },
      cold: { say: (c) => ["> Nothing on the line for a while. Not even breathing.", says(c, "Yeah. Okay. Night.", `${c.first} says good night.`)] },
    },
  },
  {
    id: "cl-win",
    who: "client",
    theirs: true,
    every: 40,
    waits: 8,
    about: (c) => `After ${c.last?.opp.surname ?? "the win"}`,
    place: (c) => c.one([`The dressing room. ${c.first} is talking too fast and has one shoe on.`, "The phone, very late. There's music, then there's a door, then there isn't."]),
    when: (c) => (c.last?.won && c.last.ago >= 1 && c.last.ago <= 8 ? (c.last.belt ? 104 : 34) : 0),
    nodes: {
      start: {
        say: (c) => [
          c.last?.belt ? says(c, "I've put it on the chair next to the bed. So it can't leave.", `The belt's on the chair next to ${c.first}'s bed, so it can't leave.`) : says(c, "Did you see it? Tell me what you saw. I don't remember half of it.", `${c.first} wants to hear what you saw, because ${P(c).he} ${P(c).has} already forgotten half of it.`),
          c.run >= 4 ? says(c, `That's ${num(c.run)}. So what's that worth?`, `That's ${num(c.run)} in a row now, and ${c.first} asks what that's worth.`) : "",
        ],
        replies: [
          r("warm", (c) => shine(c), "saw", (c) => { c.trust(4, "Watched it properly"); c.morale(4, "Somebody saw it"); }),
          r("firm", "Sleep. On Monday I make them pay for it.", "monday", (c) => c.trust(3, "On the phone by Monday")),
          r("honest", "I saw a win, and I saw something we'll fix.", "fix"),
        ],
      },
      saw: { say: (c) => says(c, "That's exactly how it felt! Exactly!", `${c.first} laughs, loudly, in somebody's kitchen by the sound of it.`), replies: [r("ask", "So who do you want next?", "next", undefined, { if: (c) => !!c.f.promo && !c.bout && c.level >= 1 && !c.champ }), r("warm", "Go and dance with somebody.", "end", (c) => c.morale(2, "Went dancing"))] },
      next: {
        say: (c) => says(c, "Somebody whose name I'd be nervous to say.", `${c.first} wants a name that makes ${P(c).him} nervous to say.`),
        replies: [r("firm", "Then I'll say it for you.", "end", (c) => { c.fc.want = { promo: c.f.promo!, kind: "up", until: c.w.day + 180 }; c.fact("Next opponent", "A step up, if there is one"); c.morale(2, "A step up"); }, { hint: "The next offer aims higher" }), r("honest", "One more like this one first.", "end", (c) => { c.fc.want = { promo: c.f.promo!, kind: "even", until: c.w.day + 180 }; c.fact("Next opponent", "A more even fight, if there is one"); c.trust(1, "One step at a time"); }, { hint: "The next offer is a more even one" })],
      },
      monday: { say: (c) => says(c, "Make them pay for the shoe as well. I've lost a shoe.", `There's something about a lost shoe. ${c.first} would like it added to the bill.`), do: (c) => { c.morale(3, "On the phone by Monday"); c.pop(0.2); } },
      fix: { say: (c) => says(c, "Can it wait till I've found my other shoe?", `${c.first} asks if it can wait until the other shoe turns up.`), replies: [r("joke", "It's under the bench.", "end", (c) => { c.trust(3, "Found the shoe"); c.morale(3, "Found the shoe"); }), r("firm", (c) => `It's ${leak(c).work}. It can wait till Monday.`, "end", (c) => { c.trust(2, "Honest after a win"); setFocus(c, leak(c).focus); }, { hint: (c) => `Training: ${leak(c).work}`, if: (c) => leak(c).focus !== "balanced" })] },
    },
  },
  {
    id: "cl-quiet",
    who: "client",
    theirs: true,
    every: 120,
    about: "The phone that doesn't ring",
    place: office,
    when: (c) => (!c.bout && !c.injured && !!c.f.promo && c.last && c.last.ago >= 130 ? 60 : 0),
    missed: (c) => { c.trust(-5, "Never rang back"); c.morale(-4, "Never rang back"); },
    nodes: {
      start: {
        say: (c) => [
          says(c, `${countWord(Math.max(4, Math.round((c.last?.ago ?? 150) / 30)))} months. I've cleaned the garage. I've cleaned my mother's garage.`, `It's been ${num(Math.max(4, Math.round((c.last?.ago ?? 150) / 30)))} months, and ${c.first} is running out of things to clean.`),
          says(c, "Is it them, or is it us?", `${c.first} asks whether it's them or you.`),
        ],
        replies: [
          r("honest", "It's me. I should have pushed, and I didn't.", "me", (c) => c.trust(4, "Owned up to it")),
          r("firm", "It's them. I'm ringing them now, with you on the line.", "line"),
          r("cold", "These things take time.", "time", (c) => { c.trust(-6, "\"These things take time\""); c.morale(-3, "\"These things take time\""); }),
        ],
      },
      me: { say: (c) => says(c, "Right.", `${c.first} takes that in.`), replies: [r("firm", "I'm ringing them tonight.", "end", (c) => { askNow(c); c.morale(3, "Somebody's pushing"); }, { hint: "Asks the matchmaker for a fight" }), r("warm", "Three fights in the next twelve months. You can hold me to it.", "end", promise("active"), { hint: "A promise: kept it's loyalty, broken they may leave", if: (c) => !cantPromise(c.w, c.f, "active") })] },
      line: { say: (c) => ["> You put it on speaker. The matchmaker picks up on the second ring, and is much nicer than usual, because somebody is breathing.", says(c, "I didn't know you did it like that.", `${c.first} didn't know you did it like that.`)], do: (c) => { askNow(c); c.trust(5, "Rang them with me on the line"); c.morale(4, "Rang them together"); } },
      time: { say: (c) => says(c, "They do. I'm a minute older than when I asked.", `${c.first} says time is the one thing fighters don't have.`) },
    },
  },
  {
    id: "cl-tired",
    who: "client",
    theirs: true,
    every: 100,
    about: "Something small",
    place: office,
    when: (c) => (c.f.fatigue >= 64 && !c.injured ? 42 : 0),
    nodes: {
      start: {
        say: (c) => [says(c, "It's nothing. I fell asleep at a red light.", `It's nothing, ${c.first} says. ${P(c).He} fell asleep at a red light.`), says(c, "It was a long one.", "It was a long one, apparently.")],
        replies: [
          r("firm", "Two light weeks. I'm telling the gym today.", "light", (c) => { const was = easeOff(c, 0); c.vow("rest", 14, "keep the training light for two weeks", { was }); c.trust(4, "Pulled the brake"); c.tired(-5); }, { hint: "Light training for two weeks; fatigue −5" }),
          r("ask", "When did you last have a day off?", "off"),
          r("cold", "Everybody's tired. That's the job.", "job", (c) => { c.trust(-5, "\"Everybody's tired\""); c.morale(-3, "\"Everybody's tired\""); }),
        ],
      },
      light: { say: (c) => says(c, "They'll think I asked for it.", `${c.first} worries that they'll think ${P(c).he} asked for it.`), replies: [r("warm", "I'll tell them I made you. I'm good at being the bad one.", "end", (c) => { c.trust(4, "Took the blame"); c.morale(2, "Took the blame"); })] },
      off: { say: (c) => says(c, "What's a day off? Is Sunday a day off if you only run?", `${c.first} asks whether Sunday counts if ${P(c).he} only run${P(c).s}.`), replies: [r("firm", "No. Next Sunday you do nothing, and you send me a photo of it.", "end", (c) => { c.tired(-6); c.trust(4, "A photo of nothing"); c.morale(3, "A photo of nothing"); }, { hint: "Fatigue −6" })] },
      job: { say: (c) => says(c, "Yeah. Okay. It was only a red light.", `${c.first} lets it go. It was only a red light.`) },
    },
  },
  {
    id: "cl-doubt",
    who: "client",
    theirs: true,
    every: 60,
    about: (c) => `The ${c.opp?.surname ?? "next"} fight`,
    place: (c) => `The phone. ${c.first} never rings during the day.`,
    when: (c) => (c.bout && c.opp && c.days >= 4 && c.days <= 25 ? 30 + (c.f.pers.temperament <= 9 ? 20 : 0) : 0),
    nodes: {
      start: {
        say: (c) => [says(c, "I've been watching tape. I should stop watching tape.", `${c.first} has been watching tape, and should stop.`), says(c, `Did you say yes to ${c.opp!.surname} because it's right for me, or because it was there?`, `${P(c).He} want${P(c).s} to know if you said yes to ${c.opp!.surname} because it was right, or because it was there.`)],
        replies: [
          r("honest", "Because it was there. And then I looked, and it was right.", "both", (c) => c.trust(5, "Honest about the matchmaking")),
          r("firm", (c) => `Because you win it. ${(c.opp!.elo ?? 0) <= c.f.elo + 40 ? "You're better." : "They haven't noticed yet, and we have."}`, "win", (c) => { c.morale(4, "You win it"); c.trust(1, "Believes in it"); }),
          r("ask", "What did you see on the tape?", "tape", (c) => c.trust(3, "Asked what they'd seen")),
        ],
      },
      both: { say: (c) => says(c, "That's the first time anybody's told me that. It helps. I don't know why it helps.", `It helps, and ${c.first} doesn't know why.`), do: (c) => c.morale(3, "The honest answer") },
      win: { say: (c) => says(c, "Say it again, but slower.", `${c.first} asks you to say it again, slower.`), replies: [r("warm", "You. Win. It.", "end", (c) => c.morale(2, "Said it slower")), r("joke", "I charge for that.", "end", (c) => { c.morale(1, "It's in the cut"); c.trust(1, "It's in the cut"); })] },
      tape: { say: (c) => says(c, `${cap(attrName(edgesOf(c).best))}. ${pron(c.opp!.sex).He} just keeps doing it, and nobody stops ${pron(c.opp!.sex).him}.`, `It's ${c.opp!.surname}'s ${attrName(edgesOf(c).best)}. ${c.first} has seen it forty times now.`), replies: [r("firm", "Then that's what the gym does until fight night. Only that.", "end", (c) => { c.sharp(0.03); c.trust(2, "Passed it on to the gym"); }, { hint: "The plan, a little sharper" }), r("warm", "And what do they see when they watch you?", "end", (c) => { c.morale(4, "What they see when they watch you"); })] },
    },
  },
  {
    id: "cl-cut",
    who: "client",
    theirs: true,
    every: 300,
    about: "What the agency's cut is for",
    place: office,
    when: (c) => (cut(c) >= 14 && c.f.bouts.length >= 3 && c.last?.won && c.last.ago >= 9 && c.last.ago <= 60 && (c.f.pers.greed ?? 10) >= 11 ? 22 : 0),
    nodes: {
      start: {
        say: (c) => [says(c, `Somebody at the gym asked what I pay you. I said ${cut(c)}. He whistled.`, `Somebody at the gym asked what ${c.first} pays you, and whistled at the ${cut(c)}%.`), says(c, "I'm not cross. I just didn't have an answer.", `${c.first} isn't cross. ${P(c).He} just didn't have an answer.`)],
        replies: [
          r("honest", (c) => `Then here's the answer: ${answerCut(c)}`, "answer", (c) => c.trust(4, "Explained the cut")),
          r("warm", (c) => `Come and sit here for a day. Bring a book.`, "day", (c) => { c.trust(6, "A day in the office"); c.tired(-2); }),
          r("firm", "Ask him what his agent did for him last month.", "him", (c) => c.trust(2, "A straight answer")),
          r("cold", "Read the contract.", "contract", (c) => { c.trust(-8, "\"Read the contract\""); c.morale(-3, "\"Read the contract\""); }),
        ],
      },
      answer: { say: (c) => says(c, "Huh. Can I tell him that?", `${c.first} would like to pass that on.`), replies: [r("joke", "Tell him we've got room for one more.", "end", (c) => { c.trust(2, "Told the whole gym"); if (c.w.career.agency) { c.w.career.agency.rep = Math.min(100, c.w.career.agency.rep + 1); c.fact("The agency's name", "+1", "good"); } }), r("quiet", "(Slide over a coffee.)", "end", (c) => c.trust(1, "A coffee"))] },
      day: { say: (c) => ["> By eleven you've made nineteen calls. Three of them were pleasant.", says(c, "I'd rather get punched.", `${c.first} would rather get punched, and says so.`)], replies: [r("joke", "That's the arrangement.", "end", (c) => c.morale(3, "That's the arrangement"))] },
      him: { say: (c) => says(c, "He hasn't got one. That's why he whistled, I think.", "It turns out he hasn't got one.") },
      contract: { say: (c) => says(c, "I did. That's why I asked you.", `${c.first} did. That's why ${P(c).he} asked.`) },
    },
  },
  {
    id: "cl-bored",
    who: "client",
    theirs: true,
    every: 240,
    about: "A bigger room",
    place: office,
    when: (c) => (!c.bout && !c.injured && c.run >= 3 && c.level >= 1 && c.level <= 4 && !openPromise(c.w, c.f) ? 34 : 0),
    nodes: {
      start: {
        say: (c) => [says(c, `${cap(num(c.run))} in a row, and the same car park every time. I know the man who does the barrier. I know his dog.`, `${cap(num(c.run))} in a row, and ${c.first} knows the man on the car-park barrier by name. And his dog.`), says(c, `Is there something above ${c.promo}, or is this the ceiling?`, `${c.first} asks whether ${c.promo} is the ceiling.`)],
        replies: (c) => [
          ...offer(c).filter((k) => k !== "active").slice(0, 2).map((k) => r("firm", PROMISE_SAY[k], "promise", promise(k), { hint: "A promise: kept it's loyalty, broken they may leave" })),
          r("honest", "There is. And you're one win short of it.", "short", (x) => x.trust(4, "Honest about how far it is")),
          r("cold", "The ceiling's where the work stops.", "ceiling", (x) => x.trust(-3, "A slogan")),
        ],
      },
      promise: { say: (c) => says(c, "I'm going to write that down. With the date.", `${c.first} writes it down, with the date.`) },
      short: { say: (c) => says(c, "One. You said one. I can count to one.", `One. ${c.first} can count to one.`), do: (c) => { c.morale(4, "One win short"); if (c.f.promo) { c.fc.want = { promo: c.f.promo, kind: "up", until: c.w.day + 180 }; c.fact("Next opponent", "A step up, if there is one"); } } },
      ceiling: { say: (c) => says(c, "Did you get that off a mug?", `${c.first} asks which mug you got that off.`) },
    },
  },

  // ---------- you ring them ----------
  {
    id: "ask-client",
    who: "client",
    about: "Ring to ask how things are",
    every: 28,
    place: (c) => c.one([`The phone. You can hear ${c.w.gyms[c.f.gym]?.name ?? "the gym"} behind it.`, `The phone. ${c.first} is walking somewhere, and it's windy.`]),
    when: () => 1,
    nodes: {
      start: {
        say: (c) => [stateOfThings(c)],
        replies: (c) => [
          ...(c.f.fatigue >= 55 ? [r("firm", "Take it down for a while. That's me asking, not the gym.", "down", (x) => { const was = easeOff(x, 0); x.vow("rest", 10, "keep the training light for ten days", { was }); x.trust(4, "Rang, and pulled the brake"); }, { hint: "Light training for ten days" })] : []),
          r("warm", "I only rang to ask.", "only", (x) => { x.trust(3, "Rang just to ask"); x.morale(x.f.morale < 50 ? 4 : 2, "Rang just to ask"); }),
          r("ask", "What do you need from me?", "need"),
          r("joke", "I've got nothing. How's the dog?", "dog", (x) => { x.trust(2, "Asked about the dog"); x.morale(2, "The dog"); }, { if: (x) => !x.real }),
        ],
      },
      down: { say: (c) => says(c, "They won't like it. ...Thanks.", `${c.first} says they won't like it, and then says thank you.`) },
      only: { say: (c) => says(c, "Really? There's no bad news coming at the end of this?", `${c.first} waits for the bad news at the end of the call. It doesn't come.`), do: (c) => c.remember("You rang once, just to ask.", "rang", 1) },
      need: {
        say: (c) => (c.bout ? says(c, "Quiet. Until it's over. Can you do quiet?", `Quiet, until the fight's over. ${c.first} asks if you can do quiet.`) : c.last && c.last.ago > 90 ? says(c, "A date. Any date. I can train for a date.", `A date. ${c.first} can train for a date.`) : says(c, "Just this. Somebody who asks before it's on fire.", `Just this: somebody who asks before it's on fire.`)),
        replies: (c) => (c.bout
          ? [r("firm", "No calls, no cameras, nobody at the door. Quiet.", "end", (x) => { x.sharp(0.02); x.morale(3, "Quiet until the fight"); x.trust(3, "Kept it quiet"); }, { hint: "The plan, a little sharper; morale up" })]
          : c.last && c.last.ago > 90 && c.f.promo && !c.injured
            ? [r("firm", "I'll get you one.", "end", (x) => { askNow(x); x.trust(2, "Went to get a date"); }, { hint: "Asks the matchmaker for a fight" })]
            : [r("warm", "Same time next month, then.", "end", (x) => { x.trust(3, "Same time next month"); x.morale(1, "Same time next month"); })]),
      },
      dog: { say: "She's on the sofa. She's not allowed on the sofa. She's been on the sofa since March." },
    },
  },
  {
    id: "ask-truth",
    who: "client",
    about: "Tell them what you see",
    every: 90,
    place: office,
    when: (c) => (c.f.bouts.length >= 1 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => says(c, "That's your serious chair. What have I done?", `${c.first} notices which chair you've picked, and sits up.`),
        replies: [
          r("honest", (c) => `Your ${attrName(edges(c).worst)}. Everybody who watches you sees it, and nobody's said it.`, "weak", (c) => { c.set("k", edges(c).worst); }),
          r("warm", (c) => `Your ${attrName(edges(c).best)}. I don't think you know how good it is.`, "best", (c) => { c.trust(3, "Told them what's good"); c.morale(5, "Told what's good"); }),
        ],
      },
      weak: { say: (c) => says(c, c.f.pers.temperament >= 11 ? "...Yeah. I was hoping it was only me." : "Who's everybody?", c.f.pers.temperament >= 11 ? `${c.first} had hoped it was only ${P(c).him} who'd noticed.` : `${c.first} would like to know who "everybody" is.`), replies: [r("firm", "Two months on it. I'll tell the gym.", "end", (c) => { const fo = focusOf(c); if (fo) setFocus(c, fo); c.trust(c.f.pers.temperament >= 11 ? 4 : 1, "Said what nobody said"); c.morale(-1, "Hard to hear"); }, { hint: (c) => `Training works on ${attrName(edges(c).worst)}` }), r("warm", "It's fixable. If it wasn't, I wouldn't have said it.", "end", (c) => { c.trust(4, "Said what nobody said"); c.morale(1, "Fixable"); })] },
      best: { say: (c) => says(c, "You're only saying that. ...Which part of it?", `${c.first} pretends not to be pleased, badly.`) },
    },
  },
  {
    id: "ask-promise",
    who: "client",
    about: "Talk about where this is going",
    every: 60,
    place: office,
    when: (c) => (offer(c).length > 0 && !openPromise(c.w, c.f) ? 1 : 0),
    nodes: {
      start: {
        say: (c) => says(c, "I've been wondering when you'd bring that up. I didn't want to be the one.", `${c.first} has been wondering when you'd bring it up.`),
        replies: (c) => [
          ...offer(c).map((k) => r("firm", PROMISE_SAY[k], "said", promise(k), { hint: "A promise: kept it's loyalty, broken they may leave" })),
          r("honest", "I won't promise you anything. I'll tell you every month where we are.", "monthly", (x) => { x.trust(3, "No promises, just the truth"); x.remember("Every month, where we are. No promises.", "monthly", 1); }),
        ],
      },
      said: { say: (c) => says(c, "You know I'm going to remember the exact words.", `${c.first} asks you to say it again, for the exact words.`) },
      monthly: { say: (c) => says(c, "That's less than the other one offered. I believe it more, though.", `It's less than somebody else once offered. ${c.first} believes it more.`), do: (c) => c.morale(1, "The truth, monthly") },
    },
  },

  // ---------- the matchmaker, to the agency ----------
  {
    id: "am-favour",
    who: "matchmaker",
    theirs: true,
    every: 200,
    about: "A favour",
    place: "The phone, on a Sunday. Nobody rings on a Sunday to say thank you.",
    when: (c) => (c.agency && c.level >= 1 && !c.bout && !c.injured && c.f.fatigue < 55 && !c.fc.shortNotice ? 16 : 0),
    nodes: {
      start: {
        say: (c) => ["I keep a list of agencies who help me out, and a list of agencies who send me invoices.", `${c.first} is fit, I hear. People pull out. When it happens, I'd like to be able to ring you first.`],
        replies: [
          r("warm", (c) => `Ring me. ${c.first} stays ready.`, "yes", (c) => { c.fc.shortNotice = true; c.fact("Short-notice calls", `Yes, for ${c.first}`); c.trust(6, "Will help out"); }, { hint: (c) => `${c.first} gets short-notice calls; goodwill` }),
          r("ask", "And what does the first list get?", "list"),
          r("cold", "You can ring. We'll say no.", "no", (c) => c.trust(-3, "Said no in advance")),
        ],
      },
      yes: { say: "I'll put you at the top. In pen." },
      list: { say: "Main cards, when there's a choice. And I pick up when you ring me. That's worth more than people think.", replies: [r("firm", "Then put us on it.", "end", (c) => { c.fc.shortNotice = true; c.fact("Short-notice calls", `Yes, for ${c.first}`); c.trust(5, "On the first list"); }, { hint: (c) => `${c.first} gets short-notice calls; goodwill` }), r("honest", "I'd have to ask first. It's not my chin.", "end", (c) => { c.trust(1, "It's not my chin"); if (c.w.career.agency) { c.w.career.agency.rep = Math.min(100, c.w.career.agency.rep + 0.5); } }) ] },
      no: { say: "Fine. At least that's quick." },
    },
  },
  {
    id: "am-room",
    who: "matchmaker",
    theirs: true,
    every: 170,
    about: (c) => `What to do with ${c.first}`,
    place: "A hotel bar with the lights already up. The matchmaker has a paper napkin with names on it.",
    when: (c) => (c.agency && c.level >= 1 && !c.bout && !c.injured && !c.champ && c.last && c.last.ago >= 15 && !!c.f.promo && !nextWant(c.w, c.f, c.f.promo) ? 24 : 0),
    nodes: {
      start: {
        say: (c) => [c.run >= 3 ? `${fullName(c.f)}. ${recordText(c.f)}. People have started asking me about ${P(c).him}, and I say I've got a plan. I haven't got a plan.` : c.run <= -2 ? `${fullName(c.f)}. I like ${P(c).him}. I'd like to go on liking ${P(c).him}, so I need the next one to go well.` : `${fullName(c.f)}. I can go two ways with that one. I've written both down.`, "What would you do, if you had my napkin?"],
        replies: [
          r("firm", "Put a name on it. A big one.", "up", (c) => { c.fc.want = { promo: c.f.promo!, kind: "up", until: c.w.day + 180 }; c.fact("Next opponent", "A step up, if there is one"); }, { hint: "The next offer aims higher" }),
          r("honest", "Somebody at the same level. Twice. Then a big one.", "even", (c) => { c.fc.want = { promo: c.f.promo!, kind: "even", until: c.w.day + 180 }; c.fact("Next opponent", "A more even fight, if there is one"); c.trust(2, "Sensible about it"); }, { hint: "The next offer is a more even one" }),
          r("joke", "I'd use a bigger napkin.", "napkin", (c) => c.trust(2, "The napkin")),
        ],
      },
      up: { say: (c) => (c.run >= 2 ? "All right. If it goes wrong, I'm showing you this napkin." : "On that record? You've got nerve. I'll look.") },
      even: { say: "You're the first agent this month who hasn't asked me for a title shot. I'm going to frame this." },
      napkin: { say: ["This is the big one.", "> The names are moved around for a while. A coaster becomes the main event."], do: (c) => askNow(c) },
    },
  },
  {
    id: "ask-pitch",
    who: "matchmaker",
    about: "Talk one of your fighters up",
    every: 75,
    place: "The phone. The matchmaker picks up with a sigh, which is a good sign.",
    when: (c) => (c.agency && c.level >= 1 && !c.injured ? 1 : 0),
    nodes: {
      start: {
        say: (c) => `Go on, then. ${fullName(c.f)}, ${recordText(c.f)}. You've got one sentence, and I've got a cold.`,
        replies: (c) => [
          r("firm", c.f.pop >= 25 ? "People buy tickets to it. You've seen the numbers." : "Nobody's bored for a second of it.", "sell", (x) => { x.pop(0.4); x.trust(1, "A good sentence"); }, { hint: "A little more talked about" }),
          ...(c.champ || c.bout || !c.f.promo ? [] : [r("honest", "Give us somebody better, and stop us being right.", "up", (x) => { x.fc.want = { promo: x.f.promo!, kind: "up", until: x.w.day + 180 }; x.fact("Next opponent", "A step up, if there is one"); }, { hint: "The next offer aims higher" }), r("ask", "We'd just like to be busy.", "busy", (x) => askNow(x), { hint: "Asks for a fight" })]),
          r("warm", "Have you tried ginger?", "ginger", (x) => x.trust(4, "Ginger")),
        ],
      },
      sell: { say: "That was a good sentence. I'll steal it for the poster." },
      up: { say: "Oh, that's clever. I hate it when you're clever." },
      busy: { say: "Busy I can do. It's the only thing I've got too much of." },
      ginger: { say: ["...With honey?", "> It turns into a twenty-minute call. Neither of you mentions fighting. It's the best meeting you've had all month."] },
    },
  },
];

/** The other corner's strongest skill, as a client would see it on tape. */
function edgesOf(c: Ctx) {
  return edges({ ...c, f: c.opp!, fc: { ...c.fc, since: undefined } } as Ctx);
}

const focusOf = (c: Ctx) => focusFor(edges(c).worst);

function askNow(c: Ctx): void {
  if (!c.f.promo || c.bout) return;
  c.fact("The matchmaker", askForFight(c.w, c.f));
}

function answerCut(c: Ctx): string {
  const b = c.last?.b;
  const total = b ? (b.purses?.[b.a === c.f.id ? "a" : "b"]?.total ?? 0) : 0;
  return total > 3000 ? `your last night paid ${money(total)}. Before you came here it was a handshake and a T-shirt.` : `${plural(3, "call")} a day about you, and you only hear about the good ones.`;
}

/** How a client is, in their own words (or told, for a real one). */
function stateOfThings(c: Ctx): string {
  const f = c.f;
  if (c.injured) return says(c, "I can put a sock on. By myself. Yesterday I couldn't.", `${c.first} can put a sock on without help. That's new since yesterday.`);
  if (f.morale < 35) return says(c, "Fine. ...No. I don't know. It's been a long month.", `Fine, ${c.first} says. Then, after a while, that it's been a long month.`);
  if (f.fatigue >= 60) return says(c, "I'm good. I'm walking. I'm walking because if I sit down I'll be here till Thursday.", `${c.first} is walking, because sitting down would be the end of the day.`);
  if (c.bout && c.days <= 21) return says(c, `${cap(plural(c.days, "day"))}. I'm not counting. The fridge is counting, I've put it on the fridge.`, `It's ${plural(c.days, "day")} to the fight. It's written on ${c.first}'s fridge.`);
  if (c.run >= 3) return says(c, "Honestly? Good. It makes me nervous, saying it.", `Good, ${c.first} says, and it makes ${P(c).him} nervous to say it.`);
  return says(c, "All right. It's raining. I hit things. All right.", `All right. It's raining, and there are things to hit.`);
}
