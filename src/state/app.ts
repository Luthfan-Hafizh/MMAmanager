// The game as an app of its own: the offline worker (scripts/pwa.mjs writes it on every build),
// the browser's offer to install it, and its updates. The worker is only in the built game,
// never under the dev server.

import { useSyncExternalStore } from "react";
import { getState, toast } from "./store";
import { desktop } from "./desktop";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let offer: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

/** True when the game runs as the installed app, in its own window. */
export const installed = (): boolean =>
  !!desktop() ||
  window.matchMedia?.("(display-mode: standalone)").matches || window.matchMedia?.("(display-mode: minimal-ui)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** Whether the browser offers to install the game right now (Edge, Chrome). */
export function useCanInstall(): boolean {
  return useSyncExternalStore(
    (f) => (listeners.add(f), () => listeners.delete(f)),
    () => offer !== null && !installed(),
  );
}

/** Opens the browser's install box. */
export async function install(): Promise<void> {
  const o = offer;
  if (!o) return;
  offer = null;
  emit();
  await o.prompt();
  const { outcome } = await o.userChoice;
  if (outcome === "accepted") toast("Installed: MMA Manager is in your Start menu and opens in its own window.", "good");
}

/** On the title screen (no career open), where nothing is left unsaved. */
const onTitle = () => !getState().world;

export function startApp(): void {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    offer = e as InstallPrompt;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    offer = null;
    emit();
  });
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((reg) => {
        // A new version that came down while the game was open: on the title screen it runs
        // at once; in a career it waits for the next time the game is opened.
        const ready = (w: ServiceWorker | null) => {
          if (!w || !navigator.serviceWorker.controller) return;
          if (onTitle()) w.postMessage("update");
          else toast("A new version is downloaded: it starts the next time you open the game.");
        };
        if (reg.waiting) ready(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const w = reg.installing;
          w?.addEventListener("statechange", () => {
            if (w.state === "installed") ready(w);
          });
        });
        // An app left open for days still looks for updates.
        setInterval(() => void reg.update().catch(() => {}), 60 * 60 * 1000);
      })
      .catch(() => {});
    // The new version took over: the title screen reloads into it (not the first time the
    // worker takes the page, which is already this version).
    let reloaded = !navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloaded || !onTitle()) return;
      reloaded = true;
      window.location.reload();
    });
  });
}
