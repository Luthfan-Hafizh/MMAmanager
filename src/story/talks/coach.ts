// The head coach. After every fight, at the start of a camp, in fight week, and when something is
// wrong and nobody has said it yet.

import type { Ctx, Talk } from "../types";
import { lowerStart, plural } from "../../core/util";
import { fullName } from "../../world/core";
import { isBeltFight } from "../../world/belts";
import { coachRead, SURE_SAY } from "../../career/coachread";
import { FOCUS_SAY, attrName, cap, easeOff, edges, fightDay, focusFor, koed, leak, made, nextDay, num, pron, r, setFocus, shine, times, weeksOut } from "../say";

const place = (c: Ctx) =>
  c.one([
    "Monday morning. The gym is empty and the mats are still wet.",
    "The coach's office. The door is closed, which it never is.",
    "A bench outside the gym, two coffees.",
    "The back of the gym after the last class. Somebody has left the radio on.",
  ]);

const opp = (c: Ctx) => c.last!.opp.surname;

/** The gym you first walked into is behind you: what was said there is the first coach's to bring up. */
const movedOn = (c: Ctx) => !!c.fc.door && c.fc.door.gym !== c.f.gym;
const first = (c: Ctx, text: string) => (movedOn(c) ? `Your first coach\t${text}` : text);
const glad = (c: Ctx, d: number, why: string) => (movedOn(c) ? c.morale(d, why) : c.trust(d, why));

export const COACH: Talk[] = [
  // ---------- after a loss ----------
  {
    id: "coach-loss",
    who: "coach",
    theirs: true,
    about: (c) => `The ${opp(c)} fight`,
    every: 6,
    waits: 9,
    place,
    when: (c) => (c.last?.lost && c.last.ago >= 1 && c.last.ago <= 12 ? 110 : 0),
    missed: (c) => {
      c.trust(-3, "You didn't come to talk about the loss");
      c.remember(`You never came to talk about the ${opp(c)} fight.`, "avoid", -1);
    },
    nodes: {
      start: {
        say: (c) =>
          koed(c)
            ? ["How's the head? And don't say \"fine\" before I've finished the question."]
            : c.last!.how === "SUB"
              ? ["You tapped. Good. I'd rather have you angry on a Monday than hurt until spring."]
              : c.last!.close
                ? [`I've watched it twice. One judge goes the other way and we're having a different coffee.`]
                : c.one([["I've watched it twice. Do you want to go first, or shall I?"], [`You haven't answered your phone since ${fightDay(c)}. So I came to you.`]]),
        replies: [
          r("honest", (c) => leak(c).own, "own", (c) => c.trust(3, "Owned the loss"), { hint: "Say it first" }),
          r("ask", "Tell me what you saw.", "saw"),
          r("firm", (c) => (c.last!.how === "DEC" ? "I won that fight. The judges didn't." : c.last!.how === "KO" ? "One shot. It could have been anybody." : "I slipped. That's all it was."), "blame", undefined, { hint: "Keep your pride" }),
          r("quiet", "(Say nothing.)", "silence"),
        ],
      },
      own: {
        say: (c) => [leak(c).line, c.one(["That's not talent. That's work, and we know where the work is.", "I can fix that. What I can't fix is a fighter who doesn't see it."])],
        replies: [
          r("firm", "Then that's what we do. Starting now.", "plan"),
          r("honest", "I need some days away from this first.", "rest"),
        ],
      },
      saw: {
        say: (c) => [leak(c).line, `So for the next six weeks ${FOCUS_SAY[leak(c).focus]} comes first. Before the fun things. Every week.`],
        replies: [
          r("firm", "Done. That comes first.", "deal", (c) => {
            const l = leak(c);
            setFocus(c, l.focus);
            c.vow("work", 42, `put ${FOCUS_SAY[l.focus]} first for six weeks`, { focus: l.focus });
            c.trust(3, "Took the plan after the loss");
          }, { hint: (c) => `Training focus: ${FOCUS_SAY[leak(c).focus]}, six weeks`, if: (c) => leak(c).focus !== "balanced" }),
          r("firm", "Show me the list.", "list", (c) => c.trust(2, "Asked for the list"), { if: (c) => leak(c).focus === "balanced" }),
          r("cold", "No. We sharpen what I'm good at. That's what wins.", "refuse", (c) => c.trust(-3, "Turned down the plan after the loss"), { hint: "Your way; Coach won't like it" }),
          r("honest", "Two weeks off first. Then anything you want.", "rest"),
        ],
      },
      plan: {
        say: (c) => (leak(c).focus === "balanced" ? ["Six things. I've put them on the wall, and one comes down when I say it does."] : [`Good. Six weeks with ${leak(c).work} at the front of every session. You'll hate me by the third.`]),
        replies: [
          r("joke", "I hate you already.", "deal", (c) => planDone(c), { hint: (c) => planHint(c) }),
          r("warm", "Thanks for not dressing it up.", "deal", (c) => {
            planDone(c);
            c.morale(2, "A straight talk with the coach");
          }, { hint: (c) => planHint(c) }),
        ],
      },
      list: {
        say: "It's on the wall. Six things. One comes down when I say it does, and not before.",
        replies: [r("firm", "Which one's first?", "deal", (c) => c.morale(2, "A plan after the loss"))],
      },
      deal: {
        say: (c) => c.one(["Seven tomorrow. Bring the long face if you need to, but bring it here.", "Good. Go home, eat something. Seven tomorrow.", `Then we're done talking about ${fightDay(c)}.`]),
      },
      refuse: {
        say: ["> Coach looks at the wall for a while.", "It's your career. But when it happens again, I'm going to remind you of this bench."],
        do: (c) => c.remember(`After ${opp(c)}, you wouldn't change anything.`, "refused", -1),
      },
      blame: {
        say: (c) => [c.last!.how === "DEC" ? "Maybe. I had it closer than you do." : "Could have been anybody. It was you.", "Have that today if you need it. By Monday I want you to say what the tape says."],
        replies: [
          r("honest", (c) => `You're right. ${leak(c).own}`, "own", (c) => c.trust(2, "Came round on the loss")),
          r("firm", "I know what I felt in there.", "stand", (c) => {
            c.trust(-3, "Wouldn't look at the loss");
            c.morale(2, "Kept your pride");
          }, { hint: "Morale up, trust down" }),
        ],
      },
      stand: {
        say: "All right. The tape's on the desk. It isn't going anywhere.",
        do: (c) => c.remember(`You said you won the ${opp(c)} fight. The tape's still on the desk.`, "blame", -1),
      },
      silence: {
        say: ["> Coach doesn't fill the silence. A minute goes by, then another.", "You don't have to talk. I just didn't want you sitting at home with it."],
        replies: [
          r("warm", "Thanks for being here.", "here", (c) => {
            c.trust(4, "Sat with it together");
            c.morale(3, "Someone to sit with");
          }),
          r("honest", "What if that's as good as I get?", "ceiling", (c) => c.trust(3, "Said what you were afraid of"), { hint: "Say the thing" }),
        ],
      },
      here: { say: "Where else would I be? Finish your coffee." },
      ceiling: {
        say: (c) => [
          c.age < 29
            ? `You're ${Math.floor(c.age)}. I've had people walk in at ${Math.floor(c.age)} who couldn't skip rope.`
            : c.age < 34
              ? "Then it's a good one, and you haven't been using all of it."
              : `You're ${Math.floor(c.age)}. I won't lie to you about that. But you're still losing for reasons I can fix, and when that stops I'll be the one to say so.`,
          c.age < 34 ? "People who've hit the ceiling don't ask that question. They've stopped looking up." : "Is that fair?",
        ],
        replies: [
          r("ask", "Then what do we fix?", "saw"),
          r("joke", "That's the nicest thing you've ever said to me.", "here2", (c) => c.morale(4, "Coach still believes")),
        ],
      },
      here2: { say: "Don't tell the others." },
      rest: {
        say: "Two weeks. No sparring, no \"just a light round\", no turning up to hold pads because you were passing.",
        replies: [
          r("warm", "Two weeks. You have my word.", "restEnd", (c) => {
            const was = easeOff(c, 0);
            c.vow("rest", 14, "stay away for two weeks", { was });
            c.trust(1, "Agreed to rest");
          }, { hint: "Light training for 14 days" }),
          r("firm", "I'll be back in a week.", "restShort", (c) => c.trust(-1, "Wouldn't take two weeks off")),
        ],
      },
      restEnd: { say: "I'll tell the front desk. If you walk in before that, they'll walk you out." },
      restShort: { say: "Of course you will." },
    },
  },

  // ---------- after a win ----------
  {
    id: "coach-win",
    who: "coach",
    theirs: true,
    about: (c) => `The ${opp(c)} fight`,
    every: 6,
    waits: 9,
    place,
    when: (c) => (c.last?.won && c.last.ago >= 1 && c.last.ago <= 12 ? (c.last.belt || c.last.how !== "DEC" ? 105 : 30) : 0),
    nodes: {
      start: {
        say: (c) =>
          c.last!.belt && c.champ
            ? c.one([["> There's a belt on the coach's desk, in a supermarket bag.", "You left this in the changing room."], ["So. Champion. Sit down before you break something."]])
            : [c.one(["Not bad.", "Sit down. You're allowed to, today.", "I've watched it with the sound off. It's better that way.", "Two coffees, three times through. Come here.", "Somebody rang me to say well done. I told them to ring you, and they rang me again.", "The bag can wait. Ten minutes.", "You look like somebody who slept. Good.", "I wrote one word on the board. Go and read it. Then come back."]), shine(c)],
        replies: (c) =>
          c.last!.belt && c.champ
            ? [r("warm", "It's yours too.", "yours", (x) => { x.trust(5, "Shared the belt"); x.morale(3, "A belt, shared"); }), r("ask", "What changes now?", "changes"), r("joke", "Somebody had to test the lock.", "changes")]
            : [
                r("ask", "And what didn't you like?", "but", (x) => x.trust(3, "Asked what was wrong after a win"), { hint: "Ask for the truth" }),
                r("warm", "We did that. Both of us.", "both", (x) => { x.trust(3, "Shared the win"); x.morale(2, "A win, shared"); }),
                r("firm", "Who's next?", "next"),
                r("joke", "You can say \"brilliant\". I won't tell anyone.", "joke", (x) => x.morale(2, "A good Monday")),
              ],
      },
      yours: { say: ["> Coach turns the plate over and reads the back of it, where there's nothing written.", "Take it home. Then bring it back on Monday, so everybody who held a pad for you can hold that."], replies: [r("warm", "I'll bring it Monday.", "end", (c) => c.morale(2, "The gym holds the belt")), r("ask", "What changes now?", "changes")] },
      changes: {
        say: ["Everybody in the division has started watching you, frame by frame, at breakfast. Up to now you've been the one doing that.", "So we change one thing every camp. Just one. Enough that the tape they've got is always out of date."],
        replies: [r("firm", "One thing every camp. Agreed.", "end", (c) => { c.trust(2, "Agreed how to hold the belt"); c.remember("You agreed: one new thing every camp, so the tape is always old.", "onething", 1); }), r("cold", "They can watch. It didn't help the last one.", "end", (c) => c.morale(2, "A champion's swagger"))],
      },
      but: {
        say: (c) => [leak(c).focus === "balanced" ? "Your hands came down in the last minute of every round. Every one. A better fighter times that." : leak(c).line, "You won, so nobody will ask you about it. That's why I'm telling you now."],
        replies: [
          r("firm", "Put it on the list.", "end", (c) => {
            const l = leak(c);
            if (l.focus !== "balanced") {
              setFocus(c, l.focus);
              c.vow("work", 35, `work on ${l.work} after the win`, { focus: l.focus });
            }
            c.trust(2, "Went back to work after a win");
          }, { hint: (c) => (leak(c).focus === "balanced" ? "Trust up" : `Training focus: ${FOCUS_SAY[leak(c).focus]}, five weeks`) }),
          r("joke", "Can I have one day?", "oneday", (c) => c.morale(2, "One day off")),
        ],
      },
      oneday: { say: "You can have until lunch." },
      both: { say: "Half of it was you showing up on the mornings nobody films." },
      joke: { say: ["Brilliant.", "> It's hard to tell whether that was a joke."] },
      next: {
        say: (c) => (c.run >= 4 ? `${cap(num(c.run))} in a row. The next one won't be somebody they expect you to beat. Do you want that?` : "Somebody who's watched this one. So don't fall in love with it."),
        replies: [
          r("firm", "Give me the hardest one they've got.", "end", (c) => {
            if (c.f.promo && !c.champ) {
              c.fc.want = { promo: c.f.promo, kind: "up", until: c.w.day + 150 };
              c.fact("Next opponent", "A step up, if there is one");
            }
            c.trust(1, "Wants the hard fights");
          }, { hint: "The next offer aims higher", if: (c) => !c.champ && c.level > 0 }),
          r("honest", "One at a time. You said that, not me.", "end", (c) => c.trust(2, "Kept a cool head after a win")),
        ],
      },
    },
  },

  // ---------- the camp begins ----------
  {
    id: "coach-camp",
    who: "coach",
    theirs: true,
    about: (c) => `How to do this camp`,
    every: 20,
    waits: 7,
    place: (c) => c.one([`The whiteboard. ${cap(num(Math.max(2, Math.round(c.days / 7))))} columns, one word in the last: FIGHT.`, "The film room. A picture of the other corner on the screen, paused mid-step.", "The gym at seven. Coach has written a name on the board and underlined it twice."]),
    when: (c) => (c.bout && c.fc.camp && c.days >= 28 && c.days <= 75 ? 90 : 0),
    nodes: {
      start: {
        say: (c) => {
          const again = c.fc.rivals?.[c.opp!.id];
          return [c.one([`${cap(weeksOut(c))}. ${fullName(c.opp!)}.`, `${fullName(c.opp!)}. ${weeksOut(c)} from now.`, `So. ${fullName(c.opp!)}. I've watched what there is, twice. Once with popcorn.`, `${cap(weeksOut(c))}. That's all it is, and ${fullName(c.opp!)} has got exactly the same number.`, `I didn't sleep. I was fighting ${fullName(c.opp!)} on the ceiling.`]), again && again.heat >= 40 ? "And I know what's between you two. Leave it at the door, or bring it in. But tell me which." : isBeltFight(c.bout!) && c.level >= 3 ? "There's a belt on this one. It's still the same three things: distance, position, breath." : "I've got a way I'd do this. But you're the one who has to live in it, so you first."];
        },
        replies: [
          r("firm", "Hard. I want to be sick of this place by the last week.", "hard", undefined, { hint: "More sharpness, more fatigue" }),
          r("honest", "Fresh. I left the last one in the gym.", "fresh", undefined, { hint: "Arrive rested" }),
          r("ask", (c) => `Show me how we beat ${pron(c.opp?.sex).him}.`, "tape", undefined, { hint: "Film first" }),
          r("quiet", "Your way. You've done more of these than me.", "yours", (c) => c.trust(4, "Left the camp to the coach"), { hint: "Trust up" }),
        ],
      },
      hard: {
        say: (c) => (c.f.fatigue > 45 ? "You're already carrying the last month. I'll give you hard, but when I say stop, it isn't a suggestion." : "Then you do the last round first. Every sparring day starts with the fifth, when you're clean and you think you're clever."),
        replies: [
          r("firm", "Write it on the board.", "end", (c) => { c.sharp(0.03); c.tired(4); c.trust(1, "A hard camp, agreed"); c.remember(`You asked for a hard camp for ${c.opp!.surname}.`, "hardcamp"); }, { hint: "Plan +3, fatigue +4" }),
          r("honest", "And if I'm broken halfway through?", "broken", (c) => c.trust(2, "Asked the right question")),
        ],
      },
      broken: { say: "Then you tell me the week before. That's the whole trick, and hardly anybody does it.", replies: [r("warm", "I'll tell you the week before.", "end", (c) => { c.sharp(0.02); c.tired(2); })] },
      fresh: {
        say: "Shorter sessions, everything at fight speed, nothing for show. The others will think you've gone soft.",
        replies: [
          r("firm", "Let them.", "end", (c) => { c.tired(-5); c.trust(2, "A smart camp, agreed"); }, { hint: "Fatigue −5" }),
          r("joke", "I'll groan a bit when they walk past.", "end", (c) => { c.tired(-4); c.morale(2, "A smart camp"); }, { hint: "Fatigue −4" }),
        ],
      },
      tape: {
        say: (c) => {
          const read = c.fc.camp && c.fc.staff?.head && c.fc.team?.head ? coachRead(c.w, c.f, c.bout!) : null;
          return [read ? `${SURE_SAY[read.sure]}: ${read.says}` : `I've seen four of ${pron(c.opp?.sex).his} fights and I've got an idea. Ideas are cheap. I want you to see it for yourself, or you won't believe it on the night.`, "Three evenings. You, me and the remote."];
        },
        replies: [
          r("firm", "Three evenings. I'll bring dinner.", "end", (c) => {
            c.vow("study", Math.max(7, c.days - 10), `study ${c.opp!.surname} properly`, { bout: c.bout!.id, to: 0.5 });
            c.sharp(0.02);
            c.trust(2, "Film first");
          }, { hint: "You'll be held to it: study to 50% before fight week" }),
          r("cold", "You watch it. Tell me the short version.", "short", (c) => c.trust(-1, "Skipped the film")),
        ],
      },
      short: { say: "The short version is that you should have watched it." },
      yours: { say: ["> Coach nods and starts writing. It takes four minutes and covers the whole board.", "Good. Then no arguing on the Thursdays."], replies: [r("joke", "What happens on Thursdays?", "end", (c) => c.sharp(0.02)), r("firm", "No arguing.", "end", (c) => c.sharp(0.02))] },
    },
  },

  // ---------- fight week ----------
  {
    id: "coach-nerves",
    who: "coach",
    theirs: true,
    about: "The night before the night",
    every: 20,
    waits: 4,
    place: (c) => c.one(["The hotel corridor. You both know why nobody's asleep.", "Two chairs by the hotel window. The arena is lit up across the road.", "The hotel gym at midnight. One treadmill, not running."]),
    when: (c) => (c.bout && c.days >= 2 && c.days <= 5 ? 100 : 0),
    nodes: {
      start: {
        say: (c) => {
          const m = c.mem("nerves");
          return m
            ? c.one([["Same chairs as last time.", "How is it tonight?"], ["You told me last time, and it helped. So.", "What is it this time?"], ["I was going to ask, and then I saw your hands.", "Same as before, or a new one?"], ["I've stopped asking if. I just ask what.", "What?"]])
            : c.one(["You've read the same message four times. How is it?", "Tell me something true. How are you?", "You've folded that shirt twice. Sit down.", "Everybody tells me you're fine. I'm asking you.", "You've been to that window six times. What's out there?", "You left half of it. You never leave half. Talk to me.", "Your leg's going. So is mine. Which of us is worse?"]);
        },
        replies: [
          r("honest", "My hands won't stop.", "shake", (c) => c.trust(3, "Told the coach about the nerves")),
          r("firm", "Calm. I've done this in my head already.", "calm"),
          r("joke", (c) => `Hungry. Ask me again on ${nextDay(c)}.`, "hungry", (c) => c.morale(2, "Laughed in fight week")),
          r("quiet", "I don't want to talk about it.", "quiet"),
        ],
      },
      shake: {
        say: ["Good. The ones I worry about are the ones who tell me they feel nothing.", "Here's what I do. I find one thing that's going to go wrong, and I decide now what I'll do about it. What's yours?"],
        replies: [
          r("honest", (c) => `${pron(c.opp?.sex).He} hurts me early.`, "early"),
          r("honest", "I freeze when the door shuts.", "freeze"),
          r("honest", "I gas, and everybody sees it.", "gas"),
        ],
      },
      early: { say: "Then you hold, you put your head on the outside, you count to five and you listen for me. I'll be shouting \"five\". That's all. Say it back.", do: held, replies: [r("firm", "Hold. Head outside. Count to five.", "end", (c) => c.morale(4, "A plan for the worst minute"))] },
      freeze: { say: "Then the first thing you do is touch the middle of the cage with your foot. Before the hands, before anything. It's yours after that.", do: held, replies: [r("firm", "Middle of the cage. Then hands.", "end", (c) => c.morale(4, "A plan for the first minute"))] },
      gas: { say: "Then you've got one round to look tired in and nobody dies of it. You've been there on a Thursday, and you came back on the Friday.", do: held, replies: [r("firm", "One round. Then I come back.", "end", (c) => c.morale(4, "A plan for the hard round"))] },
      calm: { say: (c) => [c.fc.camp && (c.fc.camp.study ?? 0) >= 0.5 ? "It shows. You know this fight better than the people selling it." : "Good. Then I'll be nervous for the two of us."], replies: [r("warm", "Get some sleep, Coach.", "end", (c) => { c.trust(2, "Calm in fight week"); c.morale(2, "Calm in fight week"); })] },
      hungry: { say: (c) => `${nextDay(c)} I'll buy you the ugliest burger in this city. Win or lose. That's the arrangement.`, replies: [r("warm", "Win or lose.", "end", (c) => { c.trust(2, "The burger arrangement"); c.remember("The ugliest burger in the city, win or lose.", "burger", 1); })] },
      quiet: { say: ["Then we won't.", "> You watch the lights across the road until one of them goes off."], do: (c) => c.trust(1, "Company in fight week") },
    },
  },

  // ---------- tired, and it shows ----------
  {
    id: "coach-tired",
    who: "coach",
    theirs: true,
    about: "The way you're moving",
    every: 75,
    place: (c) => c.one(["Between rounds. Coach has stopped the clock.", "The side of the mats. Everybody else is still going."]),
    when: (c) => (c.f.fatigue >= 62 && !c.injured && !(c.days <= 8) ? 60 : 0),
    nodes: {
      start: {
        say: ["You were late on everything today. Everything.", "Are you hurt, or are you tired?"],
        replies: [
          r("honest", "Tired. For about two weeks.", "true", (c) => c.trust(4, "Told the truth about being tired")),
          r("firm", "I'm fine.", "fine", undefined, { hint: "Hide it" }),
          r("joke", "I'm lulling them into it.", "joke"),
        ],
      },
      true: {
        say: "Thank you. Do you know how many people stand there and tell me they're fine? A light week, then. You drill, you stretch, you go home.",
        replies: [
          r("firm", "One light week.", "end", (c) => {
            const was = easeOff(c, 0);
            c.vow("rest", 7, "take one light week", { was });
            c.tired(-3);
          }, { hint: "Light training for 7 days" }),
          r("cold", "Not now. After this block.", "after", (c) => { c.trust(-1, "Put the rest off"); c.remember("You were tired and wanted to finish the block first.", "fine"); }),
        ],
      },
      after: { say: "After this block there's another block. There's always another block." },
      joke: { say: "It's working on me. I'd have stopped it in the second.", replies: [r("honest", "All right. I'm cooked.", "true", (c) => c.trust(3, "Told the truth about being tired")), r("firm", "I'm fine. Really.", "fine")] },
      fine: { say: ["> Coach looks at you for longer than is comfortable.", "Fine. I'll write that down. \"Fine.\""], do: (c) => { c.remember("You told me you were fine. You weren't moving like it.", "fine", -1); c.trust(-1, "\"Fine\""); } },
    },
  },
  {
    id: "coach-fine",
    who: "coach",
    theirs: true,
    about: "What you told me",
    every: 60,
    place: "The physio's room. Coach is in the doorway with a notebook.",
    when: (c) => (c.mem("fine") && c.w.day - c.mem("fine")!.day <= 60 && (c.f.injury && c.f.injury.until > c.w.day && c.f.injury.from === "training" && (c.f.injury.start ?? 0) >= c.mem("fine")!.day) ? 120 : 0),
    nodes: {
      start: {
        say: (c) => [`"Fine." I wrote it down, look. ${c.w.day - c.mem("fine")!.day <= 10 ? "A few days ago" : "Not that long ago"}.`, `And now it's ${lowerStart(c.f.injury!.name)}.`],
        do: (c) => c.forget("fine"),
        replies: [
          r("honest", "I should have told you.", "sorry", (c) => c.trust(5, "Admitted it")),
          r("firm", "It would have happened anyway.", "anyway", (c) => c.trust(-4, "\"It would have happened anyway\"")),
        ],
      },
      sorry: { say: "Yes. So next time you do, and I promise not to make a speech about it. Deal?", replies: [r("warm", "Deal.", "end", (c) => c.remember("You agreed to say it when you're tired.", "saysit", 1))] },
      anyway: { say: "Maybe. But then I'd have known, and I'd have changed the week. That's what I'm for." },
    },
  },

  // ---------- when it isn't working between you ----------
  {
    id: "coach-clash",
    who: "coach",
    theirs: true,
    about: "The two of you",
    every: 150,
    place: "Coach has sent everybody else home.",
    when: (c) => (c.p.mood < 36 ? 70 : 0),
    nodes: {
      start: {
        say: (c) => ["I'm going to say this once, and I'm going to say it badly.", c.mem("refused") || c.mem("blame") ? "I talk, you nod, and then you do something else. I've started talking to the wall. The wall at least stays still." : "Something's gone wrong between us, and I don't know what it was. Do you?"],
        replies: [
          r("honest", "I stopped trusting the plan. I should have said so.", "plan", (c) => c.trust(6, "Cleared the air")),
          r("warm", "It's me. I've been impossible.", "me", (c) => c.trust(8, "Apologised")),
          r("cold", "Maybe we've run our course.", "course", (c) => c.trust(-5, "\"Maybe we've run our course\"")),
        ],
      },
      plan: { say: "Then say it to my face, in the gym, in front of everybody. I'll survive. What I can't work with is a polite no.", replies: [r("firm", "To your face, then.", "end", (c) => { c.trust(3, "To each other's face"); c.remember("If you think the plan's wrong, you say it to my face.", "toface", 1); }), r("joke", "In front of everybody? You'll regret that.", "end", (c) => c.trust(3, "To each other's face"))] },
      me: { say: ["You have.", "> A long breath.", "So have I. Shall we start from Monday?"], replies: [r("warm", "From Monday.", "end", (c) => c.morale(3, "Peace with the coach"))] },
      course: { say: ["> Coach takes the whistle off and puts it on the desk between you.", "If that's true, say it properly and I'll shake your hand. If you're just tired, go home and sleep."], replies: [r("honest", "I'm just tired.", "end", (c) => c.trust(4, "Took it back")), r("quiet", "(Leave the whistle where it is.)", "end", (c) => c.remember("You said we might have run our course.", "course", -1))] },
    },
  },

  // ---------- nothing on the calendar ----------
  {
    id: "coach-idle",
    who: "coach",
    theirs: true,
    about: "What we're training for",
    every: 150,
    place,
    when: (c) => (!c.bout && !c.injured && c.last && c.last.ago > 140 ? 40 : 0),
    nodes: {
      start: {
        say: (c) => [`It's been ${plural(Math.round(c.last!.ago / 30), "month")}. The board's been empty so long somebody's written a shopping list on it.`, "Do you want to fight?"],
        replies: [
          r("firm", "Yes. Tell them any day, anybody.", "yes", undefined, { hint: "You'll take the next offer" }),
          r("honest", "I don't know. I like training. I'm not sure about the rest.", "unsure", (c) => c.trust(3, "Said the hard thing out loud")),
          r("cold", "When it's the right fight.", "right"),
        ],
      },
      yes: {
        say: "Then I'll say it to whoever needs to hear it, and you don't get to be clever when the phone rings.",
        replies: [r("firm", "The next one they offer, I take.", "end", (c) => { c.vow("fight", 90, "take the next fight they offer", c.f.promo ? { promo: c.f.promo } : undefined); c.trust(2, "Wants to fight"); c.fc.lastAsk = undefined; c.fc.asked = true; c.fact("The matchmaker", "Knows you want a fight"); }, { hint: "Say no to it and your word is broken" }), r("honest", "Within reason.", "end", (c) => { c.fc.lastAsk = undefined; c.fc.asked = true; c.fact("The matchmaker", "Knows you want a fight"); }, { hint: "Asks for a fight, no promise" })],
      },
      unsure: { say: ["Then train. There's nothing wrong with that. The door's open to people who never fight again, and half of them are happier than you.", "But decide it. Don't let it be decided."], replies: [r("warm", "Give me a month.", "end", (c) => { c.tired(-4); c.morale(3, "Room to think"); }), r("firm", "No. I want one more. At least.", "yes")] },
      right: { say: "The right fight. I've known people who waited for it until they were commentators." },
    },
  },

  // ---------- what you said at the door (career/door.ts) ----------
  {
    id: "coach-wall",
    who: "coach",
    theirs: true,
    once: true,
    about: "What you said the first night",
    waits: 14,
    // In another gym by now, it's the first coach who writes.
    place: (c) =>
      movedOn(c)
        ? "Your phone, late. A number you haven't seen for a while."
        : c.fc.door?.far === "phenom"
          ? "The office, after the last class. The pencil line on the wall is still there, and so is its date."
          : "The office, after the last class. Coach has a notebook open at a very old page.",
    when: (c) => (c.fc.door && c.champ && c.level >= 1 ? 62 : 0),
    nodes: {
      start: {
        say: (c) => {
          const d = c.fc.door!;
          const top = c.level >= 4;
          const then = `"${d.said}" You said that the first night. You'd been in the building four minutes.`;
          const now =
            d.far === "phenom"
              ? top
                ? made(c) ? "I've had forty people say it to me. I've had one do it." : "A lot of people say it in a doorway. Hardly any of them get to hear it read back."
                : "It isn't the one on the wall yet. But it's gold, and it has a date on it too."
              : d.far === "prospect"
                ? "Well. Somebody taught you right. I'm not saying who."
                : "I counted them, you know. The mornings. You were here.";
          return movedOn(c) ? [`> A picture comes in: ${d.far === "phenom" ? "a wall, a line in pencil, a date" : "a page of a notebook, in handwriting you know"}.`, `Your first coach\t${then}`, `Your first coach\t${now}`] : [then, now];
        },
        replies: [
          r("warm", "I'd have quit twice without you.", "we", (c) => glad(c, 5, "\"I'd have quit twice without you\"")),
          r("joke", "Can I have that in writing as well?", "pen", (c) => c.morale(3, "What was said at the door")),
          r("firm", (c) => (c.level >= 5 ? "Then we write the next line under it." : "It isn't finished."), "more"),
        ],
      },
      we: { say: (c) => [first(c, "Three times. You didn't see the third one: I'd hidden your shoes."), movedOn(c) ? "> Three dots, for a long while. Then nothing." : "> Coach closes the notebook and doesn't look up for a while."] },
      pen: { say: (c) => [movedOn(c) ? "> Another picture, a minute later. One more line in pencil, with today's date." : "> The pencil comes out. One line, under the first one, with today's date.", first(c, `"${c.first} did." There. Now it's in writing.`)], do: (c) => c.tell("In writing", `Under the line from the first night, with the date: "${c.first} did."`) },
      more: {
        say: (c) => first(c, c.level >= 5 ? "I like that. What does it say?" : "No. It isn't. I just wanted you to hear the first half read back."),
        replies: [
          r("firm", (c) => (c.level >= 5 ? "\"And kept it.\"" : "Read me the second half when it's true."), "end", (c) => { glad(c, 3, "Not finished yet"); c.morale(2, "What's next"); }),
          r("quiet", (c) => (movedOn(c) ? "(Keep the picture.)" : "(Write it yourself.)"), "end", (c) => c.morale(4, "The line from the first night")),
        ],
      },
    },
  },
  {
    id: "coach-still",
    who: "coach",
    theirs: true,
    about: "What you said the first night",
    every: 700,
    waits: 12,
    place: "The gym on a Sunday. Coach has the key, and hasn't put the big lights on.",
    when: (c) => (c.fc.door && !movedOn(c) && c.run <= -2 && !c.bout ? 54 : 0),
    nodes: {
      start: {
        say: (c) => [`The first night, you said: "${c.fc.door!.said}"`, c.fc.door!.far === "average" ? "And you have been. That's why I'm asking you and not telling you: what do we change?" : "I've been looking at that this week. I'm going to ask you once. Do you still mean it?"],
        replies: (c) =>
          c.fc.door!.far === "average"
            ? [r("firm", "How I train. Something new, and I don't care what.", "new"), r("honest", "The pace of it. I'm tired.", "slow"), r("quiet", "Nothing. I'll be here tomorrow.", "tomorrow", (c) => c.morale(3, "Here tomorrow"))]
            : [r("firm", "Every word.", "new", (c) => c.morale(3, "Still means it")), r("honest", "I don't know any more.", "slow"), r("joke", "Rub it out.", "rub")],
      },
      new: { say: (c) => [`Then we change what we do, not what we want. ${cap(FOCUS_SAY[leak(c).focus])}, from Monday, every morning.`], replies: [r("firm", "Every morning.", "end", (c) => { setFocus(c, leak(c).focus); c.trust(3, "Still means it"); }, { hint: (c) => `Training focus: ${FOCUS_SAY[leak(c).focus]}` }), r("warm", "Let me sleep on it.", "end")] },
      slow: { say: ["Good. That's not the same as no.", "Then we leave the big words where they are for a while. One camp. One good night. Nobody is champion of anything on a Sunday."], do: (c) => { c.morale(5, "One camp, one good night"); c.tired(-6); } },
      rub: { say: ["> Coach looks for a rubber in three drawers and doesn't find one. They have very obviously found one.", "It won't come off. Bad pencil."], do: (c) => { c.morale(6, "Bad pencil"); c.trust(2, "It won't come off"); } },
      tomorrow: { say: "I know. That's the thing I'd have put on the wall, if I'd had the sense.", do: (c) => c.trust(4, "Here every morning") },
    },
  },

  // ---------- the years ----------
  {
    id: "coach-years",
    who: "coach",
    theirs: true,
    about: "How long",
    every: 420,
    place: "The gym after closing. Coach has brought two folding chairs to the middle of the mat.",
    when: (c) => (c.age >= 34 && !c.bout ? (c.last?.lost ? 45 : 18) : 0),
    nodes: {
      start: {
        say: (c) => [`${Math.floor(c.age)}. I've been doing the sums, and I expect you have too.`, "I don't want you to stop. I want us to know what we're doing it for, because from here every one of them costs more than the last."],
        replies: [
          r("firm", (c) => (c.champ ? "To keep it as long as I can." : "The belt. I'm not done."), "belt"),
          r("honest", "I don't know what I'd be without it.", "without", (c) => c.trust(4, "Said it out loud")),
          r("warm", "For the money, and for you lot. In that order.", "money", (c) => c.trust(2, "Honest about the money")),
        ],
      },
      belt: { say: ["Then we fight for that and nothing else. No favours, no \"stay busy\". And if two in a row go wrong, you let me say the word first."], replies: [r("firm", "You get to say it first.", "end", (c) => { c.trust(4, "Coach gets to say it first"); c.remember("If two in a row go wrong, I get to say the word first.", "word", 1); }), r("cold", "Nobody says that word but me.", "end", (c) => { c.trust(-2, "\"Nobody says that word but me\""); c.morale(2, "Not done"); })] },
      without: { say: (c) => ["> Coach looks round the room: the bags, the tape on the floor, a pair of shoes nobody has claimed since spring.", made(c) ? "I asked myself the same thing. Then somebody came in and couldn't throw a jab, and I got up and showed them. That was twenty years ago." : "Half the people holding pads in here asked it once. Then somebody walked in who couldn't throw a jab, and they got up and showed them."], replies: [r("ask", "Is that an offer?", "end", (c) => { c.morale(4, "Something after this"); c.remember("There's a place for you here, after.", "place", 1); }), r("quiet", "(Pick up the shoes and put them by the door.)", "end", (c) => c.morale(2, "A quiet evening"))] },
      money: { say: "Good order. Then we take the ones that pay and leave the ones that don't, and nobody has to be a hero.", do: (c) => c.morale(1, "Clear about why") },
    },
  },

  // ---------- your questions ----------
  {
    id: "ask-look",
    who: "coach",
    about: "Ask how you're looking",
    every: 45,
    place: "The end of a session. Coach is winding tape back onto a roll.",
    when: (c) => (c.injured ? 0 : 1),
    nodes: {
      start: {
        say: (c) => {
          const e = edges(c);
          return [
            e.up
              ? `Better. I can see it in your ${attrName(e.up.k)}: ${e.up.d >= 0.5 ? "that's not the fighter from the last fight" : "not much since the last fight, but enough to notice"}.`
              : c.w.day - c.w.start < 45
                ? "I've only had you for a few weeks. Ask me again when I've seen you tired."
                : c.one(["The same as last month. Which isn't an insult, but it isn't progress either.", "Like somebody who does everything I say and nothing I mean.", "Steady. I like steady. Steady doesn't sell tickets, but it pays rent."]),
            `What people pay for is your ${attrName(e.best)}. What they'd attack, if they'd done their homework, is your ${attrName(e.worst)}.`,
          ];
        },
        do: (c) => { const e = edges(c); c.fact("Strongest", attrName(e.best)); c.fact("Weakest", attrName(e.worst)); },
        replies: [
          r("firm", "Then we work on what they'd attack.", "work", (c) => c.trust(2, "Chose the weak spot")),
          r("cold", "I'd rather sharpen what people pay for.", "best"),
          r("warm", "Thanks. That's all I wanted.", "end"),
        ],
      },
      work: { say: (c) => `${cap(attrName(edges(c).worst))}. It'll be dull, and in three months you'll have forgotten it was ever a problem.`, replies: [r("firm", "Dull is fine.", "end", (c) => { const f = focusFor(edges(c).worst); if (f) setFocus(c, f); c.morale(1, "A clear plan"); }, { hint: (c) => { const f = focusFor(edges(c).worst); return f ? `Training focus: ${FOCUS_SAY[f]}` : undefined; } })] },
      best: { say: "That's an answer too. A knife doesn't need five edges.", replies: [r("firm", "One edge, then.", "end", (c) => { const f = focusFor(edges(c).best); if (f) setFocus(c, f); }, { hint: (c) => { const f = focusFor(edges(c).best); return f ? `Training focus: ${FOCUS_SAY[f]}` : undefined; } }), r("warm", "Let me think about it.", "end")] },
    },
  },
  {
    id: "ask-light",
    who: "coach",
    about: "Ask for a lighter week",
    every: 40,
    when: (c) => (c.f.fatigue >= 40 && !c.injured && c.fc.plan.intensity > 0 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (c.mem("saysit") ? "You said it. Before I did. I'm almost proud." : c.days <= 21 ? "Now? With " + plural(c.days, "day") + " to go? Convince me." : "Is it the body, or is it the head?"),
        replies: [
          r("honest", "The body. Everything's heavy.", "yes", (c) => c.trust(2, "Asked before it was too late")),
          r("honest", "The head. I dread the drive in.", "head", (c) => c.trust(3, "Said it was the head")),
          r("joke", "Mostly it's you.", "me"),
        ],
      },
      yes: { say: "Then a light week, and I don't want to see your sparring gear. Not even in the bag.", replies: [r("firm", "One light week.", "end", (c) => { const was = easeOff(c, 0); c.vow("rest", 7, "take one light week", { was }); c.tired(-3); }, { hint: "Light training for 7 days" })] },
      head: { say: "Then come in on Wednesday and play. Football, tag, whatever. No plan, no clock. The head comes back when you stop calling it.", replies: [r("warm", "I can do Wednesday.", "end", (c) => { c.morale(4, "A day of games"); c.tired(-2); })] },
      me: { say: "I'll take a week off from myself, then. You do the same.", replies: [r("warm", "Deal.", "end", (c) => { const was = easeOff(c, 0); c.vow("rest", 7, "take one light week", { was }); c.morale(1, "A light week"); }, { hint: "Light training for 7 days" })] },
    },
  },
  {
    id: "ask-corner",
    who: "coach",
    about: "Talk about the corner",
    every: 200,
    place: "Two stools, one on the mat and one off it.",
    when: (c) => (c.f.bouts.length >= 1 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => (c.mem("corner") ? "We've done this. But people change. What do you need from me in that minute?" : "One minute, and most of it is getting you to sit down. What do you need from me in there?"),
        replies: [
          r("honest", "Calm. One thing. Quietly.", "calm"),
          r("firm", "Shout. I can't hear you when you're nice.", "loud"),
          r("ask", "Numbers. What's landing, what isn't.", "numbers"),
        ],
      },
      calm: { say: "One thing, quietly. I'll have it on my hand so I don't say two.", do: (c) => { corner(c, "one thing, said quietly"); } },
      loud: { say: "You've met me, I assume. That I can do.", do: (c) => { corner(c, "loud, so you hear it"); } },
      numbers: { say: "Numbers. I'll get somebody to count. If I say \"four of eleven\" you'll know what it means?", replies: [r("joke", "It means seven of eleven didn't.", "end", (c) => corner(c, "numbers: what lands and what doesn't"))] },
    },
  },
  {
    id: "ask-opp",
    who: "coach",
    about: (c) => `Ask about ${c.opp?.surname ?? "the opponent"}`,
    every: 25,
    place: "The film room. The screen is paused.",
    when: (c) => (c.bout && c.opp ? 2 : 0),
    nodes: {
      start: {
        say: (c) => {
          const o = c.opp!;
          const p = pron(o.sex);
          const lost = o.rec.l;
          const by = lost ? [o.rec.koL ? `${num(o.rec.koL)} by knockout` : "", o.rec.subL ? `${num(o.rec.subL)} by submission` : ""].filter(Boolean).join(", ") : "";
          return [`${fullName(o)}. ${o.streak >= 2 ? `${cap(num(o.streak))} in a row.` : o.streak <= -2 ? `Lost the last ${num(-o.streak)}.` : `${plural(o.rec.w, "win")}, ${plural(o.rec.l, "loss", "losses")}.`}`, lost ? `${p.He} ${p.has} lost ${times(lost)}${by ? `, ${by}` : ", every time on the cards"}. That's where I'd start reading.` : `Nobody has beaten ${p.him} yet. That's a fact about the others.`];
        },
        replies: [
          r("ask", "What would you be afraid of?", "afraid", (c) => c.trust(1, "Asked about the danger")),
          r("firm", "How do we win?", "win"),
          r("cold", "I've beaten better.", "better", (c) => c.morale(1, "I've beaten better")),
        ],
      },
      afraid: { say: (c) => { const o = c.opp!; const fin = o.rec.koW + o.rec.subW; return fin >= Math.max(2, o.rec.w * 0.55) ? `${cap(num(fin))} of ${num(o.rec.w)} wins before the bell. ${pron(o.sex).He} only need${pron(o.sex).s} to be right once.` : `That it's close and dull and you get bored. ${pron(o.sex).He} win${pron(o.sex).s} when people get bored.`; }, replies: [r("firm", "I won't get bored.", "end", (c) => c.sharp(0.01)), r("ask", "And how do we win?", "win")] },
      win: { say: (c) => { const read = coachRead(c.w, c.f, c.bout!); return read ? `${SURE_SAY[read.sure]}: ${read.says}` : `By fighting the fight on the board and not the one in your head. The plan's there. Read it until it's boring.`; }, replies: [r("firm", "Then that's the plan.", "end", (c) => c.sharp(0.01))] },
      better: { say: "You have. You've also lost to worse." },
    },
  },
  {
    id: "ask-thanks",
    who: "coach",
    about: "Say thank you",
    every: 240,
    when: (c) => (c.p.mood >= 45 && c.f.bouts.length >= 3 ? 1 : 0),
    nodes: {
      start: {
        say: "What's wrong? Are you dying?",
        replies: [
          r("warm", "I never say it. So I'm saying it.", "ok", (c) => { c.trust(4, "Said thank you"); c.morale(2, "Said thank you"); }),
          r("joke", "Not yet. I just wanted you to have it in writing.", "ok", (c) => c.trust(3, "Said thank you")),
        ],
      },
      ok: { say: ["> Coach finds something very interesting about the timer on the wall.", "Well. You're not the worst I've had."] },
    },
  },
];

function planHint(c: Ctx): string | undefined {
  const l = leak(c);
  return l.focus === "balanced" ? undefined : `Training focus: ${FOCUS_SAY[l.focus]}, six weeks`;
}

function planDone(c: Ctx): void {
  const l = leak(c);
  if (l.focus !== "balanced") {
    setFocus(c, l.focus);
    c.vow("work", 42, `put ${FOCUS_SAY[l.focus]} first for six weeks`, { focus: l.focus });
  }
  c.trust(2, "A plan after the loss");
}

function held(c: Ctx): void {
  c.remember(`Before ${c.opp?.surname ?? "the fight"}, you told me what you were afraid of.`, "nerves", 1);
}

function corner(c: Ctx, how: string): void {
  c.remember(`In the corner: ${how}.`, "corner", 1);
  c.trust(2, "Talked about the corner");
  c.morale(1, "The corner knows what you need");
}
