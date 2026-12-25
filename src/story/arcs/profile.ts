// The long read: a reporter follows a career for three months and writes it down. What it says
// about you depends on what you let them see.

import type { Arc, Ctx, Talk } from "../types";
import { fullName } from "../../world/core";
import { offerSponsor } from "../../career/sponsors";
import { followers } from "../../career/rivals";
import { r } from "../say";

export const PROFILE_ARC: Arc = {
  id: "profile",
  title: "The long read",
  about: "Six thousand words about you, by somebody who's paid to notice things.",
  mode: "fighter",
  start: (c) => (!c.real && c.level >= 2 && c.f.pop >= 14 && c.p.mood >= 40 ? 1 : 0),
};

const open = (c: Ctx, n: number) => c.set("open", Number(c.get("open") ?? 0) + n);
const how = (c: Ctx) => Number(c.get("open") ?? 0);

export const PROFILE: Talk[] = [
  {
    id: "profile-0",
    who: "reporter",
    theirs: true,
    arc: { id: "profile", step: 0 },
    about: "Six thousand words",
    place: "A café with bad chairs. They've brought a list, and then they put the list away.",
    when: () => 1,
    nodes: {
      start: {
        say: ["I want to write something long. Not the fight. You. Three months, on and off. I sit in the corner, I annoy people, I go away and write six thousand words.", "You don't get to read it first. I'm telling you that now, because you'll ask."],
        replies: [
          r("warm", "All right. All of it. Even the bad mornings.", "all", (c) => { open(c, 2); c.trust(6, "Opened the door"); }),
          r("firm", "The gym, yes. Not my family.", "gym", (c) => { open(c, 1); c.trust(3, "Said where the line is"); }),
          r("ask", "Why me?", "why"),
          r("cold", "No. I don't need six thousand words.", "no", (c) => { c.trust(-3, "Said no to the long read"); c.end("gone", "Somebody wanted to write six thousand words about you. You said no."); }),
        ],
      },
      why: { say: ["Because everybody else I asked had an answer ready.", "> They wait. You notice that they're good at waiting."], replies: [r("warm", "All right. Come on Monday. Early.", "all", (c) => { open(c, 2); c.trust(5, "Opened the door"); }), r("cold", "I'd still rather not.", "no", (c) => { c.trust(-1, "Said no to the long read"); c.end("gone", "Somebody wanted to write six thousand words about you. You said no."); })] },
      all: { say: "Even those? People say that. Then a bad morning comes, and I get a phone call.", do: (c) => c.on(20, "A reporter is writing six thousand words about you. You said: all of it, even the bad mornings.") },
      gym: { say: "That's fair. I'll stand on the right side of it. You'll have to tell me if I wander.", do: (c) => c.on(20, "A reporter is writing six thousand words about you. The gym, but not the family.") },
      no: { say: "Nobody needs them. It's more that they stay. But all right." },
    },
  },
  {
    id: "profile-1",
    who: "reporter",
    theirs: true,
    arc: { id: "profile", step: 1 },
    about: "The third morning in the corner",
    place: "Seven in the morning. The reporter's in the corner on an upturned bucket, and everybody has stopped noticing. That's the trick.",
    when: (c) => (c.days > 9 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => [c.last?.lost && c.last.ago < 120 ? `I watched the ${c.last.opp.surname} fight again last night. There's a second, right after it's over, when you look for somebody in the crowd. Who?` : "You always sit in the same place between rounds. You look at the same bit of wall. What's on it?"],
        replies: (c) => (c.last?.lost && c.last.ago < 120
          ? [r("honest", "The person I'd have to ring.", "said", (x) => { open(x, 2); x.trust(5, "Told them who"); }), r("cold", "Nobody. I was looking for the exit.", "said", (x) => open(x, 0)), r("firm", "That's not for the piece.", "line", (x) => { open(x, 0); x.trust(2, "Held the line"); })]
          : [r("honest", "The damp. It looks like my grandfather if you squint.", "said", (x) => { open(x, 2); x.trust(5, "The wall"); }), r("joke", "Nothing. That's what's so good about it.", "said", (x) => { open(x, 1); x.trust(3, "The wall"); }), r("firm", "You're on the wrong bucket.", "line", (x) => open(x, 0))]),
      },
      said: { say: ["> It goes into the notebook in three words. You can't see which three."], do: (c) => c.on(26, "The reporter sat on a bucket in the corner for a week, until everyone had stopped noticing.") },
      line: { say: "Understood. I ask, you say no. That's how it's supposed to work.", do: (c) => c.on(26, "The reporter sat on a bucket in the corner for a week. You told them where the line was.") },
    },
  },
  {
    id: "profile-2",
    who: "reporter",
    theirs: true,
    arc: { id: "profile", step: 2 },
    about: "What the others said",
    place: "A car, parked, with the heating on. The notebook's nearly full.",
    when: () => 1,
    nodes: {
      start: {
        say: (c) => [`I've talked to eleven people about you. Nine of them said the same thing, in different words: that you're ${c.f.pers.temperament >= 12 ? "kind, and that you hide it" : "generous, and that you've got a temper"}.`, "One of them said you never say thank you. I'm going to print that. I thought you should hear it from me."],
        replies: [
          r("honest", "It's true. I think it, and then the day's over.", "true", (c) => { open(c, 2); c.trust(6, "Said it was true"); }),
          r("ask", "Who?", "who", (c) => open(c, 0)),
          r("cold", "Print it and we're done.", "done", (c) => { open(c, -2); c.trust(-10, "\"Print it and we're done\""); }),
        ],
      },
      true: { say: "Can I print that as well?", replies: [r("warm", "Print both.", "end", (c) => { open(c, 1); c.on(16, "One person of eleven said you never say thank you. You told the reporter to print it, and your answer too."); }), r("honest", "I'd rather tell them myself first.", "end", (c) => { open(c, 1); c.morale(3, "Said thank you, late"); c.on(18, "One person of eleven said you never say thank you. You went and said it before it was printed."); })] },
      who: { say: "You know I can't. And you know who it was, or you wouldn't have asked like that.", replies: [r("honest", "...Yes.", "end", (c) => { open(c, 1); c.on(18, "One person of eleven said you never say thank you. You knew who it was."); })] },
      done: { say: ["> The heating ticks. The notebook closes on a finger, to keep the page.", "I'll print that, too, then. I'm sorry. I like you. That's why it's got to be right."], do: (c) => c.on(14, "One person of eleven said you never say thank you. You said: print it and we're done.") },
    },
  },
  {
    id: "profile-3",
    who: "reporter",
    theirs: true,
    arc: { id: "profile", step: 3 },
    about: "It's out",
    place: "Your phone won't stop. Somebody has left the paper version on the bench, open.",
    when: (c) => (c.days > 2 ? 1 : 0),
    nodes: {
      start: {
        say: (c) => [how(c) >= 5 ? "It's been read more than anything I've written. People are sending me pictures of it on their fridges." : how(c) >= 2 ? "It's out. People like it. I think it's about two thirds of you." : "It's out. It's accurate. I don't think anybody's going to put it on a fridge.", `The headline isn't mine. It never is. ${headline(c)}`],
        replies: [
          r("warm", "Mum rang. She read it to me over the phone, all of it.", "mum", undefined, { if: (c) => how(c) >= 3 }),
          r("honest", "It's odd, being seen.", "odd"),
          r("joke", "Six thousand words and not one about my jab.", "jab"),
        ],
      },
      mum: { say: "Did she do the voices?", replies: [r("joke", "She did you as a baritone.", "end", (c) => out(c))] },
      odd: { say: "Yes. That's why I'm on this side of the notebook.", do: (c) => out(c) },
      jab: { say: "It was in the first draft. Somebody cut it. I fought for it, if that helps.", do: (c) => out(c) },
    },
  },
];

function headline(c: Ctx): string {
  return how(c) >= 5 ? "\"The one who stays behind to switch the lights off.\"" : how(c) >= 2 ? "\"Between rounds: three months in the corner.\"" : "\"A closed door.\"";
}

function out(c: Ctx): void {
  const n = how(c);
  c.pop(n >= 5 ? 2.6 : n >= 2 ? 1.6 : 0.7);
  c.morale(n >= 5 ? 5 : n >= 2 ? 3 : 1, "The long read");
  c.trust(n >= 2 ? 6 : 1, "The long read");
  c.news(`${headline(c)} The long read about ${fullName(c.f)} is out${n >= 5 ? ", and everybody seems to be reading it" : ""}.`);
  if (n >= 5 && c.level >= 2) {
    const monthly = Math.max(300, Math.round((followers(c.f.pop) * 0.012) / 50) * 50);
    offerSponsor(c.w, c.rng, c.f, monthly, 6, "after somebody there read the long piece, twice");
    c.fact("Messages", "A sponsor read it, and has written");
  }
  c.end(n >= 5 ? "loved" : n >= 2 ? "good" : "cool", `${headline(c)} Six thousand words, and ${n >= 5 ? "people put it on their fridges" : n >= 2 ? "about two thirds of you" : "all of them accurate"}.`);
}
