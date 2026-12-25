// Every button does something. In a real browser, before a career and in seven of them, it opens every page, presses every
// button, link, switch and list on it once (and everything in the dialogs they open), and fails on:
//   - an error, in the page or in the console;
//   - a control that does nothing: no page, no dialog, no change and no word about why;
//   - a dialog that stays open after Escape and on the next page;
//   - too many controls it couldn't find again to press: a check that skips says so;
//   - a press or a page that takes too long to answer.
// The world, the sound and what the browser remembers (a folded panel, the menu's width) are put back
// after each press, so the order doesn't matter, nothing runs away and nothing hides from the next press.
//
//   node scripts/check-clicks.mjs                     every career, on a laptop's screen
//   node scripts/check-clicks.mjs --in ufc,agency     only these (start, ufc, talks, year, amateur, agency, empty, owner, retired)
//   node scripts/check-clicks.mjs --only fight,team   only the pages whose address starts so
//   node scripts/check-clicks.mjs --part 1/3          the first third of each career's pages (three runs at once)
//   node scripts/check-clicks.mjs --size phone        on a phone's screen
//   node scripts/check-clicks.mjs --slow 250          what counts as slow, in ms (a warning, not a failure)

import { createServer } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { exe, helpers, openBrowser, wait } from "./browser.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const IN = opt("in")?.split(",");
const ONLY = opt("only")?.split(",");
const SLOW = Number(opt("slow") ?? 250);
const [PART, PARTS] = (opt("part") ?? "1/1").split("/").map(Number);
const SIZE = { laptop: [1366, 768, false], medium: [1024, 768, false], phone: [375, 812, true] }[opt("size") ?? "laptop"];

if (!exe) {
  console.log("No Edge or Chrome on this computer: the click check is skipped.");
  process.exit(0);
}

/** Pressing, in the page: what's there to press, what a press did, and the world put back after it. */
function presser() {
  const rest = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  window.__heard = [];
  addEventListener("error", (e) => window.__heard.push(String(e.error?.stack ?? e.message).split("\n").slice(0, 3).join(" | ")));
  addEventListener("unhandledrejection", (e) => window.__heard.push(`promise: ${String(e.reason?.stack ?? e.reason).split("\n").slice(0, 3).join(" | ")}`));
  const was = console.error;
  console.error = (...a) => {
    window.__heard.push(a.map((x) => (x instanceof Error ? x.stack : String(x))).join(" ").replace(/\s+/g, " ").slice(0, 300));
    was(...a);
  };
  // Nothing here leaves the page: no downloads, no printing, no new windows, no file pickers.
  window.open = () => null;
  window.confirm = () => true;
  const asked = [];
  window.__asked = asked;
  window.print = () => { asked.push("print"); };
  // The menus' own clicks are off here: with them on, every press would be heard and pass.
  const QUIET = { on: true, master: 0.7, crowd: 0.7, fx: 0.8, alerts: 0.7, voice: 0.8, ui: 0, music: 0.5, gameMusic: false, bgMute: false };
  // Heard or shown outside the page: a sound, the full screen.
  Element.prototype.requestFullscreen = async function () { asked.push("full screen"); };
  const sound = AudioScheduledSourceNode.prototype.start;
  AudioScheduledSourceNode.prototype.start = function (...a) { asked.push("sound"); return sound.apply(this, a); };
  HTMLMediaElement.prototype.play = async function () { asked.push("sound"); };
  HTMLInputElement.prototype.showPicker = function () { asked.push("file"); };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.download || /^https?:/.test(this.getAttribute("href") ?? "")) asked.push("download"); else click.call(this); };
  const inputClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () { if (this.type === "file") asked.push("file"); else inputClick.call(this); };
  if (navigator.clipboard) navigator.clipboard.writeText = async () => { asked.push("copy"); };

  const SELECT = "button, a[href], select, input, textarea, summary, [role=button], [role=tab], [role=switch], tr[tabindex], .rowlink";
  const seen = (e) => {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const r = e.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  };
  const word = (e) => (e.getAttribute("aria-label") || e.getAttribute("title") || e.textContent || e.getAttribute("placeholder") || e.tagName).trim().replace(/\s+/g, " ").slice(0, 46);
  /** What sort of control it is: fifty rows of one table are pressed twice, not fifty times. */
  const sort = (e) => {
    const box = e.closest(".panel, .modal, section, header, nav, table, form") ?? document.body;
    const head = box.querySelector("h1, h2, h3")?.textContent?.trim().slice(0, 30) ?? "";
    const cls = typeof e.className === "string" ? e.className.split(/\s+/).filter((c) => !/^(on|sel|cur|act|good|bad|warn)$/.test(c)).slice(0, 3).join(".") : "";
    const what = e.tagName === "A" ? (e.getAttribute("href") ?? "").replace(/\/(ufc-|pfl-|f-|ev-|m-|b-|gym-)?[a-z0-9-]*\d[a-z0-9-]*|\/ufc-[a-z-]+/g, "/…") : "";
    const list = !!e.closest("table, ul, ol, .list, .feed, .tiles, .rows") || e.tagName === "A";
    return `${e.tagName}|${cls}|${head}|${what}|${list ? "" : word(e).replace(/[\d$,.%]+/g, "#")}`;
  };
  const off = (e) => e.disabled || e.getAttribute("aria-disabled") === "true" || /^https?:|^mailto:/.test(e.getAttribute("href") ?? "");
  /** Already on: pressing it again is meant to change nothing. */
  const on = (e) => /(^|\s)(on|sel|cur|active)(\s|$)/.test(typeof e.className === "string" ? e.className : "") || ["aria-pressed", "aria-selected", "aria-checked", "aria-current"].some((a) => ["true", "page"].includes(e.getAttribute(a) ?? "")) || (e.tagName === "A" && e.getAttribute("href") === (location.hash || "#/")) || (e.type === "radio" && e.checked);
  const dialog = () => [...document.querySelectorAll("[role=dialog], .modal")].filter(seen).pop() ?? null;
  const where = (shell) => dialog() ?? (shell ? document.body : document.querySelector("main, #main") ?? document.body);

  const list = (shell) => {
    const box = where(shell);
    const n = new Map();
    const out = [];
    for (const e of box.querySelectorAll(SELECT)) {
      if (!seen(e) || off(e) || on(e)) continue;
      if (e.type === "file" || e.type === "hidden") continue;
      const k = sort(e);
      const i = n.get(k) ?? 0;
      n.set(k, i + 1);
      if (i < 2) out.push({ k, i, word: word(e) });
    }
    return out;
  };
  const find = (x, shell, lit = false) => {
    let i = 0;
    const all = [...where(shell).querySelectorAll(SELECT)].filter((e) => seen(e) && !off(e) && (lit || !on(e)) && e.type !== "file");
    for (const e of all) if (sort(e) === x.k && i++ === x.i) return e;
    // A heading that counts ("Saved 5 minutes ago") or a way back named after the last page: the same words, or the same place in the bar.
    const back = (t) => /^← Back to /.test(t);
    return all.find((e) => word(e) === x.word || (back(word(e)) && back(x.word))) ?? null;
  };

  let S;
  let kept = null;
  let version = 0;
  let stored = [];
  const store = async () => (S ??= await import("/src/state/store.ts"));
  /** The world as it stands, to be put back after each press. */
  window.__keep = async () => {
    await store();
    kept = JSON.stringify(S.getState().world);
    version = S.getState().version;
    stored = Object.entries(localStorage);
    return kept.length;
  };
  const putBack = async () => {
    localStorage.clear();
    for (const [k, v] of stored) localStorage.setItem(k, v);
    (await import("/src/state/sound.ts")).setSound(QUIET);
    if (S.getState().version === version) return;
    S.setWorld(JSON.parse(kept));
    version = S.getState().version;
  };
  window.__open = async (path) => {
    for (let i = 0; i < 3 && dialog(); i++) { dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); await frame(); await frame(); }
    await putBack();
    sessionStorage.clear();
    // By way of another page, so the one opened starts afresh.
    await window.__turn(path === "help" ? "#/legacy" : "#/help");
    // The Editor makes its world as it opens and saves it as it closes: the title screen comes back after that.
    for (let i = 0; i < 300 && !path.startsWith("editor") && (S.getState().editing || S.getState().busy); i++) await rest(20);
    const left = dialog();
    const stuck = left ? (left.getAttribute("aria-label") ?? left.textContent.trim().slice(0, 40)) : "";
    window.__heard.length = 0;
    const t = performance.now();
    if (path.startsWith("new/")) await window.__begin(path);
    else await window.__turn(`#/${path}`);
    await frame();
    for (let i = 0; i < 400 && document.querySelector("[aria-busy=true]"); i++) await rest(15);
    await frame();
    // The steps to a screen of a new career are presses of their own, not the time a page takes.
    const ms = path.startsWith("new/") ? 0 : performance.now() - t;
    scrollTo(0, 0);
    return { stuck, ms: Math.round(ms), heard: [...window.__heard], blank: (document.getElementById("root")?.innerText ?? "").trim().length < 20 };
  };
  window.__list = (shell) => list(shell);
  /** Press the things in order (a page's button, then one in the dialog it opened): what the last one did. */
  window.__press = async (xs, shell) => {
    let e = null;
    let did = {};
    for (const x of xs) {
      e = find(x, shell);
      // What a page fetches first (the list of saves) comes a moment after it.
      for (let i = 0; i < 25 && !e && !find(x, shell, true); i++) {
        await rest(30);
        e = find(x, shell);
      }
      // Lit up meanwhile (the part of a long page being read): pressing it is meant to change nothing.
      if (!e) return find(x, shell, true) ? { same: true } : { gone: true, there: (document.querySelector("main, #main, #root")?.innerText ?? "").trim().replace(/\s+/g, " ").slice(0, 50) };
      window.__heard.length = 0;
      asked.length = 0;
      const last = x === xs[xs.length - 1];
      const hash = location.hash;
      const v = S.getState().version;
      let moved = 0;
      let set = null;
      const tick = e.type === "checkbox" || e.type === "radio" ? e.checked : null;
      const eye = new MutationObserver((m) => { moved += m.length; });
      eye.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
      const t = performance.now();
      if (e.tagName === "SELECT") {
        const o = [...e.options].find((y) => !y.disabled && y.value !== e.value);
        if (!o) { eye.disconnect(); return { same: true }; }
        set = o.value;
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(e, o.value);
        e.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (e.tagName === "TEXTAREA" || (e.tagName === "INPUT" && !["checkbox", "radio", "button", "submit"].includes(e.type))) {
        const num = e.type === "range" || e.type === "number";
        const to = num ? String(Number(e.value) === Number(e.max || 100) ? Number(e.min || 0) : Number(e.max || 100)) : e.type === "color" ? "#123456" : e.type === "date" ? "2000-01-01" : "ali";
        Object.getOwnPropertyDescriptor(e.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value").set.call(e, to);
        set = to;
        e.dispatchEvent(new Event("input", { bubbles: true }));
        e.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        e.focus?.({ preventScroll: true });
        moved = 0;
        e.click();
      }
      await frame();
      await frame();
      const ms = performance.now() - t;
      // A page that's loading says so: judged once it's there (up to six seconds on a busy computer).
      for (let i = 0; i < 400 && document.querySelector("[aria-busy=true]"); i++) await rest(15);
      // A career being made or opened is waited for: it would turn up in the middle of the next press.
      for (let i = 0; i < 500 && (S.getState().busy || document.querySelector(".busy, .mk-foot [disabled].go")); i++) await rest(30);
      for (let i = 0; i < 400 && document.querySelector("[aria-busy=true]"); i++) await rest(15);
      // A list or a slider that keeps its new value has answered: one that ignores it is put back by React.
      if (set !== null && e.isConnected && e.value === set) asked.push("set");
      // So has a box whose tick changed.
      if (tick !== null && e.isConnected && e.checked !== tick) asked.push("set");
      // A press that answers a moment later (a lazy page, a save) still answers.
      for (let i = 0; i < 50 && !moved && location.hash === hash && S.getState().version === v && !asked.length; i++) await rest(30);
      // What comes after a save (the world editor) comes now, not in the middle of the next press.
      if (/^save/i.test(x.word)) await S.save();
      eye.disconnect();
      did = { ms: Math.round(ms), moved, hash: location.hash !== hash ? location.hash : "", changed: S.getState().version !== v, asked: asked.slice(), heard: window.__heard.slice(), dialog: !!dialog(), blank: (document.getElementById("root")?.innerText ?? "").trim().length < 20 };
      if (!last && did.heard.length) break;
    }
    return did;
  };
}

const t0 = Date.now();
const faults = [];
const slow = [];
const skipped = [];
let pressed = 0;
let pages = 0;
const server = await createServer({ root, configFile: join(root, "vite.config.ts"), logLevel: "error", server: { port: 5638, strictPort: false, hmr: false, watch: null, host: "127.0.0.1" } });
await server.listen();
const br = await openBrowser();
try {
  for (const d of ["Page", "Runtime"]) await br.cdp(`${d}.enable`);
  await br.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `(${helpers})(); (${presser})(); addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important;scroll-behavior:auto!important}"; document.head.append(s); });` });
  await br.cdp("Emulation.setDeviceMetricsOverride", { width: SIZE[0], height: SIZE[1], deviceScaleFactor: 1, mobile: SIZE[2] });
  await br.cdp("Page.navigate", { url: `http://127.0.0.1:${server.httpServer.address().port}/` });
  for (let i = 0; i < 200 && !(await br.run(`!!document.querySelector("#root > *") && !!window.__make`).catch(() => false)); i++) await wait(100);

  const judge = (at, name, r, inside) => {
    if (r.gone) skipped.push(`${at}: ${inside ? `"${inside}", then ` : ""}"${name}" (on screen: ${r.there || "nothing"})`);
    if (r.gone || r.same) return;
    pressed++;
    const what = inside ? `"${inside}", then "${name}"` : `"${name}"`;
    for (const h of r.heard ?? []) faults.push({ kind: "an error", at, text: `${what}: ${h}` });
    if (r.blank) faults.push({ kind: "a blank screen", at, text: what });
    if (!r.heard?.length && !r.moved && !r.hash && !r.changed && !r.asked?.length) faults.push({ kind: "does nothing", at, text: what });
    if (r.ms > SLOW) slow.push({ at, text: what, ms: r.ms });
  };
  // Before a career: the title screen, the screens of a new one, the Editor.
  const START = ["", "new", "new/hand/0", "new/hand/1", "new/hand/2", "new/hand/3", "new/hand/4", "new/door/1", "new/door/4", "new/door/99", "new/real/3", "new/agency/2", "editor", "editor/fighters/ufc-ilia-topuria", "editor/gyms", "editor/pack"];
  for (const world of ["start", "ufc", "talks", "year", "amateur", "agency", "empty", "owner", "retired"]) {
    if (IN && !IN.includes(world) && !(world === "ufc" && IN.includes("year"))) continue;
    await br.run("delete window.__busy");
    if (world !== "start") await br.run(`__make.${world}()`);
    if (IN && !IN.includes(world)) continue;
    await br.run("__keep()");
    let list = world === "start" ? START : await br.run("__pages()");
    if (ONLY) list = list.filter((p) => ONLY.some((o) => p.startsWith(o)));
    list = list.filter((_, i) => i % PARTS === PART - 1);
    const t = Date.now();
    const n0 = pressed;
    for (const [i, p] of list.entries()) {
      const at = `${world} #/${p}`;
      const o = await br.run(`__open(${JSON.stringify(p)})`);
      pages++;
      for (const h of o.heard) faults.push({ kind: "an error", at, text: h });
      if (o.blank) faults.push({ kind: "a blank screen", at, text: "the page itself" });
      if (o.stuck) faults.push({ kind: "stays open", at, text: `"${o.stuck}" after Escape and on another page` });
      if (o.ms > SLOW) slow.push({ at, text: "opening the page", ms: o.ms });
      // The menus and the bar are the same on every page: pressed once, on the first.
      const shell = i === 0;
      const xs = await br.run(`__list(${shell})`);
      for (const x of xs) {
        const r = await br.run(`__press([${JSON.stringify(x)}], ${shell})`);
        judge(at, x.word, r);
        if (r.dialog && !r.heard?.length) {
          const ys = await br.run("__list(false)");
          for (const y of ys.slice(0, 40)) {
            await br.run(`__open(${JSON.stringify(p)})`);
            judge(at, y.word, await br.run(`__press([${JSON.stringify(x)}, ${JSON.stringify(y)}], ${shell})`), x.word);
          }
        }
        if (!r.gone && !r.same) await br.run(`__open(${JSON.stringify(p)})`);
      }
    }
    console.log(`  ${world}: ${list.length} pages, ${pressed - n0} presses, ${Math.round((Date.now() - t) / 1000)} s`);
  }
} finally {
  await br.close();
  await server.close();
}

const by = new Map();
for (const x of faults) {
  const k = `${x.kind}|${x.text.replace(/\d+/g, "#")}`;
  const v = by.get(k) ?? { ...x, at: [] };
  if (!v.at.includes(x.at)) v.at.push(x.at);
  by.set(k, v);
}
console.log(`\n${pressed} presses on ${pages} pages in ${Math.round((Date.now() - t0) / 1000)} s`);
for (const x of [...by.values()].sort((a, b) => a.kind.localeCompare(b.kind))) console.log(`  FAIL ${x.kind}: ${x.text}\n       ${x.at.slice(0, 4).join(", ")}${x.at.length > 4 ? ` and ${x.at.length - 4} more` : ""}`);
const late = new Map();
for (const x of slow) {
  const k = x.text.replace(/\d+/g, "#") + x.at.replace(/^\w+ /, "");
  if ((late.get(k)?.ms ?? 0) < x.ms) late.set(k, x);
}
if (late.size) {
  console.log(`\nSlow (over ${SLOW} ms):`);
  for (const x of [...late.values()].sort((a, b) => b.ms - a.ms).slice(0, 40)) console.log(`  ${String(x.ms).padStart(5)} ms  ${x.text}  [${x.at}]`);
}
if (skipped.length) console.log(`\nNot found again to press: ${skipped.length}\n  ${skipped.slice(0, 30).join("\n  ")}`);
if (by.size) {
  console.log(`\n${by.size} kind(s) of fault`);
  process.exit(1);
}
if (skipped.length > pressed * 0.05) {
  console.log(`  FAIL ${skipped.length} controls skipped beside ${pressed} pressed`);
  process.exit(1);
}
console.log("Every button does something.");
process.exit(0);
