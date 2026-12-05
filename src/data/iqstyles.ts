// Real fighters known for the thinking side of the game: the Fight IQ style they really fight
// with, in the slot it goes in. Applied when the world is made (world/real.ts) and once to a
// save made before these styles (world/create.ts repair).

import type { GrappleStyle, StrikeStyle, WrestleStyle } from "./fightstyles";

export interface IqStyle {
  s?: StrikeStyle;
  w?: WrestleStyle;
  g?: GrappleStyle;
  /** One line on how they think in a fight, for the fighter page. */
  line: string;
}

export const IQ_STYLES: Record<string, IqStyle> = {
  "ufc-petr-yan": { s: "adaptive", line: "Slow first rounds on purpose: by the third he knows the timing, and the fight is his." },
  "ufc-alexander-volkanovski": { s: "adaptive", line: "Changes the plan inside the fight: feints, reads, and the adjustment between rounds." },
  "ufc-dustin-poirier": { s: "adaptive", line: "Takes a round to see it, then sits down on the counters he found." },
  "ufc-ian-machado-garry": { s: "longShort", line: "Long when it's working long, short when it's working short: always at the range that wins." },
  "ufc-israel-adesanya": { s: "longShort", line: "Lays the range out, reads the reactions, and makes the opponent pay for every habit." },
  "ufc-cory-sandhagen": { s: "longShort", line: "Switches stance and range all fight: hard to read, quick to read you." },
  "ufc-stephen-thompson": { s: "distance", line: "Karate distance: lets them come into the counter he already set up." },
  "ufc-muslim-salikhov": { s: "sandaIQ", line: "Sanda patience: catches the kick and dumps the kicker." },
  "ufc-umar-nurmagomedov": { s: "adaptive", w: "timing", line: "Shoots under the punch, never into it: timed, not forced." },
  "ufc-arman-tsarukyan": { w: "timing", line: "Times his takedowns off the opponent's attacks." },
  "ufc-tom-aspinall": { w: "timing", line: "Sees the opening early and is on it before the other man knows." },
  "ufc-jon-jones": { w: "grips", line: "Wins the grips and the clinch first: everything after that is his." },
  "ufc-kayla-harrison": { w: "grips", line: "Judo grips: once she has her hands on you, you're going down." },
  "ufc-islam-makhachev": { g: "strategic", line: "Plays the score on the mat: holds when ahead, hunts the neck when he needs it." },
};
