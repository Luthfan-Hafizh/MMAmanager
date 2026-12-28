// The game's six colour schemes (ui/css/base.css): Charcoal, the room it opens in since 6.0; Night, the
// slate blue of 5.1; Deep, Volt and Gym, three more for after dark; and Day. The player's own choice in
// Settings (on the title screen too) wins once made. And the colours for good and bad: the usual green
// and red, or a palette that reads the same for colour-blind eyes.

const KEY = "mmam:scheme";
/** 5.1 had three, Night the one it opened in: who had picked Gym or Day keeps it, the dark one is Charcoal now. */
const OLD = "mmam:skin";
/** Up to 5.0 there were two, "light" and "dark": who had picked the light one gets Day. */
const OLDER = "mmam:theme";
export type Skin = "charcoal" | "night" | "deep" | "volt" | "gym" | "day";

/** Each scheme as Settings names it, with the colour of its frame for the window's own edge. */
export const SKINS: { v: Skin; name: string; say: string; frame: string }[] = [
  { v: "charcoal", name: "Charcoal", say: "Near black and bone, with one red: you, the fight, and where the days go next.", frame: "#0b0b0d" },
  { v: "night", name: "Night", say: "Slate blue all over, blue to press, red for you.", frame: "#111726" },
  { v: "deep", name: "Deep", say: "Deep water, with mint for what's next.", frame: "#051926" },
  { v: "volt", name: "Volt", say: "Graphite, and one electric yellow.", frame: "#161815" },
  { v: "gym", name: "Gym", say: "Warm brown in a wine-red frame, with sand for what's next.", frame: "#261415" },
  { v: "day", name: "Day", say: "Light panels and a navy menu, for a bright room.", frame: "#1a283c" },
];

const COLOURS = "mmam:colours";
export type Colours = "usual" | "cb";

export function colours(): Colours {
  try {
    return localStorage.getItem(COLOURS) === "cb" ? "cb" : "usual";
  } catch {
    return "usual";
  }
}

export function showColours(c: Colours): void {
  if (c === "cb") document.documentElement.dataset.cb = "";
  else delete document.documentElement.dataset.cb;
}

export function setColours(c: Colours): void {
  try {
    localStorage.setItem(COLOURS, c);
  } catch {
    /* private mode: this session only */
  }
  showColours(c);
}

export function skin(): Skin {
  try {
    const s = localStorage.getItem(KEY);
    if (SKINS.some((x) => x.v === s)) return s as Skin;
    const was = localStorage.getItem(OLD);
    if (was === "gym" || was === "day") return was;
    if (!was && localStorage.getItem(OLDER) === "light") return "day";
  } catch {
    /* private mode */
  }
  return "charcoal";
}

export function showSkin(s: Skin): void {
  const root = document.documentElement.dataset;
  if (s === "day") delete root.theme;
  else root.theme = "dark";
  root.skin = s;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", SKINS.find((x) => x.v === s)!.frame);
}

export function setSkin(s: Skin): void {
  try {
    localStorage.setItem(KEY, s);
  } catch {
    /* private mode: this session only */
  }
  showSkin(s);
}
