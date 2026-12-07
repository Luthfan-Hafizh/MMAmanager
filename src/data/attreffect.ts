// What a point of each attribute changes in a fight, said plainly: for the attribute editor
// on the New Career screens. "Up" is what a higher number does; a lower number does the opposite.

import type { AttrKey } from "../model/attributes";

export const FIGHT_EFFECT: Record<AttrKey, string> = {
  boxing: "punches land more often, and combinations come cleaner",
  kicks: "low, body and head kicks land more often",
  clinchStrikes: "knees and elbows in the clinch land more often",
  groundStrikes: "more ground and pound lands from on top",
  power: "every clean shot hurts more: more knockdowns and knockouts",
  counters: "more shots caught on the way in and returned",
  strikeDef: "fewer punches and kicks land on you",
  footwork: "you choose the range more often, and get off the fence faster",
  takedowns: "more of your shots finish",
  tdd: "more of their shots stuffed, and you get up faster",
  clinchControl: "you win more of the clinch and the fence work",
  topControl: "you stay on top longer once you're there",
  passing: "you get past the guard to better positions more often",
  bottomGame: "more sweeps and threats from your back, fewer bad positions",
  subs: "more submission attempts, and more of them finish",
  subDef: "fewer submissions catch you, and you escape more of them",
  scrambles: "you win more of the scrambles after a shot or a sweep",
  strength: "you win more of the grappling exchanges and the clinch",
  speed: "your shots land before theirs, and you slip more",
  cardio: "you keep your pace into the late rounds",
  chin: "head shots that land knock you down less often",
  recovery: "more energy back between rounds, and you shake off a hurt faster",
  toughness: "body shots and leg kicks cost you less",
  fightIQ: "better reads: the game plan and the corner's changes work better",
  composure: "you stay calm when hurt or behind, and fight to the plan",
  aggression: "you press and throw more, and give up more counters",
  discipline: "you stick to the plan and make fewer mistakes when it gets wild",
  heart: "you keep fighting when hurt, and come back in fights more often",
  workRate: "more output: more shots, more attempts, more rounds won on volume",
};
