// The game as an app of its own: the offline worker (scripts/pwa.mjs writes it on every build),
// the browser's offer to install it, and its updates. The worker is only in the built game,
// never under the dev server.

import { useSyncExternalStore } from "react";
import { getState, save, toast } from "./store";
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

// ---------- updates, as a game shows them ----------

/** A build's stamp (scripts/pwa.mjs): its hash, the game's version number, when it was built. */
export interface Stamp {
  v: string;
  app: string;
  built: string;
}

export type UpdatePhase =
  /** The dev server, or a browser with no offline worker: always the newest. */
  | "none"
  | "idle"
  | "checking"
  | "current"
  | "downloading"
  /** Downloaded, waiting for a restart. */
  | "ready"
  /** No connection to ask. */
  | "offline";

export interface UpdateState {
  phase: UpdatePhase;
  running?: Stamp;
  latest?: Stamp;
  /** When it last asked (a real time). */
  checked?: number;
}

let upd: UpdateState = { phase: "idle" };
let reg: ServiceWorkerRegistration | null = null;
/** The player asked to restart: the new version takes over, and the page reloads into it. */
let restarting = false;
const updListeners = new Set<() => void>();
const setUpd = (p: Partial<UpdateState>) => {
  upd = { ...upd, ...p };
  updListeners.forEach((f) => f());
};

export function useUpdate(): UpdateState {
  return useSyncExternalStore(
    (f) => (updListeners.add(f), () => updListeners.delete(f)),
    () => upd,
    () => upd,
  );
}

/** Which build the running worker keeps. */
function askRunning(): Promise<Stamp | undefined> {
  const c = navigator.serviceWorker?.controller;
  if (!c) return Promise.resolve(undefined);
  return new Promise((done) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => done(undefined), 3000);
    ch.port1.onmessage = (e) => {
      clearTimeout(t);
      done(e.data as Stamp);
    };
    c.postMessage("version", [ch.port2]);
  });
}

/** Ask the server whether a newer version is out, and download it if so. */
export async function checkForUpdates(): Promise<UpdatePhase> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator) || !navigator.serviceWorker.controller) {
    setUpd({ phase: "none", checked: Date.now() });
    return "none";
  }
  if (upd.phase === "checking" || upd.phase === "ready") return upd.phase;
  setUpd({ phase: "checking" });
  const running = upd.running ?? (await askRunning());
  let latest: Stamp | undefined;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: "no-store" });
    if (r.ok) latest = (await r.json()) as Stamp;
  } catch {
    /* offline */
  }
  if (!latest) {
    setUpd({ phase: reg?.waiting ? "ready" : "offline", running, checked: Date.now() });
    return upd.phase;
  }
  if (reg?.waiting) {
    setUpd({ phase: "ready", running, latest, checked: Date.now() });
    return "ready";
  }
  if (running && latest.v === running.v) {
    setUpd({ phase: "current", running, latest, checked: Date.now() });
    return "current";
  }
  // Newer on the server: the worker fetches it; "installed" below makes it ready.
  setUpd({ phase: "downloading", running, latest, checked: Date.now() });
  await reg?.update().catch(() => {});
  if (reg?.waiting) setUpd({ phase: "ready" });
  return upd.phase;
}

/** Save, and start again on the new version (the title screen, with the career to continue). */
export async function restartToUpdate(): Promise<void> {
  if (getState().world) await save("now");
  restarting = true;
  // It opens on the title screen, the career there to continue.
  history.replaceState(null, "", `${location.pathname}${location.search}#/`);
  const w = reg?.waiting;
  if (w) w.postMessage("update");
  else window.location.reload();
}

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
      .then((r) => {
        // A new version that came down while the game was open: on the title screen it runs
        // at once; in a career it waits for the next time the game is opened.
        reg = r;
        const ready = (w: ServiceWorker | null) => {
          if (!w || !navigator.serviceWorker.controller) return;
          setUpd({ phase: "ready" });
          if (onTitle()) w.postMessage("update");
          else toast("A new version is downloaded: Settings, Restart to update, or it starts the next time you open the game.");
        };
        if (r.waiting) ready(r.waiting);
        r.addEventListener("updatefound", () => {
          const w = r.installing;
          w?.addEventListener("statechange", () => {
            if (w.state === "installed") ready(w);
          });
        });
        // An app left open for days still looks for updates.
        setInterval(() => void r.update().catch(() => {}), 60 * 60 * 1000);
        // What's running, and whether there's newer, for the title screen's version line.
        void checkForUpdates();
      })
      .catch(() => {});
    // The new version took over: the title screen reloads into it (not the first time the
    // worker takes the page, which is already this version).
    let reloaded = !navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloaded || (!onTitle() && !restarting)) return;
      reloaded = true;
      window.location.reload();
    });
  });
}
