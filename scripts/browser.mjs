// A browser of the checks' own, and the careers they look at: used by check-pages.mjs (does every
// page fit and read?) and check-clicks.mjs (does every button do something?). It drives the
// computer's own Edge or Chrome through its DevTools port, with nothing to install.

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const exe = [
  process.env.CHROME_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].find((p) => p && existsSync(p));
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Without the browser's own extras (its side bar, its shopping, its updates): they took more than half its memory. */
const LIGHT = [
  "--disable-extensions", "--disable-component-extensions-with-background-pages", "--disable-default-apps",
  "--disable-background-networking", "--disable-component-update", "--disable-sync", "--no-pings",
  // A check turns pages faster than any player; past 200 in ten seconds the browser would ignore the rest.
  "--disable-ipc-flooding-protection",
  "--disable-features=msEdgeSidebarV2,msHubApps,msImplicitSignin,msEdgeShoppingUI,msWalletBuyNow,msUndersideButton,msEdgePreload,Translate,OptimizationHints,MediaRouter,SpareRendererForSitePerProcess",
];

/** A run stopped half-way leaves its profile behind: gone the next day. */
function sweep() {
  for (const d of readdirSync(tmpdir())) {
    if (!d.startsWith("mma-pages-")) continue;
    const p = join(tmpdir(), d);
    try {
      if (Date.now() - statSync(p).mtimeMs > 86_400_000) rmSync(p, { recursive: true, force: true });
    } catch { /* another run's, still open */ }
  }
}

/** A browser of its own, with a profile of its own, gone when the checks end. */
export async function openBrowser() {
  sweep();
  const profile = mkdtempSync(join(tmpdir(), "mma-pages-"));
  const child = spawn(exe, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--mute-audio", "--force-color-profile=srgb", ...LIGHT, "about:blank"], { stdio: "ignore" });
  const file = join(profile, "DevToolsActivePort");
  for (let i = 0; i < 150 && !existsSync(file); i++) await wait(100);
  if (!existsSync(file)) throw new Error("the browser didn't open its DevTools port");
  await wait(100);
  const [port, path] = readFileSync(file, "utf8").trim().split("\n");
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("no answer from the browser")); });
  let n = 0;
  const open = new Map();
  const heard = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const p = open.get(m.id);
      open.delete(m.id);
      if (m.error) p?.no(new Error(`${p.method}: ${m.error.message}`));
      else p?.ok(m.result);
    } else for (const f of heard) f(m);
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    const id = ++n;
    open.set(id, { ok, no, method });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  return {
    on: (f) => heard.push((m) => m.sessionId === sessionId && f(m)),
    cdp: (method, params) => send(method, params, sessionId),
    async run(expression) {
      const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }, sessionId);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async close() {
      const gone = new Promise((r) => child.once("exit", r));
      await send("Browser.close").catch(() => {});
      ws.close();
      await Promise.race([gone, wait(4000)]);
      for (let i = 0; i < 24; i++) {
        try {
          rmSync(profile, { recursive: true, force: true });
          break;
        } catch {
          await wait(300);
        }
      }
    },
  };
}

// ---------- in the page ----------

/** The careers the pages are looked at in: made in the page by the game's own code. */
export function helpers() {
  const load = async () => {
    const [S, A, C, X] = await Promise.all([import("/src/state/store.ts"), import("/src/sim/advance.ts"), import("/src/world/create.ts"), import("/src/career/actions.ts")]);
    return { S, A, C, X };
  };
  /** Days go by, every decision answered, every fight of yours fought; stopped early on request. */
  const play = (m, n, stop) => {
    const w = m.S.getState().world;
    for (let i = 0; i < n; i++) {
      if (stop && i > 0 && stop(w)) break;
      for (const x of [...w.inbox]) {
        if (!x.needs || x.done) continue;
        const a = x.actions ?? [];
        m.X.answer(w, x.id, x.kind === "offer" ? "accept" : (a.find((y) => y.primary) ?? a[0] ?? { id: "ok" }).id);
      }
      for (let ev, k = 0; (ev = m.A.fightNight(w)) && k < 12; k++) for (const b of m.A.openFightNight(w, ev)) m.A.resolvePlayerBout(w, b, m.A.quickSim(w, b));
      m.A.advanceDay(w);
    }
    return w;
  };
  const booked = (w) => {
    const f = w.fighters[w.career.fighters[0]];
    const b = f?.booked ? w.bouts[f.booked] : undefined;
    return b && b.status === "booked" && !b.pending ? b : undefined;
  };
  window.__make = {
    /** The UFC, in the third week of a camp: the first days of a career. */
    async ufc(who = "ufc-brandon-royval") {
      const m = await load();
      await m.S.newGame({ name: "Pages", seed: 777, mode: "fighter", difficulty: "normal", takeover: who });
      const w = play(m, 60, (x) => { const b = booked(x); return b && x.day >= x.career.fc[x.career.fighters[0]].camp?.start + 15; });
      m.S.changed();
      return w.day;
    },
    /** The same world a year on, an offer waiting. */
    async year() {
      const m = await load();
      const w = play(m, 330);
      for (let i = 0; i < 120 && !w.inbox.some((x) => x.needs && !x.done && x.kind === "offer"); i++) {
        for (const x of [...w.inbox]) if (x.needs && !x.done && x.kind !== "offer") m.X.answer(w, x.id, (x.actions?.find((y) => y.primary) ?? x.actions?.[0] ?? { id: "ok" }).id);
        for (let ev, k = 0; (ev = m.A.fightNight(w)) && k < 12; k++) for (const b of m.A.openFightNight(w, ev)) m.A.resolvePlayerBout(w, b, m.A.quickSim(w, b));
        m.A.advanceDay(w);
      }
      m.S.changed();
      return w.day;
    },
    /** The UFC career on the day of a fight, nobody in the cage yet. */
    async night(who) {
      const m = await load();
      const now = m.S.getState().world;
      if (now?.seed !== 777 || (who && now.career.fighters[0] !== who)) await window.__make.ufc(who);
      const w = m.S.getState().world;
      // A fight that goes past the first rounds, so every step of a night can be looked at: one that
      // would be over sooner (by the dice it will be watched with, state/live.ts) goes in the books and
      // the next one is waited for.
      const [{ boutRng }, { fightInputFor }, { simulate }] = await Promise.all([import("/src/sim/advance.ts"), import("/src/world/results.ts"), import("/src/engine/sim.ts")]);
      const ahead = () => m.A.fightNight(w)?.bouts.map((id) => w.bouts[id]).find((x) => x.status === "booked" && (w.fighters[x.a]?.ctrl || w.fighters[x.b]?.ctrl));
      const lasts = (x) => {
        const rng = boutRng(w, x);
        const input = fightInputFor(w, x, rng, rng.int(1, 2 ** 31 - 1), true);
        // Your corner says nothing until it's asked, as when the fight is watched.
        input.aiCorner = w.fighters[x.a]?.ctrl ? [false, true] : [true, false];
        return simulate(input).round >= 3;
      };
      for (let k = 0; k < 6; k++) {
        for (let i = 0; i < 260 && !m.A.fightNight(w); i++) {
          for (const x of [...w.inbox]) if (x.needs && !x.done) m.X.answer(w, x.id, x.kind === "offer" ? "accept" : (x.actions?.find((y) => y.primary) ?? x.actions?.[0] ?? { id: "ok" }).id);
          m.A.advanceDay(w);
        }
        const x = ahead();
        if (!x || lasts(x) || k === 5) break;
        for (const y of m.A.openFightNight(w, m.A.fightNight(w))) m.A.resolvePlayerBout(w, y, m.A.quickSim(w, y));
      }
      m.S.changed();
      return w.day;
    },
    /** A first career with the guided first camp on, on its first day. */
    async guide() {
      const m = await load();
      await m.S.newGame({ name: "Pages", seed: 31, mode: "fighter", difficulty: "normal", guide: true, created: { first: "Rio", surname: "Santoso", sex: "M", country: "BR", div: "FW", age: 22, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent: "prospect", start: "debut" } });
      return m.S.getState().world.day;
    },
    /** A new amateur, three weeks in. */
    async amateur() {
      const m = await load();
      await m.S.newGame({ name: "Pages", seed: 4242, mode: "fighter", difficulty: "normal", created: { first: "Rio", surname: "Santoso", sex: "M", country: "ID", div: "LW", age: 19, height: 69, reach: 71, stance: "orthodox", art: "wrestling", talent: "phenom", start: "amateur" } });
      const w = play(m, 21);
      m.S.changed();
      return w.day;
    },
    /** An agency with six clients, ten weeks in. */
    async agency() {
      const m = await load();
      await m.S.newGame({ name: "Pages", seed: 80, mode: "manager", difficulty: "normal", agency: "Check Management" });
      const w = m.S.getState().world;
      for (const f of m.C.starterClients(w, 24).filter((x, i) => i % 4 === 0).slice(0, 6)) m.C.addControlled(w, f);
      play(m, 70);
      m.S.changed();
      return w.day;
    },
    /** The UFC career with a promotion, a gym and investments of its own. */
    async owner() {
      const m = await load();
      const [M, B] = await Promise.all([import("/src/career/modes.ts"), import("/src/career/business.ts")]);
      if (m.S.getState().world?.seed !== 777) await window.__make.ufc();
      const w = m.S.getState().world;
      w.career.money = 80_000_000;
      const p = M.buyable(w).sort((a, b) => M.promoPrice(a) - M.promoPrice(b))[0];
      if (p) M.buyPromotion(w, p);
      B.openGym(w, w.fighters[w.career.fighters[0]], 0, "Check MMA");
      B.invest(w, 500_000);
      m.S.changed();
      window.__busy = ["promoter", "finances", "home", "team", "contracts", "training?tab=gym"];
      return w.day;
    },
    /** The gloves off, and what comes after not picked yet: no camp, no team, nobody to talk to. */
    async retired() {
      const m = await load();
      const [R, B] = await Promise.all([import("/src/career/retire.ts"), import("/src/world/matchmaking.ts")]);
      if (m.S.getState().world?.seed !== 777) await window.__make.ufc();
      const w = m.S.getState().world;
      const f = w.fighters[w.career.fighters[0]];
      // Nobody retires with a fight booked, or an offer on the table.
      if (f?.booked) B.cancelBout(w, w.bouts[f.booked], "Retired.");
      for (const o of w.career.fightOffers) if (o.status === "open") o.status = "withdrawn";
      const said = f ? R.retirePlayer(w, f) : "";
      if (w.career.fighters.length) throw new Error(`still fighting: ${said}`);
      m.S.changed();
      window.__busy = ["home", "inbox", "fighter", "fight", "training", "team", "talk", "media", "contracts", "finances", "promoter", "legacy", "legacy/hof", "legacy/records", "fighters"];
      return w.day;
    },
    /** An agency on its first morning, nobody signed. */
    async empty() {
      const m = await load();
      await m.S.newGame({ name: "Pages", seed: 4321, mode: "manager", difficulty: "normal", agency: "Check Management", managerName: "Check", clients: [] });
      const w = m.S.getState().world;
      window.__busy = ["home", "inbox", "agency", "agency?tab=office", "agency?tab=market", "scouting", "fight", "training", "team", "talk", "media", "contracts", "finances", "legacy", "amateur"];
      return w.day;
    },
    /** The UFC career with everybody talking at once: two deals on the table, an argument in public, a press conference, people who want a word. */
    async talks() {
      const m = await load();
      if (m.S.getState().world?.seed !== 777) await window.__make.ufc();
      const [O, T, W, F, V, N, E] = await Promise.all(["career/offers", "career/table", "world/core", "career/feud", "career/social", "career/media", "story/engine"].map((x) => import(`/src/${x}.ts`)));
      const w = m.S.getState().world;
      const f = w.fighters[w.career.fighters[0]];
      const by = (fn) => W.withRng(w, fn);
      O.hireManager(w, f, 55);
      const deal = (promo, opts) => by((r) => O.makeContractOffer(w, r, f, promo, opts));
      const a = deal("ufc", { renewal: true, note: "The board likes what it sees." });
      const b = deal("pfl", { approach: true, rivals: 1 });
      // One deal just opened, one in the middle of the talk.
      const why = T.movesNow(w, b, "case").filter((x) => !x.off && x.key.startsWith("why:"));
      by((r) => T.play(w, r, b, why[0].key));
      by((r) => T.play(w, r, b, "ask:b"));
      const names = F.callNames(w, f).map((n) => n.t);
      const list = V.talkableFights(w, f, 5);
      if (list[1]) by((r) => V.talkFight(w, r, f, list[1], "credit"));
      const keep = JSON.stringify([w.career.fc[f.id], f.pop]);
      for (let i = 0; i < 60; i++) {
        [w.career.fc[f.id], f.pop] = JSON.parse(keep);
        if (by((r) => F.startFeud(w, r, f, names[1], "trash"))?.open) break;
      }
      // A press conference half-way through, and one that's over with its headlines.
      const bout = booked(w);
      const press = () => by((r) => N.startSession(w, r, f, bout, "presser"));
      const now = press();
      const done = press();
      N.answerQuestion(w, now, 0, 0);
      N.answerQuestion(w, now, 1, 1);
      for (let i = 0; i < done.questions.length; i++) N.answerQuestion(w, done, i, i % done.questions[i].answers.length);
      N.finishSession(w, done);
      // Two people who want a word: one still waiting, one answered once.
      for (const [who, id] of [["coach", "coach-camp"], ["matchmaker", "mm-ladder"]]) if (E.openScenes(w).length < 2) E.begin(w, f, who, id);
      const scene = E.openScenes(w)[0];
      if (scene) {
        E.sit(w, scene.id);
        E.reply(w, scene.id, 0);
      }
      m.S.changed();
      window.__busy = ["contracts", ...[a, b].map((o) => `contracts/table/${o.id}`), "media", `media/callout/${names[1].id}`, `media/callout/${names[0].id}`, ...[now, done].map((s) => `media/session/${s.id}`), "talk", ...E.openScenes(w).slice(0, 3).map((x) => `talk/${x.id}`), "inbox", "finances"];
      return w.day;
    },
  };
  /** Every page worth a look in the career open now. */
  window.__pages = async () => {
    // A career made for a few pages of its own (the talks, an owner, a retired fighter) names them.
    if (window.__busy) return [...new Set(window.__busy.filter(Boolean))];
    const { S } = await load();
    const w = S.getState().world;
    const me = w.career.fighters[0];
    const f = w.fighters[me];
    const b = booked(w);
    const other = b ? (b.a === me ? b.b : b.a) : w.promos.ufc.ranks.LW[0];
    const evs = Object.values(w.events).filter((e) => e.promo === "ufc");
    const next = evs.filter((e) => e.status !== "done" && e.bouts.length > 5).sort((x, y) => x.day - y.day)[0];
    const last = evs.filter((e) => e.status === "done").sort((x, y) => y.day - x.day)[0];
    const need = w.inbox.find((m) => m.needs && !m.done);
    const ksw = Object.values(w.events).filter((e) => e.promo === "ksw" && e.status !== "done" && e.bouts.length > 5).sort((x, y) => x.day - y.day)[0];
    const star = Object.values(w.fighters).filter((x) => x.promo === "ksw" && x.real && x.status === "active").sort((x, y) => y.pop - x.pop)[0];
    const ways = ["week", "styles", "body", "gym"];
    const list = ["home", "inbox", need && `inbox/${need.id}`, "calendar", "contracts", "finances", "media", "talk", "away"];
    if (w.career.mode === "manager") {
      // The client with a fight booked says the most.
      const x = w.career.fighters.find((id) => w.fighters[id].booked && w.bouts[w.fighters[id].booked]?.status === "booked") ?? me;
      const free = Object.values(w.fighters).filter((y) => !y.agent && y.status === "active" && !w.career.fighters.includes(y.id) && y.promo === "cw").sort((p, q) => q.pop - p.pop)[0];
      list.push("agency", "agency?tab=office", "agency?tab=market", "scouting", "scouting?tab=all", "scouting?tab=watch", free && `scouting/${free.id}`, "training", `training/${x}?tab=gym`, `team/${x}`, "fight", ...["camp", "opponent", "plan", "week"].map((t) => `fight/${x}?tab=${t}`), `fighter/${x}`, `fighter/${x}/story`, `contracts/${x}`, `media/${x}`, "help?part=agency");
    } else list.push(...ways.map((t) => `training?tab=${t}`), "team", "fighter", ...["story", "fights", "stats", "legacy", "techniques"].map((t) => `fighter/${me}/${t}`), ...["camp", "opponent", "plan", "week"].map((t) => `fight?tab=${t}`));
    if (w.career.mode === "fighter" && !f.amateur) list.push(
      `fighter/${other}`, `fighter/${other}/stats`, "events", next && `event/${next.id}`, last && `event/${last.id}`, "news", "rankings", "rankings/ufc/LW", "rankings/pfl", "titles", "titles/ufc/LW", "fighters", "compare", `compare/${me}/${other}`,
      "promotions", "promotions/ufc", "promotions/one", "promoter", "legacy", ...["hof", "awards", "records", "records/ufc", "stats", "amateur", "history"].map((t) => `legacy/${t}`), "help", "help?part=styles",
      ...["play", "look", "saves", "game"].map((t) => `settings?tab=${t}`),
      // A regional promotion with its real fighters: belts, rankings, the next card and one of them.
      ...(w.promos.ksw ? ["promotions/ksw", "rankings/ksw", "titles/ksw/MW", ksw && `event/${ksw.id}`, star && `fighter/${star.id}`] : []),
    );
    list.push("amateur", "amateur/rankings", "amateur/championships", "amateur/medals");
    return [...new Set(list.filter(Boolean))];
  };
  const button = (re) => [...document.querySelectorAll("button")].find((b) => re.test(b.textContent.trim()) && !b.disabled);
  const rest = (ms) => new Promise((r) => setTimeout(r, ms));
  // Six seconds; longer only while the page itself says it's still loading (a computer with a lot to do).
  const until = async (f, ms = 6000) => {
    for (let t = 0; t < ms || (t < 30000 && /Loading…\s*$/.test(document.getElementById("root")?.innerText ?? "")); t += 40) {
      const v = f();
      if (v) return v;
      await rest(40);
    }
    return null;
  };
  /** A fight of yours, watched: the card, a round stopped mid-way, the corner, the result, the books. False when the fight ended before that. */
  window.__fight = async (step) => {
    const bell = () => button(/^Start (round|the extra)/);
    // The fight over: the judges' cards still being read, or the night's way out (ui/night/after.tsx).
    const end = () => button(/^(Show the result|Back to work|To the next fight|What's next|Leave it)/);
    const toBell = async () => {
      button(/^Resume$/)?.click();
      (await until(() => button(/^Skip to the bell$/)))?.click();
      await until(() => bell() || end());
    };
    if (step === "card") return (await window.__to("fightnight")) && !!(await until(() => button(/^Watch live$/)));
    // Asked for a later step first: into the cage before it.
    if (step !== "books" && !document.querySelector(".kb, .nt-end")) {
      await window.__to("fightnight");
      (await until(() => button(/^(Watch live|Back to the fight)$/)))?.click();
      if (!(await until(() => document.querySelector(".kb")))) return false;
    }
    if (step === "round") {
      (await until(() => button(/^Watch$/)))?.click();
      // A few exchanges in, then the pause: a fight that ends early (a choke half a minute in)
      // still shows a round under way.
      await until(() => document.querySelectorAll(".feed .line:not(.read)").length >= 3, 4000);
      button(/^Pause$/)?.click();
      await rest(100);
      return !!button(/^Resume$/);
    }
    // The corner asks, and the clock stands still under the question.
    if (step === "call") {
      button(/^Fast$/)?.click();
      button(/^Resume$/)?.click();
      const open = await until(() => document.querySelector(".kb-call.open") || bell() || end(), 25000);
      if (!open?.classList?.contains("kb-call")) return false;
      button(/^Pause$/)?.click();
      button(/^Watch$/)?.click();
      await rest(100);
      return !!document.querySelector(".kb-call.open");
    }
    if (step === "corner") {
      await toBell();
      return !!bell();
    }
    // To the last bell; "reading" stops while the judges' cards are read out, when it went that far.
    if (step === "result" || step === "reading") {
      for (let i = 0; i < 8 && !end(); i++) {
        bell()?.click();
        await rest(60);
        await toBell();
      }
      if (step === "reading") return !!(await until(() => document.querySelectorAll(".nt-end.wait .nt-cards .is-up").length === 2, 5000));
      button(/^Show the result$/)?.click();
      return !!(await until(() => document.querySelector(".fr-rds")));
    }
    // The same night opened again later, from the books instead of the cage.
    await window.__to("home");
    return (await window.__to("fightnight")) && !!(await until(() => document.querySelector(".fr-rds")));
  };
  /** The guided first camp: where it stands, a control by its name, a button pressed, and the days until its next step. */
  window.__guide = {
    async now() {
      const [{ S }, G] = await Promise.all([load(), import("/src/career/guide.ts")]);
      const w = S.getState().world;
      const g = G.guideNow(w);
      return { n: g?.n, mark: g?.mark, to: g?.to?.slice(1), over: w.career.guide?.over };
    },
    /** The mark is on the page, its note and what it rings both showing. */
    at: (mark) => {
      const e = document.querySelector(`.gd.on[data-guide="${mark}"]`);
      const size = (x) => { const r = x?.getBoundingClientRect(); return !!r && r.width > 40 && r.height > 20; };
      return !!e && size(e.querySelector(".gd-note")) && size(e.querySelector(".gd-ring")) && document.querySelectorAll(".gd.on").length === 1;
    },
    async press(re, where = "") {
      const b = [...document.querySelectorAll(`${where} button`)].find((x) => new RegExp(re).test(x.textContent.trim()) && !x.disabled);
      b?.click();
      await rest(120);
      return !!b;
    },
    async days() {
      const m = await load();
      const G = await import("/src/career/guide.ts");
      const w = m.S.getState().world;
      // Long enough for a fight that falls through (an injury in camp) and the next one after it.
      for (let i = 0; i < 400 && !G.guideNow(w)?.to; i++) {
        for (const x of [...w.inbox]) if (x.needs && !x.done && !G.guideNow(w)?.to) m.X.answer(w, x.id, (x.actions?.find((y) => y.primary) ?? x.actions?.[0] ?? { id: "ok" }).id);
        if (!G.guideNow(w)?.to) m.A.advanceDay(w);
      }
      m.S.changed();
      return this.now();
    },
  };
  /** "light" (Day), "dark" (Night) or "gym". */
  /** One of the game's schemes (state/theme.ts); the one it opens in when none is named. */
  const skin = (theme) => {
    const root = document.documentElement.dataset;
    root.skin = theme || "charcoal";
    if (theme === "day") delete root.theme;
    else root.theme = "dark";
  };
  window.__theme = (theme) => {
    skin(theme);
    scrollTo(0, 0);
    return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(document.documentElement.scrollHeight))));
  };
  /** To an address, and until the game has heard of it: the page is turned by then, however busy the computer. */
  window.__turn = (to) => new Promise((r) => {
    if (location.hash === to) return r();
    addEventListener("hashchange", () => r(), { once: true });
    location.hash = to;
  });
  const type = (el, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  /**
   * The screens of a new career have no address of their own: "new/hand/3" is the fourth part of building
   * a fighter, "new/door/4" the talk in the gym four answers in, "new/real/2" and "new/agency/2" a pick made.
   */
  const begin = window.__begin = async (path) => {
    const [, way, k = "0"] = path.split("/");
    await window.__turn("#/new");
    const first = { hand: /^Build a fighter/, door: /^Walk into a gym/, real: /^Take over a pro/, agency: /^Run an agency/ }[way];
    (await until(() => button(first)))?.click();
    await rest(80);
    const next = () => button(/^(Next|Open the agency)/)?.click();
    next();
    if (way === "hand") {
      const at = await until(() => { const i = document.querySelectorAll(".mk input.input"); return i.length > 1 ? i : null; });
      if (!at) throw new Error(`a new fighter's name has no fields: ${document.getElementById("root").innerText.slice(0, 120)}`);
      type(at[0], "Rio");
      type(at[1], "Santoso");
      await rest(60);
      for (let n = 0; n < Number(k); n++) { next(); await rest(120); }
    }
    if (way === "door") for (let n = 0; n < Number(k); n++) {
      const what = await until(() => document.querySelector(".mk-say, .tk-reply, .tk-end"));
      if (what?.matches(".tk-end")) break;
      const form = document.querySelector(".mk-say");
      if (form) {
        const i = form.querySelectorAll("input.input");
        if (i.length > 1) { type(i[0], "Rio"); type(i[1], "Santoso"); }
        await rest(60);
        form.querySelector("button[type=submit]").click();
      } else what?.click();
      await rest(80);
    }
    if (way === "real") (await until(() => document.querySelectorAll(".mk-real tbody tr")[Number(k)], 9000))?.click();
    if (way === "agency") {
      await until(() => document.querySelector(".mk-cl button"), 20000);
      for (let n = 0; n < Number(k); n++) { document.querySelectorAll(".mk-cl button")[n * 2]?.click(); await rest(40); }
    }
    await rest(150);
  };
  /** To a page, and until it has settled. */
  window.__to = async (path, theme) => {
    skin(theme);
    sessionStorage.clear();
    await window.__turn("#/help");
    if (path.startsWith("new/")) await begin(path);
    else await window.__turn(`#/${path}`);
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    await frame();
    for (let i = 0; i < 100 && document.querySelector("[aria-busy=true]"); i++) await new Promise((r) => setTimeout(r, 50));
    await document.fonts.ready;
    scrollTo(0, 0);
    // The flags below the fold load when they come near: at once here, for the pictures.
    for (const i of document.images) i.loading = "eager";
    await Promise.race([Promise.all([...document.images].map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]);
    await new Promise((r) => setTimeout(r, 60));
    await frame();
    return document.documentElement.scrollHeight;
  };
}
