// Play with a controller or the keyboard. A controller moves the focus around the screen with the
// d-pad or the left stick (to the nearest thing in that direction), A presses it, B goes back or
// closes, the bumpers change tabs, the right stick scrolls, Start continues the week and Y jumps
// to any page. The keyboard has letters for the main pages (G then a letter) and ? lists it all.

import { useEffect, useState } from "react";
import { useStore } from "../state/store";
import { toast } from "../state/store";
import { go } from "./router";
import { Modal } from "./components";

/** G, then a letter: the page. */
const GOTO: Record<string, [string, string]> = {
  h: ["/home", "Today"],
  i: ["/inbox", "Messages"],
  f: ["/fight", "Fight"],
  t: ["/training", "Training"],
  p: ["/fighter", "Your fighter"],
  k: ["/talk", "People"],
  m: ["/media", "Press and rivals"],
  c: ["/contracts", "Contracts"],
  o: ["/finances", "Money"],
  e: ["/events", "Events"],
  r: ["/rankings", "Rankings"],
  n: ["/news", "News"],
  l: ["/legacy", "Legacy"],
  g: ["/help", "Guide"],
  s: ["/settings", "Settings"],
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [role="tab"], summary';

const typing = (el: Element | null) => {
  const t = el as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  if (tag === "TEXTAREA" || t.isContentEditable) return true;
  if (tag === "INPUT") return !/^(button|checkbox|radio|range|submit|reset|color|file)$/i.test((t as HTMLInputElement).type);
  return tag === "SELECT";
};

/** The open dialog, if there is one: the controller stays inside it. */
const scope = (): ParentNode => {
  const ds = document.querySelectorAll('[aria-modal="true"]');
  return ds.length ? ds[ds.length - 1] : document;
};

function visible(el: HTMLElement): boolean {
  if (el.closest("[inert], [hidden]")) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const s = getComputedStyle(el);
  return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05;
}

type Dir = "up" | "down" | "left" | "right";

/** Focus the nearest thing in that direction: the one most in line with where the focus is. */
export function moveFocus(dir: Dir): void {
  const root = scope();
  const all = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);
  if (!all.length) return;
  const cur = document.activeElement as HTMLElement | null;
  const here = cur && cur !== document.body && all.includes(cur) ? cur : null;
  if (!here) {
    // Nothing yet: the first thing on screen, inside the main page if there is one.
    const vh = window.innerHeight;
    const first = all.find((e) => e.closest("main") && e.getBoundingClientRect().top >= 0 && e.getBoundingClientRect().top < vh) ?? all.find((e) => e.getBoundingClientRect().top >= 0) ?? all[0];
    focusIt(first);
    return;
  }
  const a = here.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of all) {
    if (el === here || el.contains(here) || here.contains(el)) continue;
    const b = el.getBoundingClientRect();
    const bx = b.left + b.width / 2;
    const by = b.top + b.height / 2;
    let main: number;
    let side: number;
    if (dir === "down") {
      main = b.top - a.bottom;
      if (by <= ay + 1) continue;
      side = Math.max(0, Math.max(b.left - a.right, a.left - b.right));
    } else if (dir === "up") {
      main = a.top - b.bottom;
      if (by >= ay - 1) continue;
      side = Math.max(0, Math.max(b.left - a.right, a.left - b.right));
    } else if (dir === "right") {
      main = b.left - a.right;
      if (bx <= ax + 1) continue;
      side = Math.max(0, Math.max(b.top - a.bottom, a.top - b.bottom));
    } else {
      main = a.left - b.right;
      if (bx >= ax - 1) continue;
      side = Math.max(0, Math.max(b.top - a.bottom, a.top - b.bottom));
    }
    const score = Math.max(0, main) + side * 3 + Math.abs(dir === "up" || dir === "down" ? bx - ax : by - ay) * 0.15;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (best) focusIt(best);
}

function focusIt(el: HTMLElement): void {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
}

/** The page's tabs: the next one (or the one before), as the bumpers do. Without any, the pages of its section. */
export function nextTab(step: 1 | -1): void {
  const root = scope();
  const lists = [...root.querySelectorAll<HTMLElement>('[role="tablist"], .tabs')].filter(visible);
  const list = lists.find((l) => l.contains(document.activeElement)) ?? lists[0];
  if (!list) {
    const pages = [...root.querySelectorAll<HTMLElement>(".sec-nav a")].filter(visible);
    const at = pages.findIndex((p) => p.classList.contains("on"));
    if (pages.length) pages[(at + step + pages.length) % pages.length].click();
    return;
  }
  const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"], button')].filter((t) => t.closest('[role="tablist"], .tabs') === list && !(t as HTMLButtonElement).disabled);
  if (!tabs.length) return;
  const i = tabs.findIndex((t) => t.getAttribute("aria-selected") === "true" || t.classList.contains("on"));
  const t = tabs[(i + step + tabs.length) % tabs.length];
  t.click();
  t.focus({ preventScroll: true });
}

/** A key, as if pressed: the game's own shortcuts listen for it. */
const press = (key: string, mods: KeyboardEventInit = {}) =>
  ((document.activeElement as HTMLElement | null) ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...mods }));

/** B: close what's open, or go back a page. */
function back(): void {
  const open = document.querySelector('[aria-modal="true"]');
  if (open) {
    press("Escape");
    return;
  }
  if (window.location.hash && window.location.hash !== "#/home" && window.location.hash !== "#/") history.back();
}

/** A: press what has the focus. */
function activate(): void {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body) return moveFocus("down");
  if (el.tagName === "SELECT") {
    // A list can't be opened from code: step through it instead.
    const s = el as HTMLSelectElement;
    s.selectedIndex = (s.selectedIndex + 1) % s.options.length;
    s.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  if (el.tagName === "INPUT" && typing(el)) return;
  el.click();
}

function scrollBy(dy: number): void {
  const d = document.querySelector<HTMLElement>('[aria-modal="true"] .modal-b, [aria-modal="true"]');
  if (d && d.scrollHeight > d.clientHeight) d.scrollBy({ top: dy });
  else window.scrollBy({ top: dy });
}

// ---------------------------------------------------------------- the controller

const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;

let padName: string | null = null;
const padListeners = new Set<(name: string | null) => void>();
export const padConnected = () => padName;

function setPadMode(on: boolean): void {
  document.body.classList.toggle("pad-mode", on);
}

function startPad(openHelp: () => void): () => void {
  let raf = 0;
  const was: boolean[] = [];
  const held: Record<string, number> = {};
  let lastT = performance.now();

  const fire = (dir: Dir, pressed: boolean, now: number) => {
    // A direction held moves on its own after a moment, then steadily.
    if (!pressed) {
      delete held[dir];
      return;
    }
    const h = held[dir];
    if (h === undefined) {
      held[dir] = now + 380;
      moveFocus(dir);
    } else if (now >= h) {
      held[dir] = now + 110;
      moveFocus(dir);
    }
  };

  const loop = () => {
    raf = requestAnimationFrame(loop);
    const pads = navigator.getGamepads?.() ?? [];
    const p = [...pads].find((x) => x && x.connected);
    if (!p) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const b = (i: number) => !!p.buttons[i]?.pressed;
    const down = (i: number) => b(i) && !was[i];
    const ax = p.axes[0] ?? 0;
    const ay = p.axes[1] ?? 0;
    const ry = p.axes[3] ?? 0;
    const any = p.buttons.some((x) => x.pressed) || Math.abs(ax) > 0.5 || Math.abs(ay) > 0.5 || Math.abs(ry) > 0.3;
    if (any) setPadMode(true);
    // In a text box the d-pad still leaves it; A does nothing there (the keyboard types).
    fire("up", b(BTN.UP) || ay < -0.6, now);
    fire("down", b(BTN.DOWN) || ay > 0.6, now);
    fire("left", b(BTN.LEFT) || ax < -0.6, now);
    fire("right", b(BTN.RIGHT) || ax > 0.6, now);
    if (down(BTN.A)) activate();
    if (down(BTN.B)) back();
    if (down(BTN.LB)) nextTab(-1);
    if (down(BTN.RB)) nextTab(1);
    if (down(BTN.START)) press(" ", { ctrlKey: true });
    if (down(BTN.Y)) press("k", { ctrlKey: true });
    if (down(BTN.SELECT)) openHelp();
    // Fight night: X lets instinct take the call; the triggers answer the first and last option.
    if (down(BTN.X)) press("Escape");
    if (Math.abs(ry) > 0.2) scrollBy(ry * 1400 * dt);
    if (b(BTN.LT) || b(BTN.RT)) scrollBy((b(BTN.RT) ? 1 : -1) * 1800 * dt);
    p.buttons.forEach((x, i) => (was[i] = x.pressed));
  };

  const on = (e: GamepadEvent) => {
    padName = e.gamepad.id.replace(/\s*\(.*?\)\s*/g, " ").trim() || "Controller";
    padListeners.forEach((f) => f(padName));
    toast(`Controller connected. Press View/Select for the buttons.`, "good");
    setPadMode(true);
    if (!raf) {
      lastT = performance.now();
      raf = requestAnimationFrame(loop);
    }
  };
  const off = () => {
    const left = [...(navigator.getGamepads?.() ?? [])].some((x) => x && x.connected);
    if (left) return;
    padName = null;
    padListeners.forEach((f) => f(null));
    cancelAnimationFrame(raf);
    raf = 0;
    setPadMode(false);
    toast("Controller disconnected.");
  };
  // The mouse takes over: the big focus ring goes.
  const mouse = () => setPadMode(false);
  window.addEventListener("gamepadconnected", on);
  window.addEventListener("gamepaddisconnected", off);
  window.addEventListener("mousedown", mouse, true);
  // Already plugged in when the game opened (shown once a button is pressed).
  if ([...(navigator.getGamepads?.() ?? [])].some((x) => x && x.connected)) raf = requestAnimationFrame(loop);
  return () => {
    window.removeEventListener("gamepadconnected", on);
    window.removeEventListener("gamepaddisconnected", off);
    window.removeEventListener("mousedown", mouse, true);
    cancelAnimationFrame(raf);
  };
}

// ---------------------------------------------------------------- the keyboard, and the list of it all

let openList: (() => void) | null = null;
/** Open the list of controls (Settings, the guide). */
export const openControls = () => openList?.();

export function Controls() {
  const [help, setHelp] = useState(false);
  useEffect(() => {
    openList = () => setHelp(true);
    return () => void (openList = null);
  }, []);
  const inGame = useStore((s) => !!s.world);
  useEffect(() => startPad(() => setHelp((h) => !h)), []);
  useEffect(() => {
    let g = 0;
    const key = (e: KeyboardEvent) => {
      if (!e.isTrusted || e.ctrlKey || e.metaKey || e.altKey || typing(e.target as Element)) return;
      const k = e.key.toLowerCase();
      if (e.key === "?" || (e.code === "Slash" && e.shiftKey)) {
        e.preventDefault();
        setHelp((h) => !h);
        return;
      }
      if (document.querySelector('[aria-modal="true"]')) return;
      // Arrow keys move like the d-pad once Tab has been used (a focus is shown), never in a list that takes them.
      if (!inGame) return;
      // G, then a letter. G twice is the guide.
      if (k === "g" && !(g && performance.now() - g < 1200)) {
        g = performance.now();
        return;
      }
      if (g && performance.now() - g < 1200 && GOTO[k]) {
        e.preventDefault();
        g = 0;
        go(GOTO[k][0]);
        return;
      }
      g = 0;
      if (e.key === "[" || e.key === "]") {
        e.preventDefault();
        nextTab(e.key === "]" ? 1 : -1);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [inGame]);
  if (!help) return null;
  return (
    <Modal title="Controls" onClose={() => setHelp(false)}>
      <div className="ctl">
        <section>
          <h3 className="label">Keyboard</h3>
          <dl className="ctl-list">
            <dt><kbd>Ctrl</kbd><kbd>Space</kbd></dt><dd>Continue the week</dd>
            <dt><kbd>Ctrl</kbd><kbd>K</kbd></dt><dd>Jump to any page or fighter</dd>
            <dt><kbd>G</kbd> then a letter</dt>
            <dd className="ctl-go">{Object.entries(GOTO).map(([k, [, n]]) => <span key={k}><kbd>{k.toUpperCase()}</kbd> {n}</span>)}</dd>
            <dt><kbd>[</kbd> <kbd>]</kbd></dt><dd>The page's tabs, back and on</dd>
            <dt><kbd>Tab</kbd></dt><dd>Move from button to button; <kbd>Enter</kbd> presses it</dd>
            <dt><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></dt><dd>Pick an answer in a conversation, or the corner's call on fight night; <kbd>Esc</kbd> lets instinct take that one</dd>
            <dt><kbd>Esc</kbd></dt><dd>Close a window</dd>
            <dt><kbd>?</kbd></dt><dd>This list</dd>
          </dl>
        </section>
        <section>
          <h3 className="label">Controller {padName ? <span className="tiny dim">· {padName}</span> : <span className="tiny dim">· plug one in and press a button</span>}</h3>
          <dl className="ctl-list">
            <dt>D-pad / left stick</dt><dd>Move around the screen</dd>
            <dt><kbd className="pad a">A</kbd></dt><dd>Press</dd>
            <dt><kbd className="pad b">B</kbd></dt><dd>Back, or close a window</dd>
            <dt><kbd className="pad y">Y</kbd></dt><dd>Jump to any page</dd>
            <dt><kbd className="pad x">X</kbd></dt><dd>Fight night: let instinct take the call</dd>
            <dt><kbd>LB</kbd> <kbd>RB</kbd></dt><dd>The page's tabs</dd>
            <dt>Right stick, <kbd>LT</kbd> <kbd>RT</kbd></dt><dd>Scroll</dd>
            <dt><kbd>Start</kbd></dt><dd>Continue the week</dd>
            <dt><kbd>View</kbd> / <kbd>Select</kbd></dt><dd>This list</dd>
          </dl>
          <p className="tiny dim">Works with Xbox, PlayStation and most other controllers, in the browser and the PC game. On a list box, A steps to the next choice.</p>
        </section>
      </div>
    </Modal>
  );
}
