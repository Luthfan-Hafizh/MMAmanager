// The way onto ONE's main roster for one of the player's own: a run on Friday Fights
// (world/oneseries.ts has the rule), then the contract, what it pays and where it leads.

import { clamp, money } from "../core/util";
import type { Bout, Fighter, MMAEvent, World } from "../model/types";
import { addNews, fullName, touch } from "../world/core";
import { mainDeal, oneRun } from "../world/oneseries";
import { youOr } from "./clientwords";
import { notify } from "./inbox";

/** Won on the night: the deal starts at once. */
export function wonMainRoster(w: World, f: Fighter, b: Bout, ev: MMAEvent): void {
  const old = f.contract;
  if (!old) return;
  const run = oneRun(w, f);
  f.contract = mainDeal(old, w.day);
  const c = f.contract;
  f.pop = clamp(f.pop + 4, 0, 100);
  f.morale = clamp(f.morale + 8, 0, 100);
  const finish = b.res?.method !== "DEC";
  notify(w, {
    kind: "contract",
    fighter: f.id,
    from: "ONE matchmaker",
    subject: "The main roster: a contract won in the ring",
    body: `${run >= 2 ? `${run === 2 ? "Two" : run === 3 ? "Three" : run} in a row on Friday Fights${finish ? ", and nobody needed the judges tonight" : ""}` : "One round was enough"}. That's what the series is for. ${youOr(w, f)} ${w.career.mode === "fighter" ? "have" : "has"} a contract on ONE's main roster from tonight: four fights, ${money(c.show)} to show and the same again to win. No more Friday Fights. The next ones are on ONE Fight Night, ONE SAMURAI and the numbered cards, against the ranked.`,
    facts: [
      { k: "The contract", v: `4 fights, worth ${money((c.show + c.win) * 4)} if you win them all`, tone: "good" },
      { k: "Before", v: `${money(old.show)} to show, ${money(old.win)} to win` },
      { k: "The cards", v: "Fight Night, SAMURAI, The Inner Circle once ranked, and the numbered shows" },
      { k: "The rest", v: "About three and a half months between fights, as everywhere on the main roster" },
    ],
  });
  addNews(w, { kind: "signing", promo: "one", ev: ev.id, fighters: [f.id], big: true, text: `${fullName(f)} wins a US$100,000 main-roster contract on ${ev.name}.` });
  touch(w);
}

/** What a fighter on a Friday Fights deal still needs for the main roster, for a page to tell. */
export function wayUp(w: World, f: Fighter): string | null {
  if (!f.contract?.friday || f.promo !== "one") return null;
  const run = oneRun(w, f);
  return run === 0
    ? "Win two in a row with a finish in the second, or three any way: that's the main roster and a US$100,000 contract."
    : run === 1
    ? "One win on the run. Finish the next one and the main roster's US$100,000 contract comes with it; on the cards, it takes one more."
    : "Two in a row. The next win, any way it comes, is the main roster and a US$100,000 contract.";
}
