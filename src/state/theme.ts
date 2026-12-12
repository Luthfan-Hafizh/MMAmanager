// Day or Night. The website starts in Day; the installed app and the PC game start in Night,
// as games do. Either way the player's own choice in Settings wins once made. And the colours:
// the usual green and red, or a palette that reads the same for colour-blind eyes.

import { installed } from "./app";

const KEY = "mmam:theme";
export type Theme = "light" | "dark";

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

export function theme(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    if (t === "light" || t === "dark") return t;
  } catch {
    /* private mode */
  }
  return installed() ? "dark" : "light";
}

export function showTheme(t: Theme): void {
  if (t === "light") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

export function setTheme(t: Theme): void {
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* private mode: this session only */
  }
  showTheme(t);
}
