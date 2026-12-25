// The promotion's matchmaker: polite, busy, and keeping count.

import type { Ctx, Talk } from "../types";
import { fmtDate } from "../../core/time";
import { fullName, rankOf } from "../../world/core";
import { num, pron, r } from "../say";

const place = (c: Ctx) => c.one(["A phone call from a number you've learned to pick up.", "The back row of an empty arena. They're still building the cage.", "A corridor behind the stage. The matchmaker talks and walks."]);

const declined = (c: Ctx) => c.w.career.fightOffers.filter((o) => o.fighter === c.f.id && o.promo === c.f.promo && o.status === "declined" && !o.rescue && c.w.day - o.made <= 150);
/** An agency has talks of its own with a matchmaker (talks/agency.ts). */
const pro = (c: Ctx) => c.level >= 1 && !!c.f.promo && !c.agency;

export const MATCHMAKER: Talk[] = [
  {
    id: "mm-twice",
    who: "matchmaker",
    theirs: true,
    about: "The fights you turned down",
    every: 180,
    place,
    when: (c) => (pro(c) && !c.champ && declined(c).length >= 2 ? 70 : 0),
    missed: (c) => c.trust(-2, "Didn't return the call"),
    nodes: {
      start: {
        say: (c) => [`${declined(c).slice(0, 2).map((o) => c.w.fighters[o.opp]?.surname).filter(Boolean).join(", ")}. I ring, you pass.`, "I've got a list of people who pick up and say yes. You were on it. I'd like to know which list to put you on now."],
        replies: [
          r("honest", "I should have told you why. That's on me.", "why", (c) => c.trust(3, "Explained the refusals")),
          r("firm", "Send me a fight worth taking.", "worth"),
          r("warm", "Put me back on the first one. The next one's a yes.", "yes", undefined, { hint: "A promise: break it and it costs more" }),
        ],
      },
      why: { say: "Most people don't. I can work with a reason. An empty space on a poster I can't.", replies: [r("firm", "Next time you'll hear the reason first.", "end", (c) => { c.trust(2, "Next time, a reason"); c.remember("You'll say why before you say no.", "reason", 1); })] },
      worth: {
        say: (c) => (c.f.pop >= 40 || (c.rank !== null && c.rank <= 8) ? "All right. You've got the numbers to say that, this year. But then it's a hard one, and you don't get to pass on that as well." : "Worth it to who? I've got a room of people who'd call either of those the biggest night of their year."),
        replies: (c) => (c.f.pop >= 40 || (c.rank !== null && c.rank <= 8)
          ? [r("firm", "Send it.", "end", (x) => { x.fc.want = { promo: x.f.promo!, kind: "up", until: x.w.day + 180 }; x.fact("Next opponent", "A step up, if there is one"); x.vow("fight", 120, "take the hard one when it comes", { promo: x.f.promo! }); }, { hint: "A step up next, and you've promised to take it" })]
          : [r("honest", "Fair. What have you got?", "yes"), r("cold", "Then we wait.", "end", (x) => x.trust(-4, "\"Then we wait\""))]),
      },
      yes: { say: "I'll hold you to that. I write these things down.", replies: [r("firm", "Write it down.", "end", (c) => { c.vow("fight", 120, "say yes to the next offer", { promo: c.f.promo! }); c.trust(3, "Said the next one's a yes"); c.fc.asked = true; c.fc.lastAsk = undefined; }), r("quiet", "(Say nothing.)", "end")] },
    },
  },
  {
    id: "mm-hole",
    who: "matchmaker",
    theirs: true,
    about: "A hole in a card",
    every: 260,
    place,
    when: (c) => (pro(c) && !c.fc.shortNotice && !c.bout && !c.injured && c.f.fatigue < 55 ? 22 : 0),
    nodes: {
      start: {
        say: ["I'll be straight with you. People get hurt, and I spend half my life ringing round on a Tuesday for a Saturday.", "If it was you I rang, would you pick up?"],
        replies: [
          r("firm", "Any time. I'm always in the gym.", "any", (c) => { c.fc.shortNotice = true; c.fact("Short-notice calls", "Yes"); c.trust(5, "Will take a short-notice call"); }, { hint: "You'll get short-notice calls; goodwill" }),
          r("honest", "If I've got two weeks. Not two days.", "two", (c) => { c.fc.shortNotice = true; c.fact("Short-notice calls", "Yes"); c.trust(3, "Will take a call with some notice"); }, { hint: "You'll get short-notice calls; you can still say no" }),
          r("cold", "No. I've seen how those end.", "no"),
        ],
      },
      any: { say: "Half the people who say that mean it. I'll find out which half you are, probably in the rain." },
      two: { say: "That's an honest answer, and I get about four of those a year." },
      no: { say: "They end both ways. But I'll take you off the list, and nobody's cross." },
    },
  },
  {
    id: "mm-finish",
    who: "matchmaker",
    theirs: true,
    about: "What the building sounded like",
    every: 260,
    place,
    when: (c) => (pro(c) && c.last?.won && c.last.how !== "DEC" && c.last.ago >= 1 && c.last.ago <= 14 ? 30 : 0),
    nodes: {
      start: {
        say: (c) => [`I was by the curtain on ${fmtDate(c.last!.b.day, { year: false })}. Do you know what I do when it gets loud? I look at the crowd, not at the cage.`, "Four thousand phones went up at the same time. I don't have to explain that to anyone upstairs."],
        replies: [
          r("ask", "So what does it get me?", "get"),
          r("warm", "I heard it too. That's why I do it.", "why", (c) => { c.trust(2, "Fights for the crowd"); c.morale(3, "The building heard it"); }),
          r("joke", "Were you crying?", "cry", (c) => c.trust(2, "Made the matchmaker laugh")),
        ],
      },
      get: { say: (c) => (c.champ ? "It gets you the last walk of the night for as long as you keep doing it." : "It gets you moved up a page. I'd rather build the next card around somebody who does that than somebody who wins every round by a jab."), replies: [r("firm", "Then move me up.", "end", (c) => { if (!c.champ) { c.fc.want = { promo: c.f.promo!, kind: "up", until: c.w.day + 180 }; c.fact("Next opponent", "A step up, if there is one"); } }, { hint: (c) => (c.champ ? undefined : "The next offer aims higher") }), r("honest", "One thing at a time.", "end", (c) => c.trust(1, "A cool head"))] },
      why: { say: "Don't ever tell an accountant that. They'd take it off the purse." },
      cry: { say: "It's dusty back there." },
    },
  },
  {
    id: "mm-dull",
    who: "matchmaker",
    theirs: true,
    about: "Something nobody will say to you",
    every: 330,
    place,
    when: (c) => (pro(c) && c.level >= 3 && c.last?.won && c.last.how === "DEC" && c.f.rec.decW >= 4 && c.run >= 2 && c.last.ago <= 25 ? 28 : 0),
    nodes: {
      start: {
        say: ["You won. You've been winning. I'm going to tell you something nobody else will, and you can be angry with me.", "People went to get a drink in the second round."],
        replies: [
          r("firm", "I'm paid to win. Not to pour.", "win", (c) => c.morale(1, "Paid to win")),
          r("honest", "I know. I felt it go quiet.", "quiet", (c) => c.trust(3, "Took the hard word")),
          r("cold", "Then sell them better drinks.", "drinks", (c) => c.trust(-3, "\"Sell them better drinks\"")),
        ],
      },
      win: { say: "You are, and I'll keep paying you. I'm only telling you what it looks like when I have to choose between two people who both win." },
      quiet: { say: "It isn't about risk. Give them one minute a round. One. Then go back to being clever.", replies: [r("firm", "One minute a round.", "end", (c) => { c.trust(3, "One minute a round"); c.remember("One minute a round, for the people who paid.", "minute", 1); }), r("honest", "I'll think about it.", "end")] },
      drinks: { say: ["> The matchmaker writes something down. It's a short word."] },
    },
  },
  {
    id: "mm-owe",
    who: "matchmaker",
    theirs: true,
    about: "The night you saved",
    every: 300,
    place,
    when: (c) => (pro(c) && !!c.fc.favour && !c.fc.favour.used && c.w.day - c.fc.favour.day >= 3 && c.w.day - c.fc.favour.day <= 60 ? 60 : 0),
    nodes: {
      start: {
        say: (c) => [`${c.w.fighters[c.fc.favour!.opp]?.surname ?? "That one"}, with no time at all. You know what I'd have had on that card without you? A long entrance.`, "I don't forget it. What do you need?"],
        replies: [
          r("firm", "A proper camp and a proper name.", "name", (c) => { c.fc.want = { promo: c.f.promo!, kind: "up", until: c.w.day + 180 }; c.fact("Next opponent", "A step up, if there is one"); }, { hint: "The next offer aims higher" }),
          r("honest", "Time. My body's still on that plane.", "time", (c) => { c.fc.lastAsk = c.w.day + 45; c.fact("The matchmaker", "No offers for about six weeks"); c.tired(-3); }, { hint: "About six weeks with no offers" }),
          r("warm", "Nothing. Ring me next time too.", "next", (c) => c.trust(5, "Asked for nothing"), { hint: "Goodwill" }),
        ],
      },
      name: { say: "You'll have both. You might regret one of them." },
      time: { say: "Take it. If anybody rings you, say you're in a tunnel." },
      next: { say: ["> A short silence, the kind where somebody's changing their mind about you.", "I will."] },
    },
  },

  // ---------- your questions ----------
  {
    id: "ask-bigger",
    who: "matchmaker",
    about: "Ask for a bigger fight",
    every: 120,
    place,
    when: (c) => (pro(c) && !c.champ && !c.bout && c.fc.want?.kind !== "up" ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (c.run >= 2 ? "I thought it'd be this week. Go on." : "Everybody asks. Give me the reason, not the wish."),
        replies: [
          r("firm", (c) => (c.run >= 2 ? `I've won ${num(c.run)} in a row. Give me somebody who hasn't lost either.` : "Because I beat people like that in the gym every week."), "case"),
          r("honest", "Because I won't get better beating who I've been beating.", "case", (c) => c.trust(1, "Asked for the right reason")),
          r("joke", "Because I've run out of small ones.", "case"),
        ],
      },
      case: {
        say: (c) => (yes(c) ? c.one(["All right. When something opens up above you, you're my first call. Don't make me regret it.", "Fine. I'll look up instead of across. You'll get what you asked for, so be careful how you tell people it feels."]) : c.p.mood < 40 ? "You and I aren't in a place where I do you favours. Take one I send you, and then ask me." : "Not yet. Win the next one so that I hear about it from somebody who isn't you."),
        do: (c) => { if (yes(c)) { c.fc.want = { promo: c.f.promo!, kind: "up", until: c.w.day + 180 }; c.fact("Next opponent", "A step up, if there is one", "good"); } else c.fact("Next opponent", "No change"); },
        replies: [r("warm", "That's all I wanted to hear.", "end", undefined, { if: yes }), r("firm", "You'll hear about it.", "end", (c) => c.morale(2, "Something to prove"), { if: (c) => !yes(c) }), r("cold", "Unbelievable.", "end", (c) => c.trust(-2, "\"Unbelievable\""), { if: (c) => !yes(c) })],
      },
    },
  },
  {
    id: "ask-off",
    who: "matchmaker",
    about: "Ask for time off",
    every: 150,
    when: (c) => (pro(c) && !c.bout && !c.champ && !(c.fc.lastAsk && c.fc.lastAsk > c.w.day + 10) ? 1 : 0),
    nodes: {
      start: {
        say: "How long, and is it something I should know about?",
        replies: [
          r("honest", "Two months. I'm worn out.", "ok", (c) => off(c, 60), { hint: "No offers for two months" }),
          r("firm", "Three months. Family.", "ok", (c) => off(c, 90), { hint: "No offers for three months", if: (c) => !c.real }),
          r("firm", "Three months. I want to fix some things.", "ok", (c) => off(c, 90), { hint: "No offers for three months", if: (c) => c.real }),
          r("quiet", "Actually, never mind.", "end"),
        ],
      },
      ok: { say: (c) => (c.p.mood >= 50 ? "Then nobody rings you, and if somebody does it wasn't me. Come back hungry." : "Fine. The world doesn't stop, you know that. But fine."), do: (c) => c.trust(-1, "Time off") },
    },
  },
  {
    id: "ask-where",
    who: "matchmaker",
    about: "Ask where you stand",
    every: 60,
    when: (c) => (pro(c) && c.level >= 2 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => {
          const n = c.rank;
          const above = n && n > 0 ? c.w.promos[c.f.promo!].ranks[c.f.div]?.map((id) => c.w.fighters[id]).find((x) => x && rankOf(c.w, x) === n - 1) : undefined;
          return [
            c.champ ? "You're the champion. Everyone else is standing behind you, and they're closer than you think." : n ? `Number ${n}. ${above ? `${fullName(above)} is the one between you and the next number, and ${pron(above.sex).he} know${pron(above.sex).s} it too.` : "There's not much air left above you."}` : "You haven't got a number yet. That's not an insult, it's a queue.",
            c.f.contract && c.f.contract.left <= 1 ? "And your deal's nearly done. I'd win the next one, if I were you. It makes the conversation so much shorter." : c.p.mood >= 65 ? "Between us: they like you upstairs. That's worth about one bad night." : "Keep picking up the phone. It's most of it.",
          ];
        },
        do: (c) => { if (c.f.contract) c.fact("Fights left on the deal", String(c.f.contract.left)); },
        replies: [r("firm", "And what would you do in my place?", "place"), r("warm", "Thanks for being straight.", "end", (c) => c.trust(1, "Asked where you stand"))],
      },
      place: { say: (c) => (c.run >= 3 ? "Ask for a hard one while you're warm. Nobody's ever as good as they look on a streak, and nobody's as bad as they look after one." : c.run <= -2 ? "Take a fair one and win it ugly. Ugly's fine. Nobody frames these." : "Fight more. I can sell somebody people saw last month."), replies: [r("firm", "Understood.", "end", (c) => c.trust(1, "Took the advice"))] },
    },
  },
];

function off(c: Ctx, days: number): void {
  c.fc.lastAsk = c.w.day + days;
  c.fc.asked = false;
  c.fact("Offers", `None before ${fmtDate(c.w.day + days, { year: false })}`);
}

/** Whether the matchmaker says yes to a bigger fight: form, standing and terms. */
function yes(c: Ctx): boolean {
  return c.p.mood >= 40 && (c.run >= 2 || c.f.pop >= 45 || c.p.mood >= 72);
}
