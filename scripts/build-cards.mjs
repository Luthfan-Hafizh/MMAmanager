// The real UFC, PFL and KSW cards from the world's first day (scripts/snapshot.mjs) on, from English
// Wikipedia's event lists and event pages (CC BY-SA 4.0): each event's name, date, venue
// and place, and its bouts between real fighters of the roster, main event first. The
// world books them in place of its own first events (world/realcards.ts); who wins is
// still the game's.
//   node scripts/build-cards.mjs   -> src/data/real-cards.json
// Requests go through scripts/build-history.mjs (cached on disk, one every 1.2 seconds).
import { readFileSync, writeFileSync } from "node:fs";
import { clean, contents, linkOf, parseDate, splitTop } from "./build-history.mjs";
import { loadSource, regionalOf, START } from "./snapshot.mjs";
const LISTS = [
  { promo: "ufc", title: "List of UFC events" },
  { promo: "pfl", title: "List of Professional Fighters League events" },
];
/** KSW keeps a year's cards on one page, each with a section and a box of its own. */
const YEARS = [{ promo: "ksw", titles: ["2026 in Konfrontacja Sztuk Walki", "2027 in Konfrontacja Sztuk Walki"] }];
const DIV = {
  flyweight: "FLY", bantamweight: "BW", featherweight: "FW", lightweight: "LW", welterweight: "WW", middleweight: "MW",
  "light heavyweight": "LHW", heavyweight: "HW", "women's strawweight": "WSW", "women's flyweight": "WFLY", "women's bantamweight": "WBW",
};

/** A name for matching: no accents, no brackets, lower case, single spaces. */
function norm(s) {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

const countries = new Map();
for (const m of readFileSync("src/data/countries.ts", "utf8").matchAll(/\bC\("([A-Z-]+)",\s*"([^"]+)"/g)) countries.set(m[2].toLowerCase(), m[1]);
for (const [k, v] of [["u.s.", "US"], ["usa", "US"], ["united states", "US"], ["uk", "GB-ENG"], ["england", "GB-ENG"], ["scotland", "GB-SCT"], ["uae", "AE"], ["united arab emirates", "AE"]]) countries.set(k, v);

/** The events from the first day on, in both sections of a list page. */
async function eventsOf(title) {
  const m = await contents([title]);
  const t = m.get(title)?.text ?? "";
  const out = [];
  for (const head of [/==+\s*Scheduled events\s*==+/i, /==+\s*Past events\s*==+/i]) {
    const i = t.search(head);
    if (i < 0) continue;
    const end = t.indexOf("\n|}", i);
    // A venue and a place given once for several rows (rowspan) hold for the rows under them.
    let venue = "";
    let place = "";
    for (const row of t.slice(i, end < 0 ? t.length : end).split(/\n\|-/).slice(1)) {
      const cells = splitTop(row.replace(/^\s*\n?\|/, ""), "\n|").map((c) => c.replace(/^\|/, "").replace(/^[^|\[\]{}]*?\|(?!\|)/, (s) => (/rowspan|style|align/.test(s) ? "" : s)));
      const link = /\[\[([^\]|#]+)(?:\|([^\]]*))?\]\]/.exec(row);
      const dts = /\{\{\s*dts\s*\|[^}]*\}\}/i.exec(row);
      const date = dts ? parseDate(dts[0]) : "";
      const after = cells.slice(cells.findIndex((c) => /\{\{\s*dts/i.test(c)) + 1).map(clean).filter((c) => c && !/^\d[\d,]*$/.test(c) && c !== "—");
      if (after.length >= 2) [venue, place] = after;
      if (!link || !date || date < START) continue;
      out.push({ title: link[1].trim(), label: clean(link[2] ?? link[1]).trim(), date, venue, place });
    }
  }
  return out;
}

/** The events from the first day on, on a page that holds a year of them. */
function eventsIn(text) {
  const out = [];
  for (const sec of text.split(/\n(?===[^=])/)) {
    const box = /\{\{\s*Infobox MMA event([\s\S]*?)\n\}\}/i.exec(sec)?.[1];
    if (!box) continue;
    const f = (k) => new RegExp(`\\n\\s*\\|\\s*${k}\\s*=([^\\n]*)`, "i").exec(box)?.[1].trim() ?? "";
    const date = parseDate(f("date"));
    if (date && date >= START) out.push({ label: clean(f("name")), date, venue: clean(f("venue")), place: clean(f("city")), text: sec });
  }
  return out.sort((x, y) => x.date.localeCompare(y.date));
}

/** The bouts on an event page, main event first: from its results, or its announced bouts. */
function boutsOn(text) {
  const out = [];
  const re = /\{\{\s*MMAevent bout\s*\|/gi;
  let m;
  while ((m = re.exec(text))) {
    let depth = 0;
    let j = m.index;
    for (; j < text.length; j++) {
      if (text.startsWith("{{", j)) { depth++; j++; }
      else if (text.startsWith("}}", j)) { depth--; j++; if (depth === 0) break; }
    }
    const parts = splitTop(text.slice(m.index + 2, j - 1), "|").slice(1).map((s) => s.trim()).filter((s) => !/^[a-z_]+\s*=/i.test(s));
    if (parts.length >= 4) out.push({ weight: clean(parts[0]), a: parts[1], b: parts[3], title: /championship/i.test(parts[7] ?? "") });
  }
  if (out.length) return out;
  // Announced bouts: "* Lightweight bout: [[A]] vs. [[B]]".
  const i = text.search(/==+\s*Announced bouts\s*==+/i);
  if (i < 0) return out;
  const sec = text.slice(i).split(/\n==[^=]/)[0];
  for (const line of sec.split("\n")) {
    const mm = /^\*\s*(.*?)\s*(?:bout|fight)?\s*:\s*(.+?)\s+vs\.?\s+(.+?)\s*(?:<ref|$)/i.exec(line);
    if (mm) out.push({ weight: clean(mm[1]).replace(/\s*(championship|title|bout)$/i, ""), a: mm[2], b: mm[3], title: /championship|title/i.test(mm[1]) });
  }
  return out;
}

const hist = JSON.parse(readFileSync("public/data/history.json", "utf8")).f;
const src = loadSource();
const roster = [...src.fighters, ...src.pfl.fighters];
const byTitle = new Map(Object.entries(hist).map(([id, h]) => [h.t?.toLowerCase(), id]).filter(([t]) => t));
const byName = new Map();
for (const f of roster) {
  const k = norm(f.name);
  byName.set(k, byName.has(k) ? null : f.id);
}
for (const [name, id] of Object.entries(src.aliases ?? {})) byName.set(norm(name), id);
const regional = new Map(); // a promotion of the regional scene → its real fighters by name (the list's, and the article's)
for (const f of regionalOf(src)) for (const n of [f.name, f.title]) (regional.get(f.promo) ?? regional.set(f.promo, new Map()).get(f.promo)).set(norm(n), f.id);
const regionalId = (promo, cell) => {
  const name = clean(cell).replace(/\s*\((c|ic|uc)\)\s*$/i, "");
  return regional.get(promo)?.get(norm(linkOf(cell) ?? name)) ?? regional.get(promo)?.get(norm(name)) ?? null;
};
const idOf = (cell) => {
  const link = linkOf(cell);
  if (link && byTitle.has(link.toLowerCase())) return byTitle.get(link.toLowerCase());
  const name = clean(cell).replace(/\s*\((c|ic|uc)\)\s*$/i, "");
  return byName.get(norm(link ?? name)) ?? byName.get(norm(name)) ?? null;
};
const divOf = (w) => {
  const k = w.toLowerCase().replace(/\s+bout$/, "").replace(/catchweight.*/, "").trim();
  return DIV[k] ?? null;
};

const events = [];
let bouts = 0;
let kept = 0;
for (const list of LISTS) {
  const evs = (await eventsOf(list.title)).sort((x, y) => x.date.localeCompare(y.date));
  const got = new Map();
  for (let i = 0; i < evs.length; i += 20) for (const [k, v] of await contents(evs.slice(i, i + 20).map((e) => e.title))) got.set(k, v);
  for (const e of evs) {
    const page = got.get(e.title);
    const card = boutsOn(page?.text ?? "");
    const parts = e.place.split(",").map((s) => s.trim()).filter(Boolean);
    const country = countries.get((parts[parts.length - 1] ?? "").toLowerCase()) ?? null;
    const number = list.promo === "ufc" ? Number(/^UFC (\d+)\b/.exec(e.label)?.[1] ?? /^UFC (\d+)\b/.exec(e.title)?.[1] ?? 0) || undefined : undefined;
    const real = [];
    for (const x of card) {
      bouts++;
      const a = idOf(x.a);
      const b = idOf(x.b);
      if (!a || !b || a === b) continue;
      real.push({ a, b, div: divOf(x.weight) ?? undefined, title: x.title || undefined });
    }
    kept += real.length;
    // The card's own name without its headliners ("UFC Fight Night", "UFC 333", "PFL Chicago"):
    // the game names the main event itself, whoever ends up in it.
    const name = e.label.replace(/\s*:.*$/, "").trim();
    const venue = /^meta apex$/i.test(e.venue) ? "Meta APEX" : e.venue;
    events.push({ promo: list.promo, name, date: e.date, venue, city: parts[0] ?? "", country, number, bouts: real });
  }
}
for (const list of YEARS) {
  const pages = await contents(list.titles);
  for (const e of list.titles.flatMap((t) => eventsIn(pages.get(t)?.text ?? ""))) {
    const parts = e.place.split(",").map((s) => s.trim()).filter(Boolean);
    const real = [];
    for (const x of boutsOn(e.text)) {
      bouts++;
      const a = regionalId(list.promo, x.a);
      const b = regionalId(list.promo, x.b);
      if (a && b && a !== b) real.push({ a, b, div: divOf(x.weight) ?? undefined, title: x.title || undefined });
    }
    kept += real.length;
    // "XTB KSW 124: Pawlak vs. Kuberski" is KSW 124: no sponsor, and the game names the main event.
    const name = e.label.replace(/^XTB\s+/i, "").replace(/\s*:.*$/, "").trim();
    events.push({ promo: list.promo, name, date: e.date, venue: e.venue, city: parts[0] ?? "", country: countries.get((parts[parts.length - 1] ?? "").toLowerCase()) ?? null, number: Number(/ (\d+)$/.exec(name)?.[1] ?? 0) || undefined, bouts: real });
  }
}
writeFileSync("src/data/real-cards.json", JSON.stringify({ _: `Written by scripts/build-cards.mjs from English Wikipedia's event lists and pages (CC BY-SA 4.0): the real cards from ${START}, bouts between the roster's fighters only.`, events }, null, 1) + "\n");
console.log(`${events.length} events from ${START} (${events.filter((e) => e.promo === "ufc").length} UFC, ${events.filter((e) => e.promo === "pfl").length} PFL), ${bouts} bouts on their pages, ${kept} between the roster's fighters -> src/data/real-cards.json`);
for (const e of events.slice(0, 6)) console.log(`  ${e.date} ${e.name} · ${e.venue}, ${e.city} ${e.country ?? "?"} · ${e.bouts.length} bouts`);
