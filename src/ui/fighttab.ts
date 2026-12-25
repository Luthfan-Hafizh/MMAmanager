// The fight's four steps (ui/pages/NextFight.tsx): the camp, the opponent, the game plan and fight
// week. The step is part of the address, so the row of pages on top can lead to each; with none in
// the address it's the one open last.

import type { Fighter, World } from "../model/types";

/** The page of a fighter's fight: each client has one of their own. */
export const fightPage = (w: World, f: Fighter): string => (w.career.fighters.length > 1 ? `/fight/${f.id}` : "/fight");

export type FightTab = "camp" | "opponent" | "plan" | "week";

export const FIGHT_TABS: { id: FightTab; label: string; keys: string }[] = [
  { id: "camp", label: "Camp", keys: "next fight camp weeks partners weight cut" },
  { id: "opponent", label: "Opponent", keys: "next fight opponent scout report tape film" },
  { id: "plan", label: "Game plan", keys: "next fight game plan style range ground" },
  { id: "week", label: "Fight week", keys: "next fight week weigh-in scale face-off walkout" },
];

const KEY = "mmam:nf-tab";
const known = (t: string | null): t is FightTab => FIGHT_TABS.some((x) => x.id === t);

export function fightTab(query: URLSearchParams): FightTab {
  const asked = query.get("tab");
  if (known(asked)) return asked;
  try {
    const t = sessionStorage.getItem(KEY);
    return known(t) ? t : "camp";
  } catch {
    return "camp";
  }
}

export function keepFightTab(t: FightTab): void {
  try {
    sessionStorage.setItem(KEY, t);
  } catch {
    /* private mode */
  }
}
