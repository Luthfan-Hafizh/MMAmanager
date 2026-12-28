// The career as a story: what a conversation is made of (docs/plans/version-5-ui.md, "The story").
//
// A Talk is written once: who it's with, when it comes up, and its nodes. A node is what is said and
// the replies to it; a reply goes to the next node, and carries what it does. A Scene is a Talk under
// way in a career: it keeps the words said so far, so it goes on after a reload and still reads right
// after an update changes the text.

import type { Bout, Fact, Fighter, FighterCareer, World } from "../model/types";
import type { AttrKey } from "../model/attributes";
import type { Rng } from "../core/rng";

/** The people a career talks to. A client is an agency's fighter; an agent, the rival's. */
export type Who = "coach" | "staff" | "manager" | "matchmaker" | "partner" | "family" | "reporter" | "rival" | "kid" | "client" | "agent";

/** How a reply sounds: it colours the button and decides how a mood takes it. */
export type Tone = "warm" | "honest" | "firm" | "joke" | "cold" | "ask" | "quiet";

/** One line of a conversation: what they say, what you say, or what happens in the room. */
export interface SceneLine {
  by: "them" | "you" | "scene" | "other";
  text: string;
  /** Who speaks, when it isn't the person the scene is with. */
  who?: string;
}

/** A reply on offer now. `i` is its place in the node, `go` where it leads (kept, should the text change). */
export interface SceneReply {
  text: string;
  tone: Tone;
  hint?: string;
  go: string;
  i: number;
  /** It can go two ways: the chance of the good one, and what each is. */
  risk?: { p: number; good: string; bad: string };
}

export interface Scene {
  id: string;
  talk: string;
  /** The person's key: "coach", "partner:f-12", "family". */
  who: string;
  fighter: string;
  day: number;
  /** They want a word: until this day. Missing once it's under way. */
  until?: number;
  node: string;
  log: SceneLine[];
  replies: SceneReply[];
  /** What the scene remembers between nodes. */
  d?: Record<string, string | number>;
  facts: Fact[];
  /** They came to you. */
  theirs?: boolean;
  /** What the last answer did to how they stand with you, and how many answers there have been. */
  moved?: { d: number; n: number };
  /** The day it ended, and the line that sums it up. */
  done?: number;
  sum?: string;
}

/** What a person remembers of you: the words for the page, and the talk they come from. */
export interface Memo {
  day: number;
  text: string;
  /** Looked up by later talks: "quit", "fine", "loan". */
  tag?: string;
  /** 1 a kindness, -1 a grudge. */
  s?: 1 | -1;
}

export interface PersonState {
  /** 0-100, 50 to start; for those the game keeps a number for already (trust, terms), that one is used. */
  mood?: number;
  /** The day you last spoke, and how many things you've talked about on it. */
  last?: number;
  n?: number;
  mem: Memo[];
  /** Someone the story made: the kid, the sister. */
  name?: string;
  sex?: "M" | "F";
  /** What they are to you: "Your older sister". */
  role?: string;
}

/** Something you said you would do. It's checked, and brought up. */
export interface Vow {
  id: string;
  kind: VowKind;
  who: string;
  fighter: string;
  text: string;
  day: number;
  due: number;
  state: "open" | "kept" | "broken";
  d?: Record<string, string | number>;
}
export type VowKind = "rest" | "light" | "diet" | "fight" | "home" | "calm" | "work" | "study";

/** Something a person would like of you, said once and seen on their card. Done, they stand closer; let go, a little further off. */
export interface Want {
  id: string;
  who: string;
  fighter: string;
  day: number;
  due: number;
  /** What they'd like, as they'd put it, and what does it. */
  text: string;
  how: string;
  /** Where it's done. */
  to?: string;
  state: "open" | "done" | "gone";
  /** The day it ended. */
  end?: number;
  d?: Record<string, string | number>;
}

/** A story line under way: several chapters over weeks and months. */
export interface ArcState {
  id: string;
  fighter: string;
  step: number;
  start: number;
  /** The next chapter comes no sooner than this day. */
  next: number;
  /** What it remembers: the choices made, the people in it. */
  d: Record<string, string | number>;
  /** The chapters so far, a line each. */
  log: { day: number; text: string }[];
  /** How it ended. */
  end?: string;
  day?: number;
}

export interface Talks {
  /** Under way or waiting for you. */
  open: Scene[];
  /** The last ones, newest first. */
  past: Scene[];
  /** By fighter and person ("f-3/coach"). */
  people: Record<string, PersonState>;
  /** The day each talk last happened, by fighter and talk. */
  seen: Record<string, number>;
  vows: Vow[];
  arcs: ArcState[];
  /** Nobody comes to you before this day. */
  next: number;
  /** Who the story cast: the partner, the reporter. */
  cast: Record<string, string>;
  /** The ways of saying things used lately, so the next one is another: a mark for each, and the scene it was in. */
  said?: [number, number][];
  /** What people want of you now, and the last ones that ended (story/wants.ts). */
  wants?: Want[];
  /** Nobody asks for something new before this day. */
  wantAt?: number;
}

/** Someone in the career's life, as the pages show them. */
export interface Person {
  key: string;
  who: Who;
  name: string;
  /** What to call them inside a sentence: "Your coach", "Dewi". */
  call: string;
  role: string;
  sex: "M" | "F" | null;
  /** 0-100 and its word. */
  mood: number;
  word: string;
  /** How it stands between you, in a line. */
  note: string;
  /** The fighter behind them, when they are one. */
  fighter?: Fighter;
  initials: string;
  /** The octagon's colour on their card. */
  color: string;
  mem: Memo[];
  last?: number;
}

/** The last fight, as people bring it up. */
export interface LastFight {
  b: Bout;
  opp: Fighter;
  won: boolean;
  lost: boolean;
  ago: number;
  how: "KO" | "SUB" | "DEC" | "OTHER";
  round: number;
  belt: boolean;
  close: boolean;
}

/** Everything a talk can read, and what it can do. The effects only work while a reply is being given. */
export interface Ctx {
  w: World;
  f: Fighter;
  fc: FighterCareer;
  s: Scene;
  p: Person;
  st: PersonState;
  /** An agency's career: the talk is the agency's, about its client. */
  agency: boolean;
  /** A real fighter taken over: no invented family, no invented past. */
  real: boolean;
  /** What people call the fighter, and the fighter's own words for the promotion ("the UFC"). */
  first: string;
  promo: string;
  /** The fight signed for: the bout, the opponent, the days left. */
  bout?: Bout;
  opp?: Fighter;
  days: number;
  last?: LastFight;
  /** Wins in a row, or losses (below zero). */
  run: number;
  rank: number | null;
  champ: boolean;
  age: number;
  /** 0 amateur, 1 local, 2 regional, 3 tryout, 4 league, 5 the UFC (TIER_RANK). */
  level: number;
  injured: boolean;
  arc?: ArcState;
  rng: Rng;
  /** One of a few ways to say it: the same one each time the scene is read. */
  one: <T>(list: T[]) => T;
  /** What the person remembers under a tag, if anything. */
  mem: (tag: string) => Memo | undefined;
  /** The numbers and names a node put aside. */
  get: (k: string) => string | number | undefined;
  set: (k: string, v: string | number) => void;

  // ---------- what a reply does ----------
  /** Between you and this person. */
  trust: (d: number, why: string) => void;
  morale: (d: number, why: string) => void;
  pop: (d: number) => void;
  heat: (o: Fighter, d: number, note: string) => void;
  /** Fatigue, up or down. */
  tired: (d: number) => void;
  /** How well the plan sits, in a camp (0-1). */
  sharp: (d: number) => void;
  pay: (amount: number, what: string, cat?: "other" | "gym" | "sponsor" | "living") => void;
  /** Can the bank stand it? */
  afford: (amount: number) => boolean;
  grow: (k: AttrKey, d: number, label: string) => void;
  legacy: (d: number) => void;
  remember: (text: string, tag?: string, s?: 1 | -1) => void;
  forget: (tag: string) => void;
  vow: (kind: VowKind, days: number, text: string, d?: Record<string, string | number>) => void;
  fact: (k: string, v: string, tone?: Fact["tone"]) => void;
  news: (text: string) => void;
  /** A line for the fighter's own story (the career's timeline). */
  tell: (title: string, text: string) => void;
  /** The story line: go on in so many days, or end. */
  on: (days: number, line: string) => void;
  end: (how: string, line: string) => void;
}

export type Say = string | string[] | ((c: Ctx) => string | string[]);

export interface Reply {
  t: string | ((c: Ctx) => string);
  tone: Tone;
  /** What it will probably do, in a few words. */
  hint?: string | ((c: Ctx) => string | undefined);
  /** Only when this holds. */
  if?: (c: Ctx) => boolean;
  /** The next node, or "end". */
  go: string | ((c: Ctx) => string);
  do?: (c: Ctx) => void;
  /** It may not land: the chance that it does (0-1), what each way is in a few words, and where the bad one goes. */
  risk?: { p: number | ((c: Ctx) => number); good: string; bad: string; go: string; do?: (c: Ctx) => void };
}

export interface Node {
  /** What's said. A line that starts with "> " is what happens in the room; "Name: " and a tab, someone else. */
  say?: Say;
  replies?: Reply[] | ((c: Ctx) => Reply[]);
  /** Done when the node is reached, after its words. */
  do?: (c: Ctx) => void;
}

export interface Talk {
  id: string;
  who: Who;
  /** The button that starts it: "Ask how you look". For theirs, what it's about. */
  about: string | ((c: Ctx) => string);
  /** 0 not now; more, likelier. */
  when: (c: Ctx) => number;
  /** They come to you with it. */
  theirs?: boolean;
  /** Days before it can come up again (120). `once`: never again. */
  every?: number;
  once?: boolean;
  /** Days they wait for you (10). */
  waits?: number;
  /** The words at the top: where this is. */
  place?: string | ((c: Ctx) => string);
  /** Read out when nobody came: what it cost. */
  missed?: (c: Ctx) => void;
  /** Chapter `step` of a story line. */
  arc?: { id: string; step: number };
  /** Settled when it comes up, before a word is said: a name, a sum, how something went. */
  cast?: (c: Ctx) => void;
  nodes: Record<string, Node>;
}

export interface Arc {
  id: string;
  title: string;
  /** One line for the list of stories. */
  about: string | ((c: Ctx) => string);
  mode: "fighter" | "manager";
  /** 0 not now; the first chapter's own `when` decides too. */
  start: (c: Ctx) => number;
}
