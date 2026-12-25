// Difficulty: kept with the career, and what it changes beyond the starting money. The easier
// it is, the more the camp does for you; the harder, the more you have to find out yourself and
// the more a game plan decides the fight (engine/planfit.ts).

import type { World } from "../model/types";

export type Difficulty = "easy" | "normal" | "hard" | "veryhard";

export const DIFFICULTY_NAMES: Record<Difficulty, string> = { easy: "Easy", normal: "Normal", hard: "Hard", veryhard: "Very hard" };

export const DIFFICULTY_DESC: Record<Difficulty, string> = {
  easy: "More money and talent. The camp builds the game plan, the odds show what works, the corner fixes the plan between rounds.",
  normal: "The camp suggests a plan and shows the odds; the corner advises, you decide.",
  hard: "Less money. No plan made for you, no odds and no peek at the opponent's plan: watch the tape or pay a scout, and build the plan yourself. A plan decides more.",
  veryhard: "Hard, and an opponent's attributes are ranges until you study the tape, the scout's report counts double, and opponents study you: fight the same way every time and they'll be ready.",
};

export interface Assists {
  /** The camp starts from a plan built for this opponent (otherwise from your own style). */
  autoPlan: boolean;
  /** The Suggest button on the plan. */
  suggest: boolean;
  /** "The odds": the plan tried in simulated fights. */
  odds: boolean;
  /** The opponent's likely plan in the scouting report. */
  likely: boolean;
  /** The corner's tips can be used with one click; on Easy they're used for you. */
  cornerTips: boolean;
  autoCorner: boolean;
  /** The opponent's attributes shown as ranges until studied. */
  fog: boolean;
  /** Opponents prepare for the way you fight. */
  aiPrep: boolean;
  /** How much the game plan moves a fight, on top of what it already does (engine/planfit.ts). */
  impact: number;
  /** Tapes a week in the film room. */
  tapes: number;
}

export const ASSISTS: Record<Difficulty, Assists> = {
  easy: { autoPlan: true, suggest: true, odds: true, likely: true, cornerTips: true, autoCorner: true, fog: false, aiPrep: false, impact: 0.8, tapes: 5 },
  normal: { autoPlan: true, suggest: true, odds: true, likely: true, cornerTips: true, autoCorner: false, fog: false, aiPrep: false, impact: 1, tapes: 4 },
  hard: { autoPlan: false, suggest: false, odds: false, likely: false, cornerTips: false, autoCorner: false, fog: false, aiPrep: false, impact: 1.3, tapes: 3 },
  veryhard: { autoPlan: false, suggest: false, odds: false, likely: false, cornerTips: false, autoCorner: false, fog: true, aiPrep: true, impact: 1.55, tapes: 3 },
};

export function difficultyOf(w: World): Difficulty {
  return w.career.difficulty ?? "normal";
}

export function assists(w: World): Assists {
  return ASSISTS[difficultyOf(w)];
}

/** Hard or Very hard: the study-the-opponent game is on. */
export function studyGame(w: World): boolean {
  const d = difficultyOf(w);
  return d === "hard" || d === "veryhard";
}

/** What the difficulty changes in the career itself, beyond the help in the camp (game numbers). */
export interface Levers {
  /** Purses and the pay in contract offers. */
  purse: number;
  /** Living costs, the team's wages, camps. */
  cost: number;
  /** Injuries in training during a camp. */
  campInjury: number;
  /** The first pro fights against weaker opponents. */
  easyStart: number;
  /** Promotions test a prospect early: a step up in about half the first eight pro fights. */
  testEarly: boolean;
  /** Contract offers: fights more, and pay on top of the purse lever. */
  contractFights: number;
  contractPay: number;
  /** A promotion cuts a fighter after two losses in a row (champions and the top five aside). */
  cutAfterTwo: boolean;
  /** Years the decline starts later (+) or earlier (-). */
  ageShift: number;
  /** A cheap nutritionist on the team from the start. */
  cheapNutritionist: boolean;
}

export const LEVERS: Record<Difficulty, Levers> = {
  easy: { purse: 1.15, cost: 0.85, campInjury: 0.75, easyStart: 5, testEarly: false, contractFights: 1, contractPay: 1.05, cutAfterTwo: false, ageShift: 1, cheapNutritionist: true },
  normal: { purse: 1, cost: 1, campInjury: 1, easyStart: 0, testEarly: false, contractFights: 0, contractPay: 1, cutAfterTwo: false, ageShift: 0, cheapNutritionist: false },
  hard: { purse: 0.9, cost: 1.1, campInjury: 1.15, easyStart: 0, testEarly: false, contractFights: 0, contractPay: 1, cutAfterTwo: false, ageShift: 0, cheapNutritionist: false },
  veryhard: { purse: 0.85, cost: 1.15, campInjury: 1.3, easyStart: 0, testEarly: true, contractFights: 0, contractPay: 1, cutAfterTwo: true, ageShift: -1, cheapNutritionist: false },
};

export function levers(w: World): Levers {
  return LEVERS[difficultyOf(w)];
}

/** What the camp does for you, and what the other side knows: the first half of the same table. */
export const HELP_ROWS: { k: string; v: Record<Difficulty, string> }[] = [
  { k: "The fight plan", v: { easy: "Built for you", normal: "Suggested", hard: "Yours to build", veryhard: "Yours to build" } },
  { k: "What a plan would do", v: { easy: "The odds are shown", normal: "The odds are shown", hard: "Hidden", veryhard: "Hidden" } },
  { k: "Between rounds", v: { easy: "The corner fixes the plan", normal: "Tips, one press each", hard: "Tips in words", veryhard: "Tips in words" } },
  { k: "The opponent", v: { easy: "Known, and the likely plan", normal: "Known, and the likely plan", hard: "Known, but not the plan", veryhard: "Ranges, until you study the tape" } },
  { k: "Their homework on you", v: { easy: "None", normal: "None", hard: "None", veryhard: "They learn your habits" } },
  { k: "Tapes a week", v: { easy: "5", normal: "4", hard: "3", veryhard: "3" } },
  { k: "How much a plan decides", v: { easy: "x0.8", normal: "x1", hard: "x1.3", veryhard: "x1.55" } },
];

/** The table New Career shows under the choice: one row a lever, a cell a difficulty. */
export const LEVER_ROWS: { k: string; v: Record<Difficulty, string> }[] = [
  { k: "Purses", v: { easy: "+15%", normal: "-", hard: "-10%", veryhard: "-15%" } },
  { k: "Living, staff, camps", v: { easy: "-15%", normal: "-", hard: "+10%", veryhard: "+15%" } },
  { k: "Injuries in camp", v: { easy: "x0.75", normal: "-", hard: "x1.15", veryhard: "x1.3" } },
  { k: "Matchmaking", v: { easy: "First five fights against weaker opponents", normal: "-", hard: "-", veryhard: "Promotions test prospects early" } },
  { k: "Contracts", v: { easy: "One more fight, +5% pay", normal: "-", hard: "-", veryhard: "Cut after two losses in a row" } },
  { k: "Ageing", v: { easy: "The decline starts a year later", normal: "-", hard: "-", veryhard: "A year earlier" } },
  { k: "The team", v: { easy: "A cheap nutritionist", normal: "-", hard: "-", veryhard: "-" } },
  { k: "Close decisions", v: { easy: "Fair", normal: "Fair", hard: "Fair", veryhard: "Fair" } },
];

/** The player's fighters carry the ageing lever (world/development.ts reads it); kept in step daily. */
export function syncAgeing(w: World): void {
  const s = levers(w).ageShift;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (!f) continue;
    if (s) f.ageShift = s;
    else delete f.ageShift;
  }
}
