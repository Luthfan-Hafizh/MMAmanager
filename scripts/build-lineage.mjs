// The real title lineages before the world began, read from English Wikipedia's
// "List of UFC champions" and "List of PFL champions", and the championship history in
// KSW's own article (CC BY-SA 4.0). Cage Warriors and LFA have none here: their champions
// aren't in the game (scripts/build-regional.mjs says why).
//   node scripts/build-lineage.mjs            -> public/data/lineage.json
//   node scripts/build-lineage.mjs --refresh  (fetch the pages again instead of using the cache)
//
// The cut is the roster's own view at its snapshot: in each division the reign of the
// roster's champion is the one the world begins with, so it and everything after it
// on Wikipedia (the real world going on without the game) are left out. That reign's
// real start, defences and how it began go in "cur" for scripts/build-data.mjs, so
// the world's first reign and the history before it meet.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const UA = "game-data-builder/1.0 (hobby use)";
const CACHE = "node_modules/.cache/lineage";
// The articles' own slips of grammar, put right.
const WORDING = [
  ["after lost Tomasz Narkun in a champion vs. champion superfight and instead pursue a rematch against Narkun", "after losing a champion vs. champion superfight to Tomasz Narkun, to pursue a rematch instead"],
  ["due to continue inactivity", "due to continued inactivity"],
];
import { LAST, START } from "./snapshot.mjs"; // the world's first day, and the last before it
const refresh = process.argv.includes("--refresh");
mkdirSync(CACHE, { recursive: true });

async function page(title, file) {
  const path = `${CACHE}/${file}`;
  if (!refresh && existsSync(path)) return JSON.parse(readFileSync(path, "utf8"));
  const url = `https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: "parse", page: title, prop: "wikitext", format: "json", formatversion: "2", redirects: "1" })}`;
  // Asked to slow down (429) or a server error: wait as told (or a while longer each time) and ask again.
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = await fetch(url, { headers: { "User-Agent": UA } });
    if (r.status === 429 || r.status >= 500) {
      const wait = Number(r.headers.get("retry-after")) || 30 * (attempt + 1);
      console.log(`  ${title}: HTTP ${r.status}, waiting ${wait}s`);
      await new Promise((res) => setTimeout(res, wait * 1000));
      continue;
    }
    if (!r.ok) throw new Error(`${title}: HTTP ${r.status}`);
    const j = await r.json();
    writeFileSync(path, JSON.stringify(j));
    return j;
  }
  throw new Error(`${title}: Wikipedia did not answer`);
}
const textOf = (j) => {
  const t = j.parse?.wikitext;
  return typeof t === "string" ? t : t?.["*"] ?? "";
};

// ---------- wikitext to plain text ----------

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n) => String(n).padStart(2, "0");
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
/** "Feb 7, 1997", "February 7, 1997" or "7 February 1997" as YYYY-MM-DD. */
function dateIn(s) {
  let m = /\b([A-Z][a-z]{2,8})\.? (\d{1,2}), (\d{4})\b/.exec(s);
  if (m && MONTHS.includes(m[1].slice(0, 3).toLowerCase())) return iso(m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, m[2]);
  m = /\b(\d{1,2}) ([A-Z][a-z]{2,8}) (\d{4})\b/.exec(s);
  if (m && MONTHS.includes(m[2].slice(0, 3).toLowerCase())) return iso(m[3], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, m[1]);
  return null;
}
const dayMs = 86400000;
const toDay = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / dayMs;
const fromDay = (n) => {
  const t = new Date(n * dayMs);
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
};

function stripRefs(s) {
  return s.replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/g, "").replace(/<ref[\s\S]*?<\/ref>/g, "");
}

/** Templates unwrapped from the inside out: the ones that carry text keep it. */
function untemplate(s) {
  let out = s;
  for (let guard = 0; guard < 40 && out.includes("{{"); guard++) {
    const next = out.replace(/\{\{([^{}]*)\}\}/g, (_, body) => {
      const parts = body.split("|");
      const name = parts[0].trim().toLowerCase();
      if (name === "flagicon" || name === "flag icon" || name === "noh" || name === "efn" || name === "sfn" || name.startsWith("cite")) return "";
      if (name === "age in days") {
        const n = parts.slice(1).filter((p) => /^\s*\d+\s*$/.test(p)).map(Number);
        if (n.length >= 6) return `${Math.round(Date.UTC(n[3], n[4] - 1, n[5]) / dayMs - Date.UTC(n[0], n[1] - 1, n[2]) / dayMs)} days`;
        return "ongoing";
      }
      if (name === "dts" || name === "date") {
        const n = parts.slice(1).filter((p) => /^\s*\d+\s*$/.test(p)).map(Number);
        if (n.length >= 3) return `${MONTHS[n[1] - 1][0].toUpperCase()}${MONTHS[n[1] - 1].slice(1)} ${n[2]}, ${n[0]}`;
      }
      // small, nowrap, nobold, center and the like: their text.
      return parts.slice(1).filter((p) => !/^\s*[a-z]+\s*=/.test(p)).join("|");
    });
    if (next === out) break;
    out = next;
  }
  return out;
}

/** [[Target|Shown]] → Shown, [[Target]] → Target; files dropped. */
const unlink = (s) =>
  s
    .replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, "")
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2")
    .replace(/\[\[([^\]]*)\]\]/g, "$1");

function plain(s) {
  return unlink(untemplate(s))
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/'''?/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** The shown text of the first link, else the plain text. */
function firstName(s) {
  const t = untemplate(s);
  const m = /\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/.exec(t);
  const name = m ? (m[2] ?? m[1]) : plain(t);
  return name.replace(/\s*\((?:fighter|mixed martial artist|wrestler|kickboxer|judoka|boxer)\)\s*$/i, "").replace(/\s*\(\d+\)\s*$/, "").replace(/\s+/g, " ").trim();
}

const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ł/g, "l").replace(/[^a-z]/g, "");
const oneLetterOff = (a, b) => a.length === b.length && a.length >= 7 && a[0] === b[0] && [...a].filter((c, i) => c !== b[i]).length === 1;
const surname = (n) => norm(n.split(" ").slice(-1)[0] === "Jr." ? n.split(" ").slice(-2)[0] : n.split(" ").slice(-1)[0]);

// ---------- the tables ----------

/** The cell text without its attributes ("align=center| Feb 7, 1997"). */
const cellText = (c) => c.replace(/^\s*(?:[a-z-]+\s*=\s*(?:"[^"]*"|“[^”]*”|"[^”]*”|[^|\s\[{]*)\s*)+\|(?!\|)/i, "").trim();

/** Who a champion beat for the belt: the name linked after "def.", or the words there ("def. Leo Brichta for interim title"). */
function beaten(sub, text) {
  const linked = firstName(sub.slice(sub.search(/def\./i)));
  if (linked && !/[{}]|^def\./i.test(linked)) return linked;
  return text.slice(text.search(/def\./i) + 4).replace(/\s+for\s.*$/i, "").replace(/\s+/g, " ").trim() || undefined;
}

/** Rows of the first table after a heading, as reigns and notes in their order. */
function tableRows(section) {
  const start = section.indexOf("{|");
  if (start < 0) return [];
  const end = section.indexOf("\n|}", start);
  const table = section.slice(start, end < 0 ? undefined : end);
  const rows = table.split(/\n\|-[^\n]*/).slice(1);
  const out = [];
  for (const raw of rows) {
    const row = raw.trim();
    const note = /^!(?=[^|\n]*\bcolspan\s*=)[^|\n]*\|([\s\S]*)$/.exec(row);
    if (note) {
      const text = plain(note[1]).replace(/\s+/g, " ").trim();
      out.push({ note: text, date: lastDate(text) });
      continue;
    }
    const head = /^!\s*([0-9]+|—|–|-)\s*\n/.exec(row);
    if (!head) continue;
    const cells = row.slice(head[0].length).split(/\n\|(?![-}])/).map((c) => c.replace(/^\|/, ""));
    const [nameC = "", eventC = "", dateC = "", reignC = "", ...rest] = cells.map(cellText);
    const defC = rest.join("\n");
    const [champ, ...subs] = nameC.split(/<br\s*\/?>/i);
    const sub = subs.join(" ");
    const subText = plain(sub);
    const interim = head[1] !== "" && !/^\d+$/.test(head[1]) ? true : /for (?:the )?interim/i.test(subText);
    const promoted = /promoted to undisputed/i.test(subText);
    const vs = /def\./i.test(subText) ? beaten(sub, subText) : undefined;
    const [evRaw, ...placeRaw] = eventC.split(/<br\s*\/?>/i);
    const ev = plain(evRaw).replace(/^—$/, "");
    const at = plain(placeRaw.join(" "));
    const won = dateIn(plain(dateC));
    const reign = plain(reignC);
    const days = /ongoing|incumbent/i.test(reign) ? null : (() => {
      const m = /([\d,]+)\+? days?/.exec(reign);
      return m ? Number(m[1].replace(/,/g, "")) : null;
    })();
    const ongoing = /ongoing|incumbent/i.test(reign);
    const defs = [];
    for (const line of plain(defC).split("\n")) {
      for (const part of line.split(/(?=\b\d+\.\s*(?:def\.|drew|defeated))|(?=\bNC\.)/)) {
        const m = /^\s*(\d+|NC)\.\s*(def\.|drew with|defeated|vs\.)\s*(interim champion\s+)?(.+?)\s+at\s+(.+?)\s+on\s+([A-Z][a-z]{2,8}\.? \d{1,2}, \d{4})/.exec(part);
        if (m) defs.push({ n: m[1], kind: m[1] === "NC" ? "nc" : m[2].startsWith("drew") ? "draw" : "def", vsInterim: !!m[3], vs: m[4].trim(), ev: m[5].trim(), date: dateIn(m[6]) });
      }
    }
    if (!won) continue;
    out.push({ name: firstName(champ), interim, promoted, vs, ev: ev || undefined, at: at || undefined, won, days, ongoing, defs });
  }
  return out;
}

/** The last date in a note: a full one, or "in January 1998" as 1998-01 when only the month is given. */
function lastDate(text) {
  const all = [...text.matchAll(/\b[A-Z][a-z]{2,8}\.? \d{1,2}, \d{4}\b/g)].map((m) => dateIn(m[0])).filter(Boolean);
  if (all.length) return all[all.length - 1];
  const m = /\bin ([A-Z][a-z]{2,8}) (\d{4})\b/.exec(text);
  if (m && MONTHS.includes(m[1].slice(0, 3).toLowerCase())) return `${m[2]}-${pad(MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1)}`;
  return null;
}

/** Sections by heading text, each running to the next heading of the same or a higher level. */
function sections(text, level) {
  const marks = [...text.matchAll(/^(={2,5})\s*([^=\n]+?)\s*\1\s*$/gm)].map((m) => ({ lvl: m[1].length, name: m[2].trim(), at: m.index, body: m.index + m[0].length }));
  const out = [];
  marks.forEach((m, i) => {
    if (m.lvl !== level) return;
    const next = marks.slice(i + 1).find((n) => n.lvl <= m.lvl);
    out.push({ name: m.name, parent: [...marks.slice(0, i)].reverse().find((p) => p.lvl < m.lvl)?.name ?? "", text: text.slice(m.body, next ? next.at : undefined) });
  });
  return out;
}

const DIVS = {
  Heavyweight: "HW",
  "Light Heavyweight": "LHW",
  Middleweight: "MW",
  Welterweight: "WW",
  Lightweight: "LW",
  Featherweight: "FW",
  Bantamweight: "BW",
  Flyweight: "FLY",
  "Women's Strawweight": "WSW",
  "Women's Flyweight": "WFLY",
  "Women's Bantamweight": "WBW",
};

// ---------- a division's lineage ----------

function lineage(rows, champ, interimNow) {
  const reigns = rows.filter((r) => !r.note);
  const und = reigns.filter((r) => !r.interim);
  const sameName = (a, b) => !!a && !!b && norm(a) === norm(b);
  // The roster's champion: the last undisputed reign in their name that began before the
  // world did (the PFL side of the roster is from November, so later ones count too).
  let curIdx = -1;
  und.forEach((r, i) => {
    if (sameName(r.name, champ)) curIdx = i;
  });
  const cur = curIdx >= 0 ? und[curIdx] : null;
  const notesAfter = (r) => {
    const i = rows.indexOf(r);
    const out = [];
    for (let k = i + 1; k < rows.length; k++) {
      if (rows[k].note) out.push(rows[k]);
      else if (!rows[k].interim) break;
    }
    return out;
  };
  // A note about this champion: it opens with their name ("Jones was stripped..."), or
  // with "Both" and has it ("Both McGregor and Ferguson were stripped...").
  const about = (note, name) => {
    const words = note.note.split(/\s+/).slice(0, 3);
    const opening = norm(words.join(" "));
    // The page writes a name a letter wrong now and then ("Parnesse"): the note is still theirs, spelled right.
    const wrong = words.find((x) => oneLetterOff(norm(x), surname(name)));
    if (wrong) note.note = note.note.replace(wrong, name.split(" ").slice(-1)[0]);
    return !!wrong || opening.includes(surname(name)) || (/^both\b/i.test(note.note) && norm(note.note.split(/\bwere\b/)[0]).includes(surname(name)));
  };
  const endedBy = (note, name) => {
    const t = note.note.toLowerCase();
    if (!about(note, name)) return null;
    if (/\bstripped\b/.test(t)) return "stripped";
    if (/retire/.test(t)) return "retired";
    if (/vacat/.test(t)) return "vacated";
    return null;
  };
  const shortNote = (n) => WORDING.reduce((t, [was, now]) => t.replace(was, now), n.note.replace(/\s+/g, " ").split(/(?<=\.)(?<!\bvs\.)\s/)[0].slice(0, 220));
  const out = [];
  und.forEach((r, i) => {
    if (cur && i >= curIdx) return;
    if (!cur && (r.ongoing || r.won >= START)) return;
    const next = und[i + 1];
    const counted = r.days !== null ? fromDay(toDay(r.won) + r.days) : null;
    let ended = "lost";
    let why;
    let noted = null;
    for (const n of notesAfter(r)) {
      const e = endedBy(n, r.name);
      if (!e) continue;
      ended = e;
      why = shortNote(n);
      noted = n.date;
      break;
    }
    if (ended === "lost" && next?.promoted) ended = "vacated";
    // A belt lost in the cage changed hands the night the next champion won it; one given
    // up or taken away went on the date the note gives ("officially vacated on ...").
    const until = ended === "lost" ? next?.won ?? counted : noted ?? counted ?? next?.won ?? null;
    out.push({ r, until, ended, why });
  });
  for (const r of reigns.filter((x) => x.interim)) {
    if (r.won >= START) continue;
    if (interimNow && sameName(r.name, interimNow) && r === [...reigns].reverse().find((x) => x.interim && sameName(x.name, interimNow))) continue;
    // How the interim reign ended: the next undisputed reign in the same name (promoted
    // or unified), a unification loss in the champion's defences, or a stripping.
    const i = rows.indexOf(r);
    const nextUnd = rows.slice(i + 1).find((x) => !x.note && !x.interim);
    const ends = [];
    if (nextUnd && sameName(nextUnd.name, r.name)) ends.push({ until: nextUnd.won, ended: "unified" });
    for (const u of und) {
      for (const d of u.defs) {
        if (d.vsInterim && sameName(d.vs, r.name) && d.date && d.date >= r.won) ends.push({ until: d.date, ended: "lost" });
      }
    }
    for (const n of rows.slice(i + 1).filter((x) => x.note)) {
      const t = n.note.toLowerCase();
      if (!norm(t).includes(surname(r.name)) || !n.date || n.date < r.won) continue;
      if (/\bstripped\b/.test(t)) ends.push({ until: n.date, ended: "stripped", why: shortNote(n) });
      else if (about(n, r.name) && /\bvacated the interim\b/.test(t)) ends.push({ until: n.date, ended: "vacated", why: shortNote(n) });
    }
    // An interim champion who won the undisputed belt from the champion later on.
    const later = und.find((u) => sameName(u.name, r.name) && u.won > r.won && !u.promoted);
    if (later) ends.push({ until: later.won, ended: "unified" });
    ends.sort((a, b) => (a.until < b.until ? -1 : 1));
    const end = ends[0];
    if (!end || end.until > LAST) continue; // still interim champion when the world began: not history yet
    // An interim reign that ended after the world's champion took over the line is the
    // real world going on without the game.
    if (cur && r.won > cur.won && !(sameName(r.name, cur.name) && cur.promoted)) continue;
    out.push({ r, until: end.until, ended: end.ended, why: end.why });
  }
  const rowsOut = out
    .map(({ r, until, ended, why }) => {
      const u = until && until > LAST ? LAST : until;
      const d = r.defs.filter((x) => x.kind !== "nc" && (!u || !x.date || x.date.slice(0, u.length) <= u)).length;
      // The first reign of a line: the inaugural title, won in a fight or handed over from
      // a promotion the UFC took in (José Aldo from the WEC, Ronda Rousey from Strikeforce).
      const first = r === und[0];
      const how = r.interim ? "interim" : first && r.promoted ? "awarded" : first ? "inaugural" : r.promoted ? "promoted" : r.vs ? "vacant" : "won";
      return { n: r.name, ...(r.interim ? { i: 1 } : {}), w: r.won, ...(u ? { u } : {}), how, ...(r.vs ? { vs: r.vs } : {}), ...(r.ev ? { ev: r.ev } : {}), ...(r.at ? { at: r.at } : {}), d, e: ended, ...(why ? { why } : {}) };
    })
    .sort((a, b) => (a.w < b.w ? 1 : a.w > b.w ? -1 : 0));
  const curOut = cur
    ? [cur.won, cur.defs.filter((x) => x.kind !== "nc" && x.date && x.date < START).length, 0, cur === und[0] ? (cur.promoted ? "awarded" : "inaugural") : cur.promoted ? "promoted" : cur.vs ? "vacant" : "won"]
    : null;
  return { rows: rowsOut, cur: curOut };
}

// ---------- PFL season champions (2018 to 2024) ----------

function seasons(section) {
  const start = section.indexOf("{|");
  const table = section.slice(start, section.indexOf("\n|}", start));
  const rows = table.split(/\n\|-[^\n]*/).slice(1);
  let ev = "";
  let date = "";
  const out = [];
  for (const raw of rows) {
    const cells = raw.trim().split(/\n\|(?![-}])|\|\|/).map((c) => c.replace(/^\|/, "").trim()).filter((c) => c !== "");
    let k = 0;
    if (/^rowspan/i.test(cells[0] ?? "")) {
      ev = plain(cellText(cells[0]));
      k++;
      if (/^rowspan/i.test(cells[1] ?? "")) {
        date = dateIn(plain(cellText(cells[1]))) ?? "";
        k++;
      }
    }
    const div = plain(cellText(cells[k] ?? ""));
    const winner = firstName(cellText(cells[k + 1] ?? ""));
    const runner = firstName(cellText(cells[k + 2] ?? ""));
    if (div && winner && date) out.push({ div, n: winner, ru: runner || undefined, ev, w: date });
  }
  return out;
}

// ---------- the build ----------

const roster = JSON.parse(readFileSync("public/data/roster.json", "utf8"));
const byName = new Map();
for (const f of roster.fighters) byName.set(norm(f.n), f.id);
const nameOf = new Map(roster.fighters.map((f) => [f.id, f.n]));

const ufcText = stripRefs(textOf(await page("List of UFC champions", "ufc.json")));
const pflText = stripRefs(textOf(await page("List of PFL champions", "pfl.json")));
const kswText = stripRefs(textOf(await page("Konfrontacja Sztuk Walki", "ksw.json")));

const out = { v: 1, src: ["Wikipedia: List of UFC champions (CC BY-SA 4.0)", "Wikipedia: List of PFL champions (CC BY-SA 4.0)", "Wikipedia: Konfrontacja Sztuk Walki (CC BY-SA 4.0)"], start: START, ufc: {}, pfl: {}, ksw: {}, seasons: {}, cur: {} };
const report = [];

const DIV_NAMED = Object.fromEntries(Object.entries(DIVS).map(([k, v]) => [k.toLowerCase(), v]));
function add(promo, secs, champs, interims) {
  for (const s of secs) {
    const div = DIV_NAMED[s.name.replace(/\s*championship\s*$/i, "").trim().toLowerCase()];
    if (!div) continue;
    const rows = tableRows(s.text);
    const champ = champs[div] ? nameOf.get(champs[div]) : null;
    const ic = interims?.[div] ? nameOf.get(interims[div]) : null;
    const { rows: lin, cur } = lineage(rows, champ, ic);
    for (const r of lin) {
      const id = byName.get(norm(r.n));
      if (id) r.id = id;
    }
    out[promo][div] = lin;
    if (cur && champs[div]) out.cur[champs[div]] = cur;
    if (ic && interims[div]) {
      const ir = [...rows].reverse().find((r) => !r.note && r.interim && norm(r.name) === norm(ic));
      if (ir) out.cur[interims[div]] = [ir.won, ir.defs.filter((x) => x.kind !== "nc" && x.date && x.date < START).length, 1, "interim"];
    }
    report.push(`${promo.toUpperCase()} ${div}: ${lin.length} reigns before the world${champ ? `, the world's champion ${champ}${cur ? ` since ${cur[0]} (${cur[1]} def., ${cur[3]})` : " (not found in the lineage)"}` : ""}`);
  }
}

const lineOf = (s) => /championship history/i.test(s.parent) && !/defunct/i.test(s.parent);
const ufcSecs = sections(ufcText, 3).filter(lineOf);
add("ufc", ufcSecs, Object.fromEntries(Object.entries(roster.ufc.ranks).map(([d, r]) => [d, r.c])), {});
const pflSecs = sections(pflText, 4).filter(lineOf);
const PFL_DIV = { ...DIVS, "Women's Featherweight": "WBW" };
for (const s of pflSecs) s.name = s.name.replace(/^Women's Featherweight/, "Women's Bantamweight");
add("pfl", pflSecs, roster.pfl.champs, roster.pfl.interim);
if (roster.regional?.ksw) add("ksw", sections(kswText, 3).filter(lineOf), roster.regional.ksw.champs, roster.regional.ksw.interim);

const worldT = sections(pflText, 3).find((s) => /^World Tournament winners/i.test(s.name));
if (worldT) {
  for (const s of seasons(worldT.text)) {
    const div = PFL_DIV[s.div.replace(/\s*\(.*\)\s*$/, "").trim()];
    if (!div) continue;
    const row = { y: Number(s.w.slice(0, 4)), n: s.n, ...(s.ru ? { ru: s.ru } : {}), ev: s.ev, w: s.w };
    const id = byName.get(norm(s.n));
    if (id) row.id = id;
    const rid = s.ru ? byName.get(norm(s.ru)) : undefined;
    if (rid) row.rid = rid;
    (out.seasons[div] ??= []).push(row);
  }
  for (const d of Object.keys(out.seasons)) out.seasons[d].sort((a, b) => b.y - a.y);
}

writeFileSync("public/data/lineage.json", JSON.stringify(out));
console.log(report.join("\n"));
console.log(`PFL season champions: ${Object.values(out.seasons).reduce((n, l) => n + l.length, 0)} in ${Object.keys(out.seasons).length} divisions`);
console.log(`lineage.json: ${(JSON.stringify(out).length / 1024).toFixed(0)} KB, ${Object.keys(out.cur).length} champions' current reigns`);
