// Full screen, as a game on Steam: the whole monitor, no window or taskbar. Alt+Enter switches it
// any time; while it's on, Escape belongs to the game (closing menus) and holding Escape leaves.
// The installed app starts in full screen unless the player turned that off in Settings; the
// browser only allows it from a click or a key, so it comes on with the first one after launch.
// In the desktop game (desktop/) its window does all this itself, through the bridge.

import { useSyncExternalStore } from "react";
import { installed } from "./app";
import { desktop } from "./desktop";

const KEY = "mmam:fullscreen";

/** Whether the game can go full screen at all (not on an iPhone, for one). */
export const canFull = (): boolean => !!desktop() || (typeof document !== "undefined" && !!document.fullscreenEnabled);

export const isFull = (): boolean => desktop()?.full() ?? (typeof document !== "undefined" && !!document.fullscreenElement);

/** The player's choice: start in full screen. Unset: yes in the installed app, no in a tab. */
export function startFull(): boolean {
  const d = desktop();
  if (d) return d.startFull();
  try {
    const v = localStorage.getItem(KEY);
    if (v) return v === "on";
  } catch {
    /* private mode */
  }
  return installed();
}

export function setStartFull(on: boolean): void {
  const d = desktop();
  if (d) return d.setStartFull(on);
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* private mode */
  }
}

interface KeyboardLock {
  lock?(keys?: string[]): Promise<void>;
  unlock?(): void;
}
const keyboard = (): KeyboardLock | undefined => (navigator as { keyboard?: KeyboardLock }).keyboard;

export async function enterFull(): Promise<void> {
  const d = desktop();
  if (d) return d.setFull(true);
  if (!canFull() || isFull()) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    // Escape stays the game's: the browser shows "hold Esc to exit" instead.
    await keyboard()?.lock?.(["Escape"]).catch(() => {});
  } catch {
    /* refused: no click behind it, or the browser said no */
  }
}

export async function leaveFull(): Promise<void> {
  const d = desktop();
  if (d) return d.setFull(false);
  if (!isFull()) return;
  keyboard()?.unlock?.();
  await document.exitFullscreen().catch(() => {});
}

export const toggleFull = (): Promise<void> => (isFull() ? leaveFull() : enterFull());

export function useFull(): boolean {
  return useSyncExternalStore(
    (f) => {
      const d = desktop();
      if (d) return d.onFull(f);
      document.addEventListener("fullscreenchange", f);
      return () => document.removeEventListener("fullscreenchange", f);
    },
    isFull,
    () => false,
  );
}

export function startScreen(): void {
  // The desktop window opens as chosen, and takes Alt+Enter and F11 itself.
  if (desktop() || !canFull()) return;
  // Alt+Enter, as in most PC games.
  window.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.altKey && !e.ctrlKey && !e.metaKey && !e.repeat) {
      e.preventDefault();
      e.stopImmediatePropagation();
      void toggleFull();
    }
  }, true);
  document.addEventListener("fullscreenchange", () => {
    if (!isFull()) keyboard()?.unlock?.();
  });
  // Full screen with the first click or key after launch, when that's the choice.
  if (!startFull()) return;
  const first = (e: Event) => {
    if (e instanceof KeyboardEvent && (e.key === "Escape" || e.altKey)) return;
    window.removeEventListener("pointerdown", first, true);
    window.removeEventListener("keydown", first, true);
    void enterFull();
  };
  window.addEventListener("pointerdown", first, true);
  window.addEventListener("keydown", first, true);
}
