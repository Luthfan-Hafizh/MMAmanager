// Which news makes the front page (pages/News.tsx, Today, the strip over the World pages).

import { PROMOTIONS } from "../data/promotions";
import type { News as NewsItem, World } from "../model/types";

/**
 * A headline: your own fighters, your promotion, the UFC, the PFL and the Contender
 * Series, a regional title changing hands, and news of the sport itself. The rest
 * (an amateur main event, a local show's title) waits under "Every promotion".
 */
export function isHeadline(w: World, n: NewsItem): boolean {
  if (n.fighters?.some((id) => w.fighters[id]?.ctrl)) return true;
  if (!n.promo) return true;
  if (w.career.fighters.some((id) => w.fighters[id]?.promo === n.promo)) return true;
  const tier = PROMOTIONS[n.promo].tier;
  return tier === "major" || tier === "league" || tier === "tryout" || (tier === "regional" && n.kind === "title");
}
