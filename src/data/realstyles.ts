// Real fighters whose way of fighting has a style of its own that the numbers can't find: the
// broken rhythm, the one-punch counter, the crucifix. Applied when the world is made
// (world/real.ts) and once to a save made before these styles (world/create.ts repair). The
// thinking styles have their own list (data/iqstyles.ts).

import type { GrappleStyle, StrikeStyle, WrestleStyle } from "./fightstyles";

export const REAL_STYLES: Record<string, { s?: StrikeStyle; w?: WrestleStyle; g?: GrappleStyle }> = {
  // The unorthodox: nothing comes from where it's expected.
  "ufc-yair-rodriguez": { s: "unorthodox" },
  "ufc-jiri-prochazka": { s: "unorthodox" },
  "ufc-brandon-royval": { s: "unorthodox" },
  // The broken rhythm.
  "ufc-sean-omalley": { s: "rhythm" },
  // The showmen.
  "ufc-kevin-holland": { s: "showman" },
  "ufc-paddy-pimblett": { s: "showman" },
  // The straight shot, from either stance.
  "ufc-conor-mcgregor": { s: "straight" },
  "ufc-leon-edwards": { s: "straight" },
  "ufc-jack-della-maddalena": { s: "straight" },
  // The one-punch counter.
  "ufc-alex-pereira": { s: "powerCounter" },
  "ufc-carlos-prates": { s: "nakmuay" },
  "ufc-derrick-lewis": { s: "powerCounter" },
  // Calf kicks, walking forward.
  "ufc-justin-gaethje": { s: "calfPressure" },
  "ufc-dan-hooker": { s: "calfPressure" },
  // The storm at the bell.
  "ufc-jalin-turner": { s: "fastStart" },
  "ufc-johnny-walker": { s: "fastStart" },
  // Once they're hurt, it's over.
  "ufc-khalil-rountree-jr": { s: "finisher" },
  "ufc-tai-tuivasa": { s: "finisher" },
  "ufc-volkan-oezdemir": { s: "finisher" },
  // The knee waiting for the shot.
  "ufc-rafael-fiziev": { w: "kneeShot" },
  // The slam.
  // Walks forward and takes it down: a pressure fighter, not a counter-puncher waiting on the feet.
  "ufc-khamzat-chimaev": { s: "pressure", w: "slam" },
  "ufc-curtis-blaydes": { w: "slam" },
  // The pace: shot after shot, round after round.
  "ufc-merab-dvalishvili": { w: "pacePusher" },
  // The judo finish.
  "ufc-kayla-harrison": { g: "judoFinisher" },
  // The guard pull.
  "ufc-charles-oliveira": { g: "guardPuller" },
  "ufc-brian-ortega": { g: "guardPuller" },
  // Heavy top pressure: on top, the opponent stays there.
  "ufc-sean-brady": { g: "smother" },
  // The crucifix.
  "ufc-jon-jones": { g: "crucifix" },
};
