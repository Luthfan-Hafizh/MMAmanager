// ONE Championship's five event series. The other promotions run one kind of card, or two; ONE runs
// five, from the numbered shows down to Friday Fights every week, and which of them a fighter is on
// says where they stand. Its cards mix the sports: Muay Thai, kickboxing and submission grappling
// beside the MMA, which is the part the game plays. The order, the halls and the first numbers are
// ONE's own (onefc.com/events, December 2026; the results of 2026 on Wikipedia).

export type SeriesId = "numbered" | "fightnight" | "samurai" | "inner" | "friday";

export interface SeriesDef {
  id: SeriesId;
  /** The number goes after it: "ONE Friday Fights 184". */
  name: string;
  /** What it is among the five. */
  tier: string;
  /** How often, as a page says it. */
  often: string;
  /** One line on what it's for. */
  what: string;
  /** The fewest and the most MMA fights on a card. */
  fights: [number, number];
  /** How many belts at most, and how often one is on it at all. */
  belts: [most: number, chance: number];
  /** What a win here does for a name, against an ordinary ONE card. */
  stage: number;
  /** How far ahead the fights are made, in days. */
  lead: number;
}

export const ONE_SERIES: Record<SeriesId, SeriesDef> = {
  numbered: {
    id: "numbered", name: "ONE", tier: "Flagship tentpole", often: "Four a year",
    what: "The biggest nights: two or three world titles and the best-known names, in a different arena each time.",
    fights: [6, 7], belts: [3, 1], stage: 1.3, lead: 63,
  },
  fightnight: {
    id: "fightnight", name: "ONE Fight Night", tier: "Global monthly", often: "Once a month",
    what: "The main roster at Lumpinee in Bangkok, on a Saturday morning there and in prime time in America.",
    fights: [4, 5], belts: [1, 0.55], stage: 1, lead: 63,
  },
  samurai: {
    id: "samurai", name: "ONE SAMURAI", tier: "Regional flagship", often: "Once a month",
    what: "ONE's own series in Japan, in Tokyo, Yokohama and Kobe: Japan's fighters against the rest of the roster.",
    fights: [3, 4], belts: [1, 0.5], stage: 1, lead: 63,
  },
  inner: {
    id: "inner", name: "The Inner Circle", tier: "Premium weekly", often: "Friday nights, when there's MMA on it",
    what: "The late show at Lumpinee for ONE's members: one or two ranked fights, and now and then a world title.",
    fights: [1, 2], belts: [1, 0.3], stage: 0.9, lead: 42,
  },
  friday: {
    id: "friday", name: "ONE Friday Fights", tier: "Proving ground", often: "Every Friday",
    what: "Newcomers at Lumpinee, fighting for a place. A run of wins, or two with a finish, brings a US$100,000 contract on the main roster.",
    fights: [2, 3], belts: [0, 0], stage: 0.6, lead: 42,
  },
};

/** From the top down. */
export const SERIES_ORDER: SeriesId[] = ["numbered", "fightnight", "samurai", "inner", "friday"];

/** The overall a newcomer needs to go straight to ONE's main roster; under it the deal is for Friday Fights. */
export const ONE_MAIN = 64.5;
/** The share of ONE's roster that is on Friday Fights: its scouts sign newcomers to keep it there. */
export const FRIDAY_SHARE = 0.42;
/** What a Friday Fights deal pays against a main-roster one. */
export const FRIDAY_PAY = 0.55;
/** The days between fights on Friday Fights, where the next card is a week away. */
export const FRIDAY_GAP = 56;
/** A main-roster contract won on Friday Fights is worth this over its four fights, show and win. */
export const MAIN_DEAL = 100_000;
