// The game's three colour schemes (ui/css/base.css): Night, a slate room; Gym, warm charcoal in a
// wine-red frame; and Day. It starts in Night, as games do, and the player's own choice in Settings
// wins once made. And the colours: the usual green and red, or a palette that reads the same for
// colour-blind eyes.

const KEY = "mmam:skin";
/** Up to 5.0 there were two, "light" and "dark": who had picked Day keeps it. */
const OLD = "mmam:theme";
export type Skin = "night" | "gym" | "day";

/** Each scheme as Settings names it, with the colour of its frame for the window's own edge. */
export const SKINS: { v: Skin; name: string; say: string; frame: string }[] = [
  { v: "night", name: "Night", say: "Slate blue all over: no black, no white, easy on the eyes for an evening.", frame: "#111726" },
  { v: "gym", name: "Gym", say: "Warm charcoal in a wine-red frame, with the headings in sand.", frame: "#2a1417" },
  { v: "day", name: "Day", say: "Light panels on blue-grey, for a bright room.", frame: "#25334c" },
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
    if (localStorage.getItem(OLD) === "light") return "day";
  } catch {
    /* private mode */
  }
  return "night";
}

export function showSkin(s: Skin): void {
  const root = document.documentElement.dataset;
  if (s === "day") delete root.theme;
  else root.theme = "dark";
  if (s === "gym") root.skin = "gym";
  else delete root.skin;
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
