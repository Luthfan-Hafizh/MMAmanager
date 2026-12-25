// The manager: money, direction, and the calls that don't come.

import type { Ctx, Talk } from "../types";
import { money, plural } from "../../core/util";
import { nextWant } from "../../career/promoter";
import { runwayMonths } from "../../career/money";
import { cap, fightDay, num, r } from "../say";

const place = (c: Ctx) => c.one(["A video call. Your manager is in an airport, again.", "Lunch. Your manager has ordered for both of you.", "Your manager's car, parked outside the gym with the engine running."]);

/** The purse of the last fight, all in. */
const purse = (c: Ctx): number => {
  const b = c.last?.b;
  return b ? (b.purses?.[b.a === c.f.id ? "a" : "b"]?.total ?? 0) : 0;
};

export const MANAGER: Talk[] = [
  {
    id: "mgr-hello",
    who: "manager",
    theirs: true,
    about: "How this is going to work",
    once: true,
    waits: 14,
    place: "A café near the gym. Your manager has a folder with your name on it, and there's almost nothing in it yet.",
    when: (c) => (c.f.bouts.length < 40 ? 30 : 0),
    nodes: {
      start: {
        say: ["I ask everybody the same thing once, and I write the answer down, because in two years you'll tell me you said something else.", "What do you want out of this? And don't say \"to be the best\". Everybody says that, and I've sold cars for people who said that."],
        replies: [
          r("firm", "The belt. The money can come after.", "belt", (c) => want(c, "the belt, and the money after")),
          r("honest", "Money. I've got a few years, and then I've got a body that hurts.", "cash", (c) => want(c, "the money, while the body lasts")),
          r("warm", "To matter to somebody. A full room somewhere that knows my name.", "name", (c) => want(c, "a full room that knows your name")),
        ],
      },
      belt: { say: "Then you'll take fights that pay badly and you'll thank me later, and I'll remind you of this café when you don't.", replies: [r("firm", "Remind me.", "end", (c) => c.trust(3, "Said what you want")), r("joke", "I'll deny it.", "end", (c) => c.trust(2, "Said what you want"))] },
      cash: { say: "Thank you. You've no idea how much time that saves. Then the first question about any fight is what it pays, the second is what it costs, and the third is the name.", replies: [r("firm", "In that order.", "end", (c) => c.trust(3, "Said what you want")), r("honest", "Unless I'd be ashamed of it.", "end", (c) => c.trust(4, "Said what you want, and what you won't do"))] },
      name: { say: "That's the hardest one. Belts change hands. That doesn't.", replies: [r("warm", "Then help me with it.", "end", (c) => { c.trust(4, "Said what you want"); c.morale(2, "Somebody asked"); })] },
    },
  },
  {
    id: "mgr-purse",
    who: "manager",
    theirs: true,
    about: "The cheque",
    every: 200,
    place,
    when: (c) => (c.last && c.last.ago <= 14 && purse(c) >= 20000 && c.w.career.money > purse(c) * 0.5 ? 25 : 0),
    nodes: {
      start: {
        say: (c) => [`${money(purse(c))}. It's cleared.`, "I've watched people do this wrong more often than I've watched them lose. So: what happens to it now?"],
        replies: [
          r("firm", "It sits there. All of it.", "sits"),
          r("warm", "The people in the gym eat well for once.", "treat", (c) => { c.pay(-Math.min(1500, Math.round(purse(c) * 0.03)), "Dinner for the gym"); c.morale(4, "Dinner for the gym"); }, { hint: (c) => `${money(Math.min(1500, Math.round(purse(c) * 0.03)))} on dinner, morale up`, if: (c) => c.afford(1500) }),
          r("joke", "How much is a boat?", "boat"),
          r("ask", "What would you do?", "advice", (c) => c.trust(2, "Asked about the money")),
        ],
      },
      sits: { say: "Good. The next one might not come for a while, and the rent doesn't know that.", do: (c) => c.trust(2, "Careful with the money") },
      treat: { say: "That's the cheapest thing you'll ever buy. They'll hold pads for you in the worst week of the year for that." },
      boat: { say: ["Twice what they tell you, and then every month until you die.", "> Your manager looks at you for a sign that you were joking, and doesn't find one."], replies: [r("joke", "I was joking.", "end", (c) => c.trust(1, "The boat")), r("quiet", "(Look out of the window.)", "end", (c) => c.morale(1, "The boat"))] },
      advice: { say: "Tax first. Then six months of living, where you can't touch it. Then you can be stupid with whatever's left, and it'll be less than you think." , replies: [r("firm", "Six months. I'll do that.", "end", (c) => { c.trust(2, "Took the advice on money"); c.remember("Six months of living costs, put away.", "sixmonths", 1); }), r("warm", "Nobody ever told me that.", "end", (c) => { c.trust(3, "Took the advice on money"); c.morale(1, "Somebody told you"); })] },
    },
  },
  {
    id: "mgr-broke",
    who: "manager",
    theirs: true,
    about: "The account",
    every: 150,
    place: "Your manager has asked you to sit down before you open the envelope.",
    when: (c) => (c.w.career.money < 0 || (c.w.career.money < 6000 && runwayMonths(c.w) < 2.5) ? 45 : 0),
    nodes: {
      start: {
        say: (c) => [c.w.career.money < 0 ? `You're ${money(-c.w.career.money)} under. I don't think you knew.` : `${money(c.w.career.money)}. That's ${c.w.career.living ? `about ${plural(Math.max(1, Math.round(runwayMonths(c.w))), "month")}` : "not a lot of time"}.`, "I'm not telling you off. I'm asking what we do, while it's still a question."],
        replies: [
          r("firm", "Get me a fight. Soon.", "fight", undefined, { if: (c) => !c.bout }),
          r("honest", "I'll cut back. I've been living like I'd already won.", "cut", (c) => c.trust(3, "Honest about the money")),
          r("cold", "It'll sort itself out.", "sort", (c) => c.trust(-3, "\"It'll sort itself out\"")),
        ],
      },
      fight: { say: "I'll make the calls tonight. But you understand what that is: people can smell it, and they offer you the fight they couldn't give anyone else.", replies: [r("firm", "I'll take it.", "end", (c) => { c.fc.asked = true; c.fc.lastAsk = undefined; c.fact("The matchmaker", "Knows you want a fight"); c.vow("fight", 90, "take the next fight they offer", c.f.promo ? { promo: c.f.promo } : undefined); }, { hint: "Say no to it and your word is broken" }), r("ask", "Then find me the least bad one.", "end", (c) => { c.fc.asked = true; c.fc.lastAsk = undefined; c.fact("The matchmaker", "Knows you want a fight"); }, { hint: "Asks for a fight" })] },
      cut: { say: "Everybody does, once. It's on the Money page: what you spend to live is one line, and it's the one that's yours.", do: (c) => c.fact("Where", "Money, cost of living") },
      sort: { say: "It does, yes. It sorts itself out of your hands." },
    },
  },
  {
    id: "mgr-direction",
    who: "manager",
    theirs: true,
    about: "The next one",
    every: 130,
    place,
    when: (c) => (!c.bout && !c.injured && !c.champ && c.level >= 1 && c.last && c.last.ago >= 20 && c.last.ago <= 150 && !!c.f.promo && !nextWant(c.w, c.f, c.f.promo) ? 40 : 0),
    nodes: {
      start: {
        say: (c) => [c.run >= 3 ? `${cap(num(c.run))} straight. People pick up when I call now. So it matters what I say.` : c.run <= -2 ? `${cap(num(-c.run))} on the wrong side. I can still choose how we get out of it, but I can't choose twice.` : "I've got a call with the matchmaker on Thursday, and I'd like to go in with something better than \"whatever you've got\".", "So what do I ask for?"],
        replies: [
          r("firm", "Up. Somebody better than me on paper.", "up", (c) => ask(c, "up"), { hint: "The next offer aims higher" }),
          r("honest", "A fight I should win. I need one.", "even", (c) => ask(c, "even"), { hint: "The next offer is a more even one" }),
          r("quiet", "Whatever comes. I'll fight whoever.", "any", (c) => { c.fc.asked = true; c.fc.lastAsk = undefined; c.fact("The matchmaker", "Knows you want a fight"); }, { hint: "Tells them you're ready now" }),
        ],
      },
      up: { say: (c) => (c.run <= -2 ? "Now? All right. They'll like it. That's what worries me." : "Good. I'd have asked for it anyway, but it's nicer when it's your idea."), do: (c) => c.trust(1, "A clear direction") },
      even: { say: "That's not weakness. Half the champions you've ever watched had two of those on the way, and nobody remembers the names.", do: (c) => c.trust(2, "Honest about the next fight") },
      any: { say: "I'll never say that to them in those words. But I've heard it." },
    },
  },
  {
    id: "mgr-quiet",
    who: "manager",
    theirs: true,
    about: "The phone",
    every: 200,
    place,
    when: (c) => (c.run <= -2 && c.last && c.last.ago >= 12 && c.last.ago <= 90 ? 35 : 0),
    nodes: {
      start: {
        say: (c) => ["It's gone quiet. I'm telling you because the last person I didn't tell found out from the internet.", c.level >= 4 ? "Nobody's saying anything bad. They're just not saying anything." : "Shows this size have short memories. That cuts both ways."],
        replies: [
          r("honest", "How bad is it?", "bad", (c) => c.trust(2, "Wanted it straight")),
          r("firm", "One win and they all call back.", "one"),
          r("cold", "Isn't that your job?", "job", (c) => c.trust(-4, "\"Isn't that your job?\"")),
        ],
      },
      bad: { say: (c) => [c.run <= -4 ? "One more and I'll be selling you as an opponent. I won't do that unless you ask me to." : "One more and I'm asking instead of answering. We're not there. I can see it from here."], replies: [r("firm", "Then the next one's the one.", "end", (c) => { c.morale(2, "Back to the wall"); c.trust(1, "Took it straight"); }), r("ask", "What do we need?", "need")] },
      need: { say: "Someone who suits you, enough time, and you turning up like it's the first one. I'll do the first two.", replies: [r("firm", "I'll do the third.", "end", (c) => { ask(c, "even"); c.trust(3, "A plan for the way back"); }, { hint: "The next offer is a more even one" })] },
      one: { say: "They do, too. It's an ugly business and I've come to rely on it." },
      job: { say: ["> A pause on the line, long enough to hear the announcement for a flight to somewhere else.", "It is. I can sell a fighter who's losing. I can't sell one who isn't listening."] },
    },
  },
  {
    id: "mgr-missed",
    who: "manager",
    theirs: true,
    about: "The people you turned down",
    every: 200,
    place,
    when: (c) => (declined(c) >= 2 ? 45 : 0),
    nodes: {
      start: {
        say: (c) => [`${cap(num(declined(c)))} fights in four months. I passed on every no with a nice sentence round it, and I'm out of nice sentences.`, "What's going on?"],
        replies: [
          r("honest", "I'm not ready, and I didn't want to say it.", "ready", (c) => c.trust(4, "Said the real reason")),
          r("firm", "They were the wrong fights.", "wrong"),
          r("honest", "I'm scared of losing another one.", "scared", (c) => c.trust(5, "Said the real reason")),
        ],
      },
      ready: { say: "Then say that to me. \"Not until March\" is a sentence I can sell. \"No\" isn't.", replies: [r("firm", "Not until I say so, then.", "end", (c) => { c.fc.lastAsk = c.w.day + 45; c.fact("The matchmaker", "No offers for about six weeks"); }, { hint: "No offers for about six weeks" }), r("warm", "I'm ready now. Really.", "end", (c) => { c.fc.asked = true; c.fc.lastAsk = undefined; c.fact("The matchmaker", "Knows you want a fight"); }, { hint: "Asks for a fight" })] },
      wrong: { say: "Then tell me what the right one looks like, so I'm not guessing in front of people.", replies: [r("firm", "A bigger name.", "end", (c) => ask(c, "up"), { hint: "The next offer aims higher" }), r("honest", "Somebody at my level.", "end", (c) => ask(c, "even"), { hint: "The next offer is a more even one" })] },
      scared: { say: ["> Your manager turns the phone face down on the table.", "Everybody I've ever looked after has said that to me, and only the good ones said it before the fight and not after.", "I'll get you a fair one. And you'll take it."], replies: [r("firm", "I'll take it.", "end", (c) => { ask(c, "even"); c.vow("fight", 120, "take the next fair fight", c.f.promo ? { promo: c.f.promo } : undefined); c.morale(3, "Said it out loud"); }, { hint: "A more even fight; you promise to take it" })] },
    },
  },
  {
    id: "mgr-title",
    who: "manager",
    theirs: true,
    about: "What the belt is worth",
    every: 400,
    place,
    when: (c) => (c.champ && c.last && c.last.belt && c.last.won && c.last.ago >= 5 && c.last.ago <= 40 ? 60 : 0),
    nodes: {
      start: {
        say: (c) => [`I've had eleven calls since ${fightDay(c)}. Ten of them have never watched a fight.`, "I can say yes to all of it, or I can say no to nearly all of it. You'll be tired either way. One of them pays."],
        replies: [
          r("firm", "No to nearly all of it. I've got a belt to keep.", "no", (c) => c.trust(2, "Kept it about the fights")),
          r("warm", "Pick the three that'll still matter in a year.", "three", (c) => c.trust(3, "Trusted you with the three")),
          r("joke", "All of it. I want my face on a cereal box.", "all"),
        ],
      },
      no: { say: "They'll call you arrogant. It'll do your price a world of good.", do: (c) => c.tired(-2) },
      three: { say: "Three. I'll send you the names, and you'll complain about one of them.", do: (c) => c.pop(0.5) },
      all: { say: "Cereal. I'll ask. In the meantime, wear something with a collar.", do: (c) => { c.pop(0.9); c.tired(4); } },
    },
  },

  // ---------- your questions ----------
  {
    id: "ask-cut",
    who: "manager",
    about: "Ask your manager to take less",
    every: 400,
    place: (c) => `The number between you is ${c.fc.manager?.cut ?? 10}%.`,
    when: (c) => ((c.fc.manager?.cut ?? 0) > 8 && (c.f.rec.w + c.f.rec.l) >= 4 ? 1 : 0),
    nodes: {
      start: {
        say: "You've got the face people have when they've been reading their own contract.",
        replies: [
          r("firm", (c) => `You take ${c.fc.manager!.cut}%. I think you're worth ${c.fc.manager!.cut - 2}.`, "case"),
          r("warm", "What if I stay with you for the long run, and you take a bit less?", "long"),
          r("joke", "It was between this and a boat.", "end", (c) => c.morale(1, "The boat")),
        ],
      },
      case: {
        say: (c) => (c.p.mood >= 62 && c.run >= 1 ? ["> Your manager laughs, properly.", `Two points. Fine. But then you pay for lunch from now on.`] : c.p.mood >= 45 ? [`No. But I'll tell you what I'll do. Win the next two and come back and say it again, in the same shoes.`] : ["If you think that's what I'm worth, there are people who'll do it for that. They're cheap for a reason, and you'll find out the reason in October."]),
        replies: (c) => (c.p.mood >= 62 && c.run >= 1 ? [r("warm", "Lunch is on me.", "end", (x) => lessCut(x))] : c.p.mood >= 45 ? [r("firm", "Two wins. Same shoes.", "end", (x) => x.remember("Win two and ask again about the percentage.", "shoes", 1)), r("cold", "I'll look around, then.", "end", (x) => x.trust(-6, "Said you'd look around"))] : [r("honest", "That came out wrong.", "end", (x) => x.trust(1, "Took it back")), r("cold", "Maybe I will.", "end", (x) => x.trust(-6, "Said you'd look around"))]),
      },
      long: {
        say: (c) => (c.p.mood >= 55 ? ["That's a better way of asking.", "One point now. And you tell me before you talk to anybody else. That's all I want, not to hear it from the internet."] : ["The long run. Do you know how many people have said that to me over exactly this kind of coffee?"]),
        replies: (c) => (c.p.mood >= 55 ? [r("warm", "You'll hear it from me first.", "end", (x) => { lessCut(x, 1); x.trust(3, "You'd hear it first"); })] : [r("honest", "I meant it.", "end", (x) => x.trust(3, "Said you'd stay")), r("cold", "Forget it.", "end", (x) => x.trust(-1, "Forget it"))]),
      },
    },
  },
  {
    id: "ask-busy",
    who: "manager",
    about: "Ask for a fight",
    every: 45,
    when: (c) => (!c.bout && !c.injured && c.level >= 1 && !c.fc.asked ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (c.last && c.last.ago < 30 ? "Already? You've still got tape marks on your wrists." : "I was wondering when you'd ring."),
        replies: [
          r("firm", "I'm ready. Tell them.", "told", (c) => { c.fc.asked = true; c.fc.lastAsk = undefined; c.fact("The matchmaker", "Knows you want a fight"); c.trust(1, "Ready to work"); }, { hint: "The matchmaker hears you want a fight" }),
          r("honest", "I'm not ready. I just wanted to hear it's out there.", "there", (c) => c.trust(2, "Rang to talk")),
        ],
      },
      told: { say: "I'll tell them. Keep your phone on, and keep your weight where I can explain it." },
      there: { say: "It's out there. It'll be there in a month. Go and be a person for a while." },
    },
  },
];

function want(c: Ctx, text: string): void {
  c.remember(`What you want out of this: ${text}.`, "want", 1);
}

/** What to ask the matchmaker for next. */
function ask(c: Ctx, kind: "up" | "even"): void {
  if (!c.f.promo) return;
  c.fc.want = { promo: c.f.promo, kind, until: c.w.day + 180 };
  c.fact("Next opponent", kind === "up" ? "A step up, if there is one" : "A more even fight");
}

/** Fights said no to in the last four months. */
function declined(c: Ctx): number {
  return c.w.career.fightOffers.filter((o) => o.fighter === c.f.id && o.status === "declined" && !o.rescue && c.w.day - o.made <= 120).length;
}

function lessCut(c: Ctx, by = 2): void {
  const m = c.fc.manager;
  if (!m) return;
  c.fc.manager = { ...m, cut: Math.max(6, m.cut - by) };
  c.fact("Your manager's share", `${m.cut}% → ${c.fc.manager.cut}%`, "good");
  c.remember(`Came down to ${c.fc.manager.cut}% for you.`, "cut", 1);
}
