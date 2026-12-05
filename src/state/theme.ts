// Day or Night. The website starts in Day; the installed app and the PC game start in Night,
// as games do. Either way the player's own choice in Settings wins once made.

import { installed } from "./app";

const KEY = "mmam:theme";
export type Theme = "light" | "dark";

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
