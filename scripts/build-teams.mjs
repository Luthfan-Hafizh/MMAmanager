// The teams of the real fighters the roster source gives no gym (all of the PFL's, and
// about a hundred of the UFC's), read from the "team" and "fighting_out_of" fields of
// their English Wikipedia articles (CC BY-SA 4.0), as cached by scripts/build-history.mjs.
// And the cities of the source's gyms that have none, where their fighters' articles agree.
//   node scripts/build-teams.mjs   -> src/data/teams.json (read by scripts/build-data.mjs
//                                     and by world/create.ts for saves made before)
//
// Only what an article says is used: a fighter whose article lists no team, or only past
// ones, keeps no gym (the world gives them one of its own made-up gyms rather than a real
// gym they don't train at). Where an article lists several teams at once, the first that
// is already one of the game's gyms is taken, else the first. A team that isn't one of the
// game's gyms becomes a new gym, placed where the fighter fights out of when that is in
// the same country, with no head coach named.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadSource, regionalOf } from "./snapshot.mjs";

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
const src = loadSource();
const GYM_FIX = JSON.parse(readFileSync("src/data/gym-fixes.json", "utf8"));
const FIGHTER_FIX = JSON.parse(readFileSync("src/data/fighter-fixes.json", "utf8"));
const COUNTRIES = (() => {
  // Country names to codes, from the game's own list (src/data/countries.ts).
  const text = readFileSync("src/data/countries.ts", "utf8");
  const out = new Map();
  for (const m of text.matchAll(/\bC\("([A-Z-]+)",\s*"([^"]+)"/g)) out.set(m[2].toLowerCase(), m[1]);
  return out;
})();
/** Every city the game's country list names, for telling a place in a gym's name. */
const CITY_LIST = (() => {
  const text = readFileSync("src/data/countries.ts", "utf8");
  const out = [];
  for (const m of text.matchAll(/\bC\("([A-Z-]+)",\s*"[^"]+",\s*"[a-z]+",\s*"[a-z]+",\s*[\d.]+,\s*"([^"]*)"/g)) for (const city of m[2].split("|")) if (city.length > 3) out.push({ city, c: m[1] });
  return out;
})();
const deaccent = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ł/g, "l").replace(/đ/g, "d").replace(/ø/g, "o");
const LOCAL = { warszawa: "Warsaw", moskva: "Moscow", praha: "Prague", wien: "Vienna", koln: "Cologne", munchen: "Munich", roma: "Rome", lisboa: "Lisbon" };
/** Cities the regional scene's clubs carry in their names that the game's country list doesn't have. */
const CLUB_CITY = { "zielona gora": ["Zielona Góra", "PL"], "bielsko biala": ["Bielsko-Biała", "PL"], rzeszow: ["Rzeszów", "PL"], tarnow: ["Tarnów", "PL"], olsztyn: ["Olsztyn", "PL"], konskie: ["Końskie", "PL"], radom: ["Radom", "PL"], radomski: ["Radom", "PL"], bytom: ["Bytom", "PL"], tychy: ["Tychy", "PL"], gdynia: ["Gdynia", "PL"], genk: ["Genk", "BE"], pula: ["Pula", "HR"], gelsenkirchen: ["Gelsenkirchen", "DE"], liberec: ["Liberec", "CZ"], winnipeg: ["Winnipeg", "CA"] };
/** Teams whose own name says they aren't where their fighter fights out of, so no city is given: 87 is the Haute-Vienne, not Paris. */
const ELSEWHERE = new Set(["atlantide-boxe-87"]);
/** A city the gym's name carries ("Team 5050 Guayaquil Ecuador", "Gracie Barra Lodz", "S4 Warszawa"). */
const cityInName = (name) => {
  const n = ` ${deaccent(name).replace(/[^a-z ]/g, " ").replace(/ +/g, " ")} `;
  for (const [k, [city, c]] of Object.entries(CLUB_CITY)) if (n.includes(` ${k} `)) return { city, c };
  for (const [k, v] of Object.entries(LOCAL)) if (n.includes(` ${k} `)) return CITY_LIST.find((x) => x.city === v) ?? { city: v, c: "" };
  return CITY_LIST.find((x) => n.includes(` ${deaccent(x.city)} `)) ?? null;
};
const slug = (s) => deaccent(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ALIAS = { usa: "US", us: "US", "united states of america": "US", america: "US", uk: "GB-ENG", "united kingdom": "GB-ENG", "great britain": "GB-ENG", "the netherlands": "NL", holland: "NL", czechia: "CZ", "czech republic": "CZ", "republic of ireland": "IE", dagestan: "RU", chechnya: "RU", "russian federation": "RU", brasil: "BR", mexico: "MX", uae: "AE", korea: "KR", "south korea": "KR", "people's republic of china": "CN", prc: "CN", "bosnia and herzegovina": "BA", "trinidad and tobago": "TT" };
/** "Stockton, California": an American place with the country left out. */
const STATES = new Set("alabama alaska arizona arkansas california colorado connecticut delaware florida hawaii idaho illinois indiana iowa kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska nevada ohio oklahoma oregon pennsylvania tennessee texas utah vermont virginia washington wisconsin wyoming".split(" ").concat(["new hampshire", "new jersey", "new mexico", "new york", "north carolina", "north dakota", "rhode island", "south carolina", "south dakota", "west virginia"]));
const codeOf = (name) => {
  const k = name.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/\./g, "").replace(/\s+/g, " ");
  return ALIAS[k] ?? COUNTRIES.get(k) ?? null;
};

const norm = (s) => deaccent(s).replace(/&/g, " and ").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const GENERIC = new Set(["mma", "mixed", "martial", "arts", "academy", "gym", "team", "training", "center", "centre", "club", "fight", "fighting", "the", "and", "of", "bjj", "fc", "sports", "combat", "&"]);
const core = (s) => norm(s).split(" ").filter((t) => t && !GENERIC.has(t)).sort().join(" ");

// The game's real gyms, as scripts/build-data.mjs makes them.
const gyms = src.gyms
  .filter((g) => !GYM_FIX.merge[g.id])
  .map((g) => ({ id: g.id, n: GYM_FIX.fix[g.id]?.n ?? g.name, c: GYM_FIX.fix[g.id]?.c ?? (g.countryCode || "US"), city: GYM_FIX.fix[g.id]?.city ?? (g.city || null) }));
const byExact = new Map(gyms.map((g) => [norm(g.n).replace(/ /g, ""), g.id]));
const byCore = new Map();
for (const g of gyms) {
  const k = core(g.n);
  if (!k) continue;
  byCore.set(k, byCore.has(k) && byCore.get(k) !== g.id ? null : g.id); // a core two gyms share matches neither
}
const gymOf = (name) => byExact.get(norm(name).replace(/ /g, "")) ?? byCore.get(core(name)) ?? null;

const clean = (s) => s.replace(/<ref[^>]*\/>/g, "").replace(/<ref[\s\S]*?<\/ref>/g, "").replace(/<!--[\s\S]*?-->/g, "");
function field(text, name) {
  const m = new RegExp(`\\|\\s*${name}\\s*=([\\s\\S]*?)(?=\\n\\s*\\|\\s*[a-z_ ]+\\s*=|\\n\\}\\})`, "i").exec(text);
  return m ? clean(m[1]).trim() : "";
}
const unlink = (s) => s.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2").replace(/\[\[([^\]]*)\]\]/g, "$1");

/** A team field as its entries: name, the years given, and whether it is the fighter's team now. */
function teams(raw) {
  const s = raw.replace(/\{\{\s*(?:plainlist|flatlist|ubl|unbulleted list|hlist)\s*\|?/gi, "").replace(/\}\}\s*$/, "").replace(/<\/?small>/gi, "");
  const parts = s.split(/<br\s*\/?>|\n\s*\*|\n|,(?![^(]*\))|\s\/\s|\|(?![^[]*\]\])/i).map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    const years = /\(([^)]*(?:\d{4}|former|dawniej|obecnie|current|present)[^)]*)\)/i.exec(p)?.[1] ?? "";
    const name = unlink(p)
      .replace(/\([^)]*\)/g, "")
      .replace(/\{\{[^}]*\}\}/g, "")
      .replace(/[[\]'*]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!name || name.length < 3 || /^(?:grappling|striking|wrestling|boxing|muay thai|jiu-jitsu|bjj|none|n\/a|independent|unknown)$/i.test(name)) continue;
    const open = /present|current|obecnie|\bod\s+\d{4}/i.test(years) || /\d{4}\s*[–-]\s*$/.test(years.trim());
    const closed = !open && (/\d{4}\s*[–-]\s*\d{2,4}|former|dawniej|\b(?:until|do)\s+\d{4}/i.test(years) || /^\d{4}$/.test(years.trim()));
    out.push({ name, years, open, closed, mma: /\(MMA\)/.test(p) });
  }
  return out;
}

/** "Coconut Creek, Florida, U.S." → { city: "Coconut Creek", c: "US" }; the first place when several are given. */
function placeOf(raw) {
  const first = unlink(raw).split(/<br\s*\/?>|\n|\s\/\s|;|\s+and\s+/i)[0] ?? "";
  const s = first.replace(/\{\{[^}]*\}\}/g, "").replace(/[[\]']/g, "").replace(/\s+/g, " ").trim();
  if (!s) return null;
  const bits = s.split(",").map((x) => x.trim()).filter(Boolean);
  if (bits.length < 2) return null;
  const c = codeOf(bits[bits.length - 1]) ?? (bits.length >= 3 ? codeOf(bits[bits.length - 2]) : null) ?? (STATES.has(bits[bits.length - 1].toLowerCase()) ? "US" : null);
  if (!c) return null;
  const city = bits[0].replace(/\s*\(.*\)$/, "");
  if (!city || /^\d/.test(city) || city.length > 40) return null;
  return { city, c };
}

const srcFighters = [...src.fighters.map((f) => ({ ...f, promo: "ufc" })), ...src.pfl.fighters.map((f) => ({ ...f, promo: "pfl" }))];
const gymIds = new Set(gyms.map((g) => g.id));
const report = { looked: 0, noArticle: 0, noTeam: 0, onlyPast: 0, unplaced: 0, existing: 0, added: 0 };
const moves = {};
const added = new Map(); // core name → new gym
const places = new Map(); // gym id → cities its fighters fight out of

for (const f of srcFighters) {
  const text = hist[f.id] ? pages.get(hist[f.id].t) : null;
  const from = text ? placeOf(field(text, "fighting_out_of")) ?? placeOf(field(text, "residence")) : null;
  const known = FIGHTER_FIX[f.id]?.gym ?? (f.gymId && gymIds.has(GYM_FIX.merge[f.gymId] ?? f.gymId) ? GYM_FIX.merge[f.gymId] ?? f.gymId : null);
  if (known) {
    if (from) (places.get(known) ?? places.set(known, []).get(known)).push(from);
    continue;
  }
  report.looked++;
  if (!text) {
    report.noArticle++;
    continue;
  }
  const list = teams(field(text, "team"));
  if (!list.length) {
    report.noTeam++;
    continue;
  }
  const now = list.filter((t) => t.open);
  const live = now.length ? now : list.filter((t) => !t.closed);
  if (!live.length) {
    report.onlyPast++;
    continue;
  }
  // The article's own order, the team it names first; unless another it names is one of the
  // game's gyms in the very city the fighter fights out of.
  const here = from ? live.find((t) => {
    const g = gyms.find((x) => x.id === gymOf(t.name));
    return g && g.city && deaccent(g.city) === deaccent(from.city);
  }) : undefined;
  const pick = here ?? live[0];
  const id = gymOf(pick.name);
  if (id) {
    moves[f.id] = id;
    report.existing++;
    if (from) (places.get(id) ?? places.set(id, []).get(id)).push(from);
    continue;
  }
  const key = core(pick.name) || norm(pick.name);
  let g = added.get(key);
  if (!g) {
    // A new gym needs a place: where the fighter fights out of (or lives), at home. A
    // fighter abroad may well name the gym they grew up in (Michael Morales's in Machala,
    // fighting out of Tijuana), and a name with another city in it is somewhere else: then
    // the fighter keeps no gym rather than one put in the wrong place.
    const named = cityInName(pick.name);
    if (!from || from.c !== (f.countryCode || "US") || (named && deaccent(named.city) !== deaccent(from.city))) {
      report.unplaced++;
      continue;
    }
    g = { id: `gym-wiki-${slug(pick.name)}`, n: pick.name, c: from.c, city: ELSEWHERE.has(slug(pick.name)) ? null : from.city, fighters: [] };
    added.set(key, g);
  }
  g.fighters.push(f);
  moves[f.id] = g.id;
  report.added++;
}

// The regional scene's (scripts/build-regional.mjs): the club an English article's team field or
// a Polish one's `klub` names, read the same way. A club under several names is one gym; a
// club's city is the one in its own name, else the one its fighters fight out of; and one
// whose place nobody gives is put in the fighter's country with no city.
const SAME_CLUB = {
  "oktopus lodz": "Octopus Łódź", "octopus lodz": "Octopus Łódź",
  "arrachion mma fighters team olsztyn": "Arrachion Olsztyn", "berkut arrachion olsztyn": "Arrachion Olsztyn",
  "ankos mma poznan": "Ankos MMA", "uniq fight club warszawa": "Uniq Fight Club", "gracie barra lodz": "Gracie Barra Lodz",
  "nemesis pro team skra fight club": "Nemesis Pro Team", "berserkers team bielsko biala": "Berserker's Team Bielsko-Biała", "daas berserkers team bielsko biala": "Berserker's Team Bielsko-Biała",
  "berserker s team poland": "Berserker's Team Poland", "alemao brother s": "Alemão Brothers", "radomski klub taekwon do": "Radomski Klub Taekwon-Do",
};
const COUNTRY_IN_NAME = { moldova: "MD", holland: "NL", poland: "PL", polska: "PL", bahrain: "BH" };
const regional = regionalOf(src);
const clubs = new Map(); // core name → { name, c, city, votes, fighters }
const reg = { placed: 0, none: 0 };
const cityOf = new Map(); // a gym of the source's → the city an article's name for it carries
for (const f of regional) {
  const text = f.lang === "en" ? pages.get(f.title) ?? "" : "";
  const from = text ? placeOf(field(text, "fighting_out_of")) ?? placeOf(field(text, "residence")) : null;
  let list = teams(f.lang === "en" ? field(text, "team") : f.club ?? "");
  // "Legia Fight Club, WCA Fight Team (2018-2022), Nemesis Pro Team": clubs in the order they came,
  // so one before a club already left was left too, and the last is the one now.
  const gone = list.findLastIndex((t) => t.closed);
  if (gone > 0 && gone < list.length - 1 && !list.some((t) => t.open) && list.slice(0, gone).some((t) => !t.closed)) list = list.slice(-1);
  const now = list.filter((t) => t.open);
  const live = (now.length ? now : list.filter((t) => !t.closed)).filter((t) => !/^KSW Team$/i.test(t.name));
  if (!live.length) {
    reg.none++;
    continue;
  }
  // The club they train MMA at, where the article says which that is ("Team Bahrain (MMA)").
  const said = (live.find((t) => t.mma) ?? live[0]).name;
  const name = SAME_CLUB[norm(said)] ?? said;
  const id = gymOf(name) ?? added.get(core(name) || norm(name))?.id;
  if (id) {
    moves[f.id] = id;
    reg.placed++;
    // "Uniq Fight Club Warszawa": the article puts the club in its city.
    const at = cityInName(said);
    if (at && at.c === gyms.find((g) => g.id === id)?.c) cityOf.set(id, at.city);
    continue;
  }
  const key = core(name) || norm(name);
  const club = clubs.get(key) ?? clubs.set(key, { name, votes: [], fighters: [] }).get(key);
  club.fighters.push(f);
  if (from) club.votes.push(from);
}
for (const [key, club] of clubs) {
  const home = club.fighters[0].countryCode;
  const named = cityInName(club.name);
  const land = Object.entries(COUNTRY_IN_NAME).find(([k]) => ` ${norm(club.name)} `.includes(` ${k} `))?.[1];
  // Where most of its fighters fight out of, at home first.
  const tally = new Map();
  for (const v of club.votes) if (!land || land === v.c) tally.set(`${v.city}|${v.c}`, (tally.get(`${v.city}|${v.c}`) ?? 0) + (club.fighters.some((f) => f.countryCode === v.c) ? 2 : 1));
  const most = [...tally].sort((x, y) => y[1] - x[1])[0]?.[0].split("|");
  const c = named?.c || land || most?.[1] || home;
  const city = named?.city ?? most?.[0];
  added.set(key, { id: `gym-wiki-${slug(club.name)}`, n: club.name, c, ...(city ? { city } : {}), fighters: club.fighters.map((f) => ({ ...f, promo: f.promo })) });
  for (const f of club.fighters) moves[f.id] = `gym-wiki-${slug(club.name)}`;
  reg.placed += club.fighters.length;
}
console.log(`regional: ${regional.length} fighters, ${reg.placed} with a club (${clubs.size} new gyms), ${reg.none} with none named`);

// The new gyms' levels: the source simulates its gyms' reputation, facilities and coaches,
// and so does this, from how good the fighters who train there are.
const ratingOf = (f) => {
  const r = f.ratings ?? {};
  const v = [r.striking, r.grappling, r.wrestling, r.submissions, r.cardio, r.durability].filter((x) => typeof x === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 60;
};
const round = (x) => Math.round(Math.max(35, Math.min(85, x)));
const add = [...added.values()].map((g) => {
  const best = Math.max(...g.fighters.map(ratingOf));
  const big = g.fighters.some((f) => f.promo === "ufc");
  const rep = round(best * 0.62 + (big ? 8 : 2) + g.fighters.length * 2);
  const q = [0, 1, 2, 3, 4].map((k) => round(rep + [2, 1, 0, -1, -2][k]));
  return { id: g.id, n: g.n, c: g.c, ...(g.city ? { city: g.city } : {}), rep, fac: round(rep - 3), q };
});

// Cities for the source's gyms that have none: where every fighter whose article gives a
// place fights out of the same city, in the gym's own country.
const city = {};
for (const g of gyms) {
  if (g.city) continue;
  if (cityOf.has(g.id)) {
    city[g.id] = cityOf.get(g.id);
    continue;
  }
  // A city in the gym's own name settles it.
  const named = cityInName(g.n);
  if (named && named.c === g.c) {
    city[g.id] = named.city;
    continue;
  }
  if (named) continue;
  const list = (places.get(g.id) ?? []).filter((p) => p.c === g.c);
  if (!list.length) continue;
  const names = new Set(list.map((p) => deaccent(p.city)));
  if (names.size === 1) city[g.id] = list[0].city;
}

const out = {
  _: "Written by scripts/build-teams.mjs from the fighters' English Wikipedia articles (CC BY-SA 4.0): 'gym' puts a real fighter the roster source gave no gym in the team their article names; 'add' is the teams that aren't among the source's gyms (no head coach is named for them: none is on record here); 'city' is a source gym's city where its fighters' articles agree on it. Read by scripts/build-data.mjs, and by world/create.ts for saves made before.",
  gym: moves,
  add,
  city,
};
writeFileSync("src/data/teams.json", JSON.stringify(out, null, 1) + "\n");
console.log(report);
console.log(`gyms added: ${add.length}; cities found for ${Object.keys(city).length} of ${gyms.filter((g) => !g.city).length} source gyms with none`);
