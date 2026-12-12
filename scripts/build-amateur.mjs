// Real fighters' amateur records and medals, and their background at the top of another
// combat sport, from their English Wikipedia articles (CC BY-SA 4.0) as cached by
// scripts/build-history.mjs: the infobox's amateur record (am_win, am_loss, am_draw)
// and the medal table ({{MedalSport}}, {{MedalCompetition}}, {{MedalGold}}...).
//   node scripts/build-amateur.mjs   -> src/data/amateur-real.json
// Read by world/real.ts when a world is made and by world/create.ts for saves made before.
// Only what an article lists is used.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const CACHE = "node_modules/.cache/wiki";
const pages = new Map();
for (const f of readdirSync(CACHE)) {
  let j;
  try {
    j = JSON.parse(readFileSync(`${CACHE}/${f}`, "utf8"));
  } catch {
    continue;
  }
  for (const p of j?.query?.pages ?? []) {
    const t = p?.revisions?.[0]?.slots?.main?.content;
    if (t) pages.set(p.title, t);
  }
}
const hist = JSON.parse(readFileSync("public/data/history.json", "utf8")).f;

const unlink = (s) => s.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2").replace(/\[\[([^\]]*)\]\]/g, "$1");
const plain = (s) =>
  unlink(s)
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[\s\S]*?<\/ref>/g, "")
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/'''?/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&ndash;/g, "–")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

function infoNum(text, key) {
  const m = new RegExp(`\\|\\s*${key}\\s*=\\s*(\\d+)`).exec(text);
  return m ? Number(m[1]) : null;
}

/** The arguments of a template, split at top-level pipes. */
function args(body) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < body.length; i++) {
    const two = body.slice(i, i + 2);
    if (two === "[[" || two === "{{") {
      depth++;
      cur += two;
      i++;
      continue;
    }
    if (two === "]]" || two === "}}") {
      depth--;
      cur += two;
      i++;
      continue;
    }
    if (body[i] === "|" && depth === 0) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += body[i];
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

/** Every {{Medal...}} template in order, nested ones flattened. */
function medalTemplates(text) {
  const out = [];
  const re = /\{\{\s*(Medal(?:Sport|Country|Competition|Gold|Silver|Bronze|Top|Bottom))\s*\|?/gi;
  let m;
  while ((m = re.exec(text))) {
    // Find the matching close.
    let depth = 1;
    let i = re.lastIndex;
    for (; i < text.length && depth > 0; i++) {
      if (text.startsWith("{{", i)) {
        depth++;
        i++;
      } else if (text.startsWith("}}", i)) {
        depth--;
        if (depth === 0) break;
        i++;
      }
    }
    out.push({ name: m[1].toLowerCase(), args: args(text.slice(re.lastIndex, i)) });
  }
  return out;
}

const MMA = /mixed martial arts|amateur mma|\bmma\b|pankration/i;
// Kickboxing before boxing ("kickboxing" has "boxing" in it), and WAKO is kickboxing.
const SPORTS = [
  [/kickboxing|w\.?a\.?k\.?o|sanda|sanshou|full-contact|wushu/i, "kickboxing"],
  [/muay ?thai|ifma/i, "muaythai"],
  [/jiu-?jitsu|grappling|submission wrestling|\badcc\b/i, "bjj"],
  [/greco|freestyle wrestling|collegiate wrestling|catch wrestling|folkstyle|\bwrestling\b/i, "wrestling"],
  [/judo/i, "judo"],
  [/sambo/i, "sambo"],
  [/(^|[^k])boxing/i, "boxing"],
  [/taekwondo/i, "taekwondo"],
  [/karate/i, "karate"],
];
const LEVEL = { olympic: 4, world: 3, continental: 2, national: 1 };
// A national event first (the Polish ADCC Cup, the Russian championships), then a
// continental one (the ADCC European Championship), then the world level.
function levelOf(comp) {
  if (/olympic games/i.test(comp)) return /unofficial/i.test(comp) ? "world" : "olympic";
  if (/national|ncaa|naia|njcaa|big \d+|big ten|polish|russian|brazilian|american championship|\bcup\b/i.test(comp) && !/world cup/i.test(comp)) return "national";
  if (/europe|asia|pan[- ]?am|african|oceania|commonwealth|central american|islamic solidarity|universiade|mediterranean/i.test(comp)) return "continental";
  if (/world|adcc|abu dhabi world pro|grand slam/i.test(comp)) return "world";
  if (/championships?/i.test(comp)) return "national";
  return null;
}
const COLOR = { medalgold: "gold", medalsilver: "silver", medalbronze: "bronze" };
const RANK = { gold: 3, silver: 2, bronze: 1 };

function yearPlace(arg) {
  const t = plain(arg);
  const m = /(\d{4})\s*(.*)$/.exec(t);
  return m ? { year: Number(m[1]), place: m[2].trim() || undefined } : { year: null, place: t || undefined };
}

const out = {};
let withAm = 0;
let withMedals = 0;
let withPed = 0;
for (const [id, h] of Object.entries(hist)) {
  const text = pages.get(h.t);
  if (!text) continue;
  const entry = {};
  const w = infoNum(text, "am_win");
  const l = infoNum(text, "am_loss");
  const d = infoNum(text, "am_draw");
  if (w !== null || l !== null) {
    entry.am = [w ?? 0, l ?? 0, d ?? 0];
    withAm++;
  }
  let sport = "";
  let comp = "";
  const medals = [];
  let ped = null;
  for (const t of medalTemplates(text)) {
    if (t.name === "medalsport") sport = plain(t.args[0] ?? "");
    else if (t.name === "medalcompetition") comp = plain(t.args[0] ?? "");
    else if (COLOR[t.name]) {
      const color = COLOR[t.name];
      const { year, place } = yearPlace(t.args[0] ?? "");
      const cls = plain(t.args[1] ?? "") || undefined;
      if (MMA.test(sport) || /immaf|gamma|wmmaa/i.test(comp)) {
        if (!year) continue;
        const kind = /gamma/i.test(comp) ? "gamma" : /immaf/i.test(comp) && /world/i.test(comp) ? "worlds" : /immaf/i.test(comp) ? "continental" : "other";
        const age = /junior/i.test(comp) ? "junior" : /youth/i.test(comp) ? "youth" : kind === "worlds" ? "senior" : undefined;
        medals.push({ year, comp: comp || "Amateur MMA", color, kind, ...(age ? { age } : {}), ...(cls ? { cls } : {}), ...(place ? { place } : {}), real: true });
      } else {
        const s = SPORTS.find(([re]) => re.test(sport) || re.test(comp));
        const level = levelOf(comp);
        if (!s || !level) continue;
        const cand = { sport: s[1], level, medal: color, note: `${comp}${year ? ` ${year}` : ""}, ${color}` };
        if (!ped || LEVEL[cand.level] > LEVEL[ped.level] || (LEVEL[cand.level] === LEVEL[ped.level] && RANK[cand.medal] > RANK[ped.medal])) ped = cand;
      }
    }
  }
  if (medals.length) {
    entry.medals = medals;
    withMedals++;
  }
  if (ped) {
    entry.ped = ped;
    withPed++;
  }
  if (Object.keys(entry).length) out[id] = entry;
}

writeFileSync("src/data/amateur-real.json", JSON.stringify({ _: "Written by scripts/build-amateur.mjs from the fighters' English Wikipedia articles (CC BY-SA 4.0): the amateur record from the infobox, amateur MMA medals, and the best medal in another combat sport (a pedigree).", f: out }, null, 1) + "\n");
console.log(`amateur records ${withAm}, amateur MMA medals for ${withMedals} fighters, pedigrees ${withPed}`);
for (const [id, e] of Object.entries(out).filter(([, e]) => e.medals || e.ped).slice(0, 12)) console.log(`  ${id}: ${e.am ? e.am.join("-") : ""} ${(e.medals ?? []).map((m) => `${m.year} ${m.kind} ${m.color}`).join(", ")} ${e.ped ? `| ${e.ped.sport} ${e.ped.level} ${e.ped.medal} (${e.ped.note})` : ""}`);
