// The safety net, tested by breaking things on purpose, in a real browser: a part of the day that
// fails is skipped and noted while the calendar goes on; a page that can't be drawn says so, with
// the rest of the game working around it, and is drawn again once it can be; a watched fight that
// breaks is settled instead of standing still; and Settings lists what went wrong. And one press
// of Quick start is one career, in a browser that has none yet (the development server draws every
// page twice, which used to make two) and a reload finds it again; the world editor is left by the browser's Back as by Done, with
// the last change kept however quickly it's left; and the inbox keeps the message on show open when
// it's read or answered, instead of reading its way through the list.
//
//   node scripts/check-safety.mjs

import { createServer } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { exe, helpers, openBrowser, wait } from "./browser.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
if (!exe) {
  console.log("No Edge or Chrome on this computer: the safety check is skipped.");
  process.exit(0);
}

function breaker() {
  const rest = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, ms = 5000) => {
    for (let t = 0; t < ms; t += 50) {
      const v = f();
      if (v) return v;
      await rest(50);
    }
    return null;
  };
  const button = (re) => [...document.querySelectorAll("button")].find((b) => re.test(b.textContent.trim()));
  const load = () => Promise.all([import("/src/state/store.ts"), import("/src/sim/advance.ts"), import("/src/core/time.ts")]);
  window.__safety = {
    /** One press of Quick start: one career, open and saved. */
    async quick() {
      const P = await import("/src/state/persist.ts");
      const [S] = await load();
      const had = (await P.listSaves()).length;
      (await until(() => button(/Quick start$/)))?.click();
      await until(() => S.getState().world && /^#\/home/.test(location.hash), 20000);
      // A second career would come a second later.
      await rest(3000);
      const saves = await P.listSaves();
      const w = S.getState().world;
      const open = w ? `${w.fighters[w.career.fighters[0]].first} ${w.fighters[w.career.fighters[0]].surname}` : "nobody";
      return { made: saves.length - had, open, saved: saves[0]?.who ?? "nobody" };
    },
    /** A part of the month broken: the days go on, it's noted, and the next month is whole again. */
    async day() {
      const [S, A, T] = await load();
      const w = S.getState().world;
      const ranks = w.promos.ufc.ranks;
      const out = { threw: null, days: 0, noted: [], news: w.news.length };
      w.promos.ufc.ranks = null;
      const from = w.day;
      try {
        do A.advanceDay(w); while (!T.isFirstOfMonth(w.day));
      } catch (e) {
        out.threw = String(e);
      }
      out.days = w.day - from;
      out.noted = (w.faults ?? []).map((f) => f.where);
      w.promos.ufc.ranks = ranks;
      const n = (w.faults ?? []).reduce((s, f) => s + f.n, 0);
      for (let i = 0; i < 5; i++) A.advanceDay(w);
      out.after = (w.faults ?? []).reduce((s, f) => s + f.n, 0) - n;
      S.changed();
      return out;
    },
    /** A page that can't be drawn. */
    async page() {
      const [S] = await load();
      const w = S.getState().world;
      const ranks = w.promos.ufc.ranks;
      location.hash = "#/home";
      await rest(150);
      w.promos.ufc.ranks = null;
      location.hash = "#/rankings/ufc";
      const said = !!(await until(() => document.querySelector(".fault h2")));
      const menu = !!document.querySelector(".places a, .tabbar a");
      w.promos.ufc.ranks = ranks;
      button(/^Try again$/)?.click();
      const back = !!(await until(() => !document.querySelector(".fault") && document.querySelector("main table, main .rk, main .band h1, main h1")));
      return { said, menu, back };
    },
    /** A watched fight that breaks at the third exchange. */
    async fight() {
      const [S, A] = await load();
      const E = await import("/src/engine/sim.ts");
      const w = S.getState().world;
      const ev = A.fightNight(w);
      if (!ev) return { none: true };
      location.hash = "#/fightnight";
      (await until(() => button(/^Watch live$/)))?.click();
      await until(() => document.querySelectorAll(".feed .line").length > 0, 4000);
      const step = E.FightSim.prototype.step;
      const b = ev.bouts.map((id) => w.bouts[id]).find((x) => x.awaiting);
      E.FightSim.prototype.step = () => { throw new Error("broken on purpose"); };
      const toast = !!(await until(() => /worked out at once|Something went wrong/.test(document.querySelector(".toast")?.textContent ?? ""), 9000));
      E.FightSim.prototype.step = step;
      await rest(200);
      return { toast, settled: b.status === "done", noted: (w.faults ?? []).some((f) => /fight/.test(f.where)) };
    },
    /** Seventy unread and nothing open: the page opens one, "Unread" another. A decision answered stays open, with what came of it. */
    async inbox() {
      const [S] = await load();
      const X = await import("/src/career/actions.ts");
      const w = S.getState().world;
      for (const m of [...w.inbox]) if (m.needs && !m.done) X.answer(w, m.id, (m.actions?.find((a) => a.primary) ?? m.actions?.[0] ?? { id: "ok" }).id);
      for (const m of w.inbox) m.read = true;
      for (let i = 0; i < 70; i++) w.inbox.unshift({ id: `chk${i}`, day: w.day, kind: "system", from: "The check", subject: `Letter ${i}`, body: "Checked.", read: false });
      const left = () => w.inbox.filter((m) => /^chk/.test(m.id) && !m.read).length;
      const rows = () => document.querySelectorAll(".msgs-list .mi").length;
      const out = {};
      location.hash = "#/home";
      await rest(100);
      S.changed();
      location.hash = "#/inbox";
      (await until(() => button(/^Unread$/)))?.click();
      await rest(300);
      out.unread = left();
      out.rows = rows();
      document.querySelectorAll(".msgs-list .mi")[3]?.click();
      await rest(200);
      out.next = left();
      out.still = rows();
      button(/^Mark all read$/)?.click();
      await rest(100);
      out.none = rows();
      for (const n of [1, 2]) w.inbox.unshift({ id: `ask${n}`, day: w.day, kind: "system", from: "The check", subject: `Question ${n}`, body: "Checked.", read: false, needs: true, actions: [{ id: "ok", label: "Fine by me", primary: true }] });
      location.hash = "#/home";
      await rest(100);
      S.changed();
      location.hash = "#/inbox";
      (await until(() => button(/^Fine by me/)))?.click();
      await rest(200);
      const open = document.querySelector(".mr-h h2")?.textContent ?? "";
      const asked = w.inbox.find((m) => m.subject === open);
      out.stays = !!asked?.done && !!button(/more wants? an answer/);
      out.fault = !!document.querySelector(".fault");
      return out;
    },
    /** In the world editor from Settings, out by Back; then in the database's, a change and out at once. */
    async editor() {
      const [S] = await load();
      const E = await import("/src/world/editor.ts");
      const D = await import("/src/state/database.ts");
      const out = {};
      const id = S.getState().world.id;
      location.hash = "#/settings?tab=saves";
      (await until(() => button(/^Save and edit this world$/)))?.click();
      out.in = !!(await until(() => S.getState().editing === "career" && location.hash === "#/editor" && document.querySelector(".eds h1"), 9000));
      await rest(100);
      history.back();
      out.back = !!(await until(() => !S.getState().editing && S.getState().world?.id === id && /^#\/settings/.test(location.hash) && button(/^Save now$/), 9000));
      (await until(() => button(/^Save and edit this world$/)))?.click();
      await until(() => S.getState().editing === "career" && location.hash === "#/editor" && button(/^Done$/), 9000);
      await rest(100);
      button(/^Done$/)?.click();
      out.done = !!(await until(() => !S.getState().editing && !S.getState().world, 9000));
      D.clearDatabase();
      location.hash = "#/editor";
      await until(() => S.getState().editing === "database" && button(/^Done$/), 20000);
      const w = S.getState().world;
      const f = Object.values(w.fighters).find((x) => x.real && x.promo === "ufc");
      E.applyEdit(w, { k: "fighter", id: f.id, set: { nick: "Checked" } });
      S.changed();
      button(/^Done$/)?.click();
      await until(() => !S.getState().editing && !S.getState().world, 9000);
      out.kept = D.readDatabase().edits.length;
      D.clearDatabase();
      return out;
    },
    /** Settings says what went wrong, and forgets it when asked. */
    async settings() {
      const [S] = await load();
      const w = S.getState().world;
      S.changed();
      location.hash = "#/settings?tab=game";
      const shown = !!(await until(() => button(/^Show them$/)));
      button(/^Show them$/)?.click();
      await rest(80);
      const rows = document.querySelectorAll(".fault-list li").length;
      button(/^Clear the list$/)?.click();
      await rest(80);
      return { shown, rows, cleared: !w.faults };
    },
  };
}

const server = await createServer({ root, configFile: join(root, "vite.config.ts"), logLevel: "error", server: { port: 5636, strictPort: false, hmr: false, watch: null, host: "127.0.0.1" } });
await server.listen();
const br = await openBrowser();
const bad = [];
const want = (ok, text) => {
  console.log(`${ok ? "  ok  " : "  NO  "} ${text}`);
  if (!ok) bad.push(text);
};
try {
  await br.cdp("Page.enable");
  await br.cdp("Runtime.enable");
  await br.cdp("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await br.cdp("Page.navigate", { url: `http://127.0.0.1:${server.httpServer.address().port}/` });
  for (let i = 0; i < 200 && !(await br.run("!!document.querySelector('#root button')").catch(() => false)); i++) await wait(100);
  await br.run(`(${helpers})()`);
  await br.run(`(${breaker})()`);
  const q = await br.run("window.__safety.quick()");
  want(q.made === 1 && q.open === q.saved, `one press of Quick start is one career, ${q.open}, saved (${JSON.stringify(q)})`);
  // The page reloaded in a career just made: that career again, on that page (not the title, nor the one played before).
  await br.run("location.hash = '#/training'");
  await wait(600);
  await br.cdp("Page.reload", {});
  for (let k = 0; k < 150 && !(await br.run("!!document.querySelector('.places')").catch(() => false)); k++) await wait(100);
  await br.run(`(${helpers})()`);
  await br.run(`(${breaker})()`);
  const again = await br.run(`(async () => { const S = await import("/src/state/store.ts"); const w = S.getState().world; const f = w?.fighters[w.career.fighters[0]]; return { open: f ? f.first + " " + f.surname : "nobody", at: location.hash }; })()`);
  want(again.open === q.open && again.at === "#/training", `a reload opens the career just made where it was (${JSON.stringify(again)})`);
  await br.run("window.__make.night()");
  const f = await br.run("window.__safety.fight()");
  want(!f.none && f.toast && f.settled && f.noted, `a watched fight that breaks is settled and noted (${JSON.stringify(f)})`);
  const d = await br.run("window.__safety.day()");
  want(d.threw === null && d.days > 0, `${d.days} days went on with the UFC's rankings broken${d.threw ? `: ${d.threw}` : ""}`);
  want(d.noted.length > 0, `what failed is noted: ${d.noted.join(", ") || "nothing"}`);
  want(d.after === 0, `five days later, whole again: ${d.after} more`);
  const p = await br.run("window.__safety.page()");
  want(p.said && p.menu, `a page that can't be drawn says so, with the menu beside it (${JSON.stringify(p)})`);
  want(p.back, "and is drawn again when it can be");
  const s = await br.run("window.__safety.settings()");
  want(s.shown && s.rows > 0 && s.cleared, `Settings lists ${s.rows} and clears them`);
  const i = await br.run("window.__safety.inbox()");
  want(!i.fault && i.unread === 68 && i.rows === 50 && i.next === 67 && i.still === 50 && i.none === 1, `the inbox reads one letter at a time out of seventy, and all of them only when told to (${JSON.stringify(i)})`);
  want(i.stays, "an answered decision stays open, the next one a button away");
  const e = await br.run("window.__safety.editor()");
  want(e.in && e.back && e.done, `the world editor is left by Back into the career, and by Done (${JSON.stringify(e)})`);
  want(e.kept === 1, `a change to your database made just before Done is kept: ${e.kept}`);
} finally {
  await br.close();
  await server.close();
}
console.log(bad.length ? `\n${bad.length} of the safety net's parts don't hold.` : "\nThe safety net holds.");
process.exit(bad.length ? 1 : 0);
