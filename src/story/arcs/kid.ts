// The kid at the back: somebody who sweeps the mats and watches you as if you were giving a
// lesson. Four chapters over most of a year. What you teach, and whether you turn up, decides what
// the kid becomes; if it goes well, a real young fighter joins the world under that name, and you
// may be asked about it years later.

import type { Arc, Ctx, Talk } from "../types";
import { countryOf } from "../../data/countries";
import { DIVISIONS, type DivisionId } from "../../data/divisions";
import { makeName } from "../../data/names";
import { addNews, fullName, namesInUse, nextId, recordText, touchRoster } from "../../world/core";
import { generateFighter } from "../../world/generate";
import { arcOf } from "../state";
import { pron, r } from "../say";

export const KID_ARC: Arc = {
  id: "kid",
  title: "The kid at the back",
  about: "Somebody has been sweeping the mats and watching you.",
  mode: "fighter",
  start: (c) => (c.age >= 22 && c.level >= 1 && c.f.bouts.length >= 5 && !c.w.career.coach ? 1.2 : 0),
};

const kid = (c: Ctx): string => String(c.get("name") ?? "The kid");
const P = (c: Ctx) => pron(c.get("sex") === "F" ? "F" : "M");
/** How much you've put in: each time you turned up, or taught something. */
const more = (c: Ctx, n: number) => c.set("care", Number(c.get("care") ?? 0) + n);

export const KID: Talk[] = [
  {
    id: "kid-0",
    who: "coach",
    theirs: true,
    arc: { id: "kid", step: 0 },
    about: "Somebody at the back",
    place: "After class. The mats are being swept by someone who's missed the same corner twice, because they're looking at you.",
    when: (c) => (c.days > 14 ? 1 : 0),
    cast: (c) => {
      if (c.get("name")) return;
      const g = c.w.gyms[c.f.gym];
      const country = countryOf(g?.country ?? c.f.country);
      const sex = c.f.sex === "F" ? (c.rng.chance(0.8) ? "F" : "M") : c.rng.chance(0.25) ? "F" : "M";
      let nm = makeName(c.rng, country.culture, sex);
      for (let k = 0; k < 12 && namesInUse(c.w).has(`${nm.first} ${nm.last}`); k++) nm = makeName(c.rng, country.culture, sex);
      c.set("name", nm.first);
      c.set("last", nm.last);
      c.set("sex", sex);
      c.set("country", g?.country ?? c.f.country);
      c.set("care", 0);
    },
    nodes: {
      start: {
        say: (c) => [`That one. ${kid(c)}. Sixteen. Sweeps the floor instead of paying, and I've stopped pretending that's a job.`, `${P(c).He} watch${P(c).s ? "es" : ""} you the way people watch the weather. I thought you should know.`],
        replies: [
          r("warm", "Send them over. I'll show them how to stand.", "over", (c) => { more(c, 2); c.on(21, `Coach pointed out ${kid(c)}, who sweeps the mats. You said: send them over.`); }),
          r("honest", "Let them watch. That's how I started.", "watch", (c) => { more(c, 1); c.on(28, `Coach pointed out ${kid(c)}, who sweeps the mats. You let them watch.`); }),
          r("cold", "I'm not running a school.", "no", (c) => { c.trust(-1, "\"I'm not running a school\""); c.end("gone", "There was a kid who swept the mats and watched you. You had a career to run."); }),
        ],
      },
      over: { say: (c) => [`> ${kid(c)} comes over. The broom comes too. Nobody mentions the broom.`] },
      watch: { say: "Mm. You used to stand on that exact spot. You were a worse sweeper." },
      no: { say: "No. All right. I'll find something for them to do that isn't in your way." },
    },
  },
  {
    id: "kid-1",
    who: "kid",
    theirs: true,
    arc: { id: "kid", step: 1 },
    about: "One question",
    place: "You're taking your wraps off. Somebody has been standing next to you for a while, working up to it.",
    when: (c) => (c.days > 8 ? 1 : 0),
    missed: (c) => c.remember("You were always busy.", "busy", -1),
    nodes: {
      start: {
        say: ["Can I ask you something? You can say no.", "What do you do when you're in there and you can't remember anything?"],
        replies: [
          r("firm", "I go back to the jab. Every time. Come here.", "jab", (c) => { more(c, 2); c.set("taught", "the jab"); }),
          r("honest", "I'm scared every single time. You get used to the company.", "fear", (c) => { more(c, 2); c.set("taught", "being scared"); }),
          r("ask", "What do you do when you're sweeping and you can't remember where you've been?", "calm", (c) => { more(c, 1); c.set("taught", "patience"); }),
          r("cold", "Train more. Ask less.", "cold", (c) => { more(c, -2); c.set("taught", "nothing"); }),
        ],
      },
      jab: {
        say: (c) => [`> ${kid(c)} throws it. It's awful. ${P(c).He} throw${P(c).s} it again. By the twentieth, it's only bad.`, "Like that?"],
        replies: [r("warm", "Like that. Two hundred a day, and tell nobody.", "end", (c) => { c.morale(2, "The kid's first jab"); taught(c, "You showed me the jab. Two hundred a day."); }), r("joke", "No. But it was closer than mine was.", "end", (c) => { c.morale(3, "The kid's first jab"); taught(c, "You said mine was closer than yours had been."); })],
      },
      fear: { say: "You? Really?", replies: [r("warm", "Really. Don't put it on the internet.", "end", (c) => { c.morale(2, "Told the kid the truth"); taught(c, "You told me you're scared every time. I didn't put it on the internet."); }), r("honest", "The ones who aren't get hurt.", "end", (c) => { c.morale(1, "Told the kid the truth"); taught(c, "You told me the ones who aren't scared get hurt."); })] },
      calm: { say: ["I... start again from the door?", "> A pause. You can see it arrive.", "Oh."], replies: [r("warm", "There you go.", "end", (c) => { c.morale(2, "The kid worked it out"); taught(c, "Start again from the door."); })] },
      cold: { say: ["Right. Yes. Sorry.", "> The broom starts again, faster than it needs to."], do: (c) => { c.on(60, `${kid(c)} asked you what you do when you can't remember anything. You said: train more, ask less.`); c.trust(-10, "Train more, ask less"); c.remember("Train more. Ask less.", "first", -1); } },
    },
  },
  {
    id: "kid-2",
    who: "kid",
    theirs: true,
    arc: { id: "kid", step: 2 },
    about: "Saturday, a school gym",
    waits: 12,
    place: (c) => `${kid(c)} has a piece of paper. It's been folded and unfolded a lot.`,
    when: () => 1,
    missed: (c) => c.remember("You didn't come to the first one.", "missed", -1),
    nodes: {
      start: {
        say: (c) => ["I've got one. A fight. Amateur, three rounds, a school gym, Saturday. There's a car park and a burger van.", c.get("taught") === "nothing" ? "You don't have to come. Coach said to tell you, so I'm telling you." : "You don't have to come. I just wanted to say the words to somebody."],
        replies: (c) => [
          ...(c.days <= 9 ? [r("honest", "I fight that week. I can't. I hate that I can't.", "cant", (x) => { more(x, 1); x.set("came", "couldn't"); x.trust(1, "Would have come"); })] : [r("warm", "I'll be the one shouting. What time?", "come", (x) => { more(x, 3); x.set("came", "yes"); x.tired(2); x.trust(9, "Came to the first fight"); }, { hint: "Fatigue +2" })]),
          r("firm", "I'll watch the video. Tell me three things you learned.", "video", (x) => { more(x, 1); x.set("came", "video"); x.trust(2, "Asked for the video"); }),
          r("cold", "You don't need me there.", "no", (x) => { more(x, -1); x.set("came", "no"); x.trust(-6, "\"You don't need me there\""); }),
        ],
      },
      come: { say: ["You're coming? To a school gym?", "> The piece of paper is folded once more, carefully, and put away."], do: (c) => step(c) },
      cant: { say: "I know. I've got yours on my calendar. It's got a bigger square than mine.", do: (c) => step(c) },
      video: { say: "Three things. Okay. What if I only learn that it hurts?", replies: [r("joke", "That's one.", "end", (c) => { step(c); c.morale(1, "That's one"); })] },
      no: { say: "No. No, course not.", do: (c) => step(c) },
    },
  },
  {
    id: "kid-3",
    who: "kid",
    theirs: true,
    arc: { id: "kid", step: 3 },
    about: "How it went",
    place: (c) => (c.get("came") === "yes" ? "A corridor with coat hooks at the height of an eight-year-old. A plastic chair, a towel, a split lip." : "The gym, Monday. There's a split lip behind the broom."),
    when: () => 1,
    cast: (c) => { if (!c.get("res")) c.set("res", c.rng.chance(0.35 + Number(c.get("care") ?? 0) * 0.06) ? "won" : "lost"); },
    nodes: {
      start: {
        say: (c) => (won(c) ? [c.get("came") === "yes" ? "Did you see? Did you SEE?" : "I won. I actually won.", c.get("taught") === "the jab" ? "It was the jab. The whole time. It was just the jab!" : c.get("taught") === "being scared" ? "I was so scared. The whole time. It was brilliant." : c.get("taught") === "patience" ? "I lost it completely in the second. And I started again from the door." : "I don't know how. I'd like to do it again so I can find out."] : ["I lost. All three rounds. On every card.", c.get("taught") === "nothing" ? "I trained more. I asked less. It didn't help." : "I did what you said and it didn't work."]),
        replies: (c) =>
          won(c)
            ? [r("warm", "I saw. I've got no voice left.", "proud", (x) => { more(x, 2); x.morale(4, "The kid won"); x.trust(5, "Shouted all night"); }, { if: (x) => x.get("came") === "yes" }), r("warm", "Tell me all of it. From the car park.", "proud", (x) => { more(x, 2); x.morale(4, "The kid won"); x.trust(5, "Wanted all of it"); }, { if: (x) => x.get("came") !== "yes" }), r("firm", "Good. Monday, seven o'clock. Your left hand was asleep.", "work", (x) => { more(x, 1); x.trust(2, "Straight back to work"); x.morale(2, "The kid won"); })]
            : [r("honest", "I lost my first one too. I threw up in a bin.", "bin", (x) => { more(x, 2); x.trust(7, "Told me about the bin"); x.morale(2, "The kid lost, and came back"); }, { if: (x) => !x.real }), r("warm", "You got in there. Most people who tell you what went wrong never have.", "bin", (x) => { more(x, 2); x.trust(6, "Said it was brave"); }), r("firm", "What did you learn?", "learn", (x) => { more(x, 1); x.trust(2, "Asked what I'd learned"); }), r("cold", "Maybe it isn't for you.", "no", (x) => { x.trust(-20, "\"Maybe it isn't for you\""); x.set("broke", 1); x.morale(-2, "Said it to a sixteen-year-old"); })],
      },
      proud: { say: (c) => [`> ${kid(c)} tells you all of it. It takes longer than the fight did.`], do: (c) => next(c, `${kid(c)} won the first one, in a school gym.`) },
      work: { say: (c) => ["Seven. Yes. It was, wasn't it? I could feel it sleeping."], do: (c) => next(c, `${kid(c)} won the first one, and was back at seven on Monday.`) },
      bin: { say: ["In a bin?", "> A laugh that hurts the lip. The broom goes back against the wall.", "Same time tomorrow?"], do: (c) => next(c, `${kid(c)} lost the first one, on every card. And came back.`) },
      learn: { say: ["That I hold my breath. That it's really loud. That the burger van's cash only."], replies: [r("joke", "That's three.", "end", (c) => { c.morale(2, "Three things"); next(c, `${kid(c)} lost the first one, and learned three things.`); })] },
      no: { say: ["> Nobody says anything. The broom is put away in the cupboard, properly, with the bristles up.", "Okay. Thanks for being honest."], do: (c) => { c.remember("Maybe it isn't for you.", "first", -1); c.end("gone", `${kid(c)} lost the first one. You said maybe it wasn't for them. The mats are swept by somebody else now.`); } },
    },
  },
  {
    id: "kid-4",
    who: "kid",
    theirs: true,
    arc: { id: "kid", step: 4 },
    about: "Eighteen on Friday",
    place: "The steps outside. The kid's taller than you remember. That's the trouble with them.",
    when: (c) => (c.days > 8 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => ["I'm eighteen on Friday. I can sign things.", `There's another gym that wants me. A big one. They sent me a T-shirt. And my ${c.get("sex") === "F" ? "dad" : "mum"} wants me to do the electrician course.`, "What would you do?"],
        replies: [
          r("warm", "Stay here. We'll do it together, and it'll take longer.", "stay", (c) => { c.trust(5, "\"We'll do it together\""); }),
          r("honest", "Do the course. Fight at the weekends. You'll fight better with the rent paid.", "course", (c) => { c.trust(4, "The electrician course"); }),
          r("firm", "Go to the big one. I'd have gone.", "go", (c) => { c.trust(3, "Told me to go"); }),
        ],
      },
      stay: { say: ["Longer's fine.", "> The T-shirt turns out to have been in the bag the whole time. It becomes a rag for the mirrors."], do: (c) => become(c, "here") },
      course: { say: "That's what my family said. It sounds better from you. That's really annoying.", do: (c) => become(c, "course") },
      go: { say: ["> A long look at the door, and at the step with the chip in it.", "Would you be cross if I kept the locker?"], do: (c) => become(c, "away") },
    },
  },
  // ---------- years later ----------
  {
    id: "kid-later",
    who: "kid",
    theirs: true,
    once: true,
    waits: 20,
    about: "Do you remember",
    place: "A message with a photo in it. A dressing room, a mirror, a face you know.",
    when: (c) => {
      const x = c.p.fighter ?? grown(c);
      return x && x.status === "active" && (x.rec.w >= 5 || x.am.w >= 9) ? 26 : 0;
    },
    nodes: {
      start: {
        say: (c) => { const x = grown(c)!; const m = c.mem("first"); return [`${recordText(x).split(" ")[0]} now. They read it out before I walk and I still look behind me to see who it is.`, m ? `Somebody asked me who taught me. I told them what you said. "${m.text.replace(/^You (?:told|said) (?:me )?/, "").replace(/\.$/, "")}."` : "Somebody asked me who taught me. I said I used to sweep your floor."]; },
        replies: [
          r("warm", "You missed the same corner every night.", "corner", (c) => { c.morale(5, "The kid did it"); c.legacy(2); }),
          r("honest", "I didn't teach you much. You did it.", "you", (c) => { c.morale(4, "The kid did it"); c.trust(4, "\"You did it\""); c.legacy(2); }),
          r("joke", "Your left hand is still asleep.", "left", (c) => { c.morale(5, "The kid did it"); c.trust(3, "The left hand"); c.legacy(2); }),
        ],
      },
      corner: { say: "I did it on purpose. You could see the whole cage from there." },
      you: { say: "No. I've got one now, you know. At the back. Eleven years old, with a broom. I'm terrified of saying the wrong thing." },
      left: { say: "It knocked somebody out on Friday. It sleepwalks." },
    },
  },
];

const won = (c: Ctx) => c.get("res") === "won";

function taught(c: Ctx, first: string): void {
  c.remember(first, "first", 1);
  c.trust(8, "Took the time");
  c.grow("fightIQ", 0.08, "Fight IQ");
  c.on(60, `${kid(c)} asked what you do when you can't remember anything. You taught ${c.get("taught") === "the jab" ? "the jab" : c.get("taught") === "being scared" ? "that being scared is normal" : "how to start again"}.`);
}

function step(c: Ctx): void {
  c.on(8, `${kid(c)} has a first fight, in a school gym, on Saturday. ${c.get("came") === "yes" ? "You're going." : c.get("came") === "video" ? "You'll watch the video." : c.get("came") === "couldn't" ? "It's your own fight week." : "You said you weren't needed."}`);
}

function next(c: Ctx, line: string): void {
  c.on(210, line);
}

/** The young fighter this one became, if they did. */
function grown(c: Ctx) {
  const id = arcOf(c.w, c.f, "kid")?.d.id;
  return id ? c.w.fighters[String(id)] : undefined;
}

/** Eighteen, and in the world for good: an amateur of the game's own, better the more was put in. */
function become(c: Ctx, how: "here" | "course" | "away"): void {
  const care = Number(c.get("care") ?? 0);
  const w = c.w;
  const sex = c.get("sex") === "F" ? "F" : "M";
  const divs = (Object.keys(DIVISIONS) as DivisionId[]).filter((d) => DIVISIONS[d].sex === sex && Math.abs(DIVISIONS[d].limit - DIVISIONS[c.f.div].limit) <= (sex === c.f.sex ? 25 : 999));
  const div = divs.length ? c.rng.pick(divs) : c.f.div;
  const ovr = Math.max(40, Math.min(56, 44 + care * 0.9 + (how === "away" ? 2 : how === "course" ? -1 : 0) + c.rng.normal(0, 1.5)));
  const x = generateFighter(c.rng, { id: nextId(w, "f"), country: String(c.get("country") ?? c.f.country), div, ovr, age: 18, day: w.day, amateur: true, pot: Math.max(62, Math.min(88, 66 + care * 1.6 + c.rng.normal(0, 4))), taken: namesInUse(w) });
  x.first = kid(c);
  x.surname = String(c.get("last") ?? x.surname);
  const other = how === "away" ? Object.values(w.gyms).filter((g) => g.id !== c.f.gym && !g.owner && g.rep >= 60).sort((a, b) => Number(b.country === c.f.country) - Number(a.country === c.f.country) || (a.id < b.id ? -1 : 1))[0] : undefined;
  x.gym = other?.id ?? c.f.gym;
  x.promo = null;
  x.contract = null;
  x.amateur = true;
  x.lastFight = null;
  x.pop = 2;
  x.tags = [...(x.tags ?? []), `kid:${c.f.id}`];
  w.fighters[x.id] = x;
  touchRoster(w, x);
  c.set("id", x.id);
  c.legacy(3);
  c.morale(4, `${kid(c)} is on the way`);
  c.fact("In the world now", `${fullName(x)}, ${DIVISIONS[div].name.toLowerCase()}, amateur`);
  addNews(w, { kind: "signing", fighters: [x.id, c.f.id], text: `${fullName(x)}, 18, who used to sweep the mats where ${fullName(c.f)} trains, begins an amateur career${other ? ` at ${other.name}` : ""}.` });
  c.end(how, how === "here" ? `${kid(c)} turned eighteen and stayed. The amateur record starts here.` : how === "course" ? `${kid(c)} is doing the electrician course, and fights at the weekends.` : `${kid(c)} went to the big gym. The locker's still taken.`);
}
