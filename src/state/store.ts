// The app's store: one world, mutated in place by the simulation, and a
// version number React components subscribe to.

import { useSyncExternalStore } from "react";
import type { World } from "../model/types";
// The world and the calendar load when a career is opened, so the title screen comes up fast.
import type { NewGameOptions } from "../world/create";
import type { AdvanceResult } from "../sim/advance";
import { noteFault } from "../core/faults";
import { runSliced } from "../core/steps";
import { tidyText } from "../core/util";
import { saveWorld } from "./persist";
import { loadRoster } from "./roster";
import type { DataPack } from "../world/datapack";
import { writeDatabase } from "./database";
import { namesOn } from "../data/promotions";

type Listener = () => void;

interface State {
  world: World | null;
  version: number;
  busy: string | null;
  toast: { text: string; kind: "info" | "good" | "bad"; id: number } | null;
  lastStop: AdvanceResult["stop"];
  /** The editor from the title screen: your database (a world never saved as a career), or a career's world. */
  editing: "database" | "career" | null;
}

const state: State = { world: null, version: 0, busy: null, toast: null, lastStop: null, editing: null };
const listeners = new Set<Listener>();

function emit() {
  state.version++;
  for (const l of listeners) l();
}

// The days as they pass (Continue, a skip): the strip in the bar follows them. A list of its own, so
// the page under it isn't drawn again for every day.
export interface Passing { from: number; day: number; skip?: boolean }
let passing: Passing | null = null;
const onDays = new Set<Listener>();
function passTo(p: Passing | null): void {
  passing = p;
  for (const l of onDays) l();
}
export function usePassing(): Passing | null {
  return useSyncExternalStore((l) => (onDays.add(l), () => onDays.delete(l)), () => passing, () => null);
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getState(): State {
  return state;
}

export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => sel(state), () => sel(state));
}

/** Re-render on every world change; returns the world (throws if none). */
export function useWorld(): World {
  useSyncExternalStore(subscribe, () => state.version, () => state.version);
  if (!state.world) throw new Error("No world loaded");
  return state.world;
}

export function useVersion(): number {
  return useSyncExternalStore(subscribe, () => state.version, () => state.version);
}

export function changed(): void {
  emit();
  // Whatever was just done (an offer answered, a plan changed) is kept even without a Continue.
  saveSoon();
}

const LAST = "mma4.lastCareer";

/** The career last open in this browser, so a reload on one of its pages picks it up again. */
export function lastCareer(): string | null {
  try {
    return localStorage.getItem(LAST);
  } catch {
    return null;
  }
}

export function forgetCareer(id: string): void {
  try {
    if (localStorage.getItem(LAST) === id) localStorage.removeItem(LAST);
  } catch {
    /* storage unavailable: nothing to forget */
  }
}

export function setWorld(w: World | null): void {
  if (w) {
    try {
      localStorage.setItem(LAST, w.id);
    } catch {
      /* storage unavailable: a reload goes to the title screen */
    }
  }
  state.world = w;
  namesOn(w?.day ?? null);
  state.lastStop = null;
  state.editing = null;
  emit();
}

/** The editor outside a career: on your database's world, or on a career's world without playing it. */
export function openEditor(w: World, kind: "database" | "career"): void {
  state.world = w;
  namesOn(w.day);
  state.lastStop = null;
  state.editing = kind;
  emit();
}

/**
 * Out of the editor, to the title screen or (`play`) on into the career whose world it was. What was
 * changed is saved first, your database's as a career's; `keep` false leaves it (the official data again).
 */
export async function closeEditor(o: { play?: boolean; keep?: boolean } = {}): Promise<void> {
  const was = state.editing;
  if (!was) return;
  if (o.keep !== false) await save();
  // Closed meanwhile.
  if (state.editing !== was) return;
  if (!(o.play && was === "career")) {
    state.world = null;
    namesOn(null);
  }
  state.editing = null;
  emit();
}

export function toast(text: string, kind: "info" | "good" | "bad" = "info"): void {
  state.toast = { text: tidyText(text), kind, id: Date.now() };
  emit();
  const id = state.toast.id;
  setTimeout(() => {
    if (state.toast?.id === id) {
      state.toast = null;
      emit();
    }
  }, 3800);
}

export { loadRoster };

export async function newGame(o: NewGameOptions, pack?: DataPack): Promise<World> {
  state.busy = "Building the world…";
  emit();
  await new Promise((r) => setTimeout(r, 30));
  const [ros, { createWorld }] = await Promise.all([loadRoster(), import("../world/create")]);
  const w = createWorld(ros, o);
  if (pack?.edits.length) (await import("../world/editor")).loadPack(w, pack);
  // Opened like any other: a reload picks this career up again, not the one played before it.
  state.busy = null;
  setWorld(w);
  void saveWorld(w);
  return w;
}

type SaveMode = "now" | "idle";
let running: Promise<boolean> | null = null;
let queued: Promise<boolean> | null = null;
let queuedMode: SaveMode = "idle";
/** Leaving the tab: a save being written in quiet moments gives way to one made at once. */
let urgent = false;
/** Quiet-moment saves in a row that gave way to a changing world: after three, one is made at once. */
let gaveWay = 0;

async function saveNow(mode: SaveMode): Promise<boolean> {
  const w = state.world;
  if (!w) return false;
  // Your database's world is never a career: only its changes to the real fighters and gyms are kept.
  if (state.editing === "database") {
    writeDatabase((w.edits ?? []).filter((e) => (e.k === "fighter" ? w.fighters[e.id]?.real : w.gyms[e.id]?.real)));
    return true;
  }
  try {
    if (mode === "idle" && gaveWay < 3) {
      const v = state.version;
      // Written a few milliseconds at a time; anything that changes the world meanwhile
      // (Continue, an answer, another career) means it starts again in the next quiet moment.
      const meta = await saveWorld(w, () => !urgent && state.world === w && state.version === v && !state.busy);
      if (!meta) {
        gaveWay++;
        saveSoon();
        return false;
      }
    } else await saveWorld(w);
    gaveWay = 0;
    return true;
  } catch (e) {
    console.error(e);
    toast("Saving failed. Export the career from Settings to be safe.", "bad");
    return false;
  }
}

/**
 * Save the career. Resolves once a save that includes every change made before
 * the call is on disk (true), or failed (false). Calls during a save share one
 * more save after it. "idle" saves are written in quiet moments and may give way
 * to a changing world (false); the next quiet moment tries again.
 */
export function save(mode: SaveMode = "now"): Promise<boolean> {
  if (!running) {
    running = saveNow(mode).finally(() => {
      running = null;
    });
    return running;
  }
  if (mode === "now") queuedMode = "now";
  if (!queued) {
    queued = running.then(() => {
      queued = null;
      const m = queuedMode;
      queuedMode = "idle";
      return save(m);
    });
  }
  return queued;
}

// ---------- saving in a quiet moment ----------

type Pending = { idle: boolean; id: number };
let pending: Pending | null = null;
const canStore = () => typeof indexedDB !== "undefined";

/**
 * Save when the browser has a quiet moment, within a couple of seconds: a run of
 * Continue doesn't stop to save after every week (a big career takes a moment to
 * write). Leaving the tab saves at once.
 */
export function saveSoon(): void {
  if (pending || !canStore() || !state.world) return;
  const run = () => {
    pending = null;
    void save("idle");
  };
  const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  pending = ric ? { idle: true, id: ric(run, { timeout: 2500 }) } : { idle: false, id: setTimeout(run, 1500) as unknown as number };
}

function flushSave(): void {
  if (!pending && !running) return;
  if (pending) {
    const cic = (globalThis as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
    if (pending.idle && cic) cic(pending.id);
    else if (!pending.idle) clearTimeout(pending.id);
    pending = null;
  }
  urgent = true;
  void save("now").finally(() => {
    urgent = false;
  });
}

if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushSave();
  });
}
if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("pagehide", flushSave);

/**
 * Continue: the days run a few milliseconds at a time (the morning, the month's work,
 * each fight of each event), with the page drawing in between.
 */
export async function continueGame(max = 7): Promise<AdvanceResult | null> {
  const w = state.world;
  if (!w || state.busy) return null;
  state.busy = "Processing…";
  passTo({ from: w.day, day: w.day });
  emit();
  let total = 0;
  let stop: AdvanceResult["stop"] = null;
  try {
    const [{ advanceSteps }, { markSince }] = await Promise.all([import("../sim/advance"), import("../career/since")]);
    markSince(w);
    const from = w.day;
    const r = await runSliced(advanceSteps(w, max, () => passTo({ from, day: w.day })));
    total = r.days;
    if (r.stop && r.stop.kind !== "week") stop = r.stop;
    else stop = { kind: "week", text: total >= 7 ? "A week has passed." : "" };
  } catch (e) {
    noteFault(w, "playing the days", e);
  } finally {
    state.busy = null;
    state.lastStop = stop;
    passTo(null);
    emit();
  }
  saveSoon();
  return { days: total, stop };
}

export function setBusy(text: string | null): void {
  state.busy = text;
  emit();
}

/**
 * Skip ahead: Continue again and again up to `days`, through ordinary messages and the weeks,
 * stopping for a fight night or a decision; then one summary message of what happened.
 */
export async function skipAhead(days: number, untilFight = false): Promise<{ stop: AdvanceResult["stop"]; summary: string | null } | null> {
  const w = state.world;
  if (!w || state.busy) return null;
  const { snapshot, summarize } = await import("../career/skip");
  const snap = snapshot(w);
  const from = w.day;
  state.busy = "Skipping ahead…";
  passTo({ from, day: from, skip: true });
  emit();
  let stop: AdvanceResult["stop"] = null;
  let why = untilFight ? "fight week" : `${days} days`;
  try {
    const { advanceSteps } = await import("../sim/advance");
    // A guide step that's done on a page stops the skip, as a decision does (career/guide.ts).
    const { guideNow } = await import("../career/guide");
    const guideAt = () => guideNow(w)?.to ?? null;
    const guide0 = guideAt();
    let left = days;
    while (left > 0) {
      const r = await runSliced(advanceSteps(w, Math.min(7, left), () => passTo({ from, day: w.day, skip: true })));
      left -= Math.max(1, r.days);
      const g = guideAt();
      if (g && g !== guide0 && !(r.stop && (r.stop.kind === "fight" || r.stop.kind === "decision" || r.stop.kind === "retired"))) {
        why = "the guide's next step";
        break;
      }
      if (r.stop && (r.stop.kind === "fight" || r.stop.kind === "decision" || r.stop.kind === "retired")) {
        stop = r.stop;
        why = r.stop.kind === "fight" ? "fight night" : r.stop.kind === "decision" ? "a decision is waiting" : "the career is over";
        break;
      }
      // A fight camp starting stops a skip of weeks too; "to fight week" means past the camp.
      if (!untilFight && r.stop?.kind === "message" && w.inbox.some((m) => m.id === r.stop!.ref && m.stop)) {
        stop = r.stop;
        why = "a fight camp has started";
        break;
      }
      if (r.days === 0) break;
      if (untilFight && w.career.fighters.some((id) => {
        const b = w.fighters[id]?.booked ? w.bouts[w.fighters[id].booked!] : null;
        return b && b.status === "booked" && b.day - w.day <= 7;
      })) {
        why = "fight week";
        break;
      }
    }
  } catch (e) {
    noteFault(w, "skipping ahead", e);
    why = "something that went wrong";
  } finally {
    state.busy = null;
    state.lastStop = stop;
    passTo(null);
  }
  const summary = summarize(w, snap, why);
  emit();
  saveSoon();
  return { stop, summary };
}
