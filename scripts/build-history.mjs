// Real fight histories for the real fighters, read from the "Mixed martial arts
// record" tables on English Wikipedia (CC BY-SA 4.0). Only fights before the
// snapshot date are kept: everything after it is the game's own world.
//   node scripts/build-history.mjs --search   -> public/data/history.json (as built; --search finds the pages not under the fighter's name)
//   node scripts/build-history.mjs --only=ufc-valentina-shevchenko,pfl-linton-vassell
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

import { loadSource, SNAP } from "./snapshot.mjs";
const UA = "game-data-builder/1.0 (hobby use)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7).split(",").filter(Boolean);
// Every answer is cached on disk, so a run that gets rate-limited picks up where it stopped.
// Each other language has a folder of its own: the builders that read every cached page go by
// its title, and the same title can be an article in both.
const cacheOf = (lang) => `node_modules/.cache/wiki${lang === "en" ? "" : `-${lang}`}`;
const keyOf = (s, lang) => `${cacheOf(lang)}/${createHash("sha1").update(s).digest("hex")}.json`;

const src = loadSource();
let people = [...src.fighters, ...src.pfl.fighters].map((f) => ({ id: f.id, name: f.name, rec: f.record, nick: f.nickname }));
if (only.length) people = people.filter((p) => only.includes(p.id));

let lastCall = 0;
// Polite spacing: a request every 1.2 seconds, and every 4 once Wikipedia has asked for fewer.
let spacing = 1200;
// WIKI_FRESH=2026-12-02 (an ISO date): answers cached before that day are asked for again,
// for the pages that change (event lists, cards, the current roster).
const FRESH = process.env.WIKI_FRESH ? Date.parse(process.env.WIKI_FRESH) : 0;
const urlOf = (params, lang) => `https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", maxlag: "5", ...params })}`;
export async function api(params, lang = "en") {
  const url = urlOf(params, lang);
  mkdirSync(cacheOf(lang), { recursive: true });
  const file = keyOf(url, lang);
  if (existsSync(file) && (!FRESH || statSync(file).mtimeMs >= FRESH)) return JSON.parse(readFileSync(file, "utf8"));
  for (let attempt = 0; attempt < 10; attempt++) {
    const wait = lastCall + spacing - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA } });
      if (r.status === 429 || r.status >= 500) {
        spacing = 4000;
        const after = Number(r.headers.get("retry-after")) || 30 * (attempt + 1);
        process.stdout.write(`\n  HTTP ${r.status}: waiting ${after}s\n`);
        await sleep(after * 1000);
        continue;
      }
      const j = await r.json();
      if (j.error?.code === "maxlag") {
        await sleep(5000);
        continue;
      }
      writeFileSync(file, JSON.stringify(j));
      return j;
    } catch (e) {
      if (attempt === 9) throw e;
      await sleep(5000 * (attempt + 1));
    }
  }
  throw new Error("Wikipedia did not answer");
}

const textOf = (p) => p.revisions[0].slots?.main?.content ?? p.revisions[0].content ?? "";
// Every page the cached answers hold, by title, whatever batch it was asked for in: who is
// looked up changes from one build to the next, and a page already here isn't asked for again.
const shelves = new Map(); // language -> { at: title -> the answer that has it (null: no such page), as: title -> what it became }
function shelve(s, j, file) {
  for (const n of [...(j.query?.normalized ?? []), ...(j.query?.redirects ?? [])]) s.as.set(n.from, n.to);
  for (const p of j.query?.pages ?? []) {
    if (p.revisions?.[0]) s.at.set(p.title, file);
    else if ((p.missing || p.invalid) && !s.at.has(p.title)) s.at.set(p.title, null);
  }
}
function shelfOf(lang) {
  if (shelves.has(lang)) return shelves.get(lang);
  const s = { at: new Map(), as: new Map() };
  shelves.set(lang, s);
  const dir = cacheOf(lang);
  if (!existsSync(dir)) return s;
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => ({ file: `${dir}/${f}`, at: statSync(`${dir}/${f}`).mtimeMs }));
  for (const x of files.filter((y) => !FRESH || y.at >= FRESH).sort((a, b) => a.at - b.at)) shelve(s, JSON.parse(readFileSync(x.file, "utf8")), x.file);
  return s;
}

/** Page text for several titles at once, following redirects. */
export async function contents(titles, lang = "en") {
  const out = new Map();
  if (!titles.length) return out;
  const s = shelfOf(lang);
  const became = (t) => {
    const x = s.as.get(t) ?? t;
    return s.as.get(x) ?? x;
  };
  // A big answer is cut short, with some of its pages left without their text: those are asked
  // for again, half as many at a time.
  let ask = [...new Set(titles)].filter((t) => !s.at.has(became(t)));
  for (let size = ask.length; ask.length; size = Math.ceil(size / 2)) {
    for (let i = 0; i < ask.length; i += size) {
      const params = { action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: ask.slice(i, i + size).join("|") };
      shelve(s, await api(params, lang), keyOf(urlOf(params, lang), lang));
    }
    const still = ask.filter((t) => !s.at.has(became(t)));
    if (size === 1) for (const t of still) s.at.set(became(t), null);
    ask = size === 1 ? [] : still;
  }
  const open = new Map();
  for (const t of titles) {
    const x = became(t);
    const file = s.at.get(x);
    if (file && !open.has(file)) open.set(file, new Map(JSON.parse(readFileSync(file, "utf8")).query.pages.filter((p) => p.revisions?.[0]).map((p) => [p.title, textOf(p)])));
    out.set(t, { title: x, text: file ? open.get(file).get(x) ?? null : null });
  }
  return out;
}

async function searchPages(q) {
  const j = await api({ action: "query", generator: "search", gsrsearch: q, gsrnamespace: "0", gsrlimit: "3", prop: "revisions", rvprop: "content", rvslots: "main" });
  return (j.query?.pages ?? []).filter((p) => p.revisions?.[0]).map((p) => ({ title: p.title, text: textOf(p) }));
}

async function search(q) {
  const j = await api({ action: "query", list: "search", srsearch: q, srnamespace: "0", srlimit: "5" });
  return (j.query?.search ?? []).map((s) => s.title);
}

// ---------- wikitext ----------

/** Split on a separator only at the top level (outside [[ ]], {{ }} and tags). */
export function splitTop(s, sep) {
  const parts = [];
  let depthL = 0;
  let depthT = 0;
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two === "[[") { depthL++; cur += two; i++; continue; }
    if (two === "]]") { depthL = Math.max(0, depthL - 1); cur += two; i++; continue; }
    if (two === "{{") { depthT++; cur += two; i++; continue; }
    if (two === "}}") { depthT = Math.max(0, depthT - 1); cur += two; i++; continue; }
    if (depthL === 0 && depthT === 0 && s.startsWith(sep, i)) {
      parts.push(cur);
      cur = "";
      i += sep.length - 1;
      continue;
    }
    cur += s[i];
  }
  parts.push(cur);
  return parts;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
function monthOf(m) {
  if (/^\d+$/.test(m)) return Number(m);
  const k = MONTHS.findIndex((x) => x.startsWith(String(m).toLowerCase().slice(0, 3)));
  return k >= 0 ? k + 1 : 0;
}
const pad = (n) => String(n).padStart(2, "0");

export function parseDate(raw) {
  const s = raw.replace(/\{\{\s*(dts|start date|date table sorting|date|dtsort)\s*\|/i, "{{dts|");
  let m = /\{\{dts\|([^}]*)\}\}/i.exec(s);
  if (m) {
    const args = m[1].split("|").map((a) => a.trim()).filter((a) => a && !a.includes("="));
    if (args.length >= 3 && /^\d{4}$/.test(args[0])) return `${args[0]}-${pad(monthOf(args[1]))}-${pad(Number(args[2]))}`;
    if (args.length === 1) return parseDate(args[0]);
  }
  const t = clean(raw);
  // "2018-04-28", and "2018.04.28" as some articles write it.
  m = /^(\d{4})[-.](\d{1,2})[-.](\d{1,2})$/.exec(t);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = /([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/.exec(t);
  if (m && monthOf(m[1])) return `${m[3]}-${pad(monthOf(m[1]))}-${pad(+m[2])}`;
  m = /(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})/.exec(t);
  if (m && monthOf(m[2])) return `${m[3]}-${pad(monthOf(m[2]))}-${pad(+m[1])}`;
  return "";
}

/** Wikitext to plain text. Links keep their label. */
export function clean(s) {
  let t = s;
  t = t.replace(/<!--[\s\S]*?-->/g, "");
  t = t.replace(/<ref[^>]*\/>/gi, "").replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "");
  t = t.replace(/<br\s*\/?>/gi, " ");
  t = t.replace(/<[^>]+>/g, "");
  for (let k = 0; k < 6 && /\{\{/.test(t); k++) {
    t = t.replace(/\{\{([^{}]*)\}\}/g, (_, inner) => {
      const parts = splitTop(inner, "|").map((x) => x.trim());
      const name = parts[0].toLowerCase();
      const args = parts.slice(1).filter((a) => !/^[a-z]+\s*=/i.test(a));
      // A name with no article here, linked to another language's: {{Link-interwiki|Jack Hermansson|Q=Q26844722|tekst=Jack Hermansson}}.
      if (name === "link-interwiki") return (parts.find((a) => /^tekst\s*=/i.test(a))?.replace(/^tekst\s*=\s*/i, "") || args[0] || "").replace(/\s*\([^)]*\)$/, "");
      // Result templates are written both ways: {{yes2}}Win and {{yes2|Win}}.
      if (["yes2", "no2", "draw", "n/a", "nc", "yes", "no", "draw2", "nc2"].includes(name)) return args.join(" ");
      if (["flagicon", "flag", "efn", "ref", "refn", "citation needed", "cn", "sfn"].includes(name)) return "";
      if (name === "dts" || name === "start date") return args.join(" ");
      if (name === "sort" || name === "sortname") return args[args.length - 1] ?? "";
      if (name === "abbr") return args[0] ?? "";
      return args.length ? args[args.length - 1] : "";
    });
  }
  t = t.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");
  t = t.replace(/\[\[[^\]|]*\|/g, "").replace(/\]\]|\[\[/g, "");
  t = t.replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, "$1");
  t = t.replace(/'''?/g, "").replace(/&nbsp;/g, " ").replace(/&ndash;/g, "–").replace(/&amp;/g, "&");
  // A stray mark at either end ("|| |Raphael Pessoa", "Performance of the Night.|-") is the table's, not the words'.
  return t.replace(/\s+/g, " ").trim().replace(/^\|\s*/, "").replace(/\s*\|-?$/, "");
}

export function linkOf(s) {
  const m = /\[\[([^\]|#]+)/.exec(s);
  return m ? m[1].trim() : null;
}

const STD = ["res", "record", "opp", "method", "event", "date", "round", "time", "loc", "notes"];
export function headerCols(text) {
  const names = text.split(/\n/).flatMap((l) => (l.startsWith("!") ? splitTop(l.slice(1), "!!") : [])).map((c) => clean(splitTop(c, "|").pop() ?? "").toLowerCase());
  if (names.length < 6) return null;
  return names.map((n) =>
    n.startsWith("res") ? "res" : n.startsWith("record") ? "record" : n.startsWith("opponent") ? "opp" : n.startsWith("method") ? "method"
    : n.startsWith("event") ? "event" : n.startsWith("date") ? "date" : n.startsWith("round") || n === "rd." || n === "rd" ? "round"
    : n.startsWith("time") ? "time" : n.startsWith("location") ? "loc" : n.startsWith("notes") ? "notes" : "x");
}

export function cellsOf(row) {
  const cells = [];
  for (const line of row.split("\n")) {
    if (line.startsWith("|") && !line.startsWith("|}") && !line.startsWith("|-")) {
      for (const c of splitTop(line.slice(1), "||")) cells.push(c);
    } else if (cells.length) cells[cells.length - 1] += ` ${line}`;
  }
  return cells.map((c) => {
    const parts = splitTop(c, "|");
    if (parts.length > 1 && /^\s*(align|rowspan|colspan|style|class|data-sort-value|bgcolor|width)\b/i.test(parts[0])) return { attr: parts[0], raw: parts.slice(1).join("|") };
    return { attr: "", raw: c };
  });
}

export function parseTable(text) {
  const start = text.search(/\{\{\s*MMA record start\s*\}\}/i);
  if (start < 0) return null;
  const tail = text.slice(start);
  const endM = /\{\{\s*end\s*\}\}|\n\|\}/i.exec(tail);
  const body = tail.slice(0, endM ? endM.index : tail.length);
  const rows = body.split(/\n\|-[^\n]*/).slice(1);
  let cols = STD;
  const spans = [];
  const fights = [];
  for (const raw of rows) {
    const row = raw.replace(/^\n+/, "");
    if (!row.trim()) continue;
    if (row.trim().startsWith("!")) {
      cols = headerCols(row) ?? cols;
      continue;
    }
    const cells = cellsOf(row);
    if (!cells.length) continue;
    const full = {};
    let ci = 0;
    for (let col = 0; col < cols.length; col++) {
      const sp = spans[col];
      if (sp && sp.left > 0) {
        full[cols[col]] = sp.raw;
        sp.left--;
        continue;
      }
      const c = cells[ci++];
      if (!c) break;
      full[cols[col]] = c.raw;
      const m = /rowspan\s*=\s*"?(\d+)/i.exec(c.attr);
      if (m && +m[1] > 1) spans[col] = { left: +m[1] - 1, raw: c.raw };
    }
    const res = clean(full.res ?? "").toLowerCase();
    const r = res.startsWith("win") ? "W" : res.startsWith("loss") ? "L" : res.startsWith("draw") ? "D" : res.includes("nc") || res.includes("no contest") ? "NC" : null;
    if (!r) continue;
    const date = parseDate(full.date ?? "");
    fights.push({
      r,
      rec: clean(full.record ?? ""),
      opp: clean(full.opp ?? ""),
      oppLink: linkOf(full.opp ?? ""),
      method: clean(full.method ?? ""),
      event: clean(full.event ?? ""),
      date,
      round: Number(clean(full.round ?? "")) || 0,
      time: clean(full.time ?? ""),
      notes: clean(full.notes ?? ""),
      // Where it was fought: not shipped, read by scripts/measure-home.mjs.
      loc: clean(full.loc ?? ""),
    });
  }
  return fights;
}

/** A name or a page title for comparing: Latin letters only, no accents, no brackets, "Jr." for "Júnior". */
export function flat(s) {
  return s
    .replace(/[łŁ]/g, "l")
    .replace(/[øØ]/g, "o")
    .replace(/[đĐ]/g, "d")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/\bjunior\b/g, "jr")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Whether a page is about this fighter by its title: the same name (spaces aside), or the
 * surname with the given name (or its initial). A record a fight or so from the fighter's is no proof by
 * itself: a search finds opponents and namesakes with records like that (Tom Nolan's
 * page for Luke Trainer, Lone'er Kavanagh's for Jose Ochoa). The roster id's name counts
 * too (Tina Black's id is valesca-machado).
 */
export function namesMatch(name, id, title) {
  const t = flat(title);
  const ts = t.replace(/ /g, "");
  const tw = t.split(" ");
  for (const n of [flat(name), id.replace(/^[a-z]+-/, "").replace(/-/g, " ")]) {
    if (n.replace(/ /g, "") === ts) return true;
    const w = n.split(" ");
    if (w.length < 2) continue;
    const sur = w[w.length - 1];
    // The given name, or a short form of it with the same initial (Bia for Beatriz Mesquita).
    if ((tw.includes(sur) || ts.startsWith(sur) || ts.endsWith(sur)) && (ts.includes(w[0]) || tw[0][0] === w[0][0])) return true;
  }
  return false;
}

/** Wins, losses and draws up to the snapshot, against the roster's record. */
export function check(fights, rec) {
  const pre = fights.filter((f) => !f.date || f.date <= SNAP);
  const n = { w: 0, l: 0, d: 0 };
  for (const f of pre) if (f.r === "W") n.w++; else if (f.r === "L") n.l++; else if (f.r === "D") n.d++;
  const off = Math.abs(n.w - rec.w) + Math.abs(n.l - rec.l) + Math.abs(n.d - (rec.d ?? 0));
  return { pre, off, n };
}

// ---------- the run ----------

import { pathToFileURL } from "node:url";
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

async function main() {

const found = new Map(); // id -> { title, fights, off }
const titleOf = (p) => p.name.replace(/\s+/g, " ").trim();

async function tryBatch(list, toTitle, maxOff = 3) {
  // Each item is a fighter and one title to try for them.
  const items = list.map((x) => (x.p ? x : { p: x, title: toTitle(x) }));
  for (let k = 0; k < items.length; k += 8) {
    const chunk = items.slice(k, k + 8);
    const res = await contents(chunk.map((x) => x.title));
    for (const { p, title } of chunk) {
      const page = res.get(title);
      if (!page?.text) continue;
      if (!namesMatch(p.name, p.id, page.title)) continue;
      const fights = parseTable(page.text);
      if (!fights?.length) continue;
      const c = check(fights, p.rec);
      const prev = found.get(p.id);
      if (c.off <= maxOff && (!prev || c.off < prev.off)) found.set(p.id, { title: page.title, fights: c.pre, off: c.off });
    }
    process.stdout.write(`
${found.size}/${people.length} found (batch ${Math.floor(k / 8) + 1})   `);
  }
}

/** Other ways a name is written on Wikipedia: straight apostrophes, a hyphenated surname, the nickname dropped, the long disambiguation. */
function variants(p) {
  const n = titleOf(p);
  const out = new Set();
  const straight = n.replace(/[‘’`]/g, "'");
  if (straight !== n) {
    out.add(straight);
    out.add(`${straight} (fighter)`);
  }
  const w = n.split(" ");
  if (w.length >= 3) {
    out.add(`${w.slice(0, -2).join(" ")} ${w.slice(-2).join("-")}`);
    out.add(`${w[0]} ${w[w.length - 1]}`);
    out.add(`${w[0]} ${w[w.length - 1]} (fighter)`);
  }
  out.add(`${n} (mixed martial artist)`);
  return [...out];
}

console.log(`${people.length} real fighters`);
await tryBatch(people, titleOf);
await tryBatch(people.filter((p) => !found.has(p.id)), (p) => `${titleOf(p)} (fighter)`);
// Variants have to match the record closely: a shorter name can be someone else.
await tryBatch(people.filter((p) => !found.has(p.id)).flatMap((p) => variants(p).map((title) => ({ p, title }))), null, 1);
// Optional and slow: search for the rest by name. Light searches first, then
// the candidate pages fetched in batches. A hit has to match the record closely.
if (process.argv.includes("--search")) {
  const rest = people.filter((p) => !found.has(p.id));
  console.log(`
searching for ${rest.length} more`);
  const pairs = [];
  let n = 0;
  for (const p of rest) {
    n++;
    const titles = (await search(`${p.name} mixed martial artist`)).filter((t) => !t.toLowerCase().startsWith("list of")).slice(0, 2);
    for (const title of titles) pairs.push({ p, title });
    if (n % 20 === 0) process.stdout.write(`
searched ${n}/${rest.length}   `);
  }
  await tryBatch(pairs, null, 1);
}

// Link opponents who are in the roster.
const byTitle = new Map();
for (const [id, v] of found) byTitle.set(v.title.toLowerCase(), id);
const byName = new Map(people.map((p) => [p.name.toLowerCase(), p.id]));
const strip = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const byPlain = new Map(people.map((p) => [strip(p.name), p.id]));

const out = { v: 1, snap: SNAP, source: "English Wikipedia, mixed martial arts record tables (CC BY-SA 4.0)", built: new Date().toISOString().slice(0, 10), f: {} };
let fights = 0;
for (const p of people) {
  const v = found.get(p.id);
  if (!v) continue;
  out.f[p.id] = {
    t: v.title,
    off: v.off || undefined,
    h: v.fights.map((f) => {
      const oid = (f.oppLink && byTitle.get(f.oppLink.toLowerCase())) || byName.get(f.opp.toLowerCase()) || byPlain.get(strip(f.opp)) || null;
      const row = [f.r, f.opp, f.method, f.event, f.date, f.round, f.time, f.notes, oid];
      while (row.length && (row[row.length - 1] === null || row[row.length - 1] === "")) row.pop();
      return row;
    }),
  };
  fights += v.fights.length;
}
const outArg = process.argv.find((a) => a.startsWith("--out="));
const file = outArg ? outArg.slice(6) : only.length ? "node_modules/.cache/history-sample.json" : "public/data/history.json";
writeFileSync(file, JSON.stringify(out));
const exact = [...found.values()].filter((v) => v.off === 0).length;
console.log(`\n${found.size} of ${people.length} fighters (${exact} match the record exactly), ${fights} fights -> ${file} (${(JSON.stringify(out).length / 1e6).toFixed(2)} MB)`);

}
