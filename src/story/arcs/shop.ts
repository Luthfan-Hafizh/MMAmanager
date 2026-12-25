// The shop: somebody at home has an idea and no money. Lending to family is a story with several
// endings, and the money is the least of it.

import type { Arc, Ctx, Talk } from "../types";
import { money } from "../../core/util";
import { hashString } from "../../core/rng";
import { cap, num, r } from "../say";

export const SHOP_ARC: Arc = {
  id: "shop",
  title: "The shop",
  about: "An idea, a key, and a number written on the back of an envelope.",
  mode: "fighter",
  start: (c) => (!c.real && c.level >= 1 && c.w.career.money >= 12000 && c.p.mood >= 40 && !c.w.career.coach ? 1 : 0),
};

const KINDS = ["a bakery", "a bike shop", "a noodle bar", "a barber's", "a plant shop", "a café"];
const kind = (c: Ctx) => String(c.get("kind") ?? "a café");
const the = (c: Ctx) => kind(c).replace(/^an? /, "the ");
const ask = (c: Ctx) => Number(c.get("ask") ?? 8000);
const lent = (c: Ctx) => Number(c.get("lent") ?? 0);
const luck = (c: Ctx, n: number) => c.set("luck", Number(c.get("luck") ?? 0) + n);

export const SHOP: Talk[] = [
  {
    id: "shop-0",
    who: "family",
    theirs: true,
    arc: { id: "shop", step: 0 },
    about: "An envelope with a number on it",
    place: "Your place. A bag that isn't unpacked, and an envelope that keeps being turned over.",
    when: (c) => (c.days > 10 ? 1 : 0),
    cast: (c) => {
      if (c.get("kind")) return;
      c.set("kind", c.rng.pick(KINDS));
      c.set("ask", Math.max(3000, Math.min(45000, Math.round((c.w.career.money * 0.22) / 500) * 500)));
    },
    nodes: {
      start: {
        say: (c) => [`Don't laugh. ${cap(kind(c))}. There's a place on the corner by the old station. It's been empty for two years, and I've got the key in my pocket. I'm not supposed to have the key.`, `I need ${money(ask(c))}. I've written it down so I don't have to say it, and now I've said it.`],
        replies: [
          r("warm", "It's yours. Don't pay it back.", "gift", (c) => { c.pay(-ask(c), `${cap(the(c))}: a gift`); c.set("lent", 0); c.set("gave", 1); luck(c, 2); c.trust(12, "Gave the money"); c.morale(3, "Something for family"); }, { hint: (c) => `${money(ask(c))}, for good`, if: (c) => c.afford(ask(c)) }),
          r("firm", "A loan. On paper. Properly.", "loan", (c) => { c.pay(-ask(c), `${cap(the(c))}: a loan`); c.set("lent", ask(c)); luck(c, 2); c.trust(7, "Lent the money"); }, { hint: (c) => `${money(ask(c))}, and it may come back`, if: (c) => c.afford(ask(c)) }),
          r("honest", "Half. And I want to see the numbers.", "half", (c) => { c.pay(-Math.round(ask(c) / 2), `${cap(the(c))}: a loan`); c.set("lent", Math.round(ask(c) / 2)); luck(c, 1); c.trust(4, "Lent half, and read the numbers"); }, { hint: (c) => `${money(Math.round(ask(c) / 2))}, and it may come back`, if: (c) => c.afford(Math.round(ask(c) / 2)) }),
          r("cold", "I can't. I might need it myself next year.", "no", (c) => { c.trust(-6, "Said no to the shop"); c.end("no", `${cap(kind(c))} on the corner by the old station. You said you might need the money yourself.`); }),
        ],
      },
      gift: { say: ["No. No, you can't just...", "> The envelope is turned over once more. There's nothing on the back.", "Okay. But you're getting free things forever. Forever, you hear me?"], do: (c) => c.on(65, `You gave ${money(ask(c))} for ${kind(c)} on the corner by the old station.`) },
      loan: { say: "On paper. Yes. Good. I'd have been offended if you'd just handed it over. A bit.", do: (c) => c.on(65, `You lent ${money(lent(c))} for ${kind(c)} on the corner by the old station. On paper.`) },
      half: { say: (c) => [`Half's ${kind(c)} with one oven. Fine. I'll send you the numbers tonight. They've got colours.`].map((x) => (["a bakery", "a café", "a noodle bar"].includes(kind(c)) ? x : `Half's a smaller sign. Fine. I'll send you the numbers tonight. They've got colours.`)), do: (c) => c.on(70, `You lent ${money(lent(c))}, half of what was needed, for ${kind(c)} on the corner by the old station.`) },
      no: { say: ["> The envelope goes back into the bag.", "No, you're right. You're right. Is there any tea?"] },
    },
  },
  {
    id: "shop-1",
    who: "family",
    theirs: true,
    arc: { id: "shop", step: 1 },
    about: "Opening day",
    waits: 12,
    place: (c) => `A photo: ${the(c)}, a ladder, paint on somebody's forehead. Underneath: Saturday, ten o'clock.`,
    when: () => 1,
    missed: (c) => c.remember("You weren't at the opening.", "opening", -1),
    cast: (c) => c.set("opened", c.w.day),
    nodes: {
      start: {
        say: ["You don't have to come. You're busy, I know you're busy. I'm just saying there'll be a ribbon, and somebody famous would be good for the ribbon."],
        replies: (c) => [
          ...(c.days > 20 ? [r("warm", "I'll bring my own scissors.", "come", (x) => { luck(x, 2); x.tired(2); x.trust(8, "Cut the ribbon"); x.morale(4, "Opening day"); x.pay(-trip(x), "The trip to the opening", "living"); }, { hint: (x) => `A short trip: ${money(trip(x))}, fatigue +2, morale up`, if: (x) => x.afford(trip(x)) })] : [r("honest", "I'm in camp. I'll be there on the phone, the whole ribbon.", "phone", (x) => { luck(x, 1); x.trust(4, "There on the phone"); x.morale(2, "Opening day"); })]),
          r("firm", "I'll post it. That'll fill the place.", "post", (x) => { luck(x, x.f.pop >= 25 ? 2 : 1); x.trust(3, "Posted about the shop"); }, { hint: (x) => (x.f.pop >= 25 ? "Your following will help" : "A little help") }),
          r("cold", "I'll come when it's making money.", "later", (x) => { x.trust(-5, "\"When it's making money\""); }),
        ],
      },
      come: { say: ["> The scissors are blunt. It takes four goes. There's a photo of it that will be on the wall for as long as there's a wall."], do: (c) => { c.remember("You cut the ribbon. It took four goes.", "opening", 1); c.on(95, `You cut the ribbon at ${the(c)}. It took four goes.`); } },
      phone: { say: "I propped you up against the till. People said hello to you. You were very polite.", do: (c) => { c.remember("You were at the opening, propped up against the till.", "opening", 1); c.on(95, `You were at the opening of ${the(c)}, on a phone, propped up against the till.`); } },
      post: { say: (c) => (c.f.pop >= 25 ? "There's a queue. There's an actual queue. One of them asked if you work here." : "Eleven people came because of it. Eleven! Two of them bought something."), do: (c) => c.on(95, `${cap(the(c))} opened. You told your followers.`) },
      later: { say: "Right. No, that's fair. I'll let you know.", do: (c) => c.on(95, `${cap(the(c))} opened. You weren't there.`) },
    },
  },
  {
    id: "shop-2",
    who: "family",
    theirs: true,
    arc: { id: "shop", step: 2 },
    about: "The boiler",
    place: "Late. There's an echo on the line, the sort an empty room makes.",
    when: () => 1,
    nodes: {
      start: {
        say: (c) => ["The boiler's gone. And they've dug up the road, so nobody can park. It's nobody's fault. It just isn't stopping.", `I'm not asking. I'm telling you, because I told you I'd tell you.`, lent(c) ? "The payment's going to be late." : ""],
        replies: [
          r("warm", (c) => `How much is a boiler?`, "boiler"),
          r("firm", "Shut two days a week. Heat the other five.", "advice", (c) => { luck(c, c.f.attrs.fightIQ >= 11 ? 2 : 1); c.trust(4, "Thought it through together"); }),
          r("honest", "I don't know how to help. But I'm not going anywhere.", "here", (c) => { luck(c, 1); c.trust(6, "Stayed on the line"); }),
          r("cold", "Then maybe it's time to stop.", "stop", (c) => { luck(c, -3); c.trust(-8, "\"Maybe it's time to stop\""); }),
        ],
      },
      boiler: { say: (c) => `${money(boiler(c))}. I wasn't going to say.`, replies: [r("warm", "It'll be there tomorrow.", "end", (c) => { c.pay(-boiler(c), "A boiler"); luck(c, 3); c.trust(8, "The boiler"); c.on(120, `The boiler at ${the(c)} went, and they dug up the road. You bought a new one.`); }, { hint: (c) => money(boiler(c)), if: (c) => c.afford(boiler(c)) }), r("honest", "I haven't got that right now. I'm sorry.", "end", (c) => { c.trust(1, "Honest about the money"); c.on(120, `The boiler at ${the(c)} went, and they dug up the road.`); })] },
      advice: { say: "Two days shut. I'd thought of one. Two... Mondays and Tuesdays. Nobody has ever wanted anything on a Tuesday.", do: (c) => c.on(120, `The boiler at ${the(c)} went, and they dug up the road. You worked out together which days to shut.`) },
      here: { say: ["That's most of it, you know.", "> Neither of you hangs up for a while."], do: (c) => c.on(120, `The boiler at ${the(c)} went, and they dug up the road. You stayed on the line.`) },
      stop: { say: "Maybe. I'll think about it. I'll let you sleep.", do: (c) => c.on(70, `The boiler at ${the(c)} went, and they dug up the road. You said maybe it was time to stop.`) },
    },
  },
  {
    id: "shop-3",
    who: "family",
    theirs: true,
    arc: { id: "shop", step: 3 },
    about: "The corner by the old station",
    place: (c) => (works(c) ? `Saturday morning. There's a queue outside ${the(c)}, and you're at the end of it like everybody else.` : `The windows of ${the(c)} are papered over. Somebody's drawn a smile in the dust.`),
    when: (c) => (c.days > 5 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (works(c) ? ["You can't queue! You own a bit of the ceiling!", "Look up. No, there. That's you. Somebody asks who it is about once an hour, and I tell them you came with your own scissors."] : ["I gave the key back today. The one I was supposed to have, this time.", `${cap(open(c))}. It was a good ${open(c)}. I want you to know that. I'd do it again, except for the boiler.`]),
        do: (c) => { if (!works(c) || !lent(c)) return; const back = Math.round((lent(c) * 1.1) / 100) * 100; c.pay(back, `${cap(the(c))}: the loan, paid back`); },
        replies: (c) =>
          works(c)
            ? [r("warm", "I'm proud of you. I'm going to say it loudly, in the queue.", "end", (x) => good(x)), r("joke", "That's not my best side.", "end", (x) => good(x))]
            : [r("warm", "Come here.", "end", (x) => shut(x, 8)), r("honest", lent(c) ? "Forget the money. I mean it." : "What do you need?", "end", (x) => shut(x, 10)), ...(lent(c) ? [r("cold", "And the loan?", "loan", undefined)] : [])],
      },
      loan: { say: "A bit at a time. I've got it written down. I've always had it written down.", do: (c) => { const part = Math.round((lent(c) * 0.3) / 100) * 100; c.pay(part, `${cap(the(c))}: some of the loan back`); shut(c, -8); } },
    },
  },
];

/** The trip to the opening, there and back. */
const trip = (c: Ctx) => Math.min(400, 150 + c.level * 50);
const boiler = (c: Ctx) => Math.max(1200, Math.round((ask(c) * 0.25) / 100) * 100);

/** Whether it made it: what was put in, and a little luck of its own (the same every time it's asked). */
function works(c: Ctx): boolean {
  const roll = (hashString(`${kind(c)}:${ask(c)}:${c.arc?.start ?? 0}`) % 10) / 3;
  return Number(c.get("luck") ?? 0) + roll >= 5;
}

/** How long it was open: "seven months". */
function open(c: Ctx): string {
  const n = Math.max(2, Math.round((c.w.day - Number(c.get("opened") ?? c.w.day - 210)) / 30));
  return `${num(n)} months`;
}

function good(c: Ctx): void {
  c.morale(6, "A queue outside");
  c.trust(8, "The shop made it");
  c.end("open", `There's a queue outside ${the(c)}, and a picture of you with a pair of blunt scissors on the wall.`);
}

function shut(c: Ctx, trust: number): void {
  c.trust(trust, trust > 0 ? "There when it closed" : "Asked about the loan");
  c.morale(trust > 0 ? 1 : -2, "The shop closed");
  c.end("closed", `${cap(the(c))} closed after ${open(c)}. ${trust > 0 ? "It was worth it." : "Some of the loan came back."}`);
}
