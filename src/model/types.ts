// The shapes of everything in a saved world.

import type { Fault } from "../core/faults";
import type { Build } from "../data/body";
import type { DivisionId, Sex } from "../data/divisions";
import type { PromoId } from "../data/promotions";
import type { AttrKey } from "./attributes";
import type { TechId } from "../data/techniques";
import type { BaseArt } from "../data/styles";
import type { FightPlan } from "../engine/plan";
import type { GpBracket } from "../world/grandprix";
import type { WorldRules } from "../world/history";
import type { FighterStyle, StyleId } from "../data/fightstyles";
import type { SeriesId } from "../data/series";

export type Stance = "orthodox" | "southpaw" | "switch";
export type Attrs = Record<AttrKey, number>;
export type Method = "KO" | "TKO" | "SUB" | "DEC" | "DRAW" | "NC" | "DQ";
export type AgingType = "early" | "normal" | "late" | "durable";

export interface Hidden {
  /** The best overall rating this fighter can reach. */
  pot: number;
  peak: number; // age of the peak
  aging: AgingType;
  consistency: number; // 1-20
  injuryProne: number; // 1-20, high is bad
  bigFight: number; // 1-20, how they handle the big stage
  /** The player's fighters: years the life they lead adds to (or takes from) the prime (world/bodyclock.ts). */
  lon?: number;
  /** A created fighter picked as an early developer: most of the growth comes by about 25 (world/development.ts). */
  early?: boolean;
  /** A created prodigy: an early developer sooner, most of the growth by about 23 (Jon Jones). */
  prodigy?: boolean;
  /** A created fighter built to last: the body clock that keeps a fighter good near 40 (world/bodyclock.ts). */
  lasting?: boolean;
}

export interface Personality {
  professionalism: number; // 1-20
  ambition: number;
  loyalty: number;
  temperament: number; // high = calm
  controversy: number; // trash talk
  greed: number;
}

export interface FightRecord {
  w: number;
  l: number;
  d: number;
  nc: number;
  koW: number;
  subW: number;
  decW: number;
  koL: number;
  subL: number;
  decL: number;
}

/** A fighter's results at a weight other than their own, at one promotion. */
/**
 * A move to another weight at a ranked promotion, until the first fight there
 * (career/moves.ts): out of the rankings at the new weight (a champion's name
 * aside), and the first fight matched by the standing brought along.
 */
export interface WeightMove {
  promo: PromoId;
  from: DivisionId;
  day: number;
  /** The standing that picks the first opponent: the rank left behind (or held here before), null unranked. */
  rank: number | null;
  /** Champion at the weight left. */
  champ?: boolean;
  /** A champion or former champion: ranked at the new weight straight away. */
  star?: boolean;
  /** Wins already at the new weight. */
  wins?: number;
  /** A place at the new weight already earned with a win there: ranked straight away. */
  earned?: boolean;
  /** The promotion said "prove it": the first opponent a step lower. */
  prove?: boolean;
  /** Moved over the promotion's no: an unranked opponent first. */
  forced?: boolean;
  /** Lost the first fight there: still out of the rankings until a win. */
  lost?: boolean;
  /** A move back to a weight where a place was kept (career/moves.ts standingFor): a return, not a new weight. */
  back?: boolean;
  /** The opponent named when the move was agreed (career/firstfight.ts): the first fight there, if it can still be made. */
  opp?: string;
}

/** The standing left at another weight, kept eighteen months for a move back. */
export interface OldStanding {
  promo: PromoId;
  div: DivisionId;
  rank: number | null;
  champ?: boolean;
  day: number;
}

export interface CrossWeight {
  promo: PromoId;
  div: DivisionId;
  /** Who was beaten there, the latest last. */
  beat: string[];
  lost: number;
  /** Day of the last fight there. */
  last: number;
  /** The place earned there, as a ranking score: just above the best fighter beaten, as they stood before the fight; a loss there takes some off. */
  score?: number;
}

export interface Contract {
  promo: PromoId;
  fights: number;
  left: number;
  show: number;
  win: number;
  /** Raise to show and win after each win. */
  escal: number;
  start: number;
  end: number;
  champClause: boolean;
  signBonus: number;
  /** Clauses won at the table: an immediate rematch if the belt is lost, a headliner bonus. */
  rematch?: boolean;
  /** A fixed sum for every card the fighter headlines (old saves: points of the pay-per-view, converted on load). */
  headline?: number;
  /** A UFC out clause in a PFL deal: the UFC can sign the fighter at any time. */
  outClause?: boolean;
  /** The promotion may match another's offer and keep the fighter (career/offers.ts). */
  matchRight?: boolean;
  /** A one-fight deal from a pitch: win and the full deal follows. */
  trial?: boolean;
  /**
   * The one-fight deal of a short-notice call from a bigger promotion: the contract is talked
   * over after the fight, and a loss that made a fight of it still gets a deal (career/offers.ts endTrial).
   */
  stepIn?: boolean;
  /** ONE's deal for Friday Fights: the main roster's contract is won there (world/oneseries.ts). */
  friday?: boolean;
}

export interface Injury {
  name: string;
  area: "head" | "body" | "arm" | "hand" | "leg" | "knee" | "shoulder" | "back";
  until: number;
  severity: number; // 1 minor - 3 major
  from: "fight" | "training";
  /** The injury in data/injuries.ts (older saves have none). */
  id?: string;
  start?: number;
  surgery?: boolean;
  /** Made worse by fighting on it. */
  aggravated?: boolean;
  /** Rehabbing at the UFC Performance Institute (career/rehab.ts): the institute's gym id. */
  pi?: string;
}

export interface Reign {
  fighter: string;
  promo: PromoId;
  div: DivisionId;
  won: number;
  lost?: number;
  defenses: number;
  interim?: boolean;
  how: string; // "won", "promoted", "vacant"
  /** "moved" is a champion who left the promotion; "weight" one who went to another weight (`to`). */
  ended?: "lost" | "vacated" | "stripped" | "retired" | "moved" | "unified" | "injury" | "weight";
  to?: DivisionId;
}

export interface CareerTotals {
  fights: number;
  secs: number; // fight time in seconds
  sigL: number;
  sigA: number;
  sigAbs: number; // landed on them
  sigAbsA: number; // thrown at them
  head: number;
  body: number;
  leg: number;
  dist: number;
  clinch: number;
  ground: number;
  kd: number;
  kdAbs: number;
  tdL: number;
  tdA: number;
  tdAbs: number;
  tdAbsA: number;
  subA: number;
  ctrl: number;
}

export interface OfficialStats {
  slpm: number;
  sapm: number;
  acc: number;
  def: number;
  td: number;
  tdDef: number;
  sub: number;
  kd: number;
  /** Shares of significant strikes landed, in percent. */
  head?: number;
  body?: number;
  leg?: number;
  stand?: number;
  clinch?: number;
  ground?: number;
  /** Wins by method in the UFC. */
}

export interface Fighter {
  id: string;
  first: string;
  surname: string;
  /** The name is written family name first (Song Yadong): `surname` is the family name, the full name puts it first. */
  fam?: boolean;
  nick?: string;
  /** Where the nickname goes: in the middle (Jon "Bones" Jones, the default) or in front ("The Genius from Kazan" Islam ...). */
  nickAt?: "front";
  sex: Sex;
  country: string;
  hometown: string;
  birth: number;
  div: DivisionId;
  height: number;
  reach: number;
  stance: Stance;
  walk: number;
  /** The walking weight the frame naturally carries, set the first time it's needed (career/moves.ts frameOf). */
  frame?: number;
  /** Body composition, for a created fighter (data/body.ts). */
  build?: Build;
  attrs: Attrs;
  hid: Hidden;
  /** The difficulty's ageing lever, on the player's fighters: years the decline starts later (career/difficulty.ts). */
  ageShift?: number;
  pers: Personality;
  base: BaseArt;
  tech: Partial<Record<TechId, number>>;
  rec: FightRecord;
  am: FightRecord;
  /** How many of the (T)KO losses never touched the chin: an injury, a cut, the corner, the body, the legs (world/traits.ts chinKOs). */
  softKo?: number;
  amateur: boolean;
  promo: PromoId | null;
  contract: Contract | null;
  gym: string;
  pop: number;
  elo: number;
  bouts: string[];
  lastFight: number | null;
  streak: number;
  injury: Injury | null;
  susp: number;
  /** Why the suspension, when it isn't a medical one ("a failed drug test"). */
  suspWhy?: string;
  booked: string | null;
  status: "active" | "retired";
  retired?: number;
  reigns: number; // count of title reigns at major/league level
  /** A teammate this fighter has agreed to fight (career/circle.ts): the matchmaker may pair them. */
  mateOk?: string;
  dmg: number; // career wear
  /** Days a pro weigh-in was missed: the promotion's patience (career/moves.ts weightMisses). */
  misses?: number[];
  /**
   * The weight before the first move up in the world (career/moves.ts shiftWeight): moved up once,
   * a second move up for missing weight needs a cut that still drains.
   */
  home?: DivisionId;
  /** Points of speed given up to carry a division's weight on a frame short for it (career/moves.ts carry): back on the way down. */
  drag?: number;
  /** And the share of the size given away to bigger opponents there (data/body.ts payFrame): strength, wrestling, power and chin. */
  small?: number;
  /** Told to move up after a miss, with a fight already booked: the move comes after that fight. */
  upNext?: { to: DivisionId; why: string };
  stats: CareerTotals;
  official?: OfficialStats;
  real?: boolean;
  /** No published reach for this real fighter: the usual one for the height at the weight stands in. */
  reachGuess?: boolean;
  fatigue: number;
  sharp: number;
  morale: number;
  ctrl?: boolean;
  /** Fights in the current promotion since joining (for releases). */
  joined: number;
  /** Day of the last ranking-relevant win, for title shots. */
  rival?: string;
  plan?: FightPlan;
  /** Free-text notes the world keeps (DWCS winner, cut by...). */
  tags?: string[];
  /** Highest overall ever reached. */
  best: number;
  peakRank?: number;
  legacy?: number;
  /** The legacy by reason, as the points came (world/core.ts addLegacy): the all-time list says why. */
  legacyBy?: Partial<Record<LegacyWhy, number>>;
  bestStreak?: number;
  /** The career's arc, monthly, as numbers in threes: day, overall times ten, place (world/arc.ts). */
  hx?: number[];
  /** Fights on a promotion's stage before the world began (real fighters). */
  prior?: { promo: PromoId; n: number };
  /** Fights at another weight: who was beaten there, for a place in that division's rankings too. */
  xw?: CrossWeight[];
  /** Moved weight and not yet fought at the new one (career/moves.ts). */
  moved?: WeightMove;
  /** The standing left behind at other weights. */
  standing?: OldStanding[];
  /** How they strike and grapple, and how well they know each style. */
  style?: FighterStyle;
  /** Traits picked at the start or earned in a career (world/traits.ts); the rest are read from the record and attributes. */
  traits?: string[];
  /** Amateur medals: the world's championships and, for real fighters, the ones before it (world/championships.ts). */
  medals?: Medal[];
  /** A background at the top of another combat sport (an Olympian wrestler, a world judo medallist). */
  pedigree?: Pedigree;
  /** Matches in the other combat sports (career/xsport.ts): grappling, sambo, boxing and the rest. */
  xrec?: XMatch[];
  /** The agency that manages a fighter of the world (world/agencies.ts); the player's clients have none. */
  agent?: string;
  /** The day a fighter became a free agent (released, or a deal run out), for Scouting. */
  freeSince?: number;
}

/** A match in another combat sport (career/xsport.ts). */
export interface XMatch {
  day: number;
  sport: import("../data/xsports").XSport;
  /** The competition: "ADCC Submission Fighting World Championship". */
  comp: string;
  /** The opponent's name, and their id when they're a fighter of the world. */
  opp: string;
  oppId?: string;
  /** true a win, false a loss, null a draw. */
  won: boolean | null;
  /** "by heel hook", "on points, 6-2". */
  how: string;
  /** The round of a bracket: "Final", "Semifinal", "Quarterfinal". */
  stage?: string;
  /** A tournament's medal, on the fighter's last match of it. */
  medal?: "gold" | "silver" | "bronze";
}

/** An invitation to another sport accepted, and its day (career/xsport.ts). */
export interface XPlan {
  comp: string;
  name: string;
  sport: import("../data/xsports").XSport;
  kind: import("../data/xsports").XCompKind;
  rounds: number;
  day: number;
  purse: number;
  /** How it was cleared: the fighter's own promotion's event, no contract, the promotion said yes, or without asking. */
  ok: "own" | "free" | "yes" | "defied";
  /** The promotion's cut of a crossover it allowed (0 to 1). */
  cut?: number;
  /** Called to the national team. */
  team?: boolean;
  city: string;
  /** A match made with this fighter of the world (a challenge on the mats). */
  vs?: string;
  /** The promotion that runs it, when it's a promotion's own event. */
  own?: "ufc" | "one";
}

/** A medal at an amateur championship. */
export interface Medal {
  year: number;
  /** "IMMAF World Championships", "IMMAF Western Europe Championships", "GAMMA World Championships"... */
  comp: string;
  color: "gold" | "silver" | "bronze";
  /** The championship it was won at: worlds, a continental one, GAMMA's, or another before the world began. */
  kind: "worlds" | "continental" | "gamma" | "other";
  age?: "senior" | "junior" | "youth";
  div?: DivisionId;
  /** The weight as the source gives it, for medals before the world ("-83.9 kg"). */
  cls?: string;
  place?: string;
  /** Won before the world began (from the fighter's Wikipedia article). */
  real?: boolean;
}

export type PedigreeSport = "wrestling" | "judo" | "sambo" | "boxing" | "bjj" | "kickboxing" | "muaythai" | "taekwondo" | "karate";
export type PedigreeLevel = "national" | "continental" | "world" | "olympic";

/** Another sport's top level, before MMA. */
export interface Pedigree {
  sport: PedigreeSport;
  level: PedigreeLevel;
  medal?: "gold" | "silver" | "bronze";
  /** What it was ("2016 Olympic Games, bronze"), for the profile. */
  note?: string;
}

export type BoutKind = "title" | "interim" | "vacant" | "eliminator" | "regular" | "tryout" | "amateur" | "bmf";

/** Where legacy points come from (world/legacy.ts names them; world/core.ts addLegacy keeps them). */
export type LegacyWhy = "past" | "belts" | "defences" | "best" | "wins" | "finishes" | "bonus" | "p4p" | "double" | "bmf" | "gp" | "records" | "goals" | "nemesis" | "xsport" | "earlier";

export interface RoundStat {
  sigL: number;
  sigA: number;
  totL: number;
  totA: number;
  head: number;
  body: number;
  leg: number;
  headA: number;
  bodyA: number;
  legA: number;
  dist: number;
  clinch: number;
  ground: number;
  kd: number;
  tdL: number;
  tdA: number;
  subA: number;
  rev: number;
  ctrl: number;
  /** Condition at the end of the round, 0..100: head, body, legs and gas tank. */
  hd?: number;
  bd?: number;
  lg?: number;
  st?: number;
  /** How far the fighter had the opponent worked out by the end of the round, 0..100 (fight IQ in the fight). */
  rd?: number;
  /** Where the fighter was guarding at the end of the round: head, body, legs in percent. */
  gd?: [number, number, number];
}

export interface BoutResult {
  winner: "a" | "b" | null;
  method: Method;
  detail: string;
  round: number;
  time: number;
  /** Judges' totals, [judge][a, b]. */
  cards?: [number, number][];
  /** Round by round, [round][judge] as "10-9". */
  rcards?: string[][];
  verdict?: "unanimous" | "split" | "majority" | "draw";
  /** On the cards: each judge's leaning, a letter apiece (d damage, v volume, g grappling). */
  jt?: string;
  /** A tournament bout level after the scheduled rounds went to an extra round (`round` is then one more than the bout's rounds). */
  ot?: boolean;
  /** Full statistics are kept for the player's fights only. */
  stats?: [RoundStat, RoundStat];
  rounds?: [RoundStat, RoundStat][];
  /** Round-by-round statistics in compact form (see world/report.ts). */
  rx?: number[][];
  log?: FightLogLine[];
  bonus?: ("fotn" | "potn-a" | "potn-b")[];
  perf: [number, number];
  /** What kind of fight it was: a war, a grind, a chess match (engine/sim.ts fightShape). */
  shape?: FightShape;
  /** What the fight did to each side's belts: "Won the title", "Defended the interim title"... */
  belt?: { a?: string; b?: string };
}

export type FightShape = "war" | "grind" | "chess" | "blowout" | "quick" | "kickboxing" | "scramble" | "close";

export interface FightLogLine {
  r: number;
  t: number;
  text: string;
  side?: 0 | 1;
  big?: boolean;
  kind?: string;
}

export interface Purse {
  show: number;
  win: number;
  bonus: number;
  finish: number;
  fine: number;
  total: number;
}

export interface Bout {
  id: string;
  ev: string;
  promo: PromoId;
  day: number;
  a: string;
  b: string;
  div: DivisionId;
  rounds: number;
  roundSec: number;
  kind: BoutKind;
  order: number;
  status: "booked" | "done" | "cancelled";
  catchweight?: number;
  shortNotice?: boolean;
  weighIn?: { a: number; b: number; missA?: boolean; missB?: boolean };
  res?: BoutResult;
  rankA?: number | null;
  rankB?: number | null;
  /** The line: the probability that A wins, as the books price it (the closing line once the fight is done). */
  odds?: number;
  /** The opening line, kept once the price moves in fight week. */
  open?: number;
  purses?: { a?: Purse; b?: Purse };
  why?: string;
  replaced?: string;
  /** What's at stake beyond the kind: the belts unified, an interim champion defending, the BMF holder defending. */
  stake?: "unify" | "interim-defence" | "bmf-defence";
  /** The fighter who stepped in on short notice, and how many days' notice they had. */
  sub?: string;
  notice?: number;
  /** The contracted weight when it isn't the division's limit (a catchweight, or a fighter moving up). */
  limit?: number;
  /** An offer to a player fighter that has not been answered yet. */
  pending?: string;
  /** Held for the player to watch or simulate on fight night. */
  awaiting?: boolean;
  /** A Road to UFC fight: the bracket, the round, the pair. */
  rtu?: { id: string; round: number; slot: number };
  /** How each side walked out (career/broadcast.ts). */
  walkout?: Partial<Record<"a" | "b", "calm" | "crowd" | "stare">>;
  /** A Grand Prix bout (world/grandprix.ts). */
  gp?: { id: string; round: number; slot: number };
  /** An amateur championship bracket fight (world/championships.ts). */
  am?: { id: string; round: number; slot: number };
  /** What each fighter said on media day. */
  media?: { a?: string; b?: string };
  /** How each fighter played the face-off at the weigh-ins. */
  faceoff?: { a?: string; b?: string };
  /** Preparation gained or lost in front of the press (press conference, media day). */
  mprep?: { a?: number; b?: number };
  /** A weight-miss fine agreed above the usual share, per side that missed. */
  fineCut?: { a?: number; b?: number };
  /** The side that used the extra hour to make weight. */
  extraHour?: "a" | "b";
  /** Billed as a rematch, a trilogy or a grudge match (world/stories.ts). */
  story?: StoryKind;
  /** Billed as this fighter's farewell: the last fight before retiring (career/farewell.ts). */
  farewell?: string;
  /** Moved up to headline the card after the main event fell out (career/life.ts). */
  headline?: boolean;
  /** How each side took a teammate's result earlier on the card (career/lockerroom.ts). */
  lock?: Partial<Record<"a" | "b", "feed" | "block" | "fuel">>;
  /** How each side prepared for an open-air night's heat or rain, 0..1 (career/weather.ts). */
  wx?: Partial<Record<"a" | "b", number>>;
  /** Short-notice deals (career/snasks.ts): a main-card spot, a bonus guaranteed to one fighter, the team's travel paid. */
  feature?: boolean;
  sure?: { f: string; amount: number };
  /** A Central Withholding Agreement for a fighter from abroad on a US card: 1 applied, 0 not (career/tax.ts). */
  cwa?: 0 | 1;
  /** A local promotion's ticket quota for the player's fighter (career/grind.ts): selling them or not. */
  tix?: { f: string; quota: number; from: number; sell?: 0 | 1 };
  travelPaid?: string;
  /** The new opponent's camp asked for the catchweight to take the fight on short notice. */
  campCatch?: boolean;
  /** What the unexpected did to this fight, per side, and a main event kept at three rounds (career/twists.ts). */
  tw?: { a?: import("../career/twists").TwistEdge; b?: import("../career/twists").TwistEdge; three?: boolean };
}

export type EventKind = "numbered" | "fightnight" | "standard" | "tryout" | "amateur" | "tournament";

export interface MMAEvent {
  id: string;
  promo: PromoId;
  name: string;
  day: number;
  city: string;
  country: string;
  venue: string;
  kind: EventKind;
  number?: number;
  bouts: string[];
  status: "planned" | "booked" | "done";
  /** A Road to UFC night: the season's year, the round (0 the opening round), the brackets fought. */
  rtu?: { year: number; round: number; divs: DivisionId[] };
  /** An amateur championship's day: which championship, the round (0 the first). */
  champ?: { year: number; kind: ChampKind; circuit?: PromoId; round: number; rounds: number };
  /** A night unlike the others (world/specialcards.ts). */
  special?: "stadium" | "debut" | "charity";
  /** A real card from the world's first months (world/realcards.ts): its real fights are booked when both fighters are free. */
  real?: boolean;
  /** Taken to a fighter's home, with them in the main event (career/homenight.ts): nothing else moves it. */
  home?: string;
  /** Which of ONE's five series the card is in (data/series.ts). */
  series?: SeriesId;
}

/** The amateur championships: a circuit's own, IMMAF's world championships, GAMMA's. */
export type ChampKind = "continental" | "worlds" | "gamma";

/** An amateur championship bracket (world/championships.ts): four or eight, one weight, one age group. */
export interface AmBracket {
  id: string;
  year: number;
  kind: ChampKind;
  /** The circuit, for a continental championship. */
  circuit?: PromoId;
  div: DivisionId;
  age: "senior" | "junior";
  /** Round by round in bracket order: 0-1, 2-3... meet; the last list holds who is still in. */
  slots: (string | null)[][];
  /** Ready to step in for a withdrawal. */
  alts: string[];
  evs: (string | null)[];
  made: boolean[];
  /** The championship day its first round is fought on (a bracket of four in a world championship starts at the semifinals). */
  start?: number;
  /** Who went through from each fight, "round:pair", and who went out there. */
  adv: Record<string, string | null>;
  out: Record<string, string | null>;
  medals?: { gold?: string; silver?: string; bronze: string[] };
  done?: boolean;
  v: number;
}

/** A Road to UFC bracket of eight (world/roadtoufc.ts). */
export interface RtuBracket {
  id: string;
  year: number;
  div: DivisionId;
  /** Round by round, in bracket order: slots 0-1, 2-3, 4-5 and 6-7 meet in the opening round; the last list is the winner. */
  slots: (string | null)[][];
  /** Fighters standing by for a withdrawal. */
  alts: string[];
  /** The night each round is fought on. */
  evs: (string | null)[];
  /** Rounds whose fights are made. */
  made: boolean[];
  /** Who went through from each fight, "round:pair". */
  adv: Record<string, string | null>;
  winner?: string;
  done?: boolean;
  /** Bumped on every change (the held-fighters cache follows it). */
  v: number;
}

export interface PromoState {
  id: PromoId;
  champs: Partial<Record<DivisionId, string | null>>;
  interim: Partial<Record<DivisionId, string | null>>;
  ranks: Partial<Record<DivisionId, string[]>>;
  prevRanks: Partial<Record<DivisionId, string[]>>;
  reigns: Reign[];
  counter: number;
  cityCount: Record<string, number>;
  nextEvent: number;
  /** Named number-one contender per division. */
  contender: Partial<Record<DivisionId, string | null>>;
  /** Next after the named contender: the winner of a title eliminator (world/rankings.ts). */
  next?: Partial<Record<DivisionId, string>>;
  /** The UFC's BMF title (lightweight). */
  bmf?: BmfState;
  /** Pound for pound, for the PFL (the UFC's is World.p4p). */
  p4p?: string[];
  /** A new backer (mul above 1) or money troubles (below 1) until a day (world/shifts.ts). */
  backer?: { mul: number; until: number };
}

export interface BmfReign {
  fighter?: string;
  name: string;
  won: number;
  lost?: number;
  defenses: number;
  ended?: "lost" | "retired" | "vacated" | "moved";
  /** Where it was won. */
  at?: string;
}

export interface BmfState {
  holder: string | null;
  reigns: BmfReign[];
  /** Day of the last BMF fight. */
  last?: number;
}

export interface Gym {
  id: string;
  name: string;
  country: string;
  city: string;
  rep: number;
  facilities: number;
  coaches: { head: number; striking: number; grappling: number; wrestling: number; sc: number };
  headCoach: string;
  fee: number;
  real?: boolean;
  /** The no-scene challenge's garage: the fighter's own, so no membership to pay. */
  garage?: boolean;
  /** A gym the player opened (career/business.ts): the owner's fighter id, and its size. */
  owner?: string;
  ownTier?: number;
}

export type NewsKind = "result" | "title" | "signing" | "release" | "retire" | "injury" | "ranking" | "upset" | "bonus" | "booking" | "other";

export interface News {
  id: string;
  day: number;
  kind: NewsKind;
  text: string;
  promo?: PromoId;
  fighters?: string[];
  ev?: string;
  big?: boolean;
}

export interface MessageAction {
  id: string;
  label: string;
  primary?: boolean;
  danger?: boolean;
  /** What this choice does, in a line: the cost, the chances, what can go wrong. */
  hint?: string;
  /** The choice pays money in (a fee, a purse, a share): its dollar sign isn't a cost. */
  gain?: boolean;
  /** What it costs, where the label doesn't say it (career/bank.ts reads the price on the label). */
  cost?: number;
}

export interface Message {
  id: string;
  day: number;
  from: string;
  subject: string;
  body: string;
  kind: "offer" | "contract" | "info" | "result" | "injury" | "training" | "sponsor" | "news" | "camp" | "money" | "client" | "weighin" | "ranking" | "life" | "media" | "title";
  fighter?: string;
  ref?: string;
  read: boolean;
  needs?: boolean;
  actions?: MessageAction[];
  done?: string;
  /** The key facts, shown as a panel above the text. */
  facts?: Fact[];
  /** From an earlier career in this world (the fighter who retired): kept, but filed apart. */
  past?: string;
  /** It asks for nothing, but Continue stops for it: a fight camp starting. */
  stop?: boolean;
  /** What a decision needs to remember (the event behind it, the people in it). */
  data?: Record<string, string | number>;
  /** An event's decision once made: the choice and each change it brought (career/eventstory.ts). */
  outcome?: { pick: string; facts: Fact[] };
  /** Answered for you, the way you always answer it (career/habits.ts). */
  habit?: string;
}

export interface Fact {
  k: string;
  v: string;
  tone?: "good" | "bad" | "warn";
}

export type ProposalStatus = "open" | "accepted" | "declined" | "expired" | "withdrawn";

export interface FightOffer {
  id: string;
  fighter: string;
  promo: PromoId;
  opp: string;
  ev: string;
  day: number;
  div: DivisionId;
  rounds: number;
  kind: BoutKind;
  show: number;
  win: number;
  shortNotice: boolean;
  catchweight?: number;
  made: number;
  expires: number;
  status: ProposalStatus;
  note?: string;
  replaceBout?: string;
  counter?: number;
  /** Days' notice when the call came. */
  notice?: number;
  /** The contracted weight, when it isn't the division's limit. */
  limit?: number;
  /** A bigger promotion's call: accepting signs the deal (its first fight is this one). */
  debut?: PromoId;
  /** The player's own fight with a new opponent: accept, or the fight is off. */
  stay?: boolean;
  /** Who pulled out. */
  replaced?: string;
  /** Turned down for the money once, and the purse went up. */
  raised?: boolean;
  /** A first fight here against a ranked opponent, and the record elsewhere that earned it. */
  rankedDebut?: string;
  /** What was asked for before answering (career/snasks.ts): one ask an offer. */
  asked?: "money" | "catch" | "next" | "spot" | "bonus" | "travel" | "later";
  /** A standing order, or the plan for the reign, has said yes already: the terms are still the fighter's to settle (career/orders.ts). */
  yes?: OfferOrder | "reign";
  /** A champion asked to save a card whose main event fell out: the fight that was lost. A no costs the reign nothing. */
  rescue?: string;
  /** The main event at home that was asked for (career/homenight.ts); for the named contender, who can wait for the belt instead at no cost. */
  home?: "main" | "contender";
  /** The purse carries the promotion's thank-you for an earlier short-notice save. */
  thanks?: boolean;
}

/** How a contract offer ended. */
export type BidEnd = "signed" | "rejected" | "expired" | "withdrawn";

/** What a promotion last put on the table for a fighter, so its next offer starts from there. */
export interface Bid {
  show: number;
  win: number;
  fights: number;
  limit: number;
  day: number;
  how: BidEnd;
  /** The record and the relationship at the time: what has changed since moves the next offer. */
  w: number;
  l: number;
  rap: number;
}

/** A deal signed now that starts when the current one is done (the UFC's approach). */
export interface SignedNext {
  promo: PromoId;
  fights: number;
  show: number;
  win: number;
  escal: number;
  signBonus: number;
  champClause: boolean;
  termDays: number;
  signed: number;
  rematch?: boolean;
  headline?: number;
  outClause?: boolean;
}

export interface ContractOffer {
  id: string;
  fighter: string;
  promo: PromoId;
  fights: number;
  show: number;
  win: number;
  escal: number;
  signBonus: number;
  champClause: boolean;
  termDays: number;
  made: number;
  expires: number;
  status: ProposalStatus;
  rounds: number;
  /** The promotion's own ceiling for this fighter (hidden from the player). */
  limit: number;
  /** Clauses agreed at the table. */
  rematch?: boolean;
  headline?: number;
  outClause?: boolean;
  patience: number;
  note?: string;
  renewal?: boolean;
  /** Made before the current deal is done: signed, it starts when that deal ends. */
  approach?: boolean;
  /** The current promotion's answer to a rival's offer: the rival it matches. */
  matches?: PromoId;
  /** A one-fight deal from a pitch: win and the full deal follows. */
  trial?: boolean;
  /** ONE's deal for Friday Fights (world/oneseries.ts). */
  friday?: boolean;
  /** Made in a bidding war the agency started. */
  auction?: boolean;
  /** The promotion keeps a right to match another's offer (career/offers.ts). */
  matchRight?: boolean;
  /** This promotion's offer last time, when it comes back. */
  last?: { show: number; win: number; day: number; how: BidEnd };
  /**
   * The talk at the table (career/table.ts): what was said, the reasons and tricks used up, the terms it
   * opened with, whether they've just said yes, and how it ended when it ended there.
   */
  table?: { log: import("../story/types").SceneLine[]; gave: string[]; from: { show: number; win: number; fights: number }; agreed?: boolean; end?: string };
}

export interface SponsorDeal {
  id: string;
  fighter: string;
  brand: string;
  perFight: number;
  monthly: number;
  until: number;
  need?: string;
}

export interface LedgerEntry {
  day: number;
  amount: number;
  what: string;
  cat: "purse" | "bonus" | "sponsor" | "commission" | "camp" | "gym" | "living" | "tax" | "manager" | "fees" | "fine" | "other" | "salary" | "travel" | "invest";
  fighter?: string;
  /** US tax held back by the promotion: the purse it was held from (career/tax.ts). */
  on?: number;
  /** A tax return: the year it settles. */
  for?: number;
}

export type SessionId =
  | "boxing"
  | "kickboxing"
  | "muaythai"
  | "wrestling"
  | "bjj"
  | "sparring"
  | "drilling"
  | "strength"
  | "conditioning"
  | "film"
  | "recovery"
  | "rest";

/** What a fighter and the head coach agree the weeks work on (career/coachweek.ts). */
export type TrainingFocus = "balanced" | "striking" | "wrestling" | "grappling" | "conditioning";

export interface TrainingPlan {
  week: SessionId[]; // ten slots, Monday to Friday, morning and evening
  intensity: 0 | 1 | 2; // light, normal, hard: the fighter's wish; the coach eases off for a taper or the fatigue
  drill: TechId | null;
  template: string;
  /** The focus agreed with the head coach, who builds each week from it. Missing in older saves. */
  focus?: TrainingFocus;
  /** The week written by hand: the coach builds nothing, and says what he thinks of it. */
  custom?: boolean;
  /** Why the coach built the week as he did, a line each. */
  why?: string[];
  /** A style the coaches are building, striking or grappling. */
  style?: StyleId | null;
}

export interface Camp {
  bout: string;
  start: number;
  weeks: number;
  sparring: 0 | 1 | 2; // partners: none, good, elite
  nutrition: 0 | 1 | 2; // none, nutritionist, full cut team
  cut: "early" | "standard" | "late";
  plan: FightPlan;
  study: number; // 0-1 how well the opponent has been studied
  cost: number;
  paid: boolean;
  /** The camp's settings have been looked over: Home stops asking (career/waiting.ts). */
  looked?: boolean;
  /** Where the camp is: at home, at altitude, or at a top gym (guest) for its coaches. */
  site?: CampSite;
  guest?: string;
  /** Partners brought in who fight like the opponent: the part of his game they copy. */
  drill?: Drill;
  /** 0..1, how well the camp has drilled the plan (career/intel.ts); a big change late costs it. */
  sharp?: number;
  /** A style the fighter knew before, picked for this one fight to counter the opponent, at the mastery they kept in it. */
  pick?: StyleId;
  /** The scout's report last sent to the inbox: 0 the first read, 1 the mid-camp update, 2 the final (career/scout.ts). */
  told?: 0 | 1 | 2;
  /** The scout whose fee this camp has paid. */
  scoutPaid?: string;
  /** The account couldn't cover the private scout's fee: this camp goes on the gym's read. */
  noScout?: boolean;
  /** Each camp week as it went: fatigue and sharpness after it, the sparring and the intensity (career/campline.ts). */
  log?: { f: number; s: number; sp?: number; i?: 0 | 1 | 2 }[];
  /** How many times the head coach argued a change to his plan this camp (career/coachread.ts: ego). */
  argued?: number;
  /** The weeks so far by what was chosen in them: choices can change on the way (career/campmix.ts). */
  mix?: CampMix;
  /** The dearest choice paid for in each part of the camp: going back to it costs nothing more (career/camp.ts). */
  had?: { sparring: number; nutrition: number; site: number; drill: number };
  /** The message that the camp proper has begun, six weeks out, has gone (career/camp.ts campDaily). */
  opened?: boolean;
  /** A fight abroad (career/trip.ts): when to fly, fight week unless chosen; the day the team flew; the coach has asked. */
  fly?: Fly;
  flew?: number;
  flyAsked?: boolean;
}

/** When to fly to a fight abroad: for fight week, or ten days or three weeks before it, to settle in. */
export type Fly = "week" | "ten" | "three";

/** A camp's weeks, added up by what was chosen in each. */
export interface CampMix {
  n: number;
  partners: number;
  site: number;
  early: number;
  drill: Partial<Record<Drill, number>>;
}

export type CampSite = "home" | "altitude" | "topgym";
/** The part of an opponent's game a camp's partners copy (career/camp.ts drillFor). */
export type Drill = "strike" | "grapple";
/** A fighter's own staff (career/staff.ts): the coach's quality by role. */
export type TeamRole = "head" | "striking" | "wrestling" | "grappling" | "sc" | "nutrition" | "scout" | "pr";

/** One of the people on a fighter's own team, or in the market for one (career/people.ts). */
export interface StaffMember {
  id: string;
  role: TeamRole;
  first: string;
  last: string;
  country: string;
  /** Year of birth. */
  born: number;
  /** Reputation in the sport, 1-100: who has heard of them, who they've cornered. */
  rep: number;
  /** The coach's quality as the training reads it, 40-95 (the same scale as a gym's coaches). */
  q: number;
  /** The role's three numbers, 1-20 (career/people.ts STAFF_NUMS names them). */
  n: [number, number, number];
  /** What they're known for. */
  spec: string;
  temper: "calm" | "fiery";
  /** How they take being overruled, 1-20. */
  ego: number;
  /** How hard they are to hire away, 1-20. */
  loyalty: number;
  /** Pay by the week, in dollars (none for a head coach, who takes a share). */
  wage: number;
  /** A private head coach's share of each purse, in percent (career/staff.ts headCutOf). */
  cut?: number;
  /** A scout's fee for each camp's report, in dollars (career/scout.ts). */
  fee?: number;
  /** Who they work with: 0 anyone, 1 a pro on a regional stage or a following, 2 the top level only. */
  level: 0 | 1 | 2;
  /** The day they joined the team, and the weeks worked with this fighter. */
  since?: number;
  weeks?: number;
  /** For the words about them; missing in old saves (taken as "M"). */
  sex?: "M" | "F";
  /** Trust between the fighter and this person, 0-100 (career/trust.ts), and the last reasons it moved, newest last. */
  trust?: number;
  trustLog?: TrustNote[];
  /** Weeks in a row the wages weren't paid: past what their loyalty stands, they leave. */
  unpaid?: number;
  /** A head coach's reads of the fights (career/coachread.ts): how many were right, how many wrong. */
  reads?: { right: number; wrong: number };
  /** In the market: working with another camp, so a quarter dearer to lure away. */
  lure?: boolean;
  /** The day they last asked for a raise (career/raises.ts). */
  raised?: number;
}

/** One reason trust or morale moved: the day, by how much, and why. */
export interface TrustNote {
  day: number;
  d: number;
  why: string;
}

/** What a real fighter's record says before the world began, at one promotion (from the record table and the title lineage). */
export interface FarewellPast {
  /** Fights on the promotion's cards in the record table (truer than the roster's count). */
  fights?: number;
  titleFights: number;
  bonuses: number;
  /** Reigns there that ended before the world began, and how many of them were interim. */
  reigns: number;
  interim: number;
  /** Opponents met before the world began who are in the game, newest first, and the result for the fighter. */
  met?: { id: string; r: "W" | "L" | "D" | "NC" }[];
}

/** A farewell fight asked for: the promotion's answer, and the fight it billed (career/farewell.ts). */
export interface Farewell {
  promo: PromoId;
  /** The day the promotion answered. */
  day: number;
  ok: boolean;
  /** A no stands until this day; a yes holds until then. */
  until: number;
  bout?: string;
  /** The fighter called the farewell off: no new one until `until`. */
  called?: boolean;
  /** The purse of a fight already signed before it was billed as the farewell. */
  was?: { show: number; win: number };
  past?: FarewellPast;
}

/**
 * A champion's plan for the reign (career/reign.ts): two defences a year, three, four or more, or
 * the one big fight. "usual" and "active" are the names older saves carry (world/matchmaking.ts, reignPlan).
 */
export type ReignPlan = "safe" | "steady" | "max" | "big" | "usual" | "active";
/** How ordinary fight offers are answered: asked each time, every one taken, only ranked opponents, or as the adviser would. */
export type OfferOrder = "ask" | "all" | "ranked" | "adviser";

export interface FighterCareer {
  /** What was said to the coach at the gym door, the first night (career/door.ts): how far this goes. */
  door?: { said: string; far: "average" | "prospect" | "phenom"; day: number; gym: string };
  id: string;
  /** A farewell fight asked for, and the answer. */
  farewell?: Farewell;
  /** An agency's client near the end (career/clientend.ts): the day another year was agreed, the day the next fight became the last, the day the agency last raised it. */
  ending?: { year?: number; last?: number; raised?: number };
  /** An agency's client: the cut of the purses agreed when they signed, in percent, and the day it was last talked about (career/share.ts). */
  share?: number;
  shareAt?: number;
  plan: TrainingPlan;
  /** The day the strength coach last warned of overtraining (cleared once fatigue is back under 70). */
  tired?: number;
  /** Weeks trained overtrained (fatigue over 70) in the career: they bring the fade forward. */
  hardWeeks?: number;
  /** Wins after being knocked down in the fight, and title fights won: they earn traits (world/traits.ts). */
  dropWins?: number;
  titleWins?: number;
  /** Job security as last scored (world/jobsecurity.ts, career/job.ts), and the kind of fight the matchmaker gave on the bubble. */
  job?: { level: "safe" | "warned" | "last"; score: number; day: number; test?: "way" | "test" };
  camp: Camp | null;
  /** The plans of the last fights, as opponents read them from the tape (career/intel.ts). */
  planLog?: import("../career/intel").PlanHabit[];
  goals: string[];
  /** The last week trained: what it grew, the fatigue before and after, the ten sessions that ran and the coach's reason for them (career/teamweek.ts). */
  week?: { growth: Partial<Record<AttrKey, number>>; fatigue: number; injury?: string; day?: number; ran?: SessionId[]; i?: 0 | 1 | 2; from?: number; name?: string; why?: string };
  progress: { day: number; ovr: number }[];
  /** The attributes at the last fight (or the start of the career): the fighter page shows what has moved since. */
  since?: { day: number; attrs: Record<AttrKey, number>; fight?: boolean };
  dayJob: boolean;
  /** The job beside training, and the sessions it costs (career/grind.ts); old saves: the day job. */
  work?: import("../career/grind").JobId;
  /** A gym's scholarship: no dues, camps at home at half price, a bigger cut of purses (career/grind.ts). */
  scholar?: { gym: string; until: number };
  scholarAsk?: number;
  manager: { cut: number; quality: number; name: string; person?: string; style?: "bold" | "careful" | "steady" } | null;
  mediaStyle: "humble" | "confident" | "trash";
  shortNotice: boolean;
  lastAsk?: number;
  /** Fight-night figures worked out from the camp and the weigh-in. */
  campCut?: number;
  campPrep?: number;
  weighed?: number;
  campBout?: string;
  asked?: boolean;
  morale?: number;
  /** The last argument in public, word for word (career/feud.ts). */
  feud?: import("../career/feud").Feud;
  /** A call-out the matchmaker knows about; ok when the other fighter said yes. */
  callout?: { target: string; until: number; ok?: boolean };
  walkTarget?: number;
  adapt?: number;
  /** The day the fighter joined the gym: the chemistry builds over a year (career/gymfit.ts). Missing: settled long ago. */
  gymSince?: number;
  /** The career's current goal, when each was last offered, and the chapters closed, newest first (career/chapters.ts). */
  chapter?: import("../career/chapters").Chapter;
  chapterAsk?: number;
  chapters?: import("../career/chapters").ChapterDone[];
  /** The day the manager last said the gym was holding the fighter back. */
  gymAdvice?: number;
  /** Gyms that said no, and the day: the no stands six months (career/moves.ts). */
  gymNo?: Record<string, number>;
  /** Gyms the fighter left, and the day: an elite camp holds it against them for two years. */
  gymLeft?: Record<string, number>;
  /** Day of the last short-notice call, so the phone doesn't ring every week. */
  lastCall?: number;
  /** A champion out injured who kept the belt: an interim title is fought meanwhile. */
  hold?: { promo: PromoId; div: DivisionId; since: number };
  /** A champion who vacated through injury: a title shot when fit, until this day. */
  promise?: { promo: PromoId; div: DivisionId; until: number };
  /** Day a champion out injured was warned the belt may be taken. */
  stripWarned?: number;
  /** The last reasons the fighter's morale moved, newest last (career/trust.ts moraleShift). */
  moraleLog?: TrustNote[];
  /** The gym's head coach's reads of this fighter's fights, right and wrong (career/coachread.ts). */
  gymReads?: { gym?: string; right: number; wrong: number };
  /** Advice taken and ignored, for the manager's mood. */
  trust?: number;
  /** Bad blood with other fighters, 0..100, and the moments that made it. */
  rivals?: Record<string, Rivalry>;
  /** Fights already talked about, so each gets one reaction. */
  talked?: string[];
  /** Day of the last call-out, so the timeline isn't all call-outs. */
  lastSocial?: number;
  /** What the fighter said and did in public, newest first. */
  moments?: Moment[];
  /**
   * Unexpected events: the last one, when each kind last happened and how often lately (n),
   * and when each teammate was last part of one (mates), so the same story doesn't keep coming back.
   */
  life?: { last: number; seen: Record<string, number>; fam?: Record<string, number>; flags?: Record<string, string | number>; n?: Record<string, number>; mates?: Record<string, number> };
  /** The unexpected (career/twists.ts): what has happened, and what is still running. */
  tw?: import("../career/twists").TwistState;
  /** A rival promotion's interest used at the table (a life event): the next deal from this one comes in higher. */
  leverage?: number;
  /** A call for the BMF title, alive until this day. */
  bmfCall?: number;
  /** A champion's call for the champion at another weight, and the belt it would be for (career/superfight.ts). */
  superfight?: { target: string; div: DivisionId; until: number; asked?: boolean; vacant?: boolean };
  /** The day the promotion last asked this champion to go for a second belt (career/superfight.ts). */
  sbAsk?: number;
  /** The day the promotion last told this champion it wants a defence (career/superfight.ts idleChampMonthly). */
  idleWarn?: number;
  /** Invited cageside at an event (where a face-off with the champion can happen). */
  cageside?: { ev: string; champ?: string };
  /** The working relationship with each promotion's matchmaker, 0..100 (50 when missing). */
  rapport?: Partial<Record<PromoId, number>>;
  /** What moved it, newest first. */
  rapportLog?: { day: number; promo: PromoId; d: number; why: string }[];
  /** Opponents turned down: off the table until the day given. */
  passed?: { opp: string; promo: PromoId; until: number }[];
  /** What the next offer should be after a no: a step up, or a more even fight. */
  want?: { promo: PromoId; kind: "up" | "even"; until: number };
  /** A promotion owes this fighter for stepping in on short notice: a better next purse, and one fight turned down at no cost. */
  /** The career's story: every event, the choice made and what came of it (career/eventstory.ts). */
  story?: { day: number; title: string; pick: string; text: string }[];
  /** Follow-ups waiting to close an event's thread. */
  follow?: { day: number; key: string; data?: Record<string, string | number> }[];
  /** Amateur weight misses on the record: the second sits the fighter down (career/weighin.ts). */
  amMisses?: number;
  /** The promotion asked for a move up after a miss and the fighter stayed: the next miss settles it (career/moves.ts). */
  missWarn?: number;
  /** As a champion, before the plans: title defences a year asked for (1-4); unset, the promotion's usual pace. */
  defPace?: number;
  /** As a champion: the plan for the reign (career/reign.ts), asked the day the belt is won. */
  reign?: ReignPlan;
  /** Standing orders for ordinary fight offers (career/orders.ts); unset, each one is asked. */
  offers?: OfferOrder;
  /** Whether a fight an order takes still comes to be signed, with something to ask for first. Unset: yes in a fighter's career, no in an agency. */
  terms?: boolean;
  favour?: { promo: PromoId; day: number; opp: string; ev: string; paid?: boolean; used?: boolean };
  /** What each promotion last offered and how it ended: a promotion coming back starts from there. */
  bids?: Partial<Record<PromoId, Bid>>;
  /** The last deal, kept through free agency: what the market has been paying. */
  lastDeal?: { promo: PromoId; show: number; win: number; ended: number };
  /** A deal signed for when the current one is done. */
  next?: SignedNext;
  /** The Contender Series: this season's invitation, the answer, and the week. */
  tryout?: { season: number; day: number; yes?: boolean; ev?: string; done?: boolean };
  /** A move of weight put to the promotion: the answer comes on the due day. */
  weightAsk?: { to: DivisionId; day: number; due: number; outcome?: "yes" | "prove" | "no" | "stay" };
  /** A Road to UFC invitation: the bracket, the day asked, the answer. */
  rtu?: { id: string; day: number; yes?: boolean };
  /** Teammates already talked about, gyms of a five-year bond, the last coach departure and poaching (career/circle.ts). */
  mates?: string[];
  bond?: string[];
  coachDay?: number;
  poachDay?: number;
  /** Sparring partners who came or went lately, newest first. */
  room?: string[];
  /** The last follower milestone reached (an index into career/circle.ts MARKS). */
  fans?: number;
  /** The fighter who keeps winning: two losses, or a title loss to a bitter rival. */
  nemesis?: { id: string; since: number; beaten?: number };
  /** Late-career reinvention: the game rebuilt toward, until the day given; when it was last offered (career/arc.ts). */
  reinvent?: { pillar: "striking" | "wrestling" | "grappling"; from: number; until: number };
  reinventAsk?: number;
  /** Brain scans passed (0-3) as the career damage grew. */
  brain?: number;
  /** A training trip abroad under way, the ones made, and when the last was offered. */
  trip?: { place: string; pillar: "striking" | "wrestling" | "grappling"; until: number; /** Which trip (career/arc.ts), and the attributes when it began. */ id?: string; base?: Partial<Record<AttrKey, number>> };
  trips?: { place: string; day: number }[];
  tripAsk?: number;
  /** The brand's endorsement tier reached, a boxing night signed and the boxing record, the temptations offered, a loan out (career/brand.ts). */
  brandTier?: number;
  boxing?: { day: number; purse: number };
  /** Another sport's event accepted, waiting for its day (career/xsport.ts). */
  xs?: XPlan;
  /** The last invitation to another sport, and the yearly championships already asked about ("adcc:2028"). */
  xsLast?: number;
  xsAsked?: string[];
  /** The last challenge on the mats. */
  xsCh?: number;
  boxRec?: { w: number; l: number };
  temptDay?: number;
  /** The last surprise of any kind (career/surprise.ts): they come no closer than three weeks apart. */
  surprise?: number;
  tempted?: string[];
  loan?: { amount: number; due: number; back: boolean; who?: string };
  /** The finish the fans named after the fighter (career/arc.ts). */
  signature?: { name: string; method: "KO" | "SUB"; detail: string; day: number; n: number };
  /** A Grand Prix invitation. */
  gp?: { id: string; day: number; yes?: boolean };
  /** Took a supplement nobody checked: a drug test until this day may come back positive. */
  tainted?: number;
  /** The fighter's own coaches and nutritionist: quality by role. */
  team?: Partial<Record<TeamRole, number>>;
  /** The people behind `team`, by role (career/people.ts); `team` keeps their quality for the training. */
  staff?: Partial<Record<TeamRole, StaffMember>>;
  /** On a promotion's list for late replacements, after a pitch, until the day given. */
  lateList?: { promo: PromoId; until: number };
  /** Apply for a withholding agreement before every US fight, without asking. */
  cwaAlways?: boolean;
  /** A card at home asked for in a pitch: the next one in the country, until the day given. */
  homeAsk?: { promo: PromoId; until: number };
  /** A main event at home asked of the promotion (career/homenight.ts): when, the answer, and the card. */
  homeNight?: { day: number; due: number; outcome?: "yes" | "later" | "no" | "off"; ev?: string; was?: { city: string; country: string; venue: string } };
  /** The day the manager first said the promotion would listen. */
  homeTip?: number;
  /** On next summer's Contender Series list after a pitch, or Dana White's word after a win without a contract. */
  dwcsList?: number;
  dwcsNote?: { season: number; need: "finish" | "dominance"; wins: number };
  /** Put forward for Road to UFC (the year). */
  rtuNom?: number;
  /** An amateur championship place: the bracket, when asked, and the answer. */
  champ?: { id: string; day: number; yes?: boolean; cost?: number };
  /** Committed to one federation for the year's world championships. */
  fed?: { year: number; fed: "immaf" | "gamma" };
  /** A division asked for in a pitch: the move follows the signing. */
  divAsk?: DivisionId;
  /** Predictions made to the press, and whether they came back (career/pressbook.ts). */
  said?: SaidClaim[];
  /** What the reporters remember: an answer each, by name (career/pressbook.ts). */
  press?: PressMemo[];
  /** The opponent's answer to what was said in a session, due on a day (career/pressbook.ts). */
  replyDue?: { session: string; day: number };
}

/** A prediction to the press: the claim (win, fin:2, ko:1, sub:1), the words, and what came of it. */
export interface SaidClaim {
  bout: string;
  claim: string;
  text: string;
  day: number;
  /** Thrown back (a miss) or praised (a hit): asked about once. */
  back?: boolean;
}

/** A reporter's memory of an answer. */
export interface PressMemo {
  who: string;
  q: string;
  a: string;
  tone: AnswerTone;
  day: number;
  ev?: string;
  /** Asked about again already. */
  used?: boolean;
}

export interface Rivalry {
  heat: number;
  since: number;
  last: number;
  notes: { day: number; text: string }[];
  /** The most heat it ever had: a real rivalry (40 or more) is kept once it cools, as history. */
  peak?: number;
}

/** The broadcast booth: the promotion, the standing with the producers, the calls made on air. */
export interface Booth {
  promo: PromoId;
  since: number;
  /** 0..100: the producers' opinion. Below 20 the seat goes to someone else. */
  rating: number;
  fee: number;
  calls: number;
  right: number;
  /** The cards already asked about (the last few). */
  asked: string[];
  /** The calls waiting on a result, by bout: "a:fin", "b:dec". */
  picks: Record<string, string>;
}

export interface Moment {
  day: number;
  kind: "callout" | "talk" | "press" | "faceoff" | "life" | "reply";
  text: string;
  with?: string;
}

export type MediaKind = "presser" | "mediaday" | "postfight";
export type AnswerTone = "respect" | "confident" | "trash" | "funny" | "deflect";

export interface MediaQuestion {
  who: string;
  outlet: string;
  q: string;
  /** `act`: something done, not said (a hand offered at the face-off), so nobody quotes it. */
  answers: { tone: AnswerTone; text: string; callout?: string; claim?: string; act?: boolean }[];
  picked?: number;
  /** The room's reaction, or the opponent's comeback, once answered. */
  reply?: string;
  /** A question about something said before: its answer isn't one to bring back in turn. */
  back?: boolean;
  /** Brought on by an answer (story/press.ts): the same reporter again, the opponent at the microphone, the face-off. */
  follow?: "again" | "opp" | "face";
}

export interface MediaSession {
  id: string;
  kind: MediaKind;
  fighter: string;
  bout: string;
  opp: string;
  day: number;
  questions: MediaQuestion[];
  /** What the opponent says in the session. */
  oppLines: string[];
  done: boolean;
  skipped?: boolean;
  /** The running effect of the answers. */
  pop: number;
  heat: number;
  prep: number;
  fine: number;
  scuffle?: boolean;
  /** Walked out before the questions were done (career/pressbook.ts). */
  walked?: boolean;
  /** How the room is with the fighter, 0-100, 50 at the start (story/press.ts). */
  room?: number;
  /** What the papers made of it the next morning. */
  heads?: { outlet: string; text: string }[];
  /** The inbox message that asked for it. */
  msg?: string;
  summary?: string;
}

export interface Agency {
  name: string;
  rep: number;
  cut: number;
  /** Agents: each takes on two more clients. */
  staff: number;
  scouting: string[];
  /** Specialists, level 0-3: a scout reads prospects, a matchmaking liaison opens doors, a lawyer writes better deals. */
  roles?: Partial<Record<StaffRole, number>>;
}

export type StaffRole = "scout" | "liaison" | "lawyer";

/** A pitch of a fighter to a promotion (career/pitching.ts). */
export interface PitchEntry {
  id: string;
  fighter: string;
  promo: PromoId;
  day: number;
  ask: PitchAskKind;
  answer: "contract" | "onefight" | "dwcs" | "rtu" | "late" | "home" | "opponent" | "notyet" | "no";
  note: string;
  /** Pitched with another client, or to several promotions at once. */
  with?: string;
  auction?: boolean;
}

export type PitchAskKind = "deal" | "onefight" | "weight" | "opponent" | "home" | "late" | "dwcs" | "rtu";

/** What a promotion is looking for this month (world/needs.ts). */
export interface PromoNeed {
  id: string;
  promo: PromoId;
  div: DivisionId;
  kind: "depth" | "local" | "finisher" | "prospect";
  /** How many. */
  n: number;
  why: string;
  /** The card behind it, and its country, for a local name. */
  ev?: string;
  country?: string;
  made: number;
  until: number;
  /** Heard early: only an agency with a matchmaking liaison sees it before it's public. */
  early?: number;
}

/** A promise to a client (career/promises.ts). */
export interface ClientPromise {
  id: string;
  fighter: string;
  kind: "ufc" | "title" | "active" | "bigger";
  made: number;
  due: number;
  /** Kept, broken, or still running. */
  state: "open" | "kept" | "broken";
  /** For "active": the fights to have by the day due. */
  target?: number;
  base?: number;
}

/** Another agency in the world, competing for the same fighters (world/agencies.ts). */
export interface RivalAgency {
  id: string;
  name: string;
  rep: number;
  /** Its home region, where it signs most. */
  region: string;
  founded: number;
}

export interface Career {
  mode: "fighter" | "manager";
  /** After retiring: a seat in a promotion's broadcast booth (career/booth.ts). */
  booth?: Booth;
  /** The coaches and specialists looking for work, refreshed monthly (career/people.ts). */
  staffMarket?: { day: number; pool: StaffMember[]; /** 2 from 4.4: the scale that reaches the high 90s. */ scale?: number };
  /** Missing in saves from before 4.3: Normal. */
  difficulty?: import("../career/difficulty").Difficulty;
  /** What the film room has found on other fighters, by fighter id (career/intel.ts). */
  intel?: Record<string, import("../career/intel").Intel>;
  /** Tapes watched this week. */
  film?: { week: number; used: number };
  /** The game plan's grade after each of your fights, by bout id. */
  grades?: Record<string, import("../career/intel").PlanGrade>;
  /** Why each of your last fights went the way it did, by bout id (career/why.ts). */
  whys?: Record<string, import("../career/why").WhyLine[]>;
  name: string;
  fighters: string[];
  money: number;
  ledger: LedgerEntry[];
  monthly: { m: string; inc: number; out: number; bal: number }[];
  agency?: Agency;
  fc: Record<string, FighterCareer>;
  fightOffers: FightOffer[];
  contractOffers: ContractOffer[];
  sponsors: SponsorDeal[];
  living: number;
  /** How the fighter lives: the monthly budget's choice (career/grind.ts). */
  lifestyle?: import("../career/grind").Lifestyle;
  /** Money borrowed, paid back monthly (career/grind.ts). */
  debt?: { left: number; pay: number; /** The bank's repayment plan (career/bank.ts): no overdraft until it's paid. */ plan?: boolean };
  /** The account and its limit (career/bank.ts): month-ends in a row past it, when the bank last wrote, a purse it waits for, a bankruptcy. */
  bank?: { past: number; told?: number; wait?: number; broke?: { day: number; until: number } };
  /** Advances on purses, repaid from them (career/grind.ts). */
  advances?: { bout: string; fighter: string; due: number }[];
  pitches: { fighter: string; day: number; ok: boolean }[];
  /** An agency's meetings with fighters it wants, the latest last (career/signing.ts). */
  sittings?: import("../career/signing").Sitting[];
  retiredAt?: number;
  /** The game day the career was last exported to a file. */
  lastExport?: number;
  /** The guided first camp (career/guide.ts): the fighter, the fight it follows, the steps done. */
  guide?: import("../career/guide").Guide;
  /** Money in the markets (career/business.ts): the balance, what went in, last month's move. */
  invest?: { balance: number; paidIn: number; last: number };
  achievements: { id: string; day: number; fighter: string }[];
  pendingUfcOffer?: string;
  retiredFighter?: string;
  /** Coach mode: the retired fighter's gym and protégé (career/modes.ts). */
  coach?: { gym: string; protege: string; since: number; marks?: string[] };
  /** Promoter mode: the promotion owned, the ticket price (x the usual), the books. */
  promoter?: { id: PromoId; since: number; price: number; profit: number; events: number; paid: number; /** Each card's books, the latest last. */ log?: (import("../career/modes").CardBooks & { ev: string; price: number })[] };
  /** A challenge chosen at the start, and how it ended. */
  challenge?: { id: "hardcore" | "belts" | "noscene"; since: number; done?: { day: number; ok: boolean } };
  challengeBelts?: PromoId[];
  /** Exhibitions offered to the retired fighter (world/specialcards.ts). */
  exhibitions?: { day: number; opp: string; purse: number; res?: "W" | "L" | "D" }[];
  /** Press conferences, media days and post-fight pressers, the latest last. */
  media?: MediaSession[];
  /** Pitches of fighters to promotions, the latest last (career/pitching.ts). */
  pitchLog?: PitchEntry[];
  /** The agency's own relationship with each promotion's matchmakers, 0-100 (50 when missing). */
  ties?: Partial<Record<PromoId, number>>;
  /** Promises to clients. */
  promises?: ClientPromise[];
  /** International Fight Week in Las Vegas: the year, the week, the meetings left. */
  ifw?: { year: number; from: number; to: number; going?: boolean; meetings: number };
  /** How often the unexpected happens (Settings): calm, normal (missing) or chaos. */
  twists?: "calm" | "normal" | "chaos";
  /** Before version 6: the team answers media days and face-offs. Now one of the habits below. */
  teamMedia?: boolean;
  /** What's answered the same way every time, by question (career/habits.ts). */
  routine?: Record<string, string>;
  /** Fighters the player follows (career/follow.ts): their fights on Home, in News and after a skip. */
  follow?: string[];
  /** The conversations: who wants a word, what was said, what people remember (story/engine.ts). */
  talks?: import("../story/types").Talks;
  /** Where you stood when Continue was last pressed: Today tells what's new since (career/since.ts). */
  since?: import("../career/since").Since;
}

/** A storyline between two of the world's fighters (world/stories.ts). */
export type StoryKind = "rematch" | "trilogy" | "grudge";
export interface Story {
  a: string;
  b: string;
  kind: StoryKind;
  promo: PromoId;
  why: string;
  since: number;
  /** The bout that settles it, once booked. */
  booked?: string;
  done?: boolean;
}

/** A year-end award (world/awards.ts). */
export type AwardKind = "fighter" | "fight" | "ko" | "sub" | "upset" | "newcomer";
export interface Award {
  year: number;
  promo: PromoId;
  kind: AwardKind;
  fighters: string[];
  bout?: string;
  why: string;
}

/** A change made in the data editor (world/editor.ts): a fighter's or a gym's fields and their new values. */
export interface Edit {
  k: "fighter" | "gym";
  id: string;
  set: Record<string, string | number>;
  /** What stood there before the first change, exactly: what "Put back" puts back (5.0; older changes have none). */
  was?: Record<string, string | number>;
  /** The best overall ever reached, from before the attributes were changed. */
  best?: number;
}

export interface World {
  v: number;
  id: string;
  name: string;
  created: number;
  seed: number;
  /** The first day of named referees and judges (world/officials.ts): fights before it had judges drawn at random. */
  offSince?: number;
  rng: number;
  day: number;
  start: number;
  fighters: Record<string, Fighter>;
  bouts: Record<string, Bout>;
  events: Record<string, MMAEvent>;
  promos: Record<string, PromoState>;
  gyms: Record<string, Gym>;
  news: News[];
  /** How many of them are older ones kept for good, at the last clear-out (world/core.ts trimNews). */
  newsOld?: number;
  inbox: Message[];
  career: Career;
  ids: Record<string, number>;
  p4p: string[];
  hof: { fighter: string; year: number }[];
  /** The top of the all-time list, and since when (world/legacy.ts goatWatch). */
  goat?: { id: string; since: number };
  /** Who holds each all-time record ("ufc:wins"), so a broken one makes the news once (world/legacy.ts). */
  recordBook?: Record<string, { who: string; v: number }>;
  /** The elite rooms were filled with the world's own prospects (world/gymfill.ts). */
  gymFill?: number;
  /** What went wrong in the game's own code, so it can be put right (core/faults.ts). */
  faults?: Fault[];
  /** The PFL has become MVP in this world (world/rebrand.ts): the news told, the cards renamed. */
  mvp?: number;
  /** Year-end awards, every January for the year gone (world/awards.ts). */
  awards: Award[];
  /** Open and recent storylines between the world's fighters. */
  stories?: Story[];
  /** Road to UFC's brackets, this season's and the last two. */
  rtu?: RtuBracket[];
  /** The sport's changes: the era, rules, promotions rising and falling, the timeline (world/history.ts). */
  hist?: WorldRules;
  /** Grand Prix tournaments, this year's and the last few. */
  gp?: GpBracket[];
  /** The amateur championships' brackets, this year's and last year's (world/championships.ts). */
  am?: AmBracket[];
  /** Amateur rankings, circuit by circuit, and the last month's for the arrows (world/amateur.ts). */
  amRanks?: Partial<Record<PromoId, Partial<Record<DivisionId, string[]>>>>;
  amPrev?: Partial<Record<PromoId, Partial<Record<DivisionId, string[]>>>>;
  /** The amateur ranking rules the lists were made by (3: the record first, with the professional head to head). */
  amRankV?: number;
  /** The Fight IQ styles were given to the real fighters known for them (1). */
  iqv?: number;
  /** The heavyweights were given weights of their own (1): before, they all walked near 248 lb (world/heavies.ts). */
  hwv?: number;
  /** Everyone's techniques brought up to their level (world/knowhow.ts), once. */
  khv?: number;
  /** The archiving rules the old bouts were trimmed by (1: lines, ranks and leanings off ordinary fights after two years). */
  arch?: number;
  /** The passes an older save goes through once when it's opened (world/create.ts, repair): 1 the venues, the rankings' open places, a gym set right. */
  fixv?: number;
  /** The data editor's changes in this career, for saving as a data pack (world/editor.ts). */
  edits?: Edit[];
  /** What the promotions are looking for (world/needs.ts). */
  needs?: PromoNeed[];
  /** The other agencies (world/agencies.ts). */
  agencies?: RivalAgency[];
  /** The rules as the promotions have changed them (world/shifts.ts): the UFC bonus, how often fighters are tested. */
  rules?: { year: number; bonus?: number; testing?: number };
  /** Fighters whose state changed since the indexes were built. */
  stamp: number;
  /** Bumped when rosters change (touchRoster): the roster index follows it. */
  rstamp?: number;
  /** Events not yet held, soonest first. */
  upcoming: string[];
}
