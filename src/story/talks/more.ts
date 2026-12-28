// What you can bring up yourself. Everybody used to have one thing to talk about, or two; these are the
// others: a question about the plan, a bet with a sparring partner, money for home, a word off the record.
// Several of them can go two ways, and say so on the answer (story/types.ts, `risk`).

import type { Bout, Fighter } from "../../model/types";
import type { Ctx, Talk } from "../types";
import { fmtDate } from "../../core/time";
import { money } from "../../core/util";
import { PROMOTIONS } from "../../data/promotions";
import { DIVISIONS } from "../../data/divisions";
import { ATTR_GROUPS, type AttrKey } from "../../model/attributes";
import { fullName, isChampion, rankOf } from "../../world/core";
import { upcomingOf } from "../../world/calendar";
import { classLimit } from "../../career/shortnotice";
import { heatOf } from "../../career/rivals";
import { calloutTargets } from "../../career/fightweek";
import { FOCUS_SAY, attrName, cap, edges, focusFor, made, num, pron, r, setFocus } from "../say";

const clamp01 = (x: number) => Math.max(0.1, Math.min(0.92, x));
/** Words for somebody real are told, never quoted. */
const says = (c: Ctx, quote: string, told: string): string => (c.f.real || c.p.fighter?.real ? `> ${told}` : quote);
/** What they're best at and worst at, among the things that win fights. */
function readOf(o: Fighter): { best: AttrKey; worst: AttrKey } {
  const keys = [...ATTR_GROUPS.striking, ...ATTR_GROUPS.wrestling, ...ATTR_GROUPS.grappling, "cardio" as AttrKey];
  const by = [...keys].sort((a, b) => o.attrs[b] - o.attrs[a]);
  return { best: by[0], worst: by[by.length - 1] };
}
const mateFight = (c: Ctx): Bout | undefined => {
  const b = c.p.fighter?.booked ? c.w.bouts[c.p.fighter.booked] : undefined;
  return b && b.status === "booked" && !b.pending ? b : undefined;
};
/** A sum that's felt and doesn't ruin anybody, by what's in the bank. */
const round = (x: number) => (x >= 10_000 ? Math.round(x / 1000) * 1000 : x >= 1000 ? Math.round(x / 100) * 100 : Math.max(50, Math.round(x / 50) * 50));
const some = (c: Ctx, share: number, most: number) => round(Math.min(most, Math.max(50, c.w.career.money * share)));

export const MORE: Talk[] = [
  // ---------- the coach ----------
  {
    id: "ask-why",
    who: "coach",
    about: "Question the plan",
    every: 110,
    place: "The whiteboard in the gym. You've been looking at it for longer than it takes to read.",
    when: (c) => (c.injured ? 0 : 1),
    nodes: {
      start: {
        say: (c) => c.one(["You've got a face on. Which line is it?", "Go on. You've been arguing with my handwriting for five minutes."]),
        replies: [
          r("ask", "Why do we do the same thing every Tuesday?", "tuesday"),
          r("firm", "Give me a month of it my way.", "yours", (c) => { c.trust(2, "A month your way"); c.morale(5, "A month your way"); const f = focusFor(edges(c).best); if (f) setFocus(c, f); }, {
            hint: (c) => { const f = focusFor(edges(c).best); return f ? `Your way: ${FOCUS_SAY[f]} first` : undefined; },
            risk: { p: (c) => clamp01(0.2 + c.p.mood / 130), good: "you get the month", bad: "it's taken personally", go: "mine", do: (c) => { c.trust(-4, "Told Coach the plan was wrong"); c.remember("You wanted it done your way, and said so in front of the board.", "myway", -1); } },
          }),
          r("honest", "None of it. I wanted to hear you say it's good.", "good", (c) => c.trust(3, "Asked to hear it")),
        ],
      },
      tuesday: {
        say: (c) => [`Because on Saturday, with somebody trying to take your head off, you'll have about as much brain as a pigeon. What's left is what you did on Tuesdays.`, c.run >= 2 ? `And you've won ${num(c.run)} in a row, so Tuesday stays.` : "Boring is the point. Boring is the bit that's still there when you're frightened."],
        replies: [r("joke", "So I'm training the pigeon.", "end", (c) => { c.trust(2, "The pigeon"); c.morale(2, "The pigeon"); }), r("firm", "All right. Tuesdays.", "end", (c) => c.trust(1, "Asked, and listened"))],
      },
      yours: { say: ["> Coach holds out the pen.", "A month. Then we watch the tape together, you and me, and one of us says sorry. I'm bad at it, so win."] },
      mine: { say: ["Your way. Right.", "> The pen goes back on the shelf, very carefully.", "When it's your name over the door, we'll do it your way. Seven tomorrow."] },
      good: { say: ["It's good.", "It's better than good, or I'd have rubbed it out. Did you really stand there five minutes for that?"], do: (c) => c.morale(3, "The plan's good") },
    },
  },
  {
    id: "ask-old",
    who: "coach",
    about: "Ask about the old days",
    every: 170,
    place: "The gym after the last class. Coach is sweeping, which means the day's over.",
    when: (c) => (made(c) ? 1 : 0),
    nodes: {
      start: {
        say: (c) =>
          c.one([
            ["You want a story? I fought a plumber once. He'd come straight from a job. I lost to a man who smelled of somebody's kitchen.", "He fixed my sink, after. We were friends for thirty years."],
            ["My first corner had two people in it, and one of them was a stranger who'd been asked to hold the bucket.", "He gave better advice than the other one. I still don't know his name."],
            ["The first gym I ran had no roof on one side. When it rained, half the class did wrestling and the dry half did boxing.", "I've never had better wrestlers."],
          ]),
        replies: [
          r("ask", "Did you ever want to stop?", "stop", (c) => c.trust(3, "Asked about the old days")),
          r("joke", "Is any of that true?", "true", (c) => c.morale(2, "One of Coach's stories")),
          r("warm", "Give me the broom. You talk.", "broom", (c) => { c.trust(4, "Took the broom"); c.tired(1); }),
        ],
      },
      stop: { say: ["Every Monday for about eleven years.", "Then on the Tuesday somebody would get something right that they'd been getting wrong for a month. It's a terrible system, and I'd do it again."] },
      true: { say: "The bucket is true. The rest is as true as it needs to be." },
      broom: { say: ["> You sweep. Coach talks. It takes twice as long as it should, and neither of you says so.", "You missed a bit."], do: (c) => c.morale(3, "An evening with the broom") },
    },
  },
  {
    id: "ask-beginners",
    who: "coach",
    about: "Offer to take the beginners' class",
    every: 80,
    place: "Half past five. Eleven people in new shorts are standing exactly where the door opens.",
    when: (c) => (!c.injured && c.days > 10 && c.f.fatigue < 68 ? 1 : 0),
    nodes: {
      start: {
        say: "You. Teaching. On purpose.",
        replies: [
          r("warm", "Somebody did it for me.", "go", (c) => c.trust(3, "Took the beginners")),
          r("honest", "I want to see if I understand it well enough to say it.", "go", (c) => c.trust(3, "Took the beginners")),
          r("joke", "I heard they laugh at your jokes. I want to see it.", "go", (c) => c.trust(2, "Took the beginners")),
        ],
      },
      go: {
        say: ["> An hour goes by. You explain a jab nine ways. The ninth one works.", "They'll be back. You talked too much and you showed too little, and they'll be back."],
        do: (c) => { c.grow("fightIQ", 0.04, "Fight IQ"); c.tired(3); c.legacy(1); },
        replies: [r("firm", "Same time next month.", "end", (c) => c.morale(3, "The beginners' class")), r("ask", "What did I get wrong?", "wrong", (c) => c.grow("composure", 0.03, "Composure"))],
      },
      wrong: { say: "You told them what you do. Tell them what to look at. It's the same thing I've been telling you for as long as I've known you, so now you know how it sounds." },
    },
  },
  {
    id: "ask-weight",
    who: "coach",
    about: "Talk about the weight",
    every: 45,
    place: "The scale in the corner. It's been there longer than either of you.",
    when: (c) => (c.bout && c.days >= 10 && !c.bout.limit && DIVISIONS[c.f.div].limit > 0 ? 1.5 : 0),
    nodes: {
      start: {
        say: (c) => {
          const over = Math.round((c.f.walk - classLimit(c.f.promo, c.f.div)) * 10) / 10;
          return over > 12 ? [`${c.f.walk} this morning. That's ${over} to lose, and you've got ${c.days} days. Talk to me.`] : over > 3 ? [`${c.f.walk}. ${over} over. I've seen worse, and I've seen worse people than you do it.`] : ["You're nearly there now. So why are we standing at this thing?"];
        },
        replies: [
          r("firm", "I'll be on weight. You have my word.", "word", (c) => { c.vow("diet", c.days, "make the weight", { bout: c.bout!.id }); c.trust(3, "Gave your word on the weight"); }),
          r("honest", "It's harder every time.", "harder", (c) => c.trust(3, "Said the cut is getting harder")),
          r("joke", "What if I just fight tall?", "tall", (c) => c.morale(2, "Fight tall")),
        ],
      },
      word: { say: "Good. I'm writing it on the scale. In pen, on the actual scale." },
      harder: {
        say: (c) => [c.age >= 31 ? "It would be. The body stops doing you favours around thirty, and then it starts sending bills." : "Then we do it slower and start sooner. The last three pounds are the ones that hurt you, so we get rid of them while it's still boring.", "And if one day it's the scale that beats you and not the other corner, we go up. Nobody gets a medal for drying out."],
        replies: [r("firm", "Sooner, then. From today.", "end", (c) => { c.tired(2); c.sharp(0.01); c.morale(1, "The cut starts early"); }, { hint: "A little hungrier now, a little easier later" }), r("ask", "How would we know it's time?", "time")],
      },
      time: { say: "You'd stop asking me and start asking a doctor. We're not there. I'll say it when we are, you have my word on that." , do: (c) => c.remember("When the cut beats you, I'll say it's time to go up.", "weightword", 1) },
      tall: { say: "Then you'd hit your head on the lights. Get off my scale." },
    },
  },
  {
    id: "ask-hard",
    who: "coach",
    about: "Ask for the hardest week of the year",
    every: 75,
    place: "The office. The calendar on the wall has one empty week on it.",
    when: (c) => (!c.injured && c.f.fatigue < 48 && c.days > 16 ? 1 : 0),
    nodes: {
      start: {
        say: "Why? Did somebody say something?",
        replies: [
          r("firm", "I want to know what's at the bottom of the tank.", "week", (c) => { c.grow("cardio", 0.1, "Cardio"); c.grow("heart", 0.06, "Heart"); c.tired(13); c.morale(4, "The hardest week"); c.trust(2, "The hardest week"); }, {
            hint: "Seven days, twice a day. Fatigue up a lot",
            risk: { p: (c) => clamp01(0.82 - c.f.fatigue / 160 - Math.max(0, c.age - 30) * 0.03), good: "you come out of it stronger", bad: "it breaks you", go: "broke", do: (c) => { c.tired(15); c.morale(-3, "The week that broke you"); c.remember("You asked for the hardest week, and it was.", "hardweek"); } },
          }),
          r("honest", "I'm bored, and I don't trust it.", "bored", (c) => c.trust(2, "Said you were bored")),
          r("quiet", "Forget I asked.", "end"),
        ],
      },
      week: { say: ["> Seven days. On the sixth you're sick in a car park, and on the seventh you do it again.", "There. That's where it is. Now you know, and nobody can tell you it isn't there."] },
      broke: { say: ["> On the fifth day you sit down between two rounds and don't get up.", "Enough. That's not weakness, that's a bill. We'll pay it off slowly."], do: (c) => c.trust(1, "Coach stopped it") },
      bored: { say: "Good. Bored means nothing hurts. Go and be bored somewhere with a sofa.", do: (c) => c.tired(-3) },
    },
  },
  {
    id: "ask-far",
    who: "coach",
    about: "Ask how far this can go",
    every: 260,
    place: "A bench outside. It's the kind of question you ask outside.",
    when: (c) => (c.f.bouts.length >= 2 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => [
          c.champ ? "You've got a belt at home, and you're asking me that?" : c.level >= 4 ? "You're already further than most people who ever put gloves on. So you're really asking about the last bit." : "Do you want the answer that gets you to training tomorrow, or the one I'd give your family?",
          c.age < 25 ? `You're ${Math.floor(c.age)}. Nobody knows. Anybody who says they do is selling you something.` : c.age < 31 ? "These are the years. Whatever it is, it's now. That's the good news and the bad news." : `You're ${Math.floor(c.age)}. There's a door closing somewhere, and we can't see it, only feel the draught.`,
        ],
        replies: [
          r("ask", "What's in the way?", "way"),
          r("firm", "Then let's find out.", "out", (c) => { c.morale(3, "Let's find out"); c.trust(1, "Let's find out"); }),
          r("honest", "I'm scared it's here. That this is it.", "here", (c) => c.trust(4, "Said what you were scared of")),
        ],
      },
      way: { say: (c) => [`Your ${attrName(edges(c).worst)}, first. It isn't glamorous.`, c.f.attrs.discipline <= 9 ? "And you, second. You turn up when you feel like it, and it always feels like it a day late." : "And luck. People don't like it when I say luck."], do: (c) => c.fact("In the way", attrName(edges(c).worst)), replies: [r("firm", "The first one I can fix.", "end", (c) => { const f = focusFor(edges(c).worst); if (f) setFocus(c, f); c.trust(2, "Chose the weak spot"); }, { hint: (c) => { const f = focusFor(edges(c).worst); return f ? `Training focus: ${FOCUS_SAY[f]}` : undefined; } }), r("warm", "Thanks for not lying.", "end", (c) => c.trust(1, "The straight answer"))] },
      out: { say: "That's the answer. It was the answer before you asked, but it's nice to hear it in your voice." },
      here: { say: ["> Coach thinks about it, which is worse than an answer.", "If this is it, it's a good it. I've known people who'd have swapped a kidney for it. But you're not asking like somebody who's finished. They don't ask."], do: (c) => c.morale(4, "Not finished") },
    },
  },

  // ---------- the partner ----------
  {
    id: "ask-eat",
    who: "partner",
    about: "Get something to eat",
    every: 32,
    place: (c) => c.one(["A place round the corner with four tables and a very large cat.", "The burger place. You're having the salad. Somebody's going to say something about the salad.", "A counter by a window, two stools, rain."]),
    when: (c) => (c.days > 6 ? 1 : 0),
    nodes: {
      start: {
        say: "One rule. Nobody says the word \"training\" until the plates are gone.",
        replies: [
          r("warm", "How are you? And I mean it.", "how", (c) => c.trust(4, "Asked how they were")),
          r("joke", "What about \"cardio\"?", "cardio", (c) => { c.trust(2, "A meal"); c.morale(3, "A meal out"); }),
          r("honest", "I needed this. I've only talked to the wall this week.", "wall", (c) => { c.trust(3, "A meal"); c.morale(3, "A meal out"); }),
        ],
      },
      how: { say: (c) => [c.one(["Honestly? Tired. My landlord's selling. I've been waking up at four, doing sums.", "All right, I think. My mum's not well. It's not bad. It's just there, in the room, all day.", "Good. Really good, actually. I keep waiting for it to be a trick."]), "Nobody's asked me that since about August."], replies: [r("warm", "Then I'm asking again next week.", "end", (c) => { c.remember("You asked how I was, and waited for the answer.", "asked", 1); c.morale(1, "A good talk"); }), r("quiet", "(Order another plate, and don't say anything clever.)", "end", (c) => c.trust(2, "Another plate"))] },
      cardio: { say: "That's a cardio sort of question. You're paying." },
      wall: { say: "The wall's a good listener. Terrible with money, though." },
    },
  },
  {
    id: "ask-tape",
    who: "partner",
    about: (c) => `Watch ${c.opp?.surname ?? "the tape"} together`,
    every: 24,
    place: "Their sofa. A laptop on a chair, and somebody's washing on the radiator.",
    when: (c) => (c.bout && c.opp && c.days >= 5 ? 2 : 0),
    nodes: {
      start: {
        say: (c) => { const o = c.opp!; const x = readOf(o); const p = pron(o.sex); return [`Again. Go back. There.`, `It's the ${attrName(x.best)} I'd worry about. Everything ${p.he} do${p.s === "s" ? "es" : ""} is so that you end up there.`]; },
        replies: [
          r("ask", "And where would you go?", "go", (c) => { if (c.fc.camp) c.sharp(0.02); }),
          r("firm", (c) => `Be ${c.opp!.surname} for me tomorrow.`, "be", (c) => { c.sharp(0.03); c.tired(3); c.trust(1, "Two on the sofa"); }, { if: (c) => !!c.fc.camp }),
          r("joke", "Is that your washing or evidence?", "wash", (c) => { c.trust(2, "Two on the sofa"); c.morale(2, "Two on the sofa"); }),
        ],
      },
      go: { say: (c) => { const x = readOf(c.opp!); return `The ${attrName(x.worst)}. Not in the first minute, everybody's ready in the first minute. Later, when it's stopped being interesting.`; }, do: (c) => c.fact("Where they'd go", attrName(readOf(c.opp!).worst)) },
      be: { say: "Ugh. Fine. I'll need a haircut." },
      wash: { say: "Don't touch anything. Watch the feet." },
    },
  },
  {
    id: "ask-harder",
    who: "partner",
    about: "Ask them to stop being careful",
    every: 55,
    place: "The mat, before anybody else is on it.",
    when: (c) => (!c.injured && c.days > 9 && c.f.fatigue < 66 ? 1 : 0),
    nodes: {
      start: {
        say: "I'm not being careful. I'm being employed.",
        replies: [
          r("firm", "Then fire yourself. One round, for real.", "real", (c) => { c.grow("composure", 0.06, "Composure"); c.tired(5); c.trust(4, "One round for real"); c.morale(2, "One round for real"); if (c.fc.camp) c.sharp(0.02); }, {
            risk: { p: (c) => clamp01(0.5 + c.p.mood / 260), good: "a round you both needed", bad: "it stops being sparring", go: "wrong", do: (c) => { c.tired(9); c.trust(-4, "The round that got out of hand"); c.morale(-2, "The round that got out of hand"); c.remember("One round for real. It got out of hand.", "forreal", -1); } },
          }),
          r("honest", "I can feel you pulling. It isn't helping.", "pulling", (c) => c.trust(2, "Said you could feel it")),
          r("warm", "Fair enough. Thank you for looking after me.", "end", (c) => c.trust(3, "Noticed they were careful")),
        ],
      },
      real: { say: ["> Five minutes. Nobody says anything at the bell, and then you both start laughing.", "I'd forgotten what you're like. That's horrible. Tomorrow?"] },
      wrong: { say: ["> It goes wrong in the second minute. A shot after the break, then one back, and somebody has to step in.", "That's what careful is for. You asked. I'm going home."] },
      pulling: { say: "I know. I had somebody's nose once, two weeks before their fight. I still hear it. Give me till Thursday and I'll stop hearing it." },
    },
  },
  {
    id: "ask-bet",
    who: "partner",
    about: "Make a bet",
    every: 95,
    place: "The wall bars. Two people who should be stretching.",
    when: (c) => (!c.injured && c.fc.plan.intensity > 0 ? 1 : 0),
    nodes: {
      start: {
        say: "What kind of bet?",
        replies: [
          r("joke", "Most rounds by Sunday. Loser wears the pink headgear for a week.", "won", (c) => { c.trust(3, "The bet"); c.morale(4, "Won the bet"); c.tired(4); }, { risk: { p: (c) => clamp01(0.35 + (c.f.attrs.cardio + c.f.attrs.heart) / 80), good: "they wear it", bad: "you wear it", go: "lost", do: (c) => { c.trust(4, "The pink headgear"); c.morale(-1, "The pink headgear"); c.tired(6); } } }),
          r("firm", "First one to complain cooks for the whole room.", "cook", (c) => { c.trust(4, "The bet"); c.morale(2, "The bet"); c.tired(2); }),
          r("quiet", "Nothing. I just wanted to see your face.", "end", (c) => c.trust(1, "Just looking")),
        ],
      },
      won: { say: (c) => [`> You do the last round at nine on Sunday night with the lights half off, and look round. ${c.p.call} is on the floor.`, "It's a good colour on me, actually. I'm keeping it."] },
      lost: { say: ["> It's pink. It has a bow. Somebody has already taken a photograph.", "Don't frown. It wrinkles the bow."] },
      cook: { say: ["> It lasts nine hours. Then somebody says \"my neck\", and there's a silence.", "That wasn't a complaint. That was information. ...How many of them eat meat?"] },
    },
  },
  {
    id: "ask-theirs",
    who: "partner",
    about: "Offer to be in their corner",
    every: 60,
    place: "The locker room. Their gloves are hanging next to yours.",
    when: (c) => { const b = mateFight(c); return b && b.day - c.w.day >= 3 && b.day - c.w.day <= 45 && !(c.bout && Math.abs(c.bout.day - b.day) < 8) ? 2 : 0; },
    nodes: {
      start: {
        say: (c) => [`On ${fmtDate(mateFight(c)!.day, { year: false })}? You'd come?`, "It's a long way, to hold a towel."],
        replies: [
          r("warm", "I'm good with a towel.", "yes", (c) => { c.trust(6, "Said you'd be in their corner"); c.morale(2, "In their corner"); c.remember(`You said you'd be there on ${fmtDate(mateFight(c)!.day, { year: false })}.`, "corner", 1); }),
          r("firm", "You've done it for me. I'm there.", "yes", (c) => { c.trust(6, "Said you'd be in their corner"); c.remember(`You said you'd be there on ${fmtDate(mateFight(c)!.day, { year: false })}.`, "corner", 1); }),
          r("honest", "I can't promise the night. I can promise the camp.", "camp", (c) => { c.trust(3, "Promised the camp"); c.tired(3); }),
        ],
      },
      yes: { say: ["> They look at the gloves for a bit.", "Right. Don't shout. You shout when you're nervous, and then I'm nervous, and then it's a whole thing."] },
      camp: { say: "The camp's the bit nobody turns up for. I'll take the camp." },
    },
  },

  // ---------- home ----------
  {
    id: "ask-send",
    who: "family",
    about: "Send something home",
    every: 60,
    place: "The phone. You've got the bank open on the other screen.",
    when: (c) => (c.w.career.money > 1500 ? 1 : 0),
    nodes: {
      start: {
        say: "You've gone quiet. You go quiet when you're about to do something stupid with money.",
        replies: [
          r("warm", (c) => `I'm sending you ${money(some(c, 0.02, 5000))}. Don't argue.`, "sent", (c) => { c.pay(-some(c, 0.02, 5000), "Sent home", "living"); c.trust(5, "Sent something home"); c.morale(3, "Sent something home"); }, { if: (c) => c.afford(some(c, 0.02, 5000)) }),
          r("firm", (c) => `${money(some(c, 0.06, 25_000))}. For the roof. I've seen the roof.`, "roof", (c) => { c.pay(-some(c, 0.06, 25_000), "The roof at home", "living"); c.trust(7, "Paid for the roof"); c.morale(5, "The roof at home"); c.remember("You paid for the roof.", "roof", 1); }, { if: (c) => c.w.career.money > 6000 && !c.mem("roof") && c.afford(some(c, 0.06, 25_000)) }),
          r("honest", "I wanted to. Then I looked at the account.", "looked", (c) => c.trust(3, "Said how it was")),
        ],
      },
      sent: { say: ["What's this for? What did you do?", "> Somebody covers the phone, and there's a conversation you're not supposed to hear.", "...It's come through. Buy yourself some shoes, for God's sake."] },
      roof: { say: ["You can't send that. That's a car.", "> A long breath.", "I'm telling the whole street. I'm going to be unbearable."] },
      looked: { say: "Then you're cleverer than you were at twenty. Keep it. We've had a bucket under that hole for so long it's got a name." },
    },
  },
  {
    id: "ask-come",
    who: "family",
    about: "Ask them to come and watch",
    every: 90,
    place: "The phone. You ask it quickly, so that it's out.",
    when: (c) => (c.bout && c.days >= 6 && c.days <= 70 ? 2 : 0),
    nodes: {
      start: {
        say: (c) => [`To ${c.w.events[c.bout!.ev]?.city ?? "the fight"}? To sit there and watch that?`],
        replies: [
          r("warm", "I fight better when I know where you're sitting.", "coming", (c) => { c.morale(6, "They're coming to watch"); c.trust(4, "Asked them to come"); }, { risk: { p: (c) => clamp01(0.3 + c.p.mood / 140), good: "they come", bad: "they can't face it", go: "cant", do: (c) => { c.morale(-1, "They won't be there"); c.trust(1, "Asked them to come"); } } }),
          r("honest", "You don't have to look. You just have to be there.", "coming", (c) => { c.morale(5, "They're coming to watch"); c.trust(5, "Asked them to come"); }, { risk: { p: (c) => clamp01(0.38 + c.p.mood / 140), good: "they come", bad: "they can't face it", go: "cant", do: (c) => { c.morale(-1, "They won't be there"); c.trust(2, "Asked them to come"); } } }),
          r("joke", "There's a bar.", "bar", (c) => c.trust(2, "There's a bar")),
        ],
      },
      coming: { say: ["> Nothing, for a while. Then a drawer, and somebody writing something down.", "What does a person wear to that?"], do: (c) => c.remember("You asked us to come and watch.", "watch", 1) },
      cant: { say: ["I can't. I tried it with the small one on the telephone and I had to go and stand in the garden.", "It isn't that I don't want to see you win. I don't want to see the bit before."] },
      bar: { say: "Of course there's a bar. I've met your friends." },
    },
  },
  {
    id: "ask-small",
    who: "family",
    about: "Ask what you were like as a kid",
    every: 220,
    place: "The phone, late. Neither of you has anywhere to be.",
    when: (c) => (c.real ? 0 : 1),
    nodes: {
      start: {
        say: (c) =>
          c.one([
            ["You slept in one glove. One. We never found the other, and you wouldn't take it off.", "Your teacher rang. I said it was a phase."],
            ["You got sent home for wrestling the goalposts. You were six. You said they'd started it."],
            ["You lost your first fight in the playground and told everybody you'd won. You told it so well that the other one believed you."],
          ]),
        replies: [
          r("joke", "I was undefeated and you know it.", "end", (c) => { c.morale(3, "What you were like"); c.trust(2, "An evening on the phone"); }),
          r("ask", "Were you worried?", "worried", (c) => c.trust(3, "Asked if they'd worried")),
          r("warm", "Tell me another one.", "another", (c) => { c.trust(3, "An evening on the phone"); c.morale(3, "What you were like"); }),
        ],
      },
      worried: { say: ["About you? No. You always got up.", "I worried about the goalposts."] },
      another: { say: ["> It goes on past midnight. At some point somebody puts a kettle on, at both ends.", "Go to bed. You've got work. God, I never thought I'd say that and mean hitting people."] },
    },
  },
  {
    id: "ask-sore",
    who: "family",
    about: "Tell them how it really is",
    every: 50,
    place: "The phone. They ask how you are. For once you don't say it straight away.",
    when: (c) => (c.injured || c.f.fatigue >= 56 || c.f.morale < 45 || c.run <= -2 ? 2 : 0),
    nodes: {
      start: {
        say: "That was a long time to think about \"fine\".",
        replies: [
          r("honest", (c) => (c.injured ? "It hurts, and I'm frightened it won't stop." : c.run <= -2 ? "I keep losing. I don't know who I am when I lose." : "I'm so tired I sat in the car for an hour."), "told", (c) => { c.trust(5, "Told them how it is"); c.morale(4, "Told somebody"); }),
          r("quiet", "...Fine.", "fine", (c) => c.trust(-2, "\"Fine\"")),
          r("joke", "I'm wonderful. Everything's held on with tape.", "tape", (c) => { c.trust(2, "Held on with tape"); c.morale(1, "Held on with tape"); }),
        ],
      },
      told: { say: (c) => [c.one(["Then don't be clever about it. Eat something, sleep, and ring me tomorrow at the same time. That's the whole plan.", "All right. I'm not going to fix it. I'm just going to stay on the phone."]), "> You stay on the phone."] , do: (c) => c.tired(-2) },
      fine: { say: "I'll pretend I believe that, and you pretend you said something." },
      tape: { say: "Then who's got the other end of the tape? Ring me on Sunday. I'll be counting." },
    },
  },

  // ---------- the manager ----------
  {
    id: "ask-sponsor",
    who: "manager",
    about: "Ask about the money outside the cage",
    every: 60,
    place: "Your manager's got two phones on the table, and one of them is face down.",
    when: (c) => (c.level >= 1 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (c.f.pop >= 45 ? "People do ring about you. Some of them I'd even let near a camera." : c.f.pop >= 18 ? "There's a little of it about. It isn't glamorous." : "Between us, there's a carpet shop. And I'm not sure about the carpet shop."),
        replies: [
          r("firm", (c) => `Get me one evening's work. ${money(oneNight(c))}, or near it.`, "yes", (c) => { c.pay(oneNight(c), "An appearance", "sponsor"); c.pop(0.3); c.tired(2); c.trust(1, "An evening's work"); }, { risk: { p: (c) => clamp01(0.25 + (c.fc.manager?.quality ?? 40) / 220 + c.f.pop / 260), good: "somebody says yes", bad: "nobody rings back", go: "no", do: (c) => c.morale(-1, "Nobody rang back") } }),
          r("warm", "Whatever you think's worth the evening.", "yes2", (c) => { c.trust(3, "Left it to the manager"); }),
          r("honest", "I don't want to do it. I just want to know I could.", "could", (c) => c.trust(2, "Asked about the money")),
        ],
      },
      yes: { say: (c) => [c.one(["> A gym opening. You shake two hundred hands and hold a very large pair of scissors.", "> A car dealer. You stand next to a car. That's the job, you stand next to a car."]), "Paid. Before you'd found your coat. That's how I like them."] },
      no: { say: ["I rang nine people. Two said maybe, which is no with manners.", "Win one. I'll ring the same nine, and you'll see how they remember my name."] },
      yes2: { say: "Then nothing, this month. I'd rather have one good one than you in a mattress advert. I've got your mattress years pencilled in for later." },
      could: { say: "You could. I've got a list. It keeps me warm." },
    },
  },
  {
    id: "ask-road",
    who: "manager",
    about: "Ask what the plan is",
    every: 150,
    place: "A paper napkin, a pen, and your manager drawing arrows.",
    when: (c) => (c.level >= 1 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => [c.champ ? "You're at the end of the napkin. From here it's keeping it, and who pays to try and take it." : c.rank ? `You're number ${c.rank}. Two wins, the right two, and nobody can say no to us.` : c.level >= 4 ? "Get a number next to your name. Everything costs double once there's a number." : "Win where you are until it's silly that you're still there. Then I get to be rude on the phone.", "But it's your legs. Fast, or careful?"],
        replies: [
          r("firm", "Fast. Give me the hard ones.", "fast", (c) => { if (c.f.promo) c.fc.want = { promo: c.f.promo, kind: "up", until: c.w.day + 150 }; c.fact("Next opponent", "A step up, if there is one"); c.trust(1, "Chose the fast road"); }, { if: (c) => !c.champ && !c.bout, hint: "The next offer aims higher" }),
          r("honest", "Careful. I want to still be here in ten years.", "careful", (c) => { if (c.f.promo && !c.champ) c.fc.want = { promo: c.f.promo, kind: "even", until: c.w.day + 150 }; c.trust(2, "Chose the long road"); c.morale(2, "The long road"); }, { hint: (c) => (c.champ || c.bout ? undefined : "The next offer is an even fight") }),
          r("ask", "What would you do?", "you", (c) => c.trust(2, "Asked for advice")),
        ],
      },
      fast: { say: "Then I'm underlining it. Look at that. That's an underline you can't take back." },
      careful: { say: "Good. The careful ones send me a card at Christmas. The fast ones send me their lawyer." },
      you: { say: (c) => [c.run >= 3 ? "Go now. You're hot, and nobody stays hot. I've seen people wait for the perfect one until it was somebody else's." : c.age >= 32 ? "I'd stop saying no to money. That's all. The rest you know." : "I'd fight three times this year and stop reading what people write about it."] },
    },
  },
  {
    id: "ask-quiet",
    who: "manager",
    about: "Ask them to keep the phone away from you",
    every: 70,
    place: "You put your phone on the table and push it across.",
    when: (c) => (c.bout && c.days <= 40 && c.days >= 5 ? 2 : 0),
    nodes: {
      start: {
        say: "For how long? I've got a radio station, a podcast, and a man who makes ham.",
        replies: [
          r("firm", "Until the fight. All of it.", "off", (c) => { c.sharp(0.025); c.morale(3, "No phone until the fight"); c.pop(-0.3); c.trust(1, "No phone until the fight"); }),
          r("honest", "Just the evenings. That's when I read it.", "evenings", (c) => { c.sharp(0.01); c.morale(3, "Quiet evenings"); }),
          r("joke", "Keep the ham.", "ham", (c) => { c.trust(2, "Keep the ham"); c.morale(1, "Keep the ham"); }),
        ],
      },
      off: { say: "Done. If anybody dies I'll come round in person. The ham man will take it badly." },
      evenings: { say: "Then at six it goes in my drawer. Nobody ever read a comment at midnight and slept better for it." },
      ham: { say: "The ham stays. The ham was never in doubt." },
    },
  },
  {
    id: "ask-others",
    who: "manager",
    about: "Ask who else they look after",
    every: 230,
    place: "The office wall. There are photographs on it, and you're in the second row.",
    when: () => 1,
    nodes: {
      start: {
        say: (c) => [`Why? ${c.p.mood >= 60 ? "Are you checking whether you're the favourite?" : "Has somebody been talking to you?"}`],
        replies: [
          r("joke", "I'm in the second row.", "row", (c) => { c.trust(2, "The second row"); c.morale(1, "The second row"); }),
          r("honest", "I want to know I'm not number nine on the list.", "nine", (c) => c.trust(2, "Asked straight")),
          r("cold", "If somebody better came along, I'd like to hear it from you.", "better", (c) => { c.trust(-1, "Asked if you'd be dropped"); c.remember("You asked to hear it first, if I ever found somebody better.", "first"); }),
        ],
      },
      row: { say: ["It's alphabetical.", "> It isn't alphabetical.", "Win something and I'll buy a bigger wall."] },
      nine: { say: (c) => (c.p.mood >= 50 ? "You're not. Number nine doesn't have my home number. Number nine has a form." : "Pick up when I ring, and you go up the list. It's not a mystery."), do: (c) => c.morale(2, "Not number nine") },
      better: { say: "You'd hear it from me before you heard it from them. And I'd expect the same thing back. That's all this job is." },
    },
  },

  // ---------- the matchmaker ----------
  {
    id: "ask-date",
    who: "matchmaker",
    about: "Ask which cards have room",
    every: 35,
    place: "The phone. Somewhere behind the matchmaker, a printer is having a bad day.",
    when: (c) => (!c.bout && !c.injured && c.f.susp <= c.w.day && !!c.f.promo && PROMOTIONS[c.f.promo].tier !== "amateur" && cards(c).length > 0 ? 2 : 0),
    nodes: {
      start: {
        say: (c) => [`I've got ${cards(c).map((e) => `${e.city} on ${fmtDate(e.day, { year: false })}`).join(", ").replace(/, ([^,]*)$/, " and $1")}. After that it's all promises.`],
        do: (c) => c.fact("The next cards", cards(c).map((e) => fmtDate(e.day, { year: false })).join(", ")),
        replies: [
          r("firm", (c) => `Put me on in ${cards(c)[0].city}.`, "put", (c) => { c.fc.asked = true; c.fc.lastAsk = undefined; c.fact("The matchmaker", "Knows you want a fight"); c.trust(1, "Asked for a date"); }, { hint: "The matchmaker hears you want a fight" }),
          r("ask", "Who's still without a fight at my weight?", "who"),
          r("warm", "Thanks. Just looking at the calendar.", "end", (c) => c.trust(1, "Asked, and didn't push")),
        ],
      },
      put: { say: (c) => (c.p.mood >= 50 ? "I'll pencil you in. In pencil. If I can match it, you'll hear by the end of the month." : "You and nineteen others. I'll see."), },
      who: {
        say: (c) => { const l = free(c); return l.length ? [`${l.map((x) => fullName(x)).join(", ").replace(/, ([^,]*)$/, " and $1")}. That's who I'd be ringing.`] : ["Nobody I'd put you in with and sleep afterwards."]; },
        replies: [r("firm", (c) => `${free(c)[0]?.surname}. I'd take that.`, "end", (c) => { const x = free(c)[0]; if (x) c.fc.callout = { target: x.id, until: c.w.day + 120 }; c.fc.asked = true; c.fact("The matchmaker", `Knows you'd fight ${x?.surname ?? "anybody"}`); }, { if: (c) => free(c).length > 0, hint: "The matchmaker looks at that fight first" }), r("quiet", "Good to know.", "end")],
      },
    },
  },
  {
    id: "ask-even",
    who: "matchmaker",
    about: "Ask for a fight you can win",
    every: 110,
    place: "The phone. You've written the sentence down first.",
    when: (c) => (!c.bout && !c.champ && c.run <= -2 && !!c.f.promo && PROMOTIONS[c.f.promo].tier !== "amateur" && c.fc.want?.kind !== "even" ? 2 : 0),
    nodes: {
      start: {
        say: "Nobody rings me to say that. They ring me to say they're ready for the champion.",
        replies: [
          r("honest", "I've lost my feet. I need one where I can find them.", "ok", (c) => { c.trust(3, "Asked straight for an even fight"); if (c.f.promo) c.fc.want = { promo: c.f.promo, kind: "even", until: c.w.day + 180 }; c.fact("Next opponent", "Somebody nearer your level"); }),
          r("firm", "Not easy. Even. There's a difference.", "ok", (c) => { c.trust(1, "Asked for an even fight"); if (c.f.promo) c.fc.want = { promo: c.f.promo, kind: "even", until: c.w.day + 180 }; c.fact("Next opponent", "Somebody nearer your level"); }),
          r("cold", "You've been feeding me to people.", "feeding", (c) => c.trust(-4, "\"You've been feeding me to people\"")),
        ],
      },
      ok: { say: "All right. Even I can do. But it's one, and if you look like that again, the next call is a different kind of call. You know that." },
      feeding: { say: "I put two people in a cage and one of them loses. That's the whole industry. Ring me when you want something I can write down." },
    },
  },
  {
    id: "ask-name",
    who: "matchmaker",
    about: "Ask for somebody by name",
    every: 70,
    place: "The phone. No cameras, no post, just the two of you.",
    when: (c) => (!c.bout && !!c.f.promo && c.level >= 1 && calloutTargets(c.w, c.f).length > 0 ? 1.5 : 0),
    nodes: {
      start: {
        say: "This is better than reading it on my phone at midnight with your face next to it. Who?",
        replies: (c) => [
          ...calloutTargets(c.w, c.f).slice(0, 3).map((t) =>
            r("firm", `${fullName(t)}.`, "heard", (x) => { x.fc.callout = { target: t.id, until: x.w.day + 150 }; x.fact("The matchmaker", `Would make ${t.surname}`); x.trust(2, "Asked in private"); }, {
              risk: { p: (x) => clamp01(0.62 + (x.p.mood - 50) / 160 - Math.max(0, (rankOf(x.w, x.f) ?? 16) - (rankOf(x.w, t) ?? 16)) * 0.05 - (isChampion(x.w, t) ? 0.3 : 0)), good: "it goes on the board", bad: "you're told why not", go: "why", do: (x) => x.morale(-1, "Told why not") },
            })),
          r("quiet", "Nobody. I'm enjoying the quiet.", "end"),
        ],
      },
      heard: { say: ["> A chair, a marker, a squeak.", "It's on the board. I can't make them say yes, but I can make them say no to my face."] },
      why: { say: (c) => (c.rank ? "Because there are people in front of you who'd ring me the same day, and they'd be right." : "Because if I match that, somebody asks me how you got it, and I haven't got a sentence for them. Give me the sentence.") },
    },
  },
  {
    id: "ask-sorry",
    who: "matchmaker",
    about: "Clear the air",
    every: 120,
    place: "You go in person. There's a lot of paper in that office.",
    when: (c) => (c.p.mood < 44 && !!c.f.promo ? 2.5 : 0),
    nodes: {
      start: {
        say: "You came. In shoes and everything.",
        replies: [
          r("honest", "I've been hard work. I know it.", "good", (c) => { c.trust(7, "Cleared the air"); }, { risk: { p: () => 0.78, good: "it's forgotten", bad: "it's noted", go: "noted", do: (c) => c.trust(2, "Came in to say sorry") } }),
          r("firm", "We both said things. Can we start again?", "good", (c) => c.trust(6, "Cleared the air"), { risk: { p: () => 0.6, good: "it's forgotten", bad: "\"both\" goes down badly", go: "both", do: (c) => c.trust(-2, "\"We both said things\"") } }),
          r("joke", "I brought a plant.", "plant", (c) => c.trust(4, "The plant")),
        ],
      },
      good: { say: ["> The matchmaker takes your file off one pile and puts it on another.", "Consider it filed. Next time, ring me before it's a thing."] },
      noted: { say: "I hear you. I've got a long memory and a short list, so let's see how the next one goes." },
      both: { say: "I book fights. I don't say things. But fine. Close the door on your way out, it sticks." },
      plant: { say: "Everybody I've ever fallen out with has given me a plant. Look at this place. It's a jungle." },
    },
  },

  // ---------- the reporter ----------
  {
    id: "ask-offrecord",
    who: "reporter",
    about: "Say something off the record",
    every: 110,
    place: "A corridor. The recorder is off. You can see that it's off.",
    // Only for a fighter of the game's own: nothing here is made up about somebody real.
    when: (c) => (c.level >= 1 && !c.real ? 1 : 0),
    nodes: {
      start: {
        say: "Off means off. You know that about me. Or you're about to find out.",
        replies: [
          r("honest", "I nearly quit last year. Nobody knows.", "kept", (c) => { c.trust(6, "Told them something"); c.morale(3, "Said it to somebody"); }, { risk: { p: (c) => clamp01(0.42 + c.p.mood / 170), good: "it stays in the corridor", bad: "it's on the page by Friday", go: "out", do: (c) => { c.pop(1.4); c.morale(-4, "Read it on a Friday"); c.trust(-5, "It was on the page by Friday"); c.news(`${fullName(c.f)} came close to walking away last year, a source says.`); } } }),
          r("firm", "I'm fighting hurt. Not badly. But hurt.", "kept", (c) => { c.trust(5, "Told them something"); }, { if: (c) => c.injured || c.f.fatigue >= 60, risk: { p: (c) => clamp01(0.42 + c.p.mood / 170), good: "it stays in the corridor", bad: "the other corner reads it", go: "out2", do: (c) => { c.pop(0.8); c.trust(-5, "The other corner read it"); c.sharp(-0.02); c.morale(-3, "The other corner read it"); } } }),
          r("joke", "I've never liked your photograph.", "photo", (c) => c.trust(2, "The photograph")),
        ],
      },
      kept: { say: ["> The notebook stays shut.", "Thank you. One day, when it's over, I'll ask you if I can write that. And you'll say no, and that's all right too."] },
      out: { say: ["> On Friday it's the second paragraph. No name. Everybody knows whose name.", "The editor had it from somebody else as well. I know how that sounds."] },
      out2: { say: ["> It runs on the Thursday: \"carrying something\". By the evening it's a list of guesses.", "I wrote \"carrying something\". I didn't write what. I thought that was the kind way."] },
      photo: { say: "Nobody does. It was taken on the day my cat died. You're the first person I've told, so now we're even." },
    },
  },
  {
    id: "ask-say",
    who: "reporter",
    about: "Ask what people say about you",
    every: 85,
    place: "The bar next to the arena, an hour before anybody needs to be anywhere.",
    when: () => 1,
    nodes: {
      start: {
        say: (c) => [c.f.pop >= 60 ? "That they'd stay up for you. That isn't a small thing. They stay up for about nine people." : c.f.pop >= 30 ? "They know the name. They've got it in the right order and everything." : "They say \"who?\" But they say it with interest.", c.run >= 3 ? `And that ${num(c.run)} in a row is starting to look like something.` : c.run <= -2 ? "And that you're one more away from a different kind of article." : "And that they haven't made up their minds. I'd make them, if I were you."],
        do: (c) => c.fact("Popularity", `${Math.round(c.f.pop)} of 100`),
        replies: [
          r("ask", "What would change it?", "change", (c) => c.trust(2, "Asked what people say")),
          r("cold", "I don't care what they say.", "care", (c) => c.trust(-1, "\"I don't care what they say\"")),
          r("warm", "And what do you say?", "you", (c) => c.trust(4, "Asked what they thought")),
        ],
      },
      change: { say: "One night. It's always one night. And somebody who's awake enough to say something good afterwards. You'd be amazed how many win and then thank their sponsors." },
      care: { say: "You came to a bar to tell me that." },
      you: { say: (c) => (c.p.mood >= 55 ? "I say watch this one. I said it before most people. I'd quite like to be right, for once." : "I say I'm still writing it."), do: (c) => c.morale(2, "What the reporter thinks") },
    },
  },

  // ---------- the rival ----------
  {
    id: "ask-private",
    who: "rival",
    about: "Send a message nobody else will see",
    every: 60,
    place: "One in the morning. A name in your phone you never deleted.",
    when: (c) => (c.p.fighter ? 1 : 0),
    nodes: {
      start: {
        say: (c) => [`> What do you write to ${fullName(c.p.fighter!)}, when it's only the two of you?`],
        replies: [
          r("warm", "\"Good luck with it. I mean that.\"", "nice", (c) => { c.heat(c.p.fighter!, -10, "A message nobody saw"); c.morale(2, "A message nobody saw"); }, { risk: { p: (c) => clamp01(0.75 - heatOf(c.w, c.f.id, c.p.fighter!.id) / 180), good: "it stays between you", bad: "it's a screenshot by breakfast", go: "shot", do: (c) => { c.heat(c.p.fighter!, 6, "The screenshot"); c.pop(0.5); c.morale(-3, "The screenshot"); } } }),
          r("cold", "\"I watched you train. You're slower.\"", "slow", (c) => { c.heat(c.p.fighter!, 7, "\"You're slower\""); }),
          r("quiet", "(Write it. Delete it. Go to bed.)", "end", (c) => { c.morale(1, "Went to bed"); c.tired(-1); }),
        ],
      },
      nice: { say: ["> Two ticks. Nothing for an hour. Then one word back, and it isn't a bad one."] },
      shot: { say: (c) => [`> By breakfast it has a frame round it and forty thousand people have seen it. Somebody has drawn a heart on it.`, `> ${c.p.fighter!.surname}'s caption is one word long: "Scared."`] },
      slow: { say: ["> Two ticks. You can almost hear the ceiling being looked at, on the other side of town."] },
    },
  },
  {
    id: "ask-wager",
    who: "rival",
    about: "Put something on it",
    every: 90,
    place: "A microphone, two chairs, and a promoter who has stopped breathing.",
    when: (c) => (c.bout && c.p.fighter && c.opp?.id === c.p.fighter.id && c.days >= 4 ? 3 : 0),
    nodes: {
      start: {
        say: (c) => [`> ${fullName(c.p.fighter!)} is already smiling. What do you put on the table?`],
        replies: [
          r("firm", (c) => `${money(some(c, 0.03, 20_000))} to the winner's gym.`, "gym", (c) => { c.pop(0.9); c.heat(c.p.fighter!, 5, "Money on it"); c.pay(-some(c, 0.03, 20_000), "Put up for the winner's gym", "other"); }, { if: (c) => c.afford(some(c, 0.03, 20_000)), hint: "Paid now, whatever happens" }),
          r("joke", "Loser shaves their head.", "hair", (c) => { c.pop(1.1); c.heat(c.p.fighter!, 6, "The hair bet"); c.morale(1, "The hair bet"); }),
          r("warm", "Loser buys dinner. For both teams.", "dinner", (c) => { c.pop(0.6); c.heat(c.p.fighter!, -8, "Dinner on the loser"); }),
        ],
      },
      gym: { say: ["> The number goes on the screen behind you before you've sat back down."] },
      hair: { say: (c) => [`> ${c.p.fighter!.surname} runs a hand through ${pron(c.p.fighter!.sex).his} hair, slowly, for the cameras. The room loves it.`] },
      dinner: { say: (c) => [`> ${c.p.fighter!.surname} thinks about it, and asks if you eat a lot.`] },
    },
  },

  // ---------- the team ----------
  {
    id: "ask-lesson",
    who: "staff",
    about: "Ask for an hour on your own",
    every: 50,
    place: "The small mat at the back, the one with the tape on the corner.",
    when: (c) => (!c.injured && c.f.fatigue < 70 ? 1 : 0),
    nodes: {
      start: {
        say: "An hour. What do you want out of it? And \"everything\" isn't an answer.",
        replies: [
          r("ask", (c) => `The ${attrName(edges(c).worst)}. The thing I avoid.`, "worst", (c) => { const k = edges(c).worst; c.grow(k, 0.06, cap(attrName(k))); c.tired(3); c.trust(3, "An hour on the thing you avoid"); }),
          r("firm", (c) => `The ${attrName(edges(c).best)}. I want that perfect.`, "best", (c) => { const k = edges(c).best; c.grow(k, 0.04, cap(attrName(k))); c.tired(3); c.trust(1, "An hour on what you do well"); }),
          r("honest", "Nothing hard. I want to enjoy one.", "easy", (c) => { c.morale(4, "An hour for nothing"); c.trust(2, "An hour for nothing"); c.tired(-1); }),
        ],
      },
      worst: { say: ["> It's an ugly hour. There's one good rep in it, near the end.", "That one. Remember what that one felt like. The other fifty-nine were the price."] },
      best: { say: "Perfect's a long way off, and you're closer than most. Again from the start." },
      easy: { say: ["> You play. Somebody laughs so hard they have to sit down.", "Put that in the diary as work. It was."] },
    },
  },
  {
    id: "ask-blunt",
    who: "staff",
    about: "Ask what they haven't told you",
    every: 130,
    place: "They're packing up. You've closed the door behind you.",
    when: (c) => (c.f.bouts.length >= 1 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (c.p.mood >= 55 ? "Do you want it with sugar?" : "Are you sure? You've got a way of asking that sounds like a trap."),
        replies: [
          r("firm", "No sugar.", "blunt", (c) => c.trust(4, "Asked for it straight")),
          r("joke", "Half a spoon.", "blunt", (c) => c.trust(3, "Half a spoon")),
          r("quiet", "Actually, no. Not tonight.", "end", (c) => c.trust(-1, "Asked, and then didn't want it")),
        ],
      },
      blunt: { say: (c) => [c.f.fatigue >= 58 ? "You train like somebody paying off a debt. You can be fit or you can be tired, and lately you've been choosing tired." : c.f.attrs.discipline <= 9 ? "You're late. Not by much. But the whole room waits for you those six minutes, and nobody says so." : c.f.morale < 45 ? "You've stopped singing. You used to sing, badly, in the shower. We noticed when it stopped." : "You're good to us when you win and you're polite to us when you lose. I'd swap the polite for almost anything."], replies: [r("honest", "I didn't know that.", "end", (c) => { c.trust(3, "Took it well"); c.grow("discipline", 0.04, "Discipline"); }), r("warm", "Thank you. Really.", "end", (c) => c.trust(2, "Took it well")), r("cold", "That's a lot, from somebody who works for me.", "end", (c) => c.trust(-6, "\"Somebody who works for me\""))] },
    },
  },

  // ---------- the kid at the back ----------
  {
    id: "ask-kid",
    who: "kid",
    about: "Ask how it's going",
    every: 35,
    place: "The kid is wrapping a hand. It's the third go, and the thumb is still in the wrong place.",
    when: () => 1,
    nodes: {
      start: {
        say: (c) => c.one(["Good! I think. Is this too tight? I can't feel this one.", "I did forty push-ups. Well, thirty-one. And then nine."]),
        replies: [
          r("warm", "Give me the hand. Watch.", "hand", (c) => c.trust(4, "Showed the kid the wraps")),
          r("ask", "And school?", "school", (c) => c.trust(3, "Asked about school")),
          r("joke", "Nine still counts. Nine's the good ones.", "nine", (c) => { c.trust(3, "Nine's the good ones"); c.morale(1, "Nine's the good ones"); }),
        ],
      },
      hand: { say: ["> Round the wrist, between the fingers, back over the thumb. You do it slowly, twice.", "Oh. OH. That's why yours don't fall off."], do: (c) => { c.morale(2, "The kid's wraps"); c.legacy(0.5); } },
      school: { say: ["It's fine.", "> The kid says it exactly the way you'd have said it.", "I failed maths. But only the test bit."], replies: [r("firm", "No maths, no sparring. That's the rule now.", "end", (c) => { c.trust(2, "No maths, no sparring"); c.remember("No maths, no sparring. You said.", "maths", 1); }), r("joke", "I can only count to ten myself.", "end", (c) => c.trust(2, "Counting to ten"))] },
      nine: { say: "That's what I told my mum! She said you'd say that." },
    },
  },
  {
    id: "ask-kidshow",
    who: "kid",
    about: "Show them something",
    every: 55,
    place: "The mat, ten minutes before it's needed for something else.",
    when: (c) => (!c.injured ? 1 : 0),
    nodes: {
      start: {
        say: "Is it the thing? The one from the video?",
        replies: [
          r("firm", "No. It's how to stand.", "stand", (c) => { c.trust(3, "How to stand"); c.grow("fightIQ", 0.02, "Fight IQ"); }),
          r("joke", "It's the thing. But you have to promise not to try it on your brother.", "thing", (c) => { c.trust(5, "The thing from the video"); c.morale(2, "The thing from the video"); }),
        ],
      },
      stand: { say: ["> Feet. Hips. Chin. It takes the whole ten minutes, and it doesn't look like anything.", "That's it? ...Oh, wait. You can't push me."], do: (c) => c.legacy(0.5) },
      thing: { say: ["I promise.", "> The brother rings the gym at eight o'clock that evening."] },
    },
  },

  // ---------- an agency's client ----------
  {
    id: "ask-visit",
    who: "client",
    about: "Go and watch them train",
    every: 60,
    place: (c) => `${c.w.gyms[c.f.gym]?.name ?? "The gym"}. You're the only person in the room in a jacket.`,
    when: (c) => (c.w.career.money > 800 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => says(c, "Who died? You never come here.", `${c.first} looks up twice to make sure it's you.`),
        replies: [
          r("warm", "Nobody. I wanted to see what I'm selling.", "see", (c) => { c.trust(5, "Came to watch them train"); c.morale(3, "Somebody came to watch"); }),
          r("ask", "What does a good day look like?", "day", (c) => { c.trust(4, "Came to watch them train"); }),
          r("firm", "Don't stop. Pretend I'm furniture.", "furniture", (c) => { c.trust(3, "Came to watch them train"); c.morale(2, "Somebody came to watch"); }),
        ],
      },
      see: { say: (c) => says(c, "And? Would you buy it?", `${c.first} asks if you'd buy it, and hits the bag a bit harder.`) },
      day: { say: (c) => says(c, "This one. Nothing hurts, and somebody's bringing lunch.", `A day like this one, it turns out: nothing hurts, and somebody's bringing lunch.`), do: (c) => c.fact("Fatigue", `${Math.round(c.f.fatigue)}, as you saw it`) },
      furniture: { say: (c) => [`> You watch for two hours. Up close, the ${attrName(edges(c).best)} looked better than on the tape. The ${attrName(edges(c).worst)} didn't.`], do: (c) => { c.fact("Best", attrName(edges(c).best)); c.fact("Weakest", attrName(edges(c).worst)); } },
    },
  },
  {
    id: "ask-save",
    who: "client",
    about: "Talk to them about money",
    every: 160,
    place: "Your office. You've printed something, which you never do.",
    when: (c) => (c.f.bouts.length >= 1 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => says(c, "Is this a graph? Have you made me a graph?", `${c.first} turns the page round, and then back.`),
        replies: [
          r("honest", "It's how long this lasts for most people. Look at where it stops.", "graph", (c) => { c.trust(4, "Showed them the graph"); c.grow("discipline", 0.05, "Discipline"); }),
          r("firm", "Half of every purse goes somewhere you can't reach it.", "half", (c) => { c.trust(2, "Half of every purse"); c.morale(-1, "Half of every purse"); c.grow("discipline", 0.08, "Discipline"); }, { risk: { p: (c) => clamp01(0.35 + c.f.attrs.discipline / 28), good: "they do it", bad: "they buy a car", go: "car", do: (c) => { c.morale(4, "Bought a car"); c.trust(-3, "Told what to do with it"); } } }),
          r("joke", "I drew the car. It's the thing on fire.", "fire", (c) => { c.trust(3, "The graph with the car"); c.morale(1, "The graph with the car"); }),
        ],
      },
      graph: { say: (c) => says(c, "...That's thirty-four. That's where the line stops?", `${c.first} puts a finger on the place where the line stops, and leaves it there.`) },
      half: { say: (c) => says(c, "Half. My mum said a third, and I thought she was being mean.", `${c.first} signs the form before you've finished explaining it.`) },
      car: { say: (c) => [`> On Tuesday there's a car outside. It's yellow. ${c.first} wants to know if you'd like to sit in it.`] },
      fire: { say: (c) => says(c, "Why's it got my number plate?", `${c.first} notices whose number plate it has.`) },
    },
  },
];

/** What an evening's appearance is worth: the name, and the stage it was made on. */
function oneNight(c: Ctx): number {
  return round((120 + c.f.pop * 22) * (1 + c.level * 0.9));
}
/** The promotion's next three cards with time for a camp. */
function cards(c: Ctx) {
  return c.f.promo ? upcomingOf(c.w, c.f.promo).filter((e) => e.day - c.w.day >= 24 && !e.series).slice(0, 3) : [];
}
/** Three of about your level, at your weight and in your promotion, with nothing signed. */
function free(c: Ctx): Fighter[] {
  if (!c.f.promo) return [];
  return Object.values(c.w.fighters)
    .filter((x) => x.promo === c.f.promo && x.div === c.f.div && x.sex === c.f.sex && x.status === "active" && !x.ctrl && !x.booked && x.id !== c.f.id && x.gym !== c.f.gym && !(x.injury && x.injury.until > c.w.day) && !isChampion(c.w, x))
    .sort((a, b) => Math.abs(a.elo - c.f.elo) - Math.abs(b.elo - c.f.elo) || (a.id < b.id ? -1 : 1))
    .slice(0, 3);
}

