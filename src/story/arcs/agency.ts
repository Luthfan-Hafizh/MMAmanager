// The agency's long stories: another agent who has started taking your client to lunch, two clients
// after one belt, and a young one with a first real cheque.

import type { Arc, Ctx, Talk } from "../types";
import type { Fighter } from "../../model/types";
import { countryOf } from "../../data/countries";
import { makeName } from "../../data/names";
import { countWord, money } from "../../core/util";
import { firstName, fullName } from "../../world/core";
import { moraleShift } from "../../career/trust";
import { cantPromise, makePromise } from "../../career/promises";
import { dropClient } from "../../career/agency";
import { cap, num, pron, r } from "../say";
import { cutOf } from "../../career/share";

const says = (c: Ctx, line: string, told: string): string => (c.real ? `> ${told}` : line);
const P = (c: Ctx) => pron(c.f.sex);
const n = (c: Ctx, k: string) => Number(c.get(k) ?? 0);
const put = (c: Ctx, k: string, d: number) => c.set(k, n(c, k) + d);

const rep = (c: Ctx, d: number) => {
  const a = c.w.career.agency;
  if (!a || !d) return;
  const was = a.rep;
  a.rep = Math.max(0, Math.min(100, a.rep + d));
  if (Math.round(a.rep - was)) c.fact("The agency's name", `${d > 0 ? "+" : "−"}${Math.abs(Math.round(a.rep - was))}`, d > 0 ? "good" : "bad");
};

// ---------- the lunch ----------

const LUNCH: Arc = {
  id: "lunch",
  title: "The lunch",
  about: (c) => `Somebody has been taking ${c.first} to lunch.`,
  mode: "manager",
  start: (c) => (!c.real && c.f.bouts.length >= 4 && (c.run >= 2 || c.f.pop >= 15) && !!c.w.agencies?.length ? 1.2 : 0),
};

const agent = (c: Ctx) => String(c.get("agent") ?? "The other agent");
const house = (c: Ctx) => String(c.get("house") ?? "another agency");
const stays = (c: Ctx) => c.f.morale / 100 + (c.p.who === "client" ? c.p.mood : 60) / 100 + n(c, "hold") * 0.16;

const LUNCHES: Talk[] = [
  {
    id: "lunch-0",
    who: "client",
    theirs: true,
    arc: { id: "lunch", step: 0 },
    about: "Lunch",
    place: (c) => `${c.first} has rung to ask how you are. ${c.first} has never rung to ask how you are.`,
    when: () => 1,
    cast: (c) => {
      if (c.get("agent")) return;
      const a = [...(c.w.agencies ?? [])].sort((x, y) => Math.abs(x.rep - (c.w.career.agency?.rep ?? 40) - 10) - Math.abs(y.rep - (c.w.career.agency?.rep ?? 40) - 10) || (x.id < y.id ? -1 : 1))[0];
      const sex = c.rng.chance(0.4) ? "F" : "M";
      const nm = makeName(c.rng, countryOf(c.f.country).culture, sex);
      c.set("agent", nm.first);
      c.set("agentLast", nm.last);
      c.set("agentSex", sex);
      c.set("house", a?.name ?? "another agency");
      c.set("houseId", a?.id ?? "");
    },
    nodes: {
      start: {
        say: (c) => ["So I had lunch with somebody.", `${agent(c)}, from ${house(c)}. ${pron(c.get("agentSex") === "F" ? "F" : "M").He} paid. There were three forks. I'm telling you because I felt strange about the forks.`],
        replies: [
          r("warm", "Thank you for telling me. Was the food good?", "food", (c) => { put(c, "hold", 2); c.trust(6, "Didn't shout about the lunch"); }),
          r("ask", "What did they offer?", "offer", (c) => { put(c, "hold", 1); c.trust(2, "Asked what was offered"); }),
          r("cold", "Did you read what you signed with us?", "signed", (c) => { put(c, "hold", -2); c.trust(-7, "Went straight for the contract"); c.morale(-4, "Went straight for the contract"); }),
        ],
      },
      food: { say: ["It was tiny. I went for a kebab after.", "> You both hear yourselves relax."], do: (c) => c.on(24, `${agent(c)} from ${house(c)} took ${c.first} to lunch. ${c.first} rang to tell you.`) },
      offer: { say: (c) => [`${cap(num(Math.max(5, Math.round(cutOf(c.w, c.f.id) * 0.6))))} per cent. And a person who does "my image". I've got a person who does my image?`], replies: [r("honest", "We can't match that number. We can match what's behind it.", "end", (c) => { put(c, "hold", 1); c.trust(3, "Didn't pretend"); c.on(24, `${agent(c)} from ${house(c)} took ${c.first} to lunch, and offered a smaller cut.`); }), r("joke", "You've got a mirror. I'll have a word with it.", "end", (c) => { put(c, "hold", 1); c.morale(2, "The mirror"); c.on(24, `${agent(c)} from ${house(c)} took ${c.first} to lunch. You offered to have a word with the mirror.`); })] },
      signed: { say: "I did, yeah. I read it again in the restaurant toilet.", do: (c) => c.on(18, `${agent(c)} from ${house(c)} took ${c.first} to lunch. You asked about the contract.`) },
    },
  },
  {
    id: "lunch-1",
    who: "agent",
    theirs: true,
    arc: { id: "lunch", step: 1 },
    about: "One agent to another",
    place: "Weigh-ins, the back row. Somebody sits down next to you, though every other seat's empty.",
    when: () => 1,
    nodes: {
      start: {
        say: (c) => [`I'm not going to insult you. I like what you've done with ${P(c).him}. I'd like to do the next part.`, "I'd rather we agreed on it than have it get ugly. I've done ugly. It takes up the whole spring."],
        replies: [
          r("firm", "No.", "no", (c) => { put(c, "hold", 1); c.trust(2, "A short answer"); }),
          r("ask", "What's the next part?", "next"),
          r("joke", "You're sitting on my sandwich.", "sandwich", (c) => { put(c, "hold", 1); c.trust(6, "The sandwich"); }),
          r("cold", "Take another client of mine to lunch and I'll ring every one of yours.", "war", (c) => { c.trust(-18, "Threatened to ring every client"); put(c, "war", 1); }),
        ],
      },
      no: { say: ["That's the whole answer?", "> It's the whole answer.", "Good. I'd have thought less of you with a longer one."], do: (c) => c.on(20, `${agent(c)} asked for ${c.first} politely, at a weigh-in. You said no.`) },
      next: { say: "Sponsors with an office. A lawyer who isn't also the scout. People who pick up in three countries. You know what you haven't got. You just don't say it to your clients.", replies: [r("honest", "I do say it to them. That's why they stay.", "end", (c) => { put(c, "hold", 1); c.trust(5, "Says it to the clients"); c.on(20, `${agent(c)} told you what you haven't got. You'd already told ${c.first}.`); }), r("quiet", "(Write it down after they've gone.)", "end", (c) => { rep(c, 1); c.on(20, `${agent(c)} told you what you haven't got. You wrote it down.`); })] },
      sandwich: { say: ["I'm... Oh, God. I am.", "> It's hard to go on threatening somebody after that. There's an offer of another sandwich. It's accepted."], do: (c) => c.on(20, `${agent(c)} came to ask for ${c.first}, and sat on your sandwich.`) },
      war: { say: "All of them? I've got sixty-one. You'll need a bigger phone.", do: (c) => c.on(14, `${agent(c)} asked for ${c.first} politely, at a weigh-in. You weren't polite back.`) },
    },
  },
  {
    id: "lunch-2",
    who: "client",
    theirs: true,
    arc: { id: "lunch", step: 2 },
    about: "Three forks or none",
    place: (c) => (c.f.morale >= 55 ? `A kebab place, plastic chairs. ${c.first} has already ordered for you.` : `Your office. ${c.first} hasn't taken the coat off.`),
    when: (c) => (c.days > 6 ? 1 : 0),
    nodes: {
      start: {
        say: ["They sent the papers. It's a nice envelope.", "I haven't opened it. I wanted to hear what you'd say if you knew that I had."],
        replies: (c) => [
          r("honest", "That you'd get a smaller cut and a bigger office. And that I'd miss you.", "miss", (x) => put(x, "hold", 2)),
          r("firm", "Two points off your cut, from today. You've earned it, and I should have said so first.", "points", (x) => { put(x, "hold", 3); x.set("points", 1); }, { hint: "The agency takes two points less of this client's purses", if: (x) => cutOf(x.w, x.f.id) >= 12 }),
          ...(cantPromise(c.w, c.f, "title") ? [] : [r("firm", "A title fight inside a year. I'll put it in writing.", "title", (x) => { put(x, "hold", 3); makePromise(x.w, x.f, "title"); x.fact("Promised", "A title fight within 12 months"); }, { hint: "A promise: kept it's loyalty, broken they may leave" })]),
          r("cold", "Open it, then.", "open", (x) => put(x, "hold", -3)),
        ],
      },
      miss: { say: (c) => (stays(c) >= 1.35 ? ["You'd miss me. Okay.", "> The envelope goes under a wobbly table leg. The table's much better."] : ["I know you would.", "> The coat stays on. The envelope's opened with a thumb, slowly.", "I'm sorry. I've got about four years left of this, and they've got an office in three countries."]), do: (c) => settle(c) },
      points: { say: "Two whole points? ...Now I feel terrible about the forks.", do: (c) => { const to = Math.max(10, cutOf(c.w, c.f.id) - 2); c.fc.share = to; c.fc.shareAt = c.w.day; c.fact("The agency's cut", `${to}% from now on`); settle(c, true); } },
      title: { say: "In writing. With the date. I'm going to put it on the fridge, on top of the other thing on the fridge.", do: (c) => settle(c, true) },
      open: { say: (c) => (stays(c) >= 1.7 ? ["> It's opened. It's read. It's folded into a small, neat aeroplane.", "It said \"athlete\" eleven times and my name once."] : ["> It's opened, and read, properly, twice.", "Can I borrow your pen?"]), do: (c) => settle(c, stays(c) >= 1.7) },
    },
  },
];

/** Whether the client stays: how things stand between you, and what was said. */
function settle(c: Ctx, sure = false): void {
  if (sure || stays(c) >= 1.35) {
    c.trust(8, "Stayed, with an envelope in hand");
    c.morale(6, "Decided to stay");
    c.remember("I had an envelope, and I stayed.", "stayed", 1);
    rep(c, 2);
    c.end("stayed", `${c.first} had the papers from ${house(c)} in an envelope, and stayed.`);
    return;
  }
  c.fact("Client", `${fullName(c.f)} leaves the agency`, "bad");
  c.end("left", `${c.first} signed with ${house(c)}. There were three forks.`);
  const to = String(c.get("houseId") ?? "");
  const f = c.f;
  dropClient(c.w, f);
  if (to && !f.real) f.agent = to;
}

// ---------- two of yours, one belt ----------

const TWO: Arc = {
  id: "two",
  title: "Two of yours",
  about: "Two clients, one weight, and one belt at the top of it.",
  mode: "manager",
  start: (c) => (other(c) ? 3 : 0),
};

/** Another client at the same weight in the same promotion. */
function other(c: Ctx): Fighter | undefined {
  const id = c.get("other");
  if (id) return c.w.fighters[String(id)];
  return c.w.career.fighters.map((x) => c.w.fighters[x]).find((x) => !!x && x.id !== c.f.id && x.status === "active" && x.div === c.f.div && !!x.promo && x.promo === c.f.promo && !x.amateur);
}
const o1 = (c: Ctx) => { const x = other(c); return x ? firstName(x) : "the other one"; };
const still = (c: Ctx) => { const x = other(c); return !!x && x.status === "active" && c.w.career.fighters.includes(x.id) && x.promo === c.f.promo && x.div === c.f.div; };
const lift = (c: Ctx, d: number, why: string) => { const x = other(c); if (!x || !c.w.career.fc[x.id]) return; const was = x.morale; moraleShift(c.w, x, d, why); const v = Math.round(x.morale - was); if (v) c.fact(`${firstName(x)}'s morale`, `${v > 0 ? "+" : "−"}${Math.abs(v)}`, v > 0 ? "good" : "bad"); };

const TWOS: Talk[] = [
  {
    id: "two-0",
    who: "client",
    theirs: true,
    arc: { id: "two", step: 0 },
    about: "The other one",
    place: (c) => `Your office. ${c.first} is looking at the wall, where the photographs are.`,
    when: (c) => (other(c) ? 1 : 0),
    cast: (c) => { const x = other(c); if (x) c.set("other", x.id); },
    nodes: {
      start: {
        say: (c) => [says(c, `You've got ${o1(c)} on the wall, and me on the wall. We're the same weight. We're in the same company.`, `${c.first} points at two photographs: ${o1(c)}, and ${P(c).him}. Same weight. Same company.`), says(c, "I can do the sum. I wanted to see if you could.", `It isn't a hard sum, and ${c.first} wants to see you do it.`)],
        replies: [
          r("honest", "One day somebody rings me and asks for both of you. I know.", "know", (c) => { put(c, "fair", 2); c.trust(5, "Did the sum out loud"); }),
          r("firm", "It won't happen while I'm here.", "wont", (c) => { put(c, "vow", 1); c.trust(3, "\"It won't happen while I'm here\""); }),
          r("cold", (c) => `You worry about you. I'll worry about ${o1(c)}.`, "worry", (c) => { put(c, "fair", -2); c.trust(-4, "Didn't do the sum"); }),
        ],
      },
      know: { say: (c) => says(c, "And what do you say when they ring?", `${c.first} asks what you'll say when they ring.`), replies: [r("warm", "That I'll ask you both. The same day, in the same room.", "end", (c) => { put(c, "fair", 2); c.remember("Both of us, the same day, in the same room.", "both", 1); c.on(70, `${c.first} did the sum about ${o1(c)}. You said you'd ask them both, in the same room.`); }), r("honest", "I don't know yet.", "end", (c) => { put(c, "fair", 1); c.trust(2, "Doesn't know yet"); c.on(70, `${c.first} did the sum about ${o1(c)}. You didn't have an answer yet.`); })] },
      wont: { say: (c) => says(c, "You can't promise that. ...But I'll remember you did.", `${c.first} doesn't think you can promise that, and will remember that you did.`), do: (c) => { c.remember("It won't happen while you're here. That's what you said.", "wont", 1); c.on(70, `${c.first} did the sum about ${o1(c)}. You said it wouldn't happen while you're here.`); } },
      worry: { say: (c) => says(c, "That's what I thought you'd say.", `That's what ${c.first} thought you'd say.`), do: (c) => c.on(60, `${c.first} did the sum about ${o1(c)}. You said not to worry.`) },
    },
  },
  {
    id: "two-1",
    who: "matchmaker",
    theirs: true,
    arc: { id: "two", step: 1 },
    about: (c) => `${c.first} and ${o1(c)}`,
    place: "The phone. The matchmaker has shut the door before ringing. You can hear that it's shut.",
    when: (c) => (still(c) ? 1 : 0),
    nodes: {
      start: {
        say: (c) => [`I've got a problem, and it's one you'll hate. ${c.first} against ${o1(c)}. It makes sense on paper, and it makes sense on a poster.`, "You'd get your cut twice. I'm only mentioning it because somebody will."],
        replies: [
          r("firm", "No. Not those two.", "no", (c) => { put(c, "shield", 1); c.trust(-3, "Kept two clients apart"); }),
          r("honest", "I'll ask them. Both, together. Then I'll ring you back.", "ask", (c) => { put(c, "asked", 1); c.trust(2, "Will ask them both"); }),
          r("ask", "What if one of them moved weight?", "move", (c) => put(c, "move", 1)),
          r("cold", "Twice, you say.", "twice", (c) => { put(c, "greed", 1); c.trust(4, "Open to it"); }),
        ],
      },
      no: { say: "I'll keep them apart as long as I can. But if they both keep winning, one of them's going to ask me why.", do: (c) => c.on(12, `The matchmaker asked for ${c.first} against ${o1(c)}. You said no.`) },
      ask: { say: "Together? In one room? I've been doing this a long time and nobody's ever done that. Ring me after. Ring me even if it's awful.", do: (c) => c.on(9, `The matchmaker asked for ${c.first} against ${o1(c)}. You said you'd ask them both.`) },
      move: { say: "Then I've got two good fights instead of one uncomfortable one. Which of them is hungrier? I mean that literally.", do: (c) => c.on(12, `The matchmaker asked for ${c.first} against ${o1(c)}. You asked what would happen if one of them moved weight.`) },
      twice: { say: ["> It's quiet on the line, for the first time since you've known each other.", "I was joking."], do: (c) => c.on(9, `The matchmaker asked for ${c.first} against ${o1(c)}. You heard yourself say: twice, you say.`) },
    },
  },
  {
    id: "two-2",
    who: "client",
    theirs: true,
    arc: { id: "two", step: 2 },
    about: "Both of them, in one room",
    place: (c) => (n(c, "asked") ? `Your office. ${c.first} in one chair, ${o1(c)} in the other. Nobody has touched the biscuits.` : `Your office. ${c.first} shuts the door. ${cap(o1(c))} is already sitting there. You hadn't invited either of them.`),
    when: () => 1,
    nodes: {
      start: {
        say: (c) => [n(c, "asked") ? says(c, "So. This is weird.", "Nobody knows where to look. It's a very small office.") : says(c, "The matchmaker's got a big mouth. We've been talking. The two of us. Without you.", `They've been talking, it turns out. The two of them. Without you.`), `> ${cap(o1(c))} ${n(c, "asked") ? "straightens a pen on your desk. Then straightens it back." : "nods, slowly, and lets the silence do some of the work."}`],
        replies: [
          r("honest", "I won't book it until you've both told me you want it. And I take nothing from it if you do.", "nothing", (c) => put(c, "fair", 4)),
          r("firm", "Then let's agree something. The belt decides. Whoever gets there, the other one waits a year.", "belt", (c) => put(c, "fair", 2)),
          r("warm", "Eat a biscuit. Both of you. We're not at war.", "biscuit", (c) => put(c, "fair", 1)),
          r("cold", "It's business. You both knew that.", "business", (c) => put(c, "fair", -5)),
        ],
      },
      nothing: { say: (c) => ["> They look at each other, and something that had been in the room since the photographs isn't in it any more.", says(c, "Nothing? You'd work the biggest night we've got for nothing?", `${c.first} asks whether you mean nothing. You mean nothing.`)], do: (c) => close(c) },
      belt: { say: (c) => [says(c, "A year. And no talking about each other. Not online. Not to that reporter with the bucket.", `A year, they agree. And no talking about each other, not even online.`), "> They shake on it, over the pen."], do: (c) => close(c) },
      biscuit: { say: (c) => ["> Two biscuits are taken. It's the bravest thing anybody's done in this room all year.", says(c, "I still don't like it. But I don't like it with a biscuit.", `${c.first} still doesn't like it. But it's easier with a biscuit.`)], do: (c) => close(c) },
      business: { say: (c) => [says(c, "Yeah. We did.", "They did, yes."), "> They leave together. That's what you notice: together."], do: (c) => close(c) },
    },
  },
];

function close(c: Ctx): void {
  const fair = n(c, "fair");
  if (fair >= 3) {
    c.trust(9, "Fair to both of them");
    c.morale(5, "Fair to both of them");
    lift(c, 5, "Fair to both of them");
    rep(c, 3);
    c.end("fair", `${c.first} and ${o1(c)}, one weight, one office. They still share a biscuit tin.`);
  } else if (fair >= -1) {
    c.trust(3, "Talked it through");
    c.morale(2, "Talked it through");
    lift(c, 2, "Talked it through");
    c.end("truce", `${c.first} and ${o1(c)} talked it through. It isn't settled. It's agreed.`);
  } else {
    c.trust(-10, "It's business");
    c.morale(-7, "It's business");
    lift(c, -7, "It's business");
    rep(c, -2);
    c.end("cold", `"It's business," you said. ${c.first} and ${o1(c)} left together.`);
  }
}

// ---------- the young one ----------

const YOUNG: Arc = {
  id: "young",
  title: "The first real cheque",
  about: (c) => `${c.first} is ${countWord(Math.floor(c.age)).toLowerCase()}, and there's a car.`,
  mode: "manager",
  start: (c) => (!c.real && c.age <= 24.9 && c.level >= 1 && c.run >= 1 && c.f.bouts.length >= 3 ? 1.4 : 0),
};

const car = (c: Ctx) => String(c.get("car") ?? "car");
const YOUNGS: Talk[] = [
  {
    id: "young-0",
    who: "client",
    theirs: true,
    arc: { id: "young", step: 0 },
    about: "I bought something",
    place: "A photo arrives before the call does. It's of a car. It's a lot of car.",
    when: () => 1,
    cast: (c) => { if (!c.get("car")) c.set("car", c.rng.pick(["yellow", "purple", "matt green", "white, with a red inside"])); },
    nodes: {
      start: {
        say: (c) => [`It's ${car(c)}! They let me sit in it, and then they let me drive it home, and I signed a thing.`, "It's only the first bit now. The rest's monthly. Is monthly bad?"],
        replies: [
          r("honest", "How many fights is it? Work it out with me. Now.", "sum", (c) => { put(c, "wise", 2); c.trust(3, "Did the sum with me"); }),
          r("warm", "It's beautiful. Bring it round, and bring the thing you signed.", "bring", (c) => { put(c, "wise", 1); c.trust(5, "Said it was beautiful first"); c.morale(3, "It's beautiful"); }),
          r("firm", "It goes back tomorrow.", "back", (c) => { put(c, "wise", 1); c.trust(-4, "\"It goes back\""); c.morale(-4, "\"It goes back\""); }),
          r("joke", "Does it come with a second job?", "job", (c) => { c.trust(1, "The second job"); }),
        ],
      },
      sum: { say: ["> There's muttering, and a sum, and then the sum's done again.", "That's... seven. That's seven fights. That's if I win them."], replies: [r("firm", "And you've got a face that has to last longer than seven.", "end", (c) => { put(c, "wise", 1); c.on(28, `${c.first} bought a car (${car(c)}). You worked out together how many fights it was. Seven.`); }), r("warm", "It's still a nice car.", "end", (c) => { c.morale(2, "It's still a nice car"); c.on(28, `${c.first} bought a car (${car(c)}). Seven fights, it came to.`); })] },
      bring: { say: "I'm outside. I've been outside the whole time. I'm hooting. Can you hear me hooting?", replies: [r("joke", "The whole street can hear you hooting.", "end", (c) => { c.on(28, `${c.first} bought a car (${car(c)}), and hooted outside your office.`); })] },
      back: { say: "You're not my dad. ...Sorry. You're not, though.", do: (c) => c.on(28, `${c.first} bought a car (${car(c)}). You said it had to go back.`) },
      job: { say: "What? No. Why would it... Oh. That's funny. Is that funny?", do: (c) => c.on(28, `${c.first} bought a car (${car(c)}). You asked about a second job.`) },
    },
  },
  {
    id: "young-1",
    who: "client",
    theirs: true,
    arc: { id: "young", step: 1 },
    about: "Ten to four in the morning",
    waits: 6,
    place: "The phone. Ten to four in the morning. For a second nobody says anything.",
    when: (c) => (c.days > 5 ? 1 : 0),
    missed: (c) => { c.trust(-9, "Didn't pick up at ten to four"); c.remember("I rang at ten to four. You didn't pick up.", "four", -1); },
    nodes: {
      start: {
        say: ["Are you asleep? Sorry. Nothing's happened. I mean, something has. I'm all right.", "I've got eleven people at my place and I don't think I know any of them. One of them's asleep in the car."],
        replies: [
          r("firm", "Go outside. Shut the door behind you. I'm in a taxi.", "taxi", (c) => { put(c, "wise", 3); c.trust(12, "Came out at four in the morning"); c.pay(-60, "A taxi at four in the morning"); }, { hint: "Your night's gone, and $60 for the taxi" }),
          r("honest", "Stay on the phone. We'll get them out one at a time. Who's nearest the door?", "door", (c) => { put(c, "wise", 2); c.trust(8, "Stayed on the phone"); }),
          r("cold", "It's four in the morning.", "four", (c) => { put(c, "wise", -2); c.trust(-10, "\"It's four in the morning\""); }),
        ],
      },
      taxi: { say: (c) => [`> By half past, there are two people on the kerb, one ${car(c)} car with a stranger in it, and a bag of chips.`, "You came in your slippers."], replies: [r("warm", "I did. Shove up.", "end", (c) => { c.morale(6, "Came in slippers"); c.remember("You came in your slippers.", "slippers", 1); c.on(35, `Ten to four in the morning, eleven strangers. You went, in your slippers.`); })] },
      door: { say: ["> It takes fifty minutes. The last one asks if there's any more ice.", "They've gone. It's really quiet. I don't think I like any of this stuff I bought."], do: (c) => { c.morale(4, "Stayed on the phone"); c.remember("You stayed on the phone until they'd all gone.", "slippers", 1); c.on(35, "Ten to four in the morning, eleven strangers. You stayed on the phone until the last one had gone."); } },
      four: { say: "Yeah. Sorry. Yeah. Night.", do: (c) => { c.morale(-5, "Rang at four"); c.on(35, "Ten to four in the morning, eleven strangers. You said what time it was."); } },
    },
  },
  {
    id: "young-2",
    who: "client",
    theirs: true,
    arc: { id: "young", step: 2 },
    about: "The bus",
    place: (c) => (n(c, "wise") >= 4 ? `${c.first} is outside your office with a gym bag. There's no hooting.` : `Your office. ${c.first} has brought a letter, opened, with a window in the envelope.`),
    when: (c) => (c.days > 5 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (n(c, "wise") >= 4 ? ["I sold it. I lost a bit. I came on the bus.", "Do you know the bus goes right past the gym? It goes right past. It's been doing it the whole time."] : [`They've taken the car. It's all right. It was too ${car(c).split(",")[0]}.`, "I owe a bit still. I've not told my mum. I don't know why I thought it would last. Everybody says it doesn't, and I thought: that's them."]),
        replies: (c) =>
          n(c, "wise") >= 4
            ? [r("warm", "I'm prouder of the bus than I was of the last win.", "proud", (x) => { x.morale(6, "The bus"); x.trust(6, "The bus"); }), r("joke", "What colour's the bus?", "colour", (x) => { x.morale(5, "The bus"); x.trust(4, "The bus"); })]
            : [r("warm", "Now it's them and you. Sit down. We'll make one phone call, and then we'll eat.", "sit", (x) => { x.morale(4, "One phone call"); x.trust(8, "One phone call"); }), r("firm", "How much? The agency lends it, and you pay it back a fight at a time.", "lend", (x) => { x.pay(-debt(x), `${x.first}: a loan`); x.trust(12, "Lent the money"); x.morale(5, "Out of the hole"); }, { hint: (x) => `${money(debt(x))} of the agency's money`, if: (x) => x.afford(debt(x)) })],
      },
      proud: { say: ["You weren't proud of the win?", "> You were. It takes a minute to sort that out."], do: (c) => grown(c) },
      colour: { say: "Red. It's got my name on it. It hasn't. But it could have.", do: (c) => grown(c) },
      sit: { say: "Is it a bad phone call?", replies: [r("honest", "It's a boring one. That's what being grown up is.", "end", (c) => learnt(c))] },
      lend: { say: "A fight at a time. I can do that. I can do fights.", do: (c) => learnt(c) },
    },
  },
];

const debt = (c: Ctx) => Math.max(1000, Math.min(12000, Math.round(((c.f.contract?.show ?? 4000) * 0.4) / 250) * 250));

function grown(c: Ctx): void {
  c.grow("discipline", 0.3, "Discipline");
  c.remember("The bus goes right past the gym.", "bus", 1);
  c.end("bus", `${c.first} sold the car and came on the bus. It goes right past the gym.`);
}

function learnt(c: Ctx): void {
  c.grow("discipline", 0.15, "Discipline");
  c.remember("You sat down with me when they took the car.", "bus", 1);
  c.end("learnt", `They took the car. ${c.first} told you first. It cost less than it could have.`);
}

export const AGENCY_ARCS: Arc[] = [LUNCH, TWO, YOUNG];
export const AGENCY_CHAPTERS: Talk[] = [...LUNCHES, ...TWOS, ...YOUNGS];
