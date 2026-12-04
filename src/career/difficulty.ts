// Difficulty: kept with the career, and what it changes beyond the starting money. The easier
// it is, the more the camp does for you; the harder, the more you have to find out yourself and
// the more a game plan decides the fight (engine/planfit.ts).

import type { World } from "../model/types";

export type Difficulty = "easy" | "normal" | "hard" | "veryhard";

export const DIFFICULTY_NAMES: Record<Difficulty, string> = { easy: "Easy", normal: "Normal", hard: "Hard", veryhard: "Very hard" };

export const DIFFICULTY_DESC: Record<Difficulty, string> = {
  easy: "More money and talent. The camp builds the game plan, the odds show what works, the corner fixes the plan between rounds.",
  normal: "The camp suggests a plan and shows the odds; the corner advises, you decide.",
  hard: "Less money. No plan made for you, no odds and no peek at his plan: watch the tape, fill in the scouting sheet, build the plan. A plan decides more.",
  veryhard: "Hard, and his attributes are ranges until you study him, the scouting sheet counts double, and opponents study you: fight the same way every time and they'll be ready.",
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
