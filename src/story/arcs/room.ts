// The belt room: what happens to a dressing room when somebody wins a title. New friends, old
// friends, and a list on the door.

import type { Arc, Ctx, Talk } from "../types";
import { cap, num, r } from "../say";

export const ROOM_ARC: Arc = {
  id: "room",
  title: "The belt room",
  about: "There are people in your dressing room and nobody knows their names.",
  mode: "fighter",
  start: (c) => (c.champ && c.level >= 2 && !c.w.career.coach ? 2.5 : 0),
};

const tight = (c: Ctx, n: number) => c.set("tight", Number(c.get("tight") ?? 0) + n);

export const ROOM: Talk[] = [
  {
    id: "room-0",
    who: "coach",
    theirs: true,
    arc: { id: "room", step: 0 },
    about: "The man with the cool box",
    place: "Your changing room at the gym. It used to hold four people. There's a man you've never seen, sitting on your bag.",
    when: () => 1,
    nodes: {
      start: {
        say: ["Who's he?", "He's been here three days. He's got a cool box. He told me he's \"with the champion\". I said, \"Which one?\", and he laughed, and I hadn't made a joke."],
        replies: [
          r("honest", "I thought he was with you.", "you", (c) => tight(c, 1)),
          r("firm", "Everybody out who hasn't held a pad.", "out", (c) => { tight(c, 3); c.trust(4, "Cleared the room"); }),
          r("warm", "Let them. It's nice, having people around.", "let", (c) => { tight(c, -2); c.morale(2, "A full room"); }),
        ],
      },
      you: { say: ["> You both look at him. He waves. He's eating a sandwich that you're fairly sure was yours.", "We need a list."], do: (c) => c.on(30, "A man with a cool box had been in your changing room for three days. Everybody thought he was with somebody else.") },
      out: { say: ["> It takes a while. The man with the cool box shakes everyone's hand on the way out, including the physio's, twice.", "I counted. Nineteen. This room has four hooks."], do: (c) => c.on(30, "A man with a cool box had been in your changing room for three days. You cleared the room: nineteen people.") },
      let: { say: "It's nice now. You've got the belt now. I'd like to know which ones will help carry the bags when you haven't.", do: (c) => c.on(30, "A man with a cool box had been in your changing room for three days. You let him stay.") },
    },
  },
  {
    id: "room-1",
    who: "partner",
    theirs: true,
    arc: { id: "room", step: 1 },
    about: "They wouldn't let me in",
    place: "The car park, in the rain. Your partner's sitting on the wall with a gym bag.",
    when: () => 1,
    nodes: {
      start: {
        say: ["There's a man on the door now. He asked me who I was.", "I said I was the reason you can defend a single leg. He asked if I was on the list."],
        replies: [
          r("warm", "Come on. We're going in together, and he's going to learn your name.", "in", (c) => { tight(c, 2); c.trust(9, "Walked you in"); }),
          r("honest", "I didn't know about any list.", "list", (c) => { tight(c, 1); c.trust(3, "Didn't know about the list"); }),
          r("cold", "It's just security. Don't take it personally.", "cold", (c) => { tight(c, -2); c.trust(-10, "\"It's just security\""); }),
        ],
      },
      in: { say: ["> The man on the door says it wrong the first time. He gets it right the second. You stand there until he does."], do: (c) => c.on(40, "There was a man on the door, and your partner wasn't on the list. You walked in together.") },
      list: { say: "Nobody does. That's what's funny about it. It's your list.", replies: [r("firm", "Then I'll write it. You're first.", "end", (c) => { tight(c, 1); c.trust(6, "First on the list"); c.on(40, "There was a man on the door, and your partner wasn't on the list. You wrote a new one, with one name at the top."); })] },
      cold: { say: ["> The bag goes over the shoulder.", "I've been taking it personally since you were an amateur. That was sort of the point of me."], do: (c) => c.on(40, "There was a man on the door, and your partner wasn't on the list. You said not to take it personally.") },
    },
  },
  {
    id: "room-2",
    who: "coach",
    theirs: true,
    arc: { id: "room", step: 2 },
    about: "Who's in the room",
    place: "A sheet of paper, taped to the inside of the changing-room door. It's got a heading and nothing under it.",
    when: (c) => (c.champ || !c.arc ? 1 : 1),
    nodes: {
      start: {
        say: (c) => [c.champ ? "The next one. Who's in the room with you when they knock?" : "You haven't got the belt any more, so I've got a shorter piece of paper. Who's still in the room?", `Write it. I'll put it on the door, and I'll stand next to it.`],
        replies: [
          r("firm", "Four. You, my partner, the cutman, and quiet.", "four", (c) => tight(c, 2)),
          r("warm", "Everybody who was there before the belt.", "before", (c) => tight(c, 3)),
          r("joke", "The man with the cool box.", "box", (c) => tight(c, -1)),
          r("cold", "Whoever wants to come. It's a show.", "show", (c) => tight(c, -3)),
        ],
      },
      four: { say: "Four hooks. I knew this room was the right size.", do: (c) => done(c, "Four names on the door. The room's the right size again.") },
      before: { say: (c) => [`${cap(num(7))} names. I can read you every one without the paper.`, "> The sheet goes up on the door with two strips of athletic tape. It's still a bit crooked."], do: (c) => done(c, "Everybody who was there before the belt. The list on the door is short, and a bit crooked.") },
      box: { say: ["He's put his own name on it. Look. He's got lovely handwriting.", "Then you, me, your partner, the cutman, and him. God help us."], do: (c) => done(c, "Four names on the door, and a man with a cool box. Nobody ever found out who he was.") },
      show: { say: "All right. It's a show. I'll be in the corridor. It's quieter, and you'll know where to find me when it isn't one.", do: (c) => done(c, "Whoever wants to come. Coach waits in the corridor now.") },
    },
  },
];

function done(c: Ctx, line: string): void {
  const n = Number(c.get("tight") ?? 0);
  if (n >= 3) {
    c.trust(6, "The list on the door");
    c.morale(5, "The right people in the room");
    c.grow("discipline", 0.12, "Discipline");
    c.end("tight", line);
  } else if (n >= 0) {
    c.trust(3, "The list on the door");
    c.morale(3, "The list on the door");
    c.end("mixed", line);
  } else {
    c.trust(-4, "Too many people in the room");
    c.pop(1.2);
    c.tired(4);
    c.end("loud", line);
  }
}
