// Real UFC, PFL and Bellator results from English Wikipedia's event pages (CC BY-SA 4.0),
// for the real fighters whose own article has no record table (or who have no article):
// their fights at those promotions before the snapshot, added to public/data/history.json
// with `ev` naming the promotions they came from (the fights elsewhere aren't listed).
// The records built from articles get the fights their tables haven't caught up with.
//   node scripts/build-events.mjs                  -> public/data/history.json (adds)
//   node scripts/build-events.mjs --peek="UFC 300" (print a page's results wikitext)
// Requests go through scripts/build-history.mjs (cached on disk, one every 1.2 seconds).
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { clean, contents, linkOf, namesMatch, parseDate, splitTop } from "./build-history.mjs";
import { layRegional } from "./lay-regional.mjs";
import { loadSource, SNAP } from "./snapshot.mjs";
const FROM = "2005-01-01";
const LISTS = [
  { promo: "ufc", title: "List of UFC events" },
  { promo: "pfl", title: "List of Professional Fighters League events" },
  { promo: "bellator", title: "List of Bellator MMA events" },
];

const peek = process.argv.find((a) => a.startsWith("--peek="))?.slice(7);
// Run as a script (imported, it only lends its parsers: scripts/build-ufc.mjs).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (peek) {
    const m = await contents([peek]);
    const t = m.get(peek)?.text ?? "";
    const i = t.search(/==+\s*Results\s*==+/i);
    console.log(`${m.get(peek)?.title}: ${t.length} chars, results at ${i}`);
    console.log(t.slice(Math.max(0, i), i + 2600));
  } else {
    await main();
  }
}

/** The past events of a list page: each event's page title and date. */
async function eventsOf(listTitle) {
  const m = await contents([listTitle]);
  const t = m.get(listTitle)?.text ?? "";
  // "Past events" on the UFC's and the PFL's lists, plain "Events" on Bellator's.
  let i = t.search(/==+\s*Past events\s*==+/i);
  if (i < 0) i = t.search(/\n==+\s*Events\s*==+/i);
  if (i < 0) return [];
  const end = t.indexOf("\n|}", i);
  const body = t.slice(i, end < 0 ? t.length : end);
  const out = [];
  for (const row of body.split(/\n\|-/).slice(1)) {
    const link = /\[\[([^\]|#]+)(?:[^\]]*)?\]\]/.exec(row);
    const dts = /\{\{\s*dts\s*\|[^}]*\}\}/i.exec(row);
    const date = dts ? parseDate(dts[0]) : splitTop(row, "\n|").map((c) => parseDate(c.replace(/^\|/, ""))).find(Boolean) ?? "";
    if (link && date && date >= FROM && date < SNAP) out.push({ title: link[1].trim(), date });
  }
  return out;
}

/** Every {{MMAevent bout}} on a page: weight, the two fighters, def. or vs., method, round, time, notes. */
export function boutsOn(text) {
  const out = [];
  const re = /\{\{\s*MMAevent bout\s*\|/gi;
  let m;
  while ((m = re.exec(text))) {
    let depth = 0;
    let j = m.index;
    for (; j < text.length; j++) {
      if (text.startsWith("{{", j)) {
        depth++;
        j++;
      } else if (text.startsWith("}}", j)) {
        depth--;
        j++;
        if (depth === 0) break;
      }
    }
    const inner = text.slice(m.index + 2, j - 1);
    const parts = splitTop(inner, "|").slice(1).map((s) => s.trim()).filter((s) => !/^[a-z_]+\s*=/i.test(s));
    if (parts.length < 5) continue;
    const [weight, a, how, b, method, round, time, notes] = parts;
    out.push({ weight: clean(weight), a, how: clean(how).toLowerCase(), b, method: clean(method).replace(/\s*\((\d+[–-]\d+[,\s]*)+\)\s*$/, "").trim(), round: Number(clean(round ?? "")) || 0, time: clean(time ?? ""), notes: clean(notes ?? "").slice(0, 160) });
  }
  return out;
}

/** A name for matching: no accents, no brackets, lower case, single spaces. */
export function norm(s) {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

async function main() {
  const hist = JSON.parse(readFileSync("public/data/history.json", "utf8"));
  const src = loadSource();
  const roster = [...src.fighters, ...src.pfl.fighters];
  // An article given to a fighter it doesn't name (a search that found an opponent's or a
  // namesake's page, with a record a fight or so apart: Tom Nolan's for Luke Trainer) is
  // dropped, so the fighter's record comes from the event pages below; the opponents linked
  // through it are linked again by name. build-history.mjs no longer makes such matches.
  const nameOf = new Map(roster.map((f) => [f.id, f.name]));
  const dropped = new Set();
  for (const [id, h] of Object.entries(hist.f)) {
    if (h.ev || !h.t || !nameOf.has(id) || namesMatch(nameOf.get(id), id, h.t)) continue;
    dropped.add(id);
    delete hist.f[id];
  }
  if (dropped.size) {
    const plain = new Map();
    for (const f of roster) plain.set(norm(f.name), plain.has(norm(f.name)) ? null : f.id);
    let relinked = 0;
    for (const h of Object.values(hist.f)) {
      for (const row of h.h ?? []) {
        const oid = row[8];
        if (!oid || !dropped.has(oid) || norm(String(row[1])) === norm(nameOf.get(oid))) continue;
        row[8] = plain.get(norm(String(row[1]))) ?? null;
        while (row.length && (row[row.length - 1] === null || row[row.length - 1] === "")) row.pop();
        relinked++;
      }
    }
    console.log(`${dropped.size} records from articles about someone else dropped (${[...dropped].join(", ")}); ${relinked} opponents linked again by name`);
  }
  const byTitle = new Map(Object.entries(hist.f).map(([id, h]) => [h.t?.toLowerCase(), id]).filter(([t]) => t));
  const byName = new Map();
  for (const f of roster) {
    const k = norm(f.name);
    byName.set(k, byName.has(k) ? null : f.id); // two fighters of one name: neither is matched by name
  }
  for (const [name, id] of Object.entries(src.aliases ?? {})) byName.set(norm(name), id);
  const idOf = (cell) => {
    const link = linkOf(cell);
    if (link && byTitle.has(link.toLowerCase())) return byTitle.get(link.toLowerCase());
    const name = clean(cell).replace(/\s*\((c|ic|uc)\)\s*$/i, "");
    return byName.get(norm(link ?? name)) ?? byName.get(norm(name)) ?? null;
  };
  // Fighters with no record from their own article; the ones built from event pages before are built again.
  const want = new Set(roster.map((f) => f.id).filter((id) => !hist.f[id] || hist.f[id].ev));
  console.log(`${roster.length} real fighters, ${want.size} without a record from their own article`);
  const rows = new Map();
  // The fights an article's own table hasn't caught up with: after the last one it has.
  const recent = new Map();
  const newest = new Map(Object.entries(hist.f).filter(([, h]) => !h.ev).map(([id, h]) => [id, h.h.reduce((a, r) => (String(r[4] ?? "") > a ? String(r[4]) : a), "")]));
  const seen = new Set();
  let pages = 0;
  let bouts = 0;
  let shared = 0;
  for (const list of LISTS) {
    const all = await eventsOf(list.title);
    // A page several events link to (a season's page) holds many nights: its bouts can't
    // be given a date, so it's left out.
    const linked = new Map();
    for (const e of all) linked.set(e.title, (linked.get(e.title) ?? 0) + 1);
    const events = all.filter((e) => linked.get(e.title) === 1);
    shared += all.length - events.length;
    console.log(`${list.title}: ${all.length} past events since ${FROM}, ${all.length - events.length} on shared pages left out`);
    for (let i = 0; i < events.length; i += 20) {
      const batch = events.slice(i, i + 20);
      const got = await contents(batch.map((e) => e.title));
      for (const e of batch) {
        const text = got.get(e.title)?.text;
        const page = got.get(e.title)?.title ?? e.title;
        if (!text || seen.has(page)) continue;
        seen.add(page);
        pages++;
        for (const x of boutsOn(text)) {
          bouts++;
          const ia = idOf(x.a);
          const ib = idOf(x.b);
          const won = x.how.startsWith("def");
          const draw = /^draw/i.test(x.method);
          const nc = /no contest|^nc/i.test(x.method);
          if (!won && !draw && !nc) continue;
          for (const [me, them, themCell, first] of [[ia, ib, x.b, true], [ib, ia, x.a, false]]) {
            if (!me) continue;
            const r = nc ? "NC" : draw ? "D" : first ? "W" : "L";
            const opp = clean(themCell).replace(/\s*\((c|ic|uc)\)\s*$/i, "");
            const row = [r, opp, x.method, got.get(e.title)?.title ?? e.title, e.date, x.round, x.time, x.notes, them ?? null];
            while (row.length && (row[row.length - 1] === null || row[row.length - 1] === "")) row.pop();
            if (newest.has(me) && e.date > newest.get(me)) (recent.get(me) ?? recent.set(me, []).get(me)).push(row);
            if (!want.has(me)) continue;
            const list2 = rows.get(me) ?? rows.set(me, { promos: new Set(), h: [] }).get(me);
            list2.promos.add(list.promo);
            list2.h.push(row);
          }
        }
      }
      process.stdout.write(`\r  ${Math.min(i + 20, events.length)} of ${events.length} pages`);
    }
    process.stdout.write("\n");
  }
  let added = 0;
  let fights = 0;
  for (const [id, v] of rows) {
    v.h.sort((p, q) => String(q[4]).localeCompare(String(p[4])));
    hist.f[id] = { t: "", ev: [...v.promos].sort().join(","), h: v.h };
    added++;
    fights += v.h.length;
  }
  // Nobody fights twice within three days: a date the article gives a day out is the same fight.
  let since = 0;
  const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
  for (const [id, list] of recent) {
    const h = hist.f[id];
    if (!h || h.ev) continue;
    for (const row of list.sort((p, q) => String(p[4]).localeCompare(String(q[4])))) {
      if (h.h.some((x) => x[4] && days(x[4], row[4]) <= 3)) continue;
      h.h.unshift(row);
      since++;
    }
  }
  const reg = layRegional(hist, src);
  console.log(`${reg.fighters} regional records laid in (${reg.fights} fights), ${reg.linked} opponents linked`);
  writeFileSync("public/data/history.json", JSON.stringify(hist));
  console.log(`${pages} event pages (${shared} events on shared pages left out), ${bouts} bouts read; ${added} of ${want.size} fighters given their fights there (${fights} fights); ${since} fights added that the articles' own tables don't have yet -> public/data/history.json`);
}
