// How strong each style's traits run, so that no style is simply better than the others of
// its kind: the trait values in fightstyles.ts times this. Written by the tuning script
// (scripts/tune-styles.ts), which plays every style of a kind against every other one and
// moves these until each sits within a few points of an even chance. A style missing here
// runs at 1. The screens show the balanced values (styleTraits), so what they say is what
// the fights use.

import type { StyleId } from "./fightstyles";

export const STYLE_BALANCE: Partial<Record<StyleId, number>> = {
  outBoxer: 1.443,
  pressure: 0.644,
  counter: 0.468,
  slugger: 1.46,
  dutch: 1.45,
  point: 0.709,
  flash: 1.335,
  khao: 0.595,
  femur: 1.245,
  volume: 0.988,
  brawler: 1.133,
  peekaboo: 0.881,
  boxerPuncher: 1.507,
  k1: 1.388,
  sniper: 0.884,
  tae: 1.374,
  mat: 0.83,
  sok: 0.931,
  bouk: 0.883,
  lak: 1.103,
  kyokushin: 0.655,
  sanda: 1.698,
  chain: 0.613,
  blast: 1.454,
  grinder: 0.56,
  scrambler: 1.655,
  pounder: 0.569,
  thrower: 0.763,
  rider: 0.447,
  wrestleBoxer: 1.151,
  clincher: 0.495,
  sprawl: 1.971,
  subHunter: 0.525,
  guard: 0.54,
  backTaker: 1.044,
  legLocker: 0.577,
  passer: 1.527,
  catchWrestler: 0.947,
  getup: 1.827,
};
