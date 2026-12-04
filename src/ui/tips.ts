// Tips for the loading screen: one shows under the spinner while a world is built or loaded.
export const TIPS = [
  "Continue moves the week on and stops for anything that needs you. Ctrl+Space does it from any page.",
  "The Skip menu jumps to fight week or months ahead, and stops on every decision.",
  "A fighter who cuts too much weight gasses early. Watch the walking weight in camp.",
  "Sparring partners who fight like the next opponent make the camp count.",
  "Big favourites lose more often than people think. Odds are a story, not a result.",
  "Play to the crowd on the walkout: win or lose, the fans remember it.",
  "Two losses to the same fighter make a nemesis. Beating them later is worth more.",
  "Three finishes with the same move give it a name: your signature finish.",
  "Between rounds, the towel saves a fighter for another night. A TKO loss heals; brain damage doesn't.",
  "The PFL runs a $1M Grand Prix in even years, ONE its World Grand Prix in odd years.",
  "In the inbox, the keys 1, 2 and 3 answer a decision.",
  "Export the save now and then: a copy on your own disk is the safest backup.",
  "A robbed decision can be appealed. It rarely works, but it has.",
  "A reinvention at 32 can buy a veteran another title run.",
];

export function tipFor(seed: number): string {
  return TIPS[Math.abs(Math.floor(seed)) % TIPS.length];
}
