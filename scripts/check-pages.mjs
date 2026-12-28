// Every page in a real browser, on a laptop's screen, a small laptop's and a phone's (roadmap item 46). It starts the
// game from the source, makes its careers from fixed seeds (a UFC fighter's third week and a year on,
// a new amateur, an agency, a watched fight from the card to the books, and the guided first camp
// step by step), walks every page and fails on what a reader would trip over: a page wider than the
// screen, a table or a control past its panel's edge, text cut off, squeezed, over other text, too
// faint to read or a few pixels off the line of what stands beside it, an error, a guide's step without its mark, a menu that doesn't fit its bar, half a
// row left empty where the columns fold to halves (a small laptop's screen), or a Today whose first
// answer needs scrolling. First it reads the stylesheets for a small-screen rule that a
// later rule undoes: that is how the phone's inbox once lost its one-column layout.
//
//   node scripts/check-pages.mjs                  the layout, in Charcoal (about a minute)
//   node scripts/check-pages.mjs --skin all       every scheme (--skin day, --skin gym,deep: only those)
//   node scripts/check-pages.mjs --cb             in the colour-blind palette
//   node scripts/check-pages.mjs --plain          without the web typeface, as a first visit starts and some networks stay
//   node scripts/check-pages.mjs --shots          a picture of every page, compared with the last ones
//                                                 accepted; a report to open
//   node scripts/check-pages.mjs --accept         the last pictures become the ones to compare with
//   node scripts/check-pages.mjs --only home,fight   only the pages whose address starts so
//   node scripts/check-pages.mjs --in ufc,agency     only these of the careers (start, guide, ufc, talks, year, night,
//                                                    amateur, agency, saved: the title with a career)
//   node scripts/check-pages.mjs --part 1/2          the first half of each career's pages (two runs at once)
//   node scripts/check-pages.mjs --json out.json     the problems as data
//   node scripts/check-pages.mjs --size medium       only this of the screens (laptop, medium, phone)
//
// It drives the computer's own Edge or Chrome through its DevTools port, with nothing to install.
// Without one it says so and passes. CHROME_PATH names another browser.

import { createServer } from "vite";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";
import { exe, helpers, openBrowser, wait } from "./browser.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const SHOTS = flag("shots");
const ONLY = opt("only")?.split(",");
const IN = opt("in")?.split(",");
const [PART, PARTS] = (opt("part") ?? "1/1").split("/").map(Number);
const dir = join(root, "node_modules/.cache/pages");
const NOW = join(dir, "now");
const BASE = join(dir, "accepted");

if (flag("accept")) {
  if (!existsSync(NOW)) throw new Error("no pictures yet: run with --shots first");
  rmSync(BASE, { recursive: true, force: true });
  cpSync(NOW, BASE, { recursive: true });
  console.log(`${readdirSync(BASE).length} pictures accepted`);
  process.exit(0);
}

const SIZES = [
  { id: "laptop", w: 1366, h: 768, mobile: false },
  { id: "medium", w: 1024, h: 768, mobile: false },
  { id: "phone", w: 375, h: 812, mobile: true },
].filter((s) => !opt("size") || opt("size").split(",").includes(s.id));
/** Night, the scheme the game opens in; with --skin another one, some of them, or all (state/theme.ts). */
const SKINS = ["charcoal", "night", "deep", "volt", "gym", "day"];
const THEMES = opt("skin") === "all" ? SKINS : opt("skin") ? SKINS.filter((x) => opt("skin").split(",").includes(x)) : ["charcoal"];
/** The colour-blind palette instead of the usual one. */
const CB = flag("cb");

const found = [];

// ---------- the stylesheet ----------

/** A rule for phones, or for short windows, that a later rule for every size undoes: the same selector, the same property. */
function undone() {
  // The sheets in the order the game loads them, as one: a later one can undo an earlier one's.
  const sheets = [...readFileSync(join(root, "src/ui/styles.css"), "utf8").matchAll(/@import "\.\/([^"]+)"/g)].map((m) => m[1]);
  const starts = [];
  let css = "";
  for (const s of sheets) {
    starts.push(css.length);
    css += `${readFileSync(join(root, "src/ui", s), "utf8").replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))}\n`;
  }
  const line = (i) => {
    let k = starts.length - 1;
    while (k > 0 && starts[k] > i) k--;
    return `${sheets[k].replace("css/", "")}:${css.slice(starts[k], i).split("\n").length}`;
  };
  const rules = [];
  const walk = (from, to, media) => {
    let i = from;
    while (i < to) {
      const open = css.indexOf("{", i);
      if (open < 0 || open >= to) break;
      const head = css.slice(i, open).trim().replace(/^[;}\s]+/, "");
      let d = 1;
      let j = open + 1;
      while (d && j < to) {
        if (css[j] === "{") d++;
        else if (css[j] === "}") d--;
        j++;
      }
      if (head.startsWith("@media")) walk(open + 1, j - 1, `${media} ${head}`);
      else if (/^@(supports|layer|container)/.test(head)) walk(open + 1, j - 1, media);
      else if (!head.startsWith("@")) {
        const decl = css.slice(open + 1, j - 1).split(";").map((x) => x.trim()).filter(Boolean).map((x) => [x.slice(0, x.indexOf(":")).trim(), x.slice(x.indexOf(":") + 1).trim()]);
        for (const sel of head.split(/,(?![^(]*\))/)) rules.push({ sel: sel.trim().replace(/\s+/g, " "), decl, media, i: open });
      }
      i = j;
    }
  };
  walk(0, css.length, "");
  const sides = (p) => ["top", "right", "bottom", "left"].map((x) => `${p}-${x}`);
  const SHORT = { margin: sides("margin"), padding: sides("padding"), font: ["font-size", "font-weight", "line-height"], background: ["background-color"], "grid-template": ["grid-template-columns", "grid-template-rows"], flex: ["flex-basis", "flex-grow"] };
  for (const r of rules) {
    if (!/max-(width|height)/.test(r.media)) continue;
    for (const [p, v] of r.decl) {
      if (v.includes("!important")) continue;
      const by = rules.find((x) => x.i > r.i && !x.media && x.sel === r.sel && x.decl.some(([q]) => q === p || SHORT[q]?.includes(p) || SHORT[p]?.includes(q)));
      if (by) found.push({ kind: "undone", page: line(r.i), at: "", text: `${r.sel} { ${p}: ${v} } on a small screen, undone at ${line(by.i)}` });
    }
  }
}
undone();

if (!exe) {
  console.log("No Edge or Chrome on this computer: the page checks are skipped.");
  process.exit(0);
}

// ---------- in the page ----------

/** What a reader would trip over on the page as it stands. */
function audit() {
  // The screen's own width: a phone stretches innerWidth to whatever sticks out, and shows the page smaller.
  const W = Math.min(innerWidth, window.__w ?? innerWidth);
  const out = [];
  const styles = new Map();
  const cs = (e) => { let s = styles.get(e); if (!s) styles.set(e, (s = getComputedStyle(e))); return s; };
  const name = (e) => e.tagName.toLowerCase() + (typeof e.className === "string" && e.className.trim() ? `.${e.className.trim().split(/\s+/).slice(0, 2).join(".")}` : "");
  const where = (e) => { const p = []; for (let x = e; x && x !== document.body && p.length < 3; x = x.parentElement) if (typeof x.className === "string" && x.className.trim()) p.unshift(name(x)); return p.join(" > "); };
  const say = (kind, e, text) => out.push({ kind, at: where(e), text: (text ?? e.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 60) });
  // A page that didn't come up says nothing, and so nothing is wrong with it: that is wrong.
  const said = (document.getElementById("main") ?? document.getElementById("root")).innerText.trim();
  if (said.length < 60 || document.querySelector("#main .fault")) say("error", document.getElementById("root"), `next to nothing on the page: "${said.slice(0, 50)}"`);
  if (document.documentElement.scrollWidth > W + 1) {
    const wide = [...document.querySelectorAll("#root *")].filter((e) => {
      const r = e.getBoundingClientRect();
      if (r.right <= W + 1 || !r.width) return false;
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (cs(a).overflowX !== "visible") return false;
      return true;
    });
    say("wide", wide[wide.length - 1] ?? document.body, `the page is ${document.documentElement.scrollWidth} wide on a screen of ${W}`);
  }
  // On a laptop a table fits its panel: its last column is as good as gone behind a sideways scroll.
  if (W > 1000) for (const t of document.querySelectorAll("#root table")) {
    for (let a = t.parentElement; a && a !== document.body; a = a.parentElement) {
      const c = cs(a);
      if (c.overflowX !== "auto" && c.overflowX !== "scroll" && c.overflowX !== "hidden") continue;
      if (t.getBoundingClientRect().width > a.clientWidth + 3) say("table", t, `${Math.round(t.getBoundingClientRect().width - a.clientWidth)} px too wide: ${[...t.querySelectorAll("th")].map((h) => h.textContent.trim()).filter(Boolean).join(", ").slice(0, 60)}`);
      break;
    }
  }
  // Colours, for how readable the text is.
  const rgba = (v) => {
    const m = v.match(/-?[\d.]+(?:e-?\d+)?%?/g)?.map((x) => (x.endsWith("%") ? Number(x.slice(0, -1)) / 100 : Number(x)));
    if (!m) return null;
    return v.startsWith("color(") ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : v.startsWith("rgb") ? [m[0], m[1], m[2], m[3] ?? 1] : null;
  };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (c) => { const [r, g, b] = c.map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const behind = (e) => {
    const stack = [];
    for (let a = e; a; a = a.parentElement) {
      const s = cs(a);
      // A plate with a cut corner is its colour drawn as a gradient (css/parts.css).
      const plate = /^linear-gradient\(225deg, rgba\(0, 0, 0, 0\) [\d.]+px, ((?:rgb|color)[^)]*\)) [\d.]+px\)$/.exec(s.backgroundImage)?.[1];
      if (plate) {
        const c = rgba(plate);
        if (c) { stack.push(c); if (c[3] >= 1) break; continue; }
      }
      // A stage's soft light over its own colour: near enough that colour. Any other picture: no telling.
      if (s.backgroundImage !== "none" && !s.webkitBackgroundClip?.includes("text") && (/url\(/.test(s.backgroundImage) || !(rgba(s.backgroundColor)?.[3] >= 1))) return null;
      if (Number(s.opacity) < 1 || s.mixBlendMode !== "normal") return null;
      const c = rgba(s.backgroundColor);
      if (!c) return null;
      if (c[3] > 0) stack.push(c);
      if (c[3] >= 1) break;
      // Placed over something that isn't a parent: no telling what's behind.
      if ((s.position === "absolute" || s.position === "fixed") && c[3] < 1) return null;
    }
    let c = [255, 255, 255, 1];
    for (const x of stack.reverse()) c = over(x, c);
    return c;
  };
  const lines = [];
  const walk = document.createTreeWalker(document.getElementById("root") ?? document.body, NodeFilter.SHOW_TEXT);
  for (let t; (t = walk.nextNode()); ) {
    const text = t.data.trim();
    const e = t.parentElement;
    if (!text || !e || /^(SCRIPT|STYLE|OPTION|NOSCRIPT)$/.test(e.tagName) || e.closest("[aria-hidden=true], .sr-only, .skip")) continue;
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(t);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) continue;
    const s = cs(e);
    // Where it's cut: the nearest box that hides what runs over it. A box that scrolls, and one
    // that ends in an ellipsis or after a number of lines, is meant.
    let free = true;
    let pinned = false;
    let cut = null;
    // What of it shows: a list that scrolls hides the lines past its edge.
    const box = { l: -1e9, t: -1e9, r: 1e9, b: 1e9 };
    for (let a = e; a && a !== document.body; a = a.parentElement) {
      const c = cs(a);
      if (c.position === "fixed" || c.position === "sticky") pinned = true;
      if (c.overflowX !== "visible" || c.overflowY !== "visible") {
        const r = a.getBoundingClientRect();
        box.l = Math.max(box.l, r.left);
        box.t = Math.max(box.t, r.top);
        box.r = Math.min(box.r, r.right);
        box.b = Math.min(box.b, r.bottom);
      }
      if (!free || cut) continue;
      if (c.overflowX === "auto" || c.overflowX === "scroll") { free = false; continue; }
      if (c.overflowX === "visible" && c.overflowY === "visible") continue;
      if (c.textOverflow === "ellipsis" || (c.webkitLineClamp && c.webkitLineClamp !== "none")) { free = false; continue; }
      const r = a.getBoundingClientRect();
      if (r.height < 2 || r.width < 2) { if (a.textContent.trim().length && r.height > 2) cut = a; free = false; continue; }
      if (c.overflowX !== "visible" && rects.some((x) => x.right > r.right + 2 || x.left < r.left - 2)) cut = a;
      else if (c.overflowY !== "visible" && rects.some((x) => x.top < r.bottom - 1 && x.bottom > r.bottom + x.height * 0.35)) cut = a;
    }
    if (cut) say("cut", e, text);
    // Past the screen's edge, where nothing scrolls to it: the page itself hides what runs over it.
    else if (free && rects.some((x) => x.right > W + 1 || x.left < -1)) say("off", e, text);
    // A button or a heading that ends in an ellipsis says too little.
    const btn = e.closest("button, .btn, th");
    // (Words kept for a screen reader alone, in a box a pixel wide, aren't shown short: the phone's Continue.)
    if (btn && e.clientWidth > 1 && cs(e).textOverflow === "ellipsis" && e.scrollWidth > e.clientWidth + 1) say("short", e, text);
    if (rects.length > 3 && rects.reduce((n, r) => n + r.width, 0) / rects.length < 16) say("squeezed", e, text);
    // A symbol that only decorates (the stars not earned) is hidden from a screen reader and may be pale.
    if (e.closest("[aria-hidden=true]") && !/[\p{L}\p{N}]/u.test(text)) continue;
    const px = parseFloat(s.fontSize);
    const fg = rgba(s.color);
    // Big words drawn as an outline are seen by their line, not their fill.
    const bg = fg && s.webkitTextFillColor === s.color && !parseFloat(s.webkitTextStrokeWidth) ? behind(e) : null;
    if (fg && bg) {
      const c = over(fg, bg);
      const [hi, lo] = [lum(c), lum(bg)].sort((a, b) => b - a);
      const ratio = (hi + 0.05) / (lo + 0.05);
      // The usual measure (WCAG AA): 4.5 to 1, and 3 to 1 for big or bold words. A button that's off is meant to be pale.
      if (ratio < (px >= 24 || (px >= 18.5 && Number(s.fontWeight) >= 700) ? 3 : 4.5) - 0.05 && !e.closest("button:disabled, [disabled]")) say("faint", e, `${ratio.toFixed(1)}:1 ${text}`);
    }
    // A button that floats over a list that scrolls on under it (the way back to the latest line) is meant to.
    if (!pinned && !e.closest("[data-floats]")) for (const r of rects) {
      const x = { t, e, l: Math.max(box.l, r.left), r: Math.min(box.r, r.right), a: Math.max(box.t, r.top + r.height * 0.2), b: Math.min(box.b, r.bottom - r.height * 0.2), text };
      if (x.r - x.l > 1 && x.b - x.a > 1) lines.push(x);
    }
  }
  // Text over other text: the middles of two lines from different places in the same spot.
  lines.sort((x, y) => x.a - y.a);
  for (let i = 0; i < lines.length; i++) {
    const x = lines[i];
    for (let j = i + 1; j < lines.length && lines[j].a < x.b - 1; j++) {
      const y = lines[j];
      if (x.t === y.t || Math.min(x.r, y.r) - Math.max(x.l, y.l) < 4) continue;
      if (Math.min(x.b, y.b) - y.a < 1) continue;
      say("over", y.e, `"${y.text.slice(0, 24)}" over "${x.text.slice(0, 24)}"`);
    }
  }
  // Words side by side stand on one line, whatever their sizes: a name, its record and its odds that
  // each sit a few pixels higher or lower look careless. (A face, a bar, the bar on top and the one at the foot keep to the middle; two names on a stage have their own foot.)
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;left:0;top:0;font:400 100px/1 var(--text);white-space:nowrap;visibility:hidden";
  probe.innerHTML = '<span>x</span><i style="display:inline-block;width:1px;height:0"></i>';
  document.body.append(probe);
  const rise = (probe.lastChild.getBoundingClientRect().bottom - probe.firstChild.getBoundingClientRect().top) / 100;
  probe.remove();
  const firstLine = (e) => {
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let t; (t = w.nextNode()); ) {
      const i = t.data.search(/\S/);
      if (i < 0 || t.parentElement.closest("kbd") || !t.parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const range = document.createRange();
      range.setStart(t, i);
      range.setEnd(t, i + 1);
      const r = range.getBoundingClientRect();
      if (r.width) return r.top + rise * parseFloat(cs(t.parentElement).fontSize);
    }
    return null;
  };
  for (const g of document.querySelectorAll("#root *")) {
    if (!/flex|grid/.test(cs(g).display) || g.closest(".bar-top, .tabbar, .mk-foot, .bill, .oct, svg, [aria-hidden=true]")) continue;
    const kids = [...g.children].filter((k) => cs(k).position !== "absolute" && !k.matches(".oct, .form, [role=img], kbd")).map((k) => ({ k, r: k.getBoundingClientRect(), at: firstLine(k) })).filter((x) => x.at !== null && x.r.height && x.r.height <= 80);
    for (let i = 1; i < kids.length; i++) {
      const a = kids[i - 1], b = kids[i], d = Math.abs(a.at - b.at);
      if (d < 1.6 || d > 6 || Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) < Math.min(a.r.height, b.r.height) * 0.4) continue;
      say("line", b.k, `"${b.k.textContent.trim().slice(0, 22)}" stands ${d.toFixed(0)} px ${b.at > a.at ? "under" : "over"} "${a.k.textContent.trim().slice(0, 22)}"`);
    }
  }
  // Buttons over each other: a press would land on the wrong one.
  const press = [...document.querySelectorAll("#root button, #root a.btn, #root select, #root input:not([type=hidden])")].map((e) => {
    const r = e.getBoundingClientRect();
    const box = { e, l: r.left, t: r.top, r: r.right, b: r.bottom };
    let free = true;
    for (let a = e; a && a !== document.body; a = a.parentElement) {
      const c = cs(a);
      if (c.position === "fixed" || c.position === "sticky" || c.visibility === "hidden") return null;
      if (a === e || (c.overflowX === "visible" && c.overflowY === "visible")) continue;
      const q = a.getBoundingClientRect();
      // A control that runs under its panel's edge, where nothing scrolls to it.
      if (c.overflowX === "auto" || c.overflowX === "scroll") free = false;
      else if (free && c.overflowX !== "visible" && q.width > 2 && q.height > 2 && r.right > q.right + 3 && r.left < q.right - 3) say("cut", e, `the control "${(e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 30)}" runs ${Math.round(r.right - q.right)} px past its panel`);
      box.l = Math.max(box.l, q.left);
      box.t = Math.max(box.t, q.top);
      box.r = Math.min(box.r, q.right);
      box.b = Math.min(box.b, q.bottom);
    }
    return box.r - box.l > 4 && box.b - box.t > 4 ? box : null;
  }).filter(Boolean).sort((x, y) => x.t - y.t);
  for (let i = 0; i < press.length; i++) {
    const x = press[i];
    for (let j = i + 1; j < press.length && press[j].t < x.b - 3; j++) {
      const y = press[j];
      if (Math.min(x.r, y.r) - Math.max(x.l, y.l) < 3 || Math.min(x.b, y.b) - y.t < 3 || x.e.contains(y.e) || y.e.contains(x.e)) continue;
      say("over", y.e, `the button "${(y.e.textContent || y.e.tagName).trim().slice(0, 20)}" over "${(x.e.textContent || x.e.tagName).trim().slice(0, 20)}"`);
    }
  }
  // Where the twelve columns fold to halves, a half with nothing beside it leaves half the row empty.
  if (W > 860 && W <= 1180) for (const g of document.querySelectorAll("#root .grid")) {
    const gw = g.getBoundingClientRect().width;
    if (gw < 400 || cs(g).display !== "grid") continue;
    const kids = [...g.children].map((k) => ({ k, r: k.getBoundingClientRect() })).filter((x) => x.r.width && x.r.height && cs(x.k).position !== "absolute").sort((a, b) => a.r.top - b.r.top);
    for (let i = 0; i < kids.length; ) {
      let j = i, used = 0;
      for (; j < kids.length && kids[j].r.top < kids[i].r.top + 2; j++) used += kids[j].r.width;
      if (used < gw * 0.62) say("half", kids[i].k, `${Math.round(100 - (used / gw) * 100)}% of the row empty beside ${name(kids[i].k)}`);
      i = j;
    }
  }
  // A record, a score or a span of numbers reads as one: never "0-" and a "0" on the next line.
  const told = new Set();
  for (const p of document.querySelectorAll("#root *")) {
    if (![...p.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
    const parts = [];
    const tree = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    // (What stands in a box of its own isn't the end of the record before it: "11-0" and, under it, "22".)
    let all = "";
    for (let n = tree.nextNode(); n; n = tree.nextNode()) {
      if (n.parentElement !== p && cs(n.parentElement).display !== "inline") all += "\n";
      parts.push({ n, at: all.length });
      all += n.data;
      if (n.parentElement !== p && cs(n.parentElement).display !== "inline") all += "\n";
    }
    const point = (o) => { const x = parts.filter((q) => q.at <= o && o < q.at + q.n.data.length)[0]; return [x.n, o - x.at]; };
    for (const m of all.matchAll(/(?<![\d\-–.])\d{1,3}[-–]\d{1,3}(?:[-–]\d{1,3})?(?![\d%])/g)) {
      const r = document.createRange();
      const [last, at] = point(m.index + m[0].length - 1);
      r.setStart(...point(m.index));
      r.setEnd(last, at + 1);
      const on = [...r.getClientRects()].filter((x) => x.width > 0.5 && x.height > 1);
      if (on.length < 2 || on[on.length - 1].top < on[0].top + on[0].height * 0.6 || getComputedStyle(p).visibility === "hidden") continue;
      const key = `${m[0]}@${Math.round(on[0].left)}:${Math.round(on[0].top)}`;
      if (told.has(key)) continue;
      told.add(key);
      say("split", p, m[0]);
    }
  }
  const seen = new Set();
  return out.filter((x) => { const k = `${x.kind}|${x.at}|${x.kind === "wide" ? "" : x.text.replace(/\d+/g, "#").slice(0, 20)}`; return !seen.has(k) && seen.add(k); });
}

/** Today's first call: the first button of what waits (or of the stage, when somebody asks there), in view without scrolling. */
function firstAnswer() {
  const bar = document.querySelector(".tabbar")?.getBoundingClientRect();
  const foot = bar && bar.height ? bar.top : innerHeight;
  const b = [...document.querySelectorAll("#main .band .btn, #main .needs-you .btn")].map((x) => x.getBoundingClientRect()).filter((r) => r.width && r.height)[0];
  const who = document.querySelector("#main .needs-you")?.getBoundingClientRect();
  return { button: b ? Math.round(b.bottom) : null, waits: who ? Math.round(who.top) : null, foot: Math.round(foot) };
}
/** The menu on the left and the bar on top, whole: no entry cut, none left over, and the page's name clear of what stands on the right. */
function bars() {
  const out = [];
  const box = (e) => e.getBoundingClientRect();
  const shown = (e) => { const r = box(e); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
  const cut = (e) => shown(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible";
  const side = document.querySelector(".side");
  if (side && shown(side)) {
    const nav = side.querySelector(".side-nav");
    const own = side.querySelector(".side-own");
    if (nav.scrollHeight > nav.clientHeight + 1) out.push(`the menu needs ${nav.scrollHeight} px and has ${nav.clientHeight}`);
    for (const a of side.querySelectorAll("a")) {
      if (!shown(a)) continue;
      if (box(a).right > box(side).right + 1) out.push(`${a.innerText.split("\n")[0]} runs out of the menu`);
      for (const e of [a, ...a.children]) if (cut(e)) out.push(`${e.textContent} is cut short in the menu`);
    }
    if (own && box(own).bottom > innerHeight + 1) out.push("Guide and Settings run off the screen");
  }
  const here = document.querySelector(".bar-here");
  if (here && shown(here)) {
    const right = [...document.querySelectorAll(".bar-top > :not(.bar-here)")].filter(shown).map((e) => box(e).left);
    const end = Math.min(innerWidth, ...right);
    for (const e of here.children) if (shown(e) && box(e).right > end + 1) out.push(`${e.textContent.slice(0, 40)} runs ${Math.round(box(e).right - end)} px under what stands on the right`);
    const name = here.firstElementChild;
    if (name && cut(name)) out.push(`the page's name is cut short: ${name.textContent}`);
  }
  return out;
}

// ---------- the pictures ----------

/** The pixels of a PNG as Chrome writes them: eight bits a channel, not interlaced. */
function readPng(buf) {
  let at = 8;
  let w = 0;
  let h = 0;
  let ch = 0;
  const data = [];
  while (at < buf.length) {
    const len = buf.readUInt32BE(at);
    const type = buf.toString("latin1", at + 4, at + 8);
    const body = buf.subarray(at + 8, at + 8 + len);
    if (type === "IHDR") { w = body.readUInt32BE(0); h = body.readUInt32BE(4); ch = body[9] === 6 ? 4 : body[9] === 2 ? 3 : 0; }
    if (type === "IDAT") data.push(body);
    at += 12 + len;
  }
  if (!ch) throw new Error("a kind of PNG this doesn't read");
  const raw = inflateSync(Buffer.concat(data));
  const row = w * ch;
  const px = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)];
    for (let i = 0; i < row; i++) {
      const v = raw[y * (row + 1) + 1 + i];
      const a = i >= ch ? px[y * row + i - ch] : 0;
      const b = y ? px[(y - 1) * row + i] : 0;
      const c = y && i >= ch ? px[(y - 1) * row + i - ch] : 0;
      let p = 0;
      if (f === 1) p = a;
      else if (f === 2) p = b;
      else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[y * row + i] = (v + p) & 255;
    }
  }
  return { w, h, ch, px };
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function writePng(w, h, px) {
  const chunk = (type, body) => {
    const b = Buffer.alloc(body.length + 12);
    b.writeUInt32BE(body.length, 0);
    b.write(type, 4, "latin1");
    body.copy(b, 8);
    let c = 0xffffffff;
    for (let i = 4; i < body.length + 8; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
    b.writeUInt32BE((c ^ 0xffffffff) >>> 0, body.length + 8);
    return b;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

/** How much of a page changed, with a picture of where: the changed pixels in red on the rest faded. */
function compare(was, now) {
  const A = readPng(was);
  const B = readPng(now);
  const w = Math.max(A.w, B.w);
  const h = Math.max(A.h, B.h);
  const out = Buffer.alloc(w * h * 3, 255);
  let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = y < A.h && x < A.w ? (y * A.w + x) * A.ch : -1;
    const b = y < B.h && x < B.w ? (y * B.w + x) * B.ch : -1;
    const o = (y * w + x) * 3;
    const diff = a < 0 || b < 0 || Math.max(Math.abs(A.px[a] - B.px[b]), Math.abs(A.px[a + 1] - B.px[b + 1]), Math.abs(A.px[a + 2] - B.px[b + 2])) > 28;
    if (diff) { n++; out.set([230, 30, 40], o); }
    else for (let k = 0; k < 3; k++) out[o + k] = 200 + Math.round(B.px[b + k] * 0.2);
  }
  return { share: n / (w * h), png: () => writePng(w, h, out) };
}

// ---------- the walk ----------

const LABEL = { undone: "a small-screen rule undone", menu: "the menu doesn't fit its bar", wide: "wider than the screen", table: "a table wider than its panel", cut: "cut off", off: "off the screen", short: "button cut short", squeezed: "squeezed", split: "a record split over two lines", faint: "too faint", over: "over other text", line: "beside each other, not on one line", half: "half the row empty", error: "error", band: "Today's first answer needs scrolling" };
const server = await createServer({ root, configFile: join(root, "vite.config.ts"), logLevel: "error", server: { port: 5639, strictPort: false, hmr: false, watch: null, host: "127.0.0.1" } });
await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
const br = await openBrowser();
let shots = 0;
let pages = 0;
const t0 = Date.now();
try {
  let here = "";
  br.on((m) => {
    if (m.method === "Runtime.exceptionThrown") found.push({ kind: "error", page: here, at: "", text: (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).split("\n")[0] });
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") found.push({ kind: "error", page: here, at: "", text: m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 160) });
  });
  for (const d of ["Page", "Runtime"]) await br.cdp(`${d}.enable`);
  await br.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `(${helpers})(); addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}.toast{display:none!important}"; document.head.append(s); });` });
  /** Without movement, as a rule: a page is looked at when it stands still. */
  const still = (on) => br.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: on ? "reduce" : "no-preference" }] });
  await still(true);
  const size = async (s) => {
    await br.cdp("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: s.mobile });
    await br.run(`void (window.__w = ${s.w})`).catch(() => undefined);
  };
  await size(SIZES[0]);
  if (flag("plain")) {
    await br.cdp("Network.enable");
    await br.cdp("Network.setBlockedURLs", { urls: ["*fonts.googleapis.com*", "*fonts.gstatic.com*"] });
  }
  await br.cdp("Page.navigate", { url });
  for (let i = 0; i < 200 && !(await br.run(`!!document.querySelector("#root > *") && !!window.__make`).catch(() => false)); i++) await wait(100);
  if (CB) await br.run(`document.documentElement.dataset.cb = ""`);
  if (SHOTS) {
    rmSync(NOW, { recursive: true, force: true });
    mkdirSync(NOW, { recursive: true });
  }
  /** What's wrong on the page as it stands, and its picture when asked. */
  const look = async (world, p, s, theme, tall) => {
    pages++;
    // (The stand-in letters are smaller in their line: only Archivo is held to one line.)
    for (const x of await br.run(`(${audit})()`)) if (x.kind !== "line" || !flag("plain")) found.push({ ...x, page: here });
    if (!SHOTS) return;
    // The bar at the phone's foot would sit in the middle of the picture.
    await br.run(`{ const b = document.querySelector(".tabbar"); if (b) b.style.visibility = "hidden"; }`);
    const { data } = await br.cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: s.w, height: Math.min(tall, 5200), scale: 1 } });
    await br.run(`{ const b = document.querySelector(".tabbar"); if (b) b.style.visibility = ""; }`);
    writeFileSync(join(NOW, `${world}_${p.replace(/[^\w-]+/g, "~")}_${s.id}_${theme}.png`), Buffer.from(data, "base64"));
    shots++;
  };
  /** This run's share of a list of pages. */
  const mine = (list) => list.filter((_, i) => i % PARTS === PART - 1);
  const named = (world, p, s, theme) => `${world} #/${p} (${s.id}${theme === "charcoal" ? "" : `, ${theme}`})`;
  /** The two bars of the menu hold every name at any width a computer's window has, on a page of each place. */
  const menuFits = async (list) => {
    const firsts = [...new Map(list.map((p) => [p.split(/[/?]/)[0], p])).values()];
    for (const p of firsts) {
      await br.run(`__to(${JSON.stringify(p)})`);
      for (const w of [901, 1024, 1181, 1261, 1366, 1720]) {
        await size({ ...SIZES[0], w });
        for (const text of await br.run(`(${bars})()`)) found.push({ kind: "menu", page: here, at: ".bar-top", text: `at ${w} px, ${text}` });
      }
      await size(SIZES[0]);
    }
  };
  const walk = async (world, list) => {
    for (const s of SIZES) {
      await size(s);
      for (const theme of THEMES) for (const p of list) {
        if (ONLY && !ONLY.some((o) => (o === "title" ? p === "" : p.startsWith(o)))) continue;
        here = named(world, p, s, theme);
        const tall = await br.run(`__to(${JSON.stringify(p)}, "${theme}")`);
        await look(world, p, s, theme, tall);
        if (p === "home") {
          // On a phone the stage comes first: who waits has to show under it, the answer a thumb's move away.
          const r = await br.run(`(${firstAnswer})()`);
          if (r.button === null ? r.waits === null : s.id === "phone" ? Math.min(r.button, r.waits ?? 1e9) > r.foot : r.button > r.foot) found.push({ kind: "band", page: here, at: ".needs-you", text: `the first button ends at ${r.button}, who waits starts at ${r.waits}, the screen ends at ${r.foot}` });
          if (s.id === "laptop" && theme === THEMES[0]) await menuFits(list);
        }
      }
    }
    await size(SIZES[0]);
  };
  /** A fight watched from the card to the books, each step at every size. */
  const watch = async () => {
    const seen = [];
    for (const step of ["card", "round", "call", "corner", "reading", "result", "books"]) {
      here = `night #/fightnight, ${step}`;
      // The judges' cards are read one by one only to somebody who lets things move.
      await still(step !== "reading");
      const there = await br.run(`__fight("${step}")`);
      await still(true);
      if (!there) continue;
      seen.push(step);
      for (const s of SIZES) {
        await size(s);
        for (const theme of THEMES) {
          here = named("night", `fightnight, the ${step}`, s, theme);
          await look("night", `fightnight-${step}`, s, theme, await br.run(`__theme("${theme}")`));
        }
      }
      await size(SIZES[0]);
      await br.run(`__theme()`);
    }
    console.log(`  night: the ${seen.join(", the ")}`);
    if (seen.length < 4) found.push({ kind: "error", page: "night #/fightnight", at: "", text: `only ${seen.length} steps of a watched fight came up: ${seen.join(", ")}` });
  };
  /** The guided first camp, step by step: each page opened, its one mark found, the step done. */
  const guide = async () => {
    const miss = (text) => found.push({ kind: "error", page: here, at: "", text });
    const at = async (name, path) => {
      for (const s of SIZES) {
        await size(s);
        for (const theme of THEMES) {
          here = named("guide", `${path ?? "fightnight"}, step ${name}`, s, theme);
          const tall = path ? await br.run(`__to(${JSON.stringify(path)}, "${theme}")`) : await br.run(`__theme("${theme}")`);
          if (!/^home/.test(name) && !(await br.run(`__guide.at("${name.split("-")[0]}")`))) miss(`no "${name}" mark to be seen`);
          await look("guide", name, s, theme, tall);
        }
      }
      await size(SIZES[0]);
      await br.run(`__theme()`);
    };
    const now = () => br.run("__guide.now()");
    const press = async (re, where) => { if (!(await br.run(`__guide.press(${JSON.stringify(re)}, ${JSON.stringify(where ?? "")})`))) miss(`no button "${re}"`); };
    const expect = async (n, mark) => {
      const g = await now();
      if (g.n !== n || g.mark !== mark) miss(`step ${g.n} "${g.mark}", not step ${n} "${mark}"`);
      return g.to;
    };
    const seen = [];
    const step = async (n, mark) => { const to = await expect(n, mark); await at(mark, to); seen.push(mark); };
    await at("home", "home");
    await step(1, "offer");
    await press("Accept");
    await step(2, "training");
    await press("^Leave it");
    await step(3, "team");
    // Changing the control is doing the step.
    await press("^Nutritionist", ".gd");
    await step(4, "report");
    await press("^On to the plan");
    await step(4, "plan");
    await press("^Good with");
    await at("home-camp", "home");
    for (const mark of ["media", "scale", "fight"]) {
      await br.run("__guide.days()");
      await step(mark === "fight" ? 6 : 5, mark);
      if (mark === "media") await press("Show respect");
      if (mark !== "scale") continue;
      await press("Shake hands|extra hour|Take the fight");
      // A miss on the scale, either side's, is a decision of its own, and the face-off comes after it.
      for (let i = 0; i < 3; i++) {
        const g = await now();
        if (g.n !== 5 || g.mark !== "scale") break;
        await at("scale", g.to);
        seen.push("scale");
        await press("Shake hands|extra hour|Take the fight|Accept the miss");
      }
    }
    await press("^Watch live$");
    if (await br.run(`__fight("corner")`)) {
      await at("corner");
      seen.push("corner");
    }
    await br.run(`__fight("result")`);
    await br.run(`__fight("books")`);
    await step(7, "why");
    await press("^Now the purse");
    await step(7, "purse");
    await press("^Done$", ".gd");
    const g = await now();
    if (g.over !== "done" || g.n) miss(`the guide isn't over: step ${g.n}`);
    console.log(`  guide: ${seen.join(", ")}`);
  };
  // Before a career: the title, New Career, the guide.
  if (!IN || IN.includes("start")) await walk("start", mine(["", "new", "help", "help?part=camp", "new/hand/0", "new/hand/1", "new/hand/2", "new/hand/3", "new/hand/4", "new/door/1", "new/door/5", "new/door/99", "new/real/0", "new/real/3", "new/agency/2", "editor", "editor/fighters/ufc-ilia-topuria", "editor/gyms", "editor/pack"]));
  for (const world of ["guide", "ufc", "talks", "year", "night", "amateur", "agency", "empty", "owner", "retired"]) {
    // The year goes on from the UFC's world.
    if (IN && !IN.includes(world) && !(world === "ufc" && IN.includes("year"))) continue;
    if (world === "night" && ONLY && !ONLY.includes("fightnight")) continue;
    if (world === "guide" && ONLY && !ONLY.includes("guide")) continue;
    // What the talks brought isn't in the next career.
    await br.run("delete window.__busy");
    // The night of somebody who goes the distance: the judges' cards are part of it.
    const day = await br.run(`__make.${world}(${world === "night" ? '"ufc-merab-dvalishvili"' : ""})`);
    if (world === "night") {
      await watch();
      continue;
    }
    if (world === "guide") {
      await guide();
      continue;
    }
    const list = mine(await br.run("__pages()"));
    console.log(`  ${world}: day ${day}, ${list.length} pages`);
    if (!IN || IN.includes(world)) await walk(world, list);
  }
  // The title once there's a career to go on with: a long name, the largest words in the game.
  if ((!IN || IN.includes("saved")) && PART === PARTS) {
    await br.run(`(async () => { await __make.ufc(); const S = await import("/src/state/store.ts"); const w = S.getState().world; const f = w.fighters[w.career.fighters[0]]; f.first = "Maximiliano"; f.surname = "Wolfeschlegelstein"; f.nick = undefined; await S.save(); S.setWorld(null); location.hash = "#/"; })()`);
    await wait(900);
    await walk("saved", [""]);
  }
} finally {
  await br.close();
  await server.close();
}

// ---------- what came out ----------

if (opt("json")) writeFileSync(opt("json"), JSON.stringify(found, null, 1));

const by = new Map();
for (const x of found) {
  const k = `${x.kind}|${x.at}|${x.text.replace(/\d+/g, "#")}`;
  if (!by.has(k)) by.set(k, { ...x, pages: [] });
  by.get(k).pages.push(x.page);
}
const list = [...by.values()].sort((a, b) => Object.keys(LABEL).indexOf(a.kind) - Object.keys(LABEL).indexOf(b.kind));
console.log(`\n${pages} pages looked at in ${Math.round((Date.now() - t0) / 1000)} s`);
for (const x of list) console.log(`  FAIL ${LABEL[x.kind]}: ${x.text}${x.at ? `  [${x.at}]` : ""}\n       ${x.pages.slice(0, 3).join(", ")}${x.pages.length > 3 ? ` and ${x.pages.length - 3} more` : ""}`);

if (SHOTS) {
  if (!existsSync(BASE)) {
    cpSync(NOW, BASE, { recursive: true });
    console.log(`${shots} pictures taken: the first set, kept to compare with.`);
  } else {
    const was = new Set(readdirSync(BASE));
    const now = readdirSync(NOW).filter((x) => x.endsWith(".png"));
    const out = join(dir, "changes");
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    const changed = [];
    for (const f of now) {
      if (!was.has(f)) { if (!ONLY) changed.push({ f, share: 1, fresh: true }); continue; }
      const a = readFileSync(join(BASE, f));
      const b = readFileSync(join(NOW, f));
      if (a.equals(b)) continue;
      const c = compare(a, b);
      if (c.share < 0.0002) continue;
      writeFileSync(join(out, f), c.png());
      changed.push({ f, share: c.share });
    }
    const lost = ONLY ? [] : [...was].filter((f) => !now.includes(f));
    changed.sort((a, b) => b.share - a.share);
    const pct = (v) => `${(v * 100).toFixed(v < 0.01 ? 2 : 1)}%`;
    writeFileSync(join(dir, "report.html"), `<!doctype html><meta charset="utf-8"><title>Pages that changed</title><style>body{font:14px system-ui;margin:20px;background:#f4f4f2}h2{font-size:16px;margin:28px 0 8px}.r{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;align-items:start}img{width:100%;border:1px solid #ccc;background:#fff}small{color:#666}</style><h1>${changed.length} of ${now.length} pages changed</h1>${changed.map((c) => `<h2>${c.f.replace(/_/g, " · ").replace(".png", "")} <small>${c.fresh ? "new" : pct(c.share)}</small></h2><div class="r">${c.fresh ? `<div></div><img src="now/${c.f}"><div></div>` : `<img src="accepted/${c.f}"><img src="now/${c.f}"><img src="changes/${c.f}">`}</div>`).join("")}`);
    console.log(`${shots} pictures taken, ${changed.length} changed${lost.length ? `, ${lost.length} gone` : ""}:`);
    for (const c of changed.slice(0, 40)) console.log(`  ${c.fresh ? "new   " : pct(c.share).padStart(6)} ${c.f.replace(".png", "")}`);
    console.log(`Before, after and where: ${join(dir, "report.html")}\nKeep them with: node scripts/check-pages.mjs --accept`);
  }
}
if (list.length) {
  console.log(`\n${list.length} problem(s) on the pages`);
  process.exit(1);
}
console.log(`Every page fits, at ${SIZES.length === 3 ? "all three sizes" : SIZES.map((s) => s.id).join(" and ")}.`);
process.exit(0);
