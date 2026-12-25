// Back, tested in a real browser. Every page with choices on it (a search, filters, a table's order and
// its page, a section picked, a row opened) is set up, scrolled down and left by one of its own links;
// the browser's Back has to return it exactly as it was left, the place on the page included. Opened
// anew it has to start afresh, and another fighter's page, or another event's, never shows the last
// one's choices. On a computer's window and on a phone's.
//
//   node scripts/check-back.mjs [--only fighters,news] [--part 1/2]

import { createServer } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { exe, helpers, openBrowser, wait } from "./browser.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const only = arg("--only")?.split(",");
const [part, parts] = (arg("--part") ?? "1/1").split("/").map(Number);
if (!exe) {
  console.log("No Edge or Chrome on this computer: the check of Back is skipped.");
  process.exit(0);
}

function tester() {
  const rest = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const until = async (f, ms = 5000) => {
    for (let t = performance.now() + ms; performance.now() < t; ) {
      const v = f();
      if (v) return v;
      await rest(30);
    }
    return null;
  };
  const main = () => document.querySelector("main");
  const words = (e) => e.textContent.trim().replace(/\s+/g, " ");
  const all = (sel) => [...(main()?.querySelectorAll(sel) ?? [])];
  /** What's chosen on the page, what it says, and how far down it is. */
  const look = () => ({
    fields: all("input:not([type=file]), select").map((e) => (e.type === "checkbox" ? e.checked : e.value)),
    on: all(":is(button, a, [role=tab], [role=radio]).on").map((e) => words(e).slice(0, 40)),
    open: all("[aria-expanded]").map((e) => e.getAttribute("aria-expanded")).join(""),
    order: all("th[aria-sort]").map(words),
    rows: all("tr, li, article").length,
    lists: all("[data-keep]").map((e) => Math.round(e.scrollTop)),
    // When it was last saved is true of the moment, not of the page.
    text: main()?.innerText.replace(/\s+/g, " ").replace(/(Last saved [^.]*|Saved after every Continue)\./, "") ?? "",
    y: Math.round(scrollY),
  });
  /** The first thing two looks differ in, in a few words. */
  const differ = (p, q) => {
    for (const k of Object.keys(p)) {
      if (k === "y") continue;
      const a = typeof p[k] === "string" ? p[k] : JSON.stringify(p[k]);
      const b = typeof q[k] === "string" ? q[k] : JSON.stringify(q[k]);
      if (a === b) continue;
      let i = 0;
      while (i < a.length && a[i] === b[i]) i++;
      return `${k}: "${a.slice(Math.max(0, i - 30), i + 60)}" became "${b.slice(Math.max(0, i - 30), i + 60)}"`;
    }
    return "";
  };
  const settle = async () => {
    await frame();
    await until(() => main() && !document.querySelector("[aria-busy=true], main .loading"), 6000);
    await frame();
    await rest(60);
  };
  const open = async (path) => {
    await window.__turn(/^help/.test(path) ? "#/legacy" : "#/help");
    await window.__turn(`#/${path}`);
    await settle();
  };
  /** One choice made, by the control a player would use. */
  const make = async ([what, a, b]) => {
    if (what === "type") {
      const e = await until(() => all("input").find((x) => x.placeholder === a));
      if (!e) return `no field "${a}"`;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, b);
      e.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (what === "pick") {
      const e = await until(() => all("select").find((x) => x.getAttribute("aria-label") === a));
      const v = e && ([...e.options].find((o) => o.value === b) ?? [...e.options].find((o) => o.textContent.trim() === b));
      if (!v) return `no choice "${b}" in "${a}"`;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(e, v.value);
      e.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (what === "press") {
      const e = await until(() => all("button, th.sortable, input[type=checkbox]").find((x) => a.test(x.type === "checkbox" ? words(x.parentElement) : words(x)) && !x.disabled && x.checkVisibility()), 2500);
      if (!e) return `nothing like ${a} to press`;
      e.click();
    }
    await frame();
    await rest(40);
    return null;
  };
  window.__back = {
    /** Set up, left by a link, and Back: what differs. */
    async page({ path, set, to, y = 700 }) {
      await open(path);
      const fresh = look();
      for (const step of set) {
        const no = await make(step);
        if (no) return { no };
      }
      await settle();
      scrollTo({ top: y, behavior: "instant" });
      for (const e of all("[data-keep]")) e.scrollTop = 260;
      await frame();
      const left = look();
      const here = location.hash;
      // A link of the page's own to another page: the nearest to the middle of the window.
      const mid = innerHeight / 2;
      const first = (h) => h.replace(/^#\/?/, "").split(/[/?]/)[0];
      const links = all("a[href^='#/']").filter((e) => first(e.getAttribute("href")) !== first(here) && (!to || to.test(e.getAttribute("href"))) && e.getClientRects().length);
      const a = links.sort((p, q) => Math.abs(p.getBoundingClientRect().top - mid) - Math.abs(q.getBoundingClientRect().top - mid))[0]
        // A page without one is left by the menu.
        ?? (to ? null : [...document.querySelectorAll(".places a, .tabbar a")].find((e) => first(e.getAttribute("href")) !== first(here) && e.checkVisibility()));
      if (!a) return { no: "no link to leave by" };
      a.click();
      if (!(await until(() => location.hash !== here && first(location.hash) !== first(here)))) return { no: "the link didn't turn the page" };
      await settle();
      const top = Math.round(scrollY);
      history.back();
      await until(() => location.hash === here);
      await settle();
      await until(() => Math.abs(Math.round(scrollY) - left.y) <= 2, 1500);
      const back = look();
      // And from the menu, a page like new.
      await open(path);
      const anew = look();
      return { held: differ(left, back), y: [left.y, back.y], moved: !!differ(fresh, left), top, fresh: differ(fresh, anew), anew: anew.y };
    },
    /** From one fighter to the next, and back: each page has its own choices. */
    async next() {
      const { getState } = await import("/src/state/store.ts");
      const w = getState().world;
      const me = w.fighters[w.career.fighters[0]];
      const fought = Object.values(w.fighters).filter((x) => x.promo === "ufc" && x.id !== me.id && x.bouts.filter((b) => w.bouts[b]?.status === "done").length >= 3);
      const [a, b] = fought;
      const on = () => all(".panel .seg button.on").map(words).join();
      await open(`fighter/${a.id}/fights`);
      await make(["press", /^Wins/]);
      const one = on();
      await window.__turn(`#/fighter/${b.id}/fights`);
      await settle();
      const two = on();
      history.back();
      await until(() => location.hash.includes(a.id));
      await settle();
      const three = on();
      history.forward();
      await until(() => location.hash.includes(b.id));
      await settle();
      return { one, two, three, four: on() };
    },
    /** A promotion's own schedule, from the whole one; the followed news, from the news. */
    async within() {
      await open("events");
      await window.__turn("#/events/ksw");
      await settle();
      const cards = all(".ex-list li").length;
      await open("news");
      await window.__turn("#/news?show=follow");
      await settle();
      return { cards, news: all(".big-tabs button.on").map(words).join() };
    },
  };
}

/** The pages, how each is set up, and the link it's left by. */
const UFC = [
  { path: "fighters", set: [["type", "Search a name or a nickname", "an"], ["pick", "Promotion", "ufc"], ["press", /^Age/], ["press", /^Next$/]], to: /fighter\// },
  { path: "events", set: [["press", /^Results$/], ["press", /^All$/], ["press", /^Nov/]], y: 1100 },
  { path: "event", set: [["press", /^(Prelims|Early prelims|Main card)/], ["press", /weight$/]], to: /fighter\//, y: 300 },
  { path: "news", set: [["press", /^Everything$/], ["press", /^Show \d+ more$/]], y: 2500 },
  { path: "legacy/records/ufc", set: [["press", /^Since this world began$/]], to: /fighter\// },
  { path: "legacy/stats/ufc", set: [["press", /^Wrestling$/], ["pick", "Weight class", "WW"]], to: /fighter\// },
  { path: "legacy/history", set: [["press", /^Belts$/]], y: 0 },
  { path: "titles/ufc/HW", set: [["press", /^Show all, back to/]], to: /fighter\//, y: 1500 },
  { path: "rankings/ufc/LW", set: [], to: /fighter\// },
  { path: "finances", set: [["press", /^All of it$/]], y: 400 },
  { path: "fighter/fights", set: [["press", /^Wins/]], y: 500 },
  { path: "fighter", set: [], y: 300 },
  { path: "help", set: [["type", "Ask the guide", "belt"]], y: 300 },
  { path: "help?part=night", set: [], y: 300 },
  { path: "training?tab=styles", set: [], y: 300 },
  { path: "settings?tab=game", set: [], y: 0 },
  { path: "inbox", set: [["press", /^Show \d+ (more|older)/]], to: /fighter\/|media/, y: 200 },
  { path: "inbox", set: [["press", /^Unread$/]], y: 0, unread: true },
];
/** On a phone some of it is other controls: the attributes a group at a time, a table without its minor columns. */
const PHONE = [
  { path: "fighters", set: [["type", "Search a name or a nickname", "an"], ["press", /^Record/], ["press", /^Next$/]], to: /fighter\// },
  { path: "fighter", set: [["press", /^\d+\s?Grappling$/]], y: 700 },
  ...UFC.filter((p) => /^(events|news|event|titles.*)$/.test(p.path)),
];
const AGENCY = [
  { path: "scouting?tab=all", set: [["pick", "Weight class", "LW"]], to: /fighter\//, y: 400 },
  { path: "scouting?tab=watch", set: [], to: /fighter\//, y: 400 },
  { path: "agency", set: [["pick", "Order the clients by", "name"]], y: 200 },
  { path: "amateur/rankings", set: [["press", /^Bantam$/]], to: /fighter\//, y: 300 },
];

const server = await createServer({ root, configFile: join(root, "vite.config.ts"), logLevel: "error", server: { port: 5637, strictPort: false, hmr: false, watch: null, host: "127.0.0.1" } });
await server.listen();
const br = await openBrowser();
const bad = [];
const want = (ok, text) => {
  console.log(`${ok ? "  ok  " : "  NO  "} ${text}`);
  if (!ok) bad.push(text);
};
const lit = (o) => JSON.stringify(o, (_, v) => (v instanceof RegExp ? `__re:${v.source}` : v)).replace(/"__re:((?:[^"\\]|\\.)*)"/g, (_, s) => `/${JSON.parse(`"${s}"`)}/`);
try {
  await br.cdp("Page.enable");
  await br.cdp("Runtime.enable");
  const size = (phone) => br.cdp("Emulation.setDeviceMetricsOverride", phone ? { width: 390, height: 844, deviceScaleFactor: 1, mobile: true } : { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await size(false);
  await br.cdp("Page.navigate", { url: `http://127.0.0.1:${server.httpServer.address().port}/` });
  for (let i = 0; i < 200 && !(await br.run("!!document.querySelector('#root button')").catch(() => false)); i++) await wait(100);
  await br.run(`(${helpers})()`);
  await br.run(`(${tester})()`);
  const round = async (list, phone) => {
    await size(phone);
    for (const [i, p] of list.entries()) {
      if ((only && !only.includes(p.path.split(/[/?]/)[0])) || i % parts !== part - 1) continue;
      let path = p.path;
      // The last UFC card fought; the fighter of the career.
      if (path === "event") path = await br.run(`import("/src/state/store.ts").then((S) => { const w = S.getState().world; const e = Object.values(w.events).filter((x) => x.promo === "ufc" && x.status === "done" && x.bouts.length > 9).sort((a, b) => b.day - a.day)[0]; return "event/" + e.id; })`);
      if (path === "fighter/fights") path = await br.run(`import("/src/state/store.ts").then((S) => { const w = S.getState().world; const f = Object.values(w.fighters).filter((x) => x.promo === "ufc" && x.bouts.filter((b) => w.bouts[b]?.status === "done").length >= 3)[0]; return "fighter/" + f.id + "/fights"; })`);
      const r = await br.run(`window.__back.page(${lit({ ...p, path })})`);
      const at = `${p.path}${phone ? ", on a phone" : ""}`;
      if (r.no) {
        want(false, `${at}: ${r.no}`);
        continue;
      }
      if (p.set.length && !r.moved) want(false, `${at}: setting it up changed nothing`);
      const there = Math.abs(r.y[0] - r.y[1]) <= 2;
      want(!r.held && there, `${at}: Back returns it as it was left${r.held ? `: ${r.held}` : ""}${there ? "" : `, at ${r.y[1]} instead of ${r.y[0]}`}`);
      if (r.top !== 0) want(false, `${at}: the page it led to opened at ${r.top}, not at its top`);
      if (r.fresh || r.anew !== 0) want(false, `${at}: opened anew it isn't like new: ${r.fresh || `at ${r.anew}`}`);
    }
  };
  await br.run("window.__make.ufc()");
  await br.run("window.__make.year()");
  await round(UFC, false);
  if (!only && part === parts) {
    const n = await br.run("window.__back.next()");
    want(/^Wins/.test(n.one) && /^All/.test(n.two) && n.three === n.one && n.four === n.two, `each fighter's page has its own choices (${JSON.stringify(n)})`);
    const v = await br.run("window.__back.within()");
    want(v.cards > 0 && /^Followed/.test(v.news), `a promotion's own schedule and the followed news open from the whole ones (${JSON.stringify(v)})`);
  }
  await round(PHONE, true);
  await size(false);
  if (!only || only.some((x) => /scouting|amateur/.test(x))) {
    await br.run("window.__make.agency()");
    await round(AGENCY, false);
  }
} finally {
  await br.close();
  await server.close();
}
console.log(bad.length ? `\n${bad.length} times Back didn't return a page as it was left.` : "\nBack returns every page as it was left.");
process.exit(bad.length ? 1 : 0);
