// The UFC as it stands at the snapshot date (scripts/snapshot.mjs), laid over the October
// source as an update file:
//  - UFC.com: the rankings, and the athlete profiles of everyone who has fought in the UFC
//    since the source or joined the roster (record, division, age, height, reach and the
//    official statistics). Pages come through scripts/ufc-request.mjs: one every 15 seconds,
//    as UFC.com's robots.txt asks, and kept on disk.
//  - English Wikipedia (CC BY-SA 4.0): the results since the source (List of UFC events and
//    the event pages), and the roster (List of current UFC fighters: who is on it, the
//    signings, who was released or retired).
// A fighter new to the roster gets the ratings, tendencies and development of the source's
// early-career fighters most like them (statistics, record, age, size); personality is the
// source's middle with a little spread. Everything else is theirs.
//   node scripts/build-ufc.mjs          -> data-src/update-<date>.json
//   node scripts/build-ufc.mjs --plan   (what it would fetch, without fetching)
//   node scripts/build-ufc.mjs --cached (a trial build from the profiles already on disk)
// Wikipedia pages that change (the event list and pages, the roster) are asked for again
// when WIKI_FRESH names a later day than the cached answer (scripts/build-history.mjs).
import { readFileSync, writeFileSync } from "node:fs";
import { clean, contents, parseDate, splitTop } from "./build-history.mjs";
import { boutsOn, norm } from "./build-events.mjs";
import { haveUfcPage, ufcPage } from "./ufc-request.mjs";
import { SNAP, SOURCE, SOURCE_SNAP, UPDATE } from "./snapshot.mjs";

const PLAN = process.argv.includes("--plan");
// --cached: only the profiles already on disk (a trial build while a fetch is still going).
const CACHED = process.argv.includes("--cached");
const src = JSON.parse(readFileSync(SOURCE, "utf8"));
const hist = JSON.parse(readFileSync("public/data/history.json", "utf8")).f;
const UFC = src.fighters;
const byId = new Map(UFC.map((f) => [f.id, f]));

// ---------- text ----------

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => (e[0] === "#" ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] ?? m));
const text = (s) => decode(String(s ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const slugOf = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const DIVS = {
  flyweight: "flyweight", bantamweight: "bantamweight", featherweight: "featherweight", lightweight: "lightweight", welterweight: "welterweight",
  middleweight: "middleweight", "light heavyweight": "light-heavyweight", heavyweight: "heavyweight", "women's strawweight": "womens-strawweight",
  "women's flyweight": "womens-flyweight", "women's bantamweight": "womens-bantamweight", "women's featherweight": "womens-featherweight",
};
/** "Heavyweight Division", "Women's bantamweights (135 lb, 61 kg)", "Light Heavyweight": the source's division id. */
function divId(s) {
  const k = text(s).toLowerCase().replace(/’/g, "'").replace(/\(.*?\)/g, "").replace(/\bdivision\b/, "").replace(/\s+/g, " ").trim().replace(/s$/, "");
  return DIVS[k] ?? null;
}

// ---------- names to ids ----------

const byTitle = new Map(Object.entries(hist).filter(([, h]) => h.t).map(([id, h]) => [h.t.toLowerCase(), id]));
const byName = new Map();
for (const f of [...UFC, ...src.pfl.fighters]) {
  const k = norm(f.name);
  byName.set(k, byName.has(k) ? null : f.id);
}
const bySlug = new Map(UFC.map((f) => [f.id.replace(/^ufc-/, ""), f.id]));
// Names without spaces, for "JeongYeong Lee" and "Lee Jeong-yeong" (the family name first).
const spaceless = (s) => norm(s).replace(/ /g, "");
const byTight = new Map();
for (const f of [...UFC, ...src.pfl.fighters]) {
  const k = spaceless(f.name);
  byTight.set(k, byTight.has(k) ? null : f.id);
}
/** The name's spellings to try: as written, and with the first or the last word moved to the other end. */
function turns(s) {
  const w = norm(s).split(" ").filter(Boolean);
  if (w.length < 2) return [w.join("")];
  return [w.join(""), [...w.slice(1), w[0]].join(""), [w[w.length - 1], ...w.slice(0, -1)].join("")];
}

/** A fighter in a wikitext cell: {{sortname|First|Last|Link}}, [[Link|Name]] or plain. */
function personOf(cell) {
  const sn = /\{\{\s*sortname\s*\|([^|}]*)\|([^|}]*)(?:\|([^|}]*))?/i.exec(cell);
  if (sn) {
    const name = `${sn[1].trim()} ${sn[2].trim()}`.trim();
    const link = sn[3] && !sn[3].includes("=") ? sn[3].trim() : name;
    return { name, link };
  }
  const l = /\[\[([^\]|#]+)(?:\|([^\]]*))?\]\]/.exec(cell);
  if (l) return { name: clean(l[2] ?? l[1]).trim(), link: l[1].trim() };
  return { name: clean(cell).replace(/\s*\((c|ic|uc)\)\s*$/i, "").trim(), link: null };
}

/** The source's id for a person, or null. */
function idOf(p) {
  if (p.link && byTitle.has(p.link.toLowerCase())) return byTitle.get(p.link.toLowerCase());
  for (const k of [p.link, p.name]) {
    if (!k) continue;
    const n = norm(k);
    if (byName.get(n)) return byName.get(n);
    const s = slugOf(k);
    if (bySlug.has(s)) return bySlug.get(s);
    for (const t of turns(k)) if (byTight.get(t)) return byTight.get(t);
  }
  return null;
}

// ---------- Wikipedia: the results since the source ----------

/** The past events on a list page between two dates (after `from`, up to `to`). */
async function eventsIn(listTitle, from, to) {
  const t = (await contents([listTitle])).get(listTitle)?.text ?? "";
  const i = t.search(/==+\s*Past events\s*==+/i);
  if (i < 0) return [];
  const end = t.indexOf("\n|}", i);
  const out = [];
  for (const row of t.slice(i, end < 0 ? t.length : end).split(/\n\|-/).slice(1)) {
    const link = /\[\[([^\]|#]+)(?:[^\]]*)?\]\]/.exec(row);
    const dts = /\{\{\s*dts\s*\|[^}]*\}\}/i.exec(row);
    const date = dts ? parseDate(dts[0]) : "";
    if (link && date && date > from && date <= to) out.push({ title: link[1].trim(), date });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** How a result reads: the method's kind. */
function kindOf(method) {
  const m = method.toLowerCase();
  if (/no contest|^nc/.test(m)) return "nc";
  if (/^draw|\bdraw\b/.test(m)) return "draw";
  if (/disqualif/.test(m)) return "dq";
  if (/submission/.test(m)) return "sub";
  if (/ko|tko|knockout|stoppage/.test(m)) return "ko";
  return "dec";
}

// ---------- Wikipedia: the roster ----------

/** The tables of a section of wikitext, each as rows of { column name: cell }. */
function tablesIn(sec) {
  const out = [];
  for (const m of sec.matchAll(/\{\|[\s\S]*?\n\|\}/g)) {
    const t = m[0];
    const lines = t.split("\n");
    const cols = lines.filter((l) => l.startsWith("!")).map((l) => clean(splitTop(l.slice(1), "|").pop() ?? "").trim());
    const rows = [];
    for (const row of t.split(/\n\|-/).slice(1)) {
      const cells = splitTop(row.replace(/^\s*\n?\|/, ""), "\n|").map((c) => c.replace(/^\|/, ""));
      if (cells.length < 3) continue;
      const r = {};
      cols.forEach((c, k) => (r[c] = cells[k] ?? ""));
      rows.push(r);
    }
    out.push({ cols, rows });
  }
  return out;
}

const iso3Of = (cell) => /\{\{\s*(?:#invoke:flag\|icon|flagicon)\s*\|\s*([A-Z]{3})/.exec(cell ?? "")?.[1] ?? null;
function recordOf(cell) {
  // The cell starts with a hidden sort key ({{ntsh|10.67}}10–5): left out.
  const m = /(\d+)\s*[–-]\s*(\d+)(?:\s*[–-]\s*(\d+))?/.exec(clean(String(cell ?? "").replace(/\{\{\s*ntsh\s*\|[^}]*\}\}/gi, "")));
  return m ? { w: Number(m[1]), l: Number(m[2]), d: Number(m[3] ?? 0) } : null;
}
function bornOf(cell) {
  const m = /\{\{\s*(?:age nts|age|birth date and age)\s*\|\s*(\d{4})\s*\|\s*(\d{1,2})\s*\|\s*(\d{1,2})/i.exec(cell ?? "");
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : null;
}
function heightOf(cell) {
  const m = /\{\{\s*height\s*\|\s*ft\s*=\s*(\d+)\s*\|\s*in\s*=\s*([\d.]+)/i.exec(cell ?? "");
  return m ? Number(m[1]) * 12 + Number(m[2]) : null;
}

/** The roster page: who is on the roster (by division), the signings, and who left. */
async function rosterNow() {
  const title = "List of current UFC fighters";
  const t = (await contents([title])).get(title)?.text ?? "";
  const section = (re) => {
    const i = t.search(re);
    if (i < 0) return "";
    const rest = t.slice(i + 3);
    const j = rest.search(/\n==[^=]/);
    return t.slice(i, j < 0 ? t.length : i + 3 + j);
  };
  const members = [];
  const debuted = section(/\n==\s*Debuted fighters\s*==/);
  // Division headings may carry a comment on the same line.
  const parts = debuted.split(/\n===(?!=)/).slice(1);
  for (const part of parts) {
    const div = divId(part.split("===")[0]);
    if (!div) continue;
    for (const tb of tablesIn(part)) {
      for (const r of tb.rows) {
        const p = personOf(r.Name ?? "");
        if (!p.name) continue;
        members.push({ ...p, div, iso3: iso3Of(r.ISO), born: bornOf(r.Age), height: heightOf(r["Ht."]), nick: clean(r.Nickname ?? "").replace(/^'+|'+$/g, "").trim() || null, ufc: recordOf(r["Endeavor record"]), mma: recordOf(r["MMA record"]) });
      }
    }
  }
  const signings = [];
  for (const tb of tablesIn(section(/\n==\s*Recent signings\s*==/))) {
    for (const r of tb.rows) {
      const p = personOf(r.Name ?? "");
      if (p.name) signings.push({ ...p, div: divId(r.Division ?? ""), iso3: iso3Of(r.ISO), nick: clean(r.Nickname ?? "").replace(/^'+|'+$/g, "").trim() || null, mma: recordOf(r["MMA record"]), signed: parseDate(r.Date ?? "") || clean(r.Date ?? "") });
    }
  }
  const left = [];
  for (const tb of tablesIn(section(/\n==\s*Recent releases and retirements\s*==/))) {
    for (const r of tb.rows) {
      const p = personOf(r.Name ?? "");
      if (p.name) left.push({ ...p, why: /retir/i.test(clean(r.Reason ?? "")) ? "retired" : "released", date: parseDate(r.Date ?? "") });
    }
  }
  return { members, signings, left };
}

// ---------- UFC.com ----------

/** The names the rankings page gives each athlete's slug. */
const names = new Map();

/** The rankings page: each division's champion and ranked fighters (slugs), the pound-for-pound lists. */
function rankingsOf(html) {
  const out = [];
  const seen = new Set();
  for (const block of html.split('<div class="view-grouping">').slice(1)) {
    const head = /view-grouping-header">([\s\S]*?)<\/div>/.exec(block);
    if (!head) continue;
    const title = text(head[1]).replace(/\s*Top Rank$/i, "");
    if (seen.has(title)) continue; // the page lists every division twice
    seen.add(title);
    const cm = /<caption>[\s\S]*?<h5><a href="\/athlete\/([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block);
    const champ = cm?.[1] ?? null;
    if (champ) names.set(champ, text(cm[2]));
    const label = /<h6><span class="text">([^<]+)/.exec(block)?.[1] ?? "";
    const rows = [...block.matchAll(/views-field-weight-class-rank">\s*(\d+)\s*<\/td>\s*<td class="views-field views-field-title"><a href="\/athlete\/([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => {
      names.set(m[2], text(m[3]));
      return { rank: Number(m[1]), slug: m[2] };
    });
    out.push({ title, champ: /champion/i.test(label) && !/interim/i.test(label) ? champ : null, interim: /interim/i.test(label) ? champ : null, rows });
  }
  return out;
}

/** An athlete page, as fields. */
function profileOf(html) {
  const one = (re) => text(re.exec(html)?.[1] ?? "");
  const rec = /(\d+)-(\d+)-(\d+)/.exec(one(/class="hero-profile__division-body"[^>]*>([\s\S]*?)<\/p>/));
  const bio = {};
  for (const m of html.matchAll(/<div class="c-bio__label">([\s\S]*?)<\/div>\s*<div class="c-bio__text">([\s\S]*?)<\/div>/g)) bio[text(m[1])] = text(m[2]);
  const overlap = {};
  for (const m of html.matchAll(/<dt class="c-overlap__stats-text">([\s\S]*?)<\/dt>\s*<dd class="c-overlap__stats-value">([\s\S]*?)<\/dd>/g)) overlap[text(m[1])] = Number(text(m[2]));
  const compare = {};
  for (const m of html.matchAll(/c-stat-compare__number">([\s\S]*?)<div class="c-stat-compare__label">([\s\S]*?)<\/div>/g)) compare[text(m[2])] = text(m[1]);
  const bars = {};
  for (const m of html.matchAll(/<div class="c-stat-3bar__label">([\s\S]*?)<\/div>\s*<div class="c-stat-3bar__value">([\s\S]*?)<\/div>/g)) bars[text(m[1])] = text(m[2]);
  const target = {};
  for (const z of ["head", "body", "leg"]) {
    const v = parseFloat(new RegExp(`id="e-stat-body_x5F__x5F_${z}_percent"[^>]*>([^<]*)<`).exec(html)?.[1] ?? "");
    target[z] = Number.isFinite(v) ? v : null;
  }
  return {
    name: one(/class="hero-profile__name"[^>]*>([\s\S]*?)<\/h1>/),
    nick: one(/class="hero-profile__nickname"[^>]*>([\s\S]*?)<\/p>/).replace(/^["“]|["”]$/g, "") || null,
    division: divId(one(/class="hero-profile__division-title"[^>]*>([\s\S]*?)<\/p>/)),
    record: rec ? { w: Number(rec[1]), l: Number(rec[2]), d: Number(rec[3]) } : null,
    tags: [...html.matchAll(/class="hero-profile__tag"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => text(m[1])),
    bio,
    overlap,
    compare,
    bars,
    target,
  };
}

/** The official statistics in the source's shape, or null for a fighter with no UFC numbers yet. */
function statsOf(p) {
  const num = (k) => {
    const v = parseFloat(String(p.compare[k] ?? "").replace(/[^\d.]/g, ""));
    return Number.isFinite(v) ? v : null;
  };
  const landed = p.overlap["Sig. Strikes Landed"];
  const att = p.overlap["Sig. Strikes Attempted"];
  const tdL = p.overlap["Takedowns Landed"];
  const tdA = p.overlap["Takedowns Attempted"];
  const pct = (s) => Number(/\((\d+)%\)/.exec(s ?? "")?.[1] ?? NaN);
  const cnt = (s) => Number(/^(\d+)/.exec(s ?? "")?.[1] ?? 0);
  const slpm = num("Sig. Str. Landed");
  if (slpm === null && !(att > 0)) return null;
  const pos = [pct(p.bars.Standing), pct(p.bars.Clinch), pct(p.bars.Ground)];
  return {
    slpm,
    sapm: num("Sig. Str. Absorbed"),
    acc: att > 0 ? Math.round((landed / att) * 100) : null,
    def: num("Sig. Str. Defense"),
    td: num("Takedown avg"),
    tdAcc: tdA > 0 ? Math.round((tdL / tdA) * 100) : null,
    tdDef: num("Takedown Defense"),
    sub: num("Submission avg"),
    kd: num("Knockdown Avg"),
    winMethod: { ko: cnt(p.bars["KO/TKO"]), sub: cnt(p.bars.SUB), dec: cnt(p.bars.DEC) },
    target: p.target.head === null ? null : { head: p.target.head, body: p.target.body, leg: p.target.leg },
    position: pos.some((x) => !Number.isFinite(x)) ? null : { standing: pos[0], clinch: pos[1], ground: pos[2] },
    style: p.bio["Fighting style"] || undefined,
  };
}

// ---------- signings: the source's fighters most like them ----------

const RT = ["striking", "grappling", "wrestling", "submissions", "cardio", "durability"];
const T_KEYS = Object.keys(UFC[0].tendencies);
const P_KEYS = Object.keys(UFC[0].personality);
const women = (d) => String(d).startsWith("womens");
const fightsOf = (r) => (r ? r.w + r.l + r.d : 0);
// Early in a UFC career, as a signing is: the source's fighters with six UFC fights or fewer.
const early = UFC.filter((f) => fightsOf(f.majorRecord) <= 6 && f.ratings && f.tendencies);
const FEATS = [
  (f) => f.stats?.slpm, (f) => f.stats?.sapm, (f) => f.stats?.acc, (f) => f.stats?.def, (f) => f.stats?.td, (f) => f.stats?.tdDef, (f) => f.stats?.sub, (f) => f.stats?.kd,
  (f) => (f.methods ? f.methods.koWins / Math.max(1, f.record.w) : null), (f) => (f.methods ? f.methods.subWins / Math.max(1, f.record.w) : null),
  (f) => f.record.w / Math.max(1, fightsOf(f.record)), (f) => fightsOf(f.record), (f) => f.age, (f) => f.heightIn,
];
const spread = FEATS.map((g) => {
  const v = early.map(g).filter((x) => typeof x === "number" && Number.isFinite(x));
  const m = v.reduce((a, x) => a + x, 0) / Math.max(1, v.length);
  const sd = Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, v.length)) || 1;
  return { m, sd };
});
const hash = (s) => [...s].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261);
const median = (v) => {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** The simulated half of a source entry for a signing, from the most similar early-career fighters. */
function likeThem(f) {
  const pool = early.filter((x) => women(x.divisionId) === women(f.divisionId));
  const near = pool
    .map((x) => {
      let d = 0;
      let n = 0;
      FEATS.forEach((g, k) => {
        const a = g(f);
        const b = g(x);
        if (typeof a !== "number" || typeof b !== "number" || !Number.isFinite(a) || !Number.isFinite(b)) return;
        d += ((a - b) / spread[k].sd) ** 2;
        n++;
      });
      // The same division counts: the same weight, the same kind of field.
      return { x, d: n ? Math.sqrt(d / n) + (x.divisionId === f.divisionId ? 0 : 0.35) : 9 };
    })
    .sort((a, b) => a.d - b.d)
    .slice(0, 10);
  const wsum = near.reduce((a, y) => a + 1 / (y.d + 0.5), 0);
  const avg = (g) => near.reduce((a, y) => a + g(y.x) / (y.d + 0.5), 0) / wsum;
  const r1 = (v) => Math.round(v * 100) / 100;
  const ratings = Object.fromEntries(RT.map((k) => [k, Math.round(avg((x) => x.ratings[k]))]));
  const tendencies = Object.fromEntries(T_KEYS.map((k) => [k, r1(avg((x) => x.tendencies[k]))]));
  const h = hash(f.id);
  const personality = Object.fromEntries(P_KEYS.map((k, i) => [k, Math.max(5, Math.min(95, Math.round(median(UFC.map((x) => x.personality[k])) + (((h >>> (i * 4)) & 15) - 7.5) * 2)))]));
  const ageGap = avg((x) => x.age) - f.age;
  const builds = new Map();
  for (const y of near.slice(0, 5)) builds.set(y.x.build, (builds.get(y.x.build) ?? 0) + 1);
  return {
    ratings,
    tendencies,
    personality,
    development: { peakAge: r1(avg((x) => x.development.peakAge)), growth: r1(avg((x) => x.development.growth)), decline: r1(avg((x) => x.development.decline)), coachability: r1(avg((x) => x.development.coachability ?? 1)) },
    potential: Math.round(Math.max(45, Math.min(95, avg((x) => x.potential ?? 70) + ageGap * 0.8))),
    popularity: Math.round(avg((x) => x.popularity ?? 20)),
    build: [...builds].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "balanced",
    near: near.slice(0, 3).map((y) => y.x.id),
  };
}

// ---------- the run ----------

const iso3To = new Map(); // learnt from the source's fighters on the roster page
const countryByName = new Map();
for (const m of readFileSync("src/data/countries.ts", "utf8").matchAll(/\bC\("([A-Z-]+)",\s*"([^"]+)"/g)) countryByName.set(m[2].toLowerCase(), { code: m[1], name: m[2] });
for (const [k, v] of [["united states", "US"], ["usa", "US"], ["england", "GB-ENG"], ["scotland", "GB-SCT"], ["wales", "GB-WLS"], ["northern ireland", "GB-NIR"]]) countryByName.set(k, { code: v, name: k.replace(/\b\w/g, (c) => c.toUpperCase()) });

console.log(`Source ${SOURCE_SNAP}: ${UFC.length} UFC fighters. Update to ${SNAP}${PLAN ? " (plan only: nothing fetched from UFC.com)" : ""}.`);

// The results since the source (who fought is matched further down).
const evs = await eventsIn("List of UFC events", SOURCE_SNAP, SNAP);
const pages = await contents(evs.map((e) => e.title));
const raw = [];
for (const e of evs) {
  const page = pages.get(e.title);
  for (const b of boutsOn(page?.text ?? "")) {
    const kind = kindOf(b.method);
    const won = b.how.startsWith("def");
    if (!won && kind !== "draw" && kind !== "nc") continue;
    raw.push({ date: e.date, event: page?.title ?? e.title, A: personOf(b.a), B: personOf(b.b), winner: won ? "a" : null, kind, method: b.method, round: b.round, time: b.time, title: /championship/i.test(b.notes ?? "") && !/eliminator/i.test(b.notes ?? ""), interim: /interim/i.test(b.notes ?? ""), div: divId(b.weight) });
  }
}

// The roster now, and UFC.com's rankings.
const roster = await rosterNow();
const rankHtml = PLAN && !haveUfcPage("https://www.ufc.com/rankings") ? "" : await ufcPage("https://www.ufc.com/rankings");
const groups = rankingsOf(rankHtml ?? "");
// A slug the source doesn't have may still be one of its fighters under another slug
// (UFC.com's "yan-xiaonan" is the source's "ufc-xiaonan-yan"): matched by name.
const slugToId = (slug) => bySlug.get(slug) ?? (names.has(slug) ? idOf({ name: names.get(slug), link: null }) : null) ?? `ufc-${slug}`;
const rankedIds = new Set(groups.flatMap((g) => [g.champ, ...g.rows.map((r) => r.slug)]).filter(Boolean).map(slugToId));

// UFC.com and Wikipedia often write a name differently ("Ozzy Diaz" and "Osman Diaz", "Cam
// Nelson" and "Cameron Nelson", "Daria Zhelezniakova" and "Darya Zheleznyakova"). A name the
// plain matching misses is paired with a source fighter who isn't otherwise on the roster
// when they share a name (or a surname spelt within two letters and the same initial), the
// division agrees and the records are close: one candidate only.
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function sameName(x, y) {
  const a = norm(x).split(" ").filter(Boolean);
  const b = norm(y).split(" ").filter(Boolean);
  if (a.some((t) => t.length >= 3 && b.includes(t))) return true;
  const sa = a[a.length - 1];
  const sb = b[b.length - 1];
  return !!sa && !!sb && sa.length >= 5 && lev(sa, sb) <= 2 && a[0]?.[0] === b[0]?.[0];
}
// The two sources count a fight or two differently now and then (12-3 on one, 10-3 on the other).
const grown = (now, then) => !now || !then || (Math.abs(now.w - then.w) <= 3 && Math.abs(now.l - then.l) <= 2);
const exactRoster = new Set();
for (const m of [...roster.members, ...roster.signings]) {
  const id = idOf(m);
  if (id) exactRoster.add(id);
}
const loose = UFC.filter((f) => !exactRoster.has(f.id) && !rankedIds.has(f.id));
const aliases = [];
function pairUp(name, div, rec) {
  const cands = loose.filter((f) => (!div || f.divisionId === div) && sameName(name, f.name) && grown(rec, f.record) && !aliases.some((a) => a.id === f.id));
  if (cands.length !== 1) return null;
  byName.set(norm(name), cands[0].id);
  aliases.push({ name, id: cands[0].id, was: cands[0].name });
  return cands[0].id;
}
for (const m of [...roster.members, ...roster.signings]) if (!idOf(m)) pairUp(m.name, m.div, m.mma);
for (const r of raw) for (const P of [r.A, r.B]) if (!idOf(P)) pairUp(P.name, r.div, null);

const results = [];
const unmatched = new Map();
for (const r of raw) {
  const ia = idOf(r.A);
  const ib = idOf(r.B);
  for (const [P, id] of [[r.A, ia], [r.B, ib]]) if (!id) unmatched.set(P.name, P);
  const { A, B, ...rest } = r;
  results.push({ ...rest, a: ia ?? `new:${A.name}`, b: ib ?? `new:${B.name}`, an: A.name, bn: B.name });
}
console.log(`Results since ${SOURCE_SNAP}: ${evs.length} events, ${results.length} bouts; ${unmatched.size} fighters not in the source (debuts).`);

const onRoster = new Set();
const newMembers = [];
for (const m of [...roster.members, ...roster.signings]) {
  const id = idOf(m);
  if (id) {
    onRoster.add(id);
    if (m.iso3 && byId.get(id)?.countryCode && !iso3To.has(m.iso3)) iso3To.set(m.iso3, { code: byId.get(id).countryCode, name: byId.get(id).country });
  } else newMembers.push(m);
}
console.log(`Roster page: ${roster.members.length} on the roster, ${roster.signings.length} signed to debut, ${roster.left.length} recently left; ${newMembers.length} not in the source; ${aliases.length} names matched by spelling.`);

// Who left: named in the roster page's releases and retirements (that list wins), or on
// neither the roster page nor the rankings and not booked on a card ahead.
const ahead = new Set(JSON.parse(readFileSync("src/data/real-cards.json", "utf8")).events.filter((e) => e.date > SNAP).flatMap((e) => e.bouts.flatMap((b) => [b.a, b.b])));
const leftNow = new Map();
for (const l of roster.left) {
  const id = idOf(l);
  if (id && byId.has(id)) leftNow.set(id, l.why);
}
for (const f of UFC) if (!leftNow.has(f.id) && !onRoster.has(f.id) && !rankedIds.has(f.id) && !ahead.has(f.id)) leftNow.set(f.id, null);

// Who needs a profile: everyone in a UFC fight since the source, the roster's new names, the
// newly ranked, and those who left without a reason given (the profile's status says whether
// they retired).
const want = new Map(); // id -> { slug, name, why }
for (const r of results) {
  for (const [id, name] of [[r.a, r.an], [r.b, r.bn]]) {
    const real = id.startsWith("new:") ? null : id;
    if (real?.startsWith("pfl-")) continue;
    const slug = real ? real.replace(/^ufc-/, "") : slugOf(name);
    const key = real ?? `ufc-${slug}`;
    if (!want.has(key)) want.set(key, { slug, name, why: "fought" });
  }
}
for (const m of newMembers) {
  const slug = slugOf(m.name);
  if (!want.has(`ufc-${slug}`)) want.set(`ufc-${slug}`, { slug, name: m.name, why: "joined" });
}
for (const g of groups) for (const r of g.rows) if (!byId.has(slugToId(r.slug)) && !want.has(`ufc-${r.slug}`)) want.set(`ufc-${r.slug}`, { slug: r.slug, name: names.get(r.slug) ?? null, why: "ranked" });
for (const [id, why] of leftNow) if (!why && !want.has(id)) want.set(id, { slug: id.replace(/^ufc-/, ""), name: byId.get(id).name, why: "left" });
const fetchList = [...want.entries()].sort((a, b) => a[0].localeCompare(b[0]));
const missingPages = fetchList.filter(([, w]) => !haveUfcPage(`https://www.ufc.com/athlete/${w.slug}`));
const count = (why) => fetchList.filter(([, w]) => w.why === why).length;
console.log(`Profiles wanted: ${fetchList.length} (${count("fought")} fought, ${count("joined")} joined, ${count("ranked")} newly ranked, ${count("left")} left); ${missingPages.length} not on disk yet, about ${Math.ceil((missingPages.length * 15) / 60)} minutes at UFC.com's 15 seconds a page.`);
if (PLAN) {
  console.log(`Matched by spelling (${aliases.length}): ${aliases.map((a) => `${a.name} = ${a.was}`).join("; ")}`);
  console.log(`Leaving the roster (${leftNow.size}): ${[...leftNow].map(([id, why]) => `${byId.get(id).name}${why ? ` (${why})` : ""}`).join(", ")}`);
  console.log(`Debuts: ${[...unmatched.keys()].join(", ")}`);
  console.log(`New on the roster page (${newMembers.length}): ${newMembers.map((m) => m.name).join(", ")}`);
  process.exit(0);
}

const profiles = new Map();
let n = 0;
for (const [id, w] of fetchList) {
  if (CACHED && !haveUfcPage(`https://www.ufc.com/athlete/${w.slug}`)) continue;
  const html = await ufcPage(`https://www.ufc.com/athlete/${w.slug}`);
  n++;
  if (html) profiles.set(id, profileOf(html));
  process.stdout.write(`\r  ${n} of ${fetchList.length} profiles (${profiles.size} found)   `);
}
process.stdout.write("\n");

// ---------- the update ----------

// The rankings in the source's shape.
const rankings = [];
let pfp = src.pfp;
for (const g of groups) {
  if (/pound-for-pound/i.test(g.title)) {
    if (/^men/i.test(g.title)) pfp = g.rows.map((r) => slugToId(r.slug));
    continue;
  }
  const div = divId(g.title);
  if (!div) continue;
  rankings.push({ divisionId: div, championId: g.champ ? slugToId(g.champ) : null, entries: g.rows.map((r) => slugToId(r.slug)) });
}

const dated = [...results].sort((x, y) => x.date.localeCompare(y.date));
const champsBefore = new Set(src.rankings.map((r) => r.championId).filter(Boolean));
const fighters = {};
const added = [];

/** A fighter's fights since the source, in order, from their side. */
const fightsSince = (id) => dated.filter((r) => r.a === id || r.b === id).map((r) => ({ ...r, me: r.a === id ? "a" : "b" }));

function applyResults(base, id) {
  const out = {};
  const fs = fightsSince(id);
  if (!fs.length) return out;
  let ws = base.winStreak ?? 0;
  let ls = base.lossStreak ?? 0;
  let bs = base.bestStreak ?? 0;
  const major = { ...(base.majorRecord ?? { w: 0, l: 0, d: 0 }) };
  const m = { ...(base.methods ?? {}) };
  let td = base.titleDefenses ?? 0;
  let tr = base.titleReigns ?? 0;
  let champ = champsBefore.has(id);
  for (const r of fs) {
    if (r.kind === "nc") continue;
    if (r.kind === "draw") {
      major.d++;
      ws = 0;
      ls = 0;
      continue;
    }
    const won = r.winner === r.me;
    if (won) {
      major.w++;
      ws++;
      ls = 0;
      bs = Math.max(bs, ws);
      if (r.title && !r.interim) {
        if (champ) td++;
        else {
          tr++;
          td = 0;
          champ = true;
        }
      }
    } else {
      major.l++;
      ls++;
      ws = 0;
      const k = r.kind === "ko" ? "koLosses" : r.kind === "sub" ? "subLosses" : "decLosses";
      m[k] = (m[k] ?? 0) + 1;
      if (r.title && champ) champ = false;
    }
  }
  return { winStreak: ws, lossStreak: ls, bestStreak: bs, majorRecord: major, methods: m, titleDefenses: td, titleReigns: tr, lastFight: fs[fs.length - 1].date };
}

for (const [id, p] of profiles) {
  const base = byId.get(id);
  const st = statsOf(p);
  const fromResults = applyResults(base ?? {}, id);
  if (base) {
    const x = { ...fromResults };
    if (p.record) x.record = p.record;
    if (st) {
      x.stats = { ...base.stats, ...Object.fromEntries(Object.entries(st).filter(([, v]) => v !== null && v !== undefined)) };
      // Wins by method are the profile's; losses keep the source's estimate plus the real ones since.
      x.methods = { ...(x.methods ?? base.methods), koWins: st.winMethod.ko, subWins: st.winMethod.sub, decWins: st.winMethod.dec };
    }
    if (p.division && p.division !== base.divisionId) x.divisionId = p.division;
    const age = Number(p.bio.Age);
    if (age >= 18 && age <= 60) x.age = age;
    const ht = parseFloat(p.bio.Height);
    if (ht >= 58 && ht <= 90) x.heightIn = Math.round(ht);
    const rc = parseFloat(p.bio.Reach);
    if (rc >= 56 && rc <= 92) x.reachIn = Math.round(rc);
    if (Object.keys(x).length) fighters[id] = x;
    continue;
  }
  // New to the roster: the profile, the roster page, the results; the rest from the fighters most like them.
  const name = p.name || want.get(id)?.name;
  const wiki = [...roster.members, ...roster.signings].find((m) => norm(m.name) === norm(name)) ?? null;
  const place = p.bio["Place of Birth"] || "";
  const parts = place.split(",").map((s) => s.trim()).filter(Boolean);
  const country = (wiki?.iso3 && iso3To.get(wiki.iso3)) || countryByName.get((parts[parts.length - 1] ?? "").toLowerCase()) || null;
  const record = p.record ?? wiki?.mma ?? { w: 0, l: 0, d: 0 };
  const wins = record.w;
  const wm = st?.winMethod ?? { ko: Math.round(wins * 0.4), sub: Math.round(wins * 0.25), dec: wins - Math.round(wins * 0.4) - Math.round(wins * 0.25) };
  const losses = record.l;
  const lk = Math.round(losses * 0.35);
  const lsb = Math.round(losses * 0.25);
  const age = Number(p.bio.Age) || (wiki?.born ? Number(SNAP.slice(0, 4)) - Number(wiki.born.slice(0, 4)) : 27);
  const heightIn = Math.round(parseFloat(p.bio.Height) || wiki?.height || 70);
  const div = p.division ?? wiki?.div ?? null;
  if (!div) continue;
  const f = {
    id,
    name,
    nickname: p.nick ?? wiki?.nick ?? null,
    country: country?.name ?? (parts[parts.length - 1] || "United States"),
    countryCode: country?.code ?? "US",
    hometown: parts[0] ?? null,
    born: place || null,
    base: p.bio["Fighting style"] || null,
    age,
    heightIn,
    reachIn: Math.round(parseFloat(p.bio.Reach) || heightIn + 1),
    stance: "orthodox",
    divisionId: div,
    record,
    majorRecord: wiki?.ufc ?? { w: 0, l: 0, d: 0 },
    methods: { koWins: wm.ko, subWins: wm.sub, decWins: wm.dec, koLosses: lk, subLosses: lsb, decLosses: losses - lk - lsb },
    lossesEstimated: true,
    winStreak: 0,
    lossStreak: 0,
    bestStreak: 0,
    titleDefenses: 0,
    titleReigns: 0,
    stats: st,
    trainsAt: p.bio["Trains at"] || null,
    joined: true,
  };
  // The results since give the streaks and the last fight; the records above already count
  // those fights (the profile's, and the roster page's UFC record), so they're not added again.
  const since = applyResults({ ...f, majorRecord: { w: 0, l: 0, d: 0 } }, id);
  for (const k of ["winStreak", "lossStreak", "bestStreak", "lastFight"]) if (since[k] !== undefined) f[k] = since[k];
  if (!wiki?.ufc && since.majorRecord) f.majorRecord = since.majorRecord;
  const like = likeThem(f);
  f.build = like.build;
  delete like.build;
  Object.assign(f, like);
  added.push(f);
}

// Roster page names with no profile (a signing UFC.com has no page for yet): from the roster page alone.
for (const m of newMembers) {
  const id = `ufc-${slugOf(m.name)}`;
  if (profiles.has(id) || added.some((f) => f.id === id) || !m.div) continue;
  const country = (m.iso3 && iso3To.get(m.iso3)) || null;
  const record = m.mma ?? { w: 0, l: 0, d: 0 };
  const f = {
    id, name: m.name, nickname: m.nick, country: country?.name ?? "United States", countryCode: country?.code ?? "US", hometown: null, born: null, base: null,
    age: m.born ? Number(SNAP.slice(0, 4)) - Number(m.born.slice(0, 4)) : 27, heightIn: m.height ?? 70, reachIn: (m.height ?? 70) + 1, stance: "orthodox",
    divisionId: m.div, record, majorRecord: m.ufc ?? { w: 0, l: 0, d: 0 },
    methods: { koWins: Math.round(record.w * 0.4), subWins: Math.round(record.w * 0.25), decWins: record.w - Math.round(record.w * 0.4) - Math.round(record.w * 0.25), koLosses: Math.round(record.l * 0.35), subLosses: Math.round(record.l * 0.25), decLosses: record.l - Math.round(record.l * 0.35) - Math.round(record.l * 0.25) },
    lossesEstimated: true, winStreak: 0, lossStreak: 0, bestStreak: 0, titleDefenses: 0, titleReigns: 0, stats: null, joined: true,
  };
  const like = likeThem(f);
  f.build = like.build;
  delete like.build;
  Object.assign(f, like);
  added.push(f);
}

// Moves between weights, the freshest word first: the weight of the fighter's next real card
// (Pereira, at heavyweight against Pavlovich), the profile's division, then the rankings
// (de Ridder, ranked at light heavyweight now), which lag a move. A champion stays at the
// belt's weight. scripts/build-data.mjs leaves a fighter out of another weight's rankings.
const rankedAt = new Map();
const champIds = new Set(rankings.map((r) => r.championId).filter(Boolean));
for (const r of rankings) for (const id of [r.championId, ...r.entries]) if (id) rankedAt.set(id, r.divisionId);
const DIV_IDS = { FLY: "flyweight", BW: "bantamweight", FW: "featherweight", LW: "lightweight", WW: "welterweight", MW: "middleweight", LHW: "light-heavyweight", HW: "heavyweight", WSW: "womens-strawweight", WFLY: "womens-flyweight", WBW: "womens-bantamweight" };
const nextAt = new Map();
for (const e of JSON.parse(readFileSync("src/data/real-cards.json", "utf8")).events.filter((e) => e.date > SNAP).sort((a, b) => a.date.localeCompare(b.date))) {
  for (const b of e.bouts) for (const id of [b.a, b.b]) if (b.div && DIV_IDS[b.div] && !nextAt.has(id)) nextAt.set(id, DIV_IDS[b.div]);
}
const moved = [];
for (const f of UFC) {
  const now = fighters[f.id]?.divisionId ?? f.divisionId;
  const fromProfile = !!fighters[f.id]?.divisionId && fighters[f.id].divisionId !== f.divisionId;
  const to = champIds.has(f.id) ? rankedAt.get(f.id) : nextAt.get(f.id) ?? (fromProfile ? null : rankedAt.get(f.id));
  if (!to || to === now) continue;
  (fighters[f.id] ??= {}).divisionId = to;
  moved.push(`${f.name} ${now} -> ${to}`);
}
if (moved.length) console.log(`Moved weight: ${moved.join("; ")}`);

// Who left, and why: the roster page's reason; else the fighter's article (an infobox that
// gives the years active an end, or a retirement); else released. UFC.com's status can't
// tell: "Not Fighting" for both, and "Active" for some long retired.
const left = {};
const unsure = [...leftNow].filter(([id, why]) => !why && hist[id]?.t).map(([id]) => id);
const articles = await contents(unsure.map((id) => hist[id].t));
for (const [id, why] of leftNow) {
  const t = articles.get(hist[id]?.t ?? "")?.text ?? "";
  // The infobox: everything before the article's first bold line.
  const box = t.slice(0, Math.max(0, t.search(/\n'''/)) || 6000);
  const ended = /\|\s*years_active\s*=[^\n]*\d{4}\s*(?:[–-]|&ndash;|to)\s*\d{4}/i.test(box) || /\|\s*retired\s*=\s*[^|\s}]/i.test(box);
  left[id] = why ?? (ended ? "retired" : "released");
}

const out = {
  meta: {
    snapshotDate: SNAP,
    fetchedAt: new Date().toISOString(),
    sources: [
      { name: "UFC official rankings", url: "https://www.ufc.com/rankings" },
      { name: "UFC official athlete profiles", url: "https://www.ufc.com/athlete/", recordCount: profiles.size },
      { name: "Wikipedia: List of UFC events and the event pages (CC BY-SA 4.0)", events: evs.length, bouts: results.length },
      { name: "Wikipedia: List of current UFC fighters (CC BY-SA 4.0)" },
    ],
    note: "Rankings, records, divisions, physicals and official statistics are sourced; the new fighters' ratings, tendencies, development and personality are estimated from the source's fighters most like them.",
  },
  rankings,
  pfp,
  fighters,
  added,
  left,
  // Names Wikipedia writes another way than the source: name -> id, for the other builders.
  aliases: Object.fromEntries(aliases.map((a) => [a.name, a.id])),
  results: dated.map((r) => [r.date, r.event, r.a, r.b, r.winner, r.kind, r.method, r.round, r.time, r.title ? 1 : 0]),
};
writeFileSync(UPDATE, JSON.stringify(out, null, 1) + "\n");
console.log(`${Object.keys(fighters).length} fighters updated, ${added.length} added, ${Object.keys(left).length} left (${Object.values(left).filter((x) => x === "retired").length} retired); ${rankings.length} divisions ranked -> ${UPDATE}`);
for (const r of rankings) console.log(`  ${r.divisionId}: champion ${r.championId ?? "vacant"}; #1 ${r.entries[0]}`);
const gone = Object.keys(left);
if (gone.length) console.log(`  left: ${gone.join(", ")}`);
if (added.length) console.log(`  added: ${added.map((f) => `${f.name} (${f.divisionId}${f.stats ? "" : ", no UFC numbers"})`).join(", ")}`);
