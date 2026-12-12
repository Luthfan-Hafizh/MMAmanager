// The real fighters of the regional scene: KSW, Cage Warriors and LFA (roadmap item 21).
//  - Who is there: Wikipedia's list of KSW's current fighters, with the names in its champions
//    and rankings; for Cage Warriors and LFA, which have no such list, the names linked on the
//    cards of the last fifteen months.
//  - The champions, interim champions, empty belts and KSW's rankings: each promotion's article.
//  - Each fighter's own article, English or (for KSW) Polish: birth date, height, reach, team
//    and the whole record, fight by fight (CC BY-SA 4.0).
// Someone gets in with an article of their own that gives a birth date, a height and a record, when
// their last fight up to the snapshot was at the promotion. Nobody else does: no age, record or gym is
// made up for a real name, so a champion without an article isn't in the game (the report says
// who), and that belt starts with one of the world's own fighters, as before. Their ratings,
// tendencies and personality are the source's early-career fighters most like them
// (scripts/like-them.mjs); how good they are comes from where the promotion ranks them.
//   node scripts/build-regional.mjs   -> data-src/regional-<date>.json (asks Wikipedia; answers are kept)
import { readFileSync, writeFileSync } from "node:fs";
import { api, cellsOf, clean, contents, flat, linkOf, parseDate, parseTable, splitTop } from "./build-history.mjs";
import { boutsOn } from "./build-events.mjs";
import { likeThemIn } from "./like-them.mjs";
import { REGIONAL, SNAP, SOURCE, loadSource } from "./snapshot.mjs";

const PROMOS = {
  ksw: { page: "Konfrontacja Sztuk Walki", list: "List of current Konfrontacja Sztuk Walki fighters", years: ["2025 in Konfrontacja Sztuk Walki", "2026 in Konfrontacja Sztuk Walki"], is: /\bksw\b|konfrontacja sztuk walki/i, pl: true },
  cw: { page: "Cage Warriors", years: ["2025 in Cage Warriors", "2026 in Cage Warriors"], is: /cage warriors|\bcwfc\b/i },
  lfa: { page: "Legacy Fighting Alliance", years: ["2025 in Legacy Fighting Alliance", "2026 in Legacy Fighting Alliance"], is: /\blfa\b|legacy fighting alliance/i },
};
/** A last fight further back than this is no sign of being on a roster nobody lists. */
const SINCE = "2025-09-01";
/** KSW's list keeps someone two years after their last fight there when nothing says the contract ended. */
const LIST_SINCE = "2024-11-30";
/** An article's word that someone has retired counts when the last fight is further back than this. */
const RETIRED_SINCE = "2026-03-31";

const DIVS = {
  strawweight: "strawweight", flyweight: "flyweight", bantamweight: "bantamweight", featherweight: "featherweight", lightweight: "lightweight",
  welterweight: "welterweight", middleweight: "middleweight", "light heavyweight": "light-heavyweight", heavyweight: "heavyweight",
};
/** "Women's Bantamweight (135 lb, 61.2 kg)" → "womens-bantamweight". */
function divOf(s, women = false) {
  const k = clean(String(s)).toLowerCase().replace(/’/g, "'").replace(/\(.*$/, "").trim();
  const w = women || /^women'?s\b/.test(k);
  const d = DIVS[k.replace(/^(wo)?men'?s\s+/, "").replace(/s$/, "").trim()];
  return d ? (w ? `womens-${d}` : d) : null;
}

/** Flags on Wikipedia to the game's countries (src/data/countries.ts). */
const FLAG = {
  POL: "PL", ENG: "GB-ENG", SCO: "GB-SCT", WAL: "GB-WLS", NIR: "GB-NIR", IRL: "IE", CZE: "CZ", SVK: "SK", SVN: "SI", SLO: "SI", CRO: "HR", HRV: "HR", SRB: "RS", BIH: "BA", MNE: "ME", BUL: "BG", BGR: "BG",
  ROU: "RO", ROM: "RO", MDA: "MD", UKR: "UA", BLR: "BY", RUS: "RU", GEO: "GE", ARM: "AM", AZE: "AZ", KAZ: "KZ", KGZ: "KG", UZB: "UZ", TJK: "TJ", LAT: "LV", LVA: "LV", LTU: "LT", EST: "EE", HUN: "HU",
  GER: "DE", DEU: "DE", FRA: "FR", BEL: "BE", NED: "NL", NLD: "NL", SUI: "CH", CHE: "CH", AUT: "AT", ITA: "IT", ESP: "ES", POR: "PT", PRT: "PT", SWE: "SE", NOR: "NO", DEN: "DK", DNK: "DK", FIN: "FI", ISL: "IS", GRE: "GR", GRC: "GR", TUR: "TR",
  USA: "US", CAN: "CA", MEX: "MX", BRA: "BR", ARG: "AR", CHI: "CL", CHL: "CL", COL: "CO", VEN: "VE", PER: "PE", ECU: "EC", CUB: "CU", JAM: "JM", PUR: "PR",
  RSA: "ZA", ZAF: "ZA", NGR: "NG", NGA: "NG", CMR: "CM", SEN: "SN", COD: "CD", ANG: "AO", AGO: "AO", MAR: "MA", ALG: "DZ", DZA: "DZ", TUN: "TN", EGY: "EG", GHA: "GH",
  AUS: "AU", NZL: "NZ", JPN: "JP", KOR: "KR", CHN: "CN", MGL: "MN", THA: "TH", PHI: "PH", IND: "IN", IRI: "IR", IRN: "IR",
};
const COUNTRY = new Map([...readFileSync("src/data/countries.ts", "utf8").matchAll(/\bC\("([A-Z-]+)",\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]));
const countryByName = new Map([...COUNTRY].map(([code, name]) => [name.toLowerCase(), code]));
for (const [k, v] of [["u.s.", "US"], ["us", "US"], ["usa", "US"], ["czechia", "CZ"], ["turkey", "TR"], ["türkiye", "TR"], ["uk", "GB-ENG"], ["united kingdom", "GB-ENG"]]) countryByName.set(k, v);
/** A citizenship as Polish articles write it ("Francja", "polskie"). */
const CITIZEN = {
  polska: "PL", polskie: "PL", anglia: "GB-ENG", szkocja: "GB-SCT", walia: "GB-WLS", "wielka brytania": "GB-ENG", irlandia: "IE", czechy: "CZ", slowacja: "SK", slowenia: "SI", chorwacja: "HR", serbia: "RS", "bosnia i hercegowina": "BA", czarnogora: "ME", bulgaria: "BG", rumunia: "RO", moldawia: "MD",
  ukraina: "UA", bialorus: "BY", rosja: "RU", gruzja: "GE", armenia: "AM", azerbejdzan: "AZ", kazachstan: "KZ", litwa: "LT", lotwa: "LV", estonia: "EE", wegry: "HU", niemcy: "DE", francja: "FR", belgia: "BE", holandia: "NL", szwajcaria: "CH", austria: "AT", wlochy: "IT", hiszpania: "ES", portugalia: "PT",
  szwecja: "SE", norwegia: "NO", dania: "DK", finlandia: "FI", grecja: "GR", turcja: "TR", "stany zjednoczone": "US", kanada: "CA", meksyk: "MX", brazylia: "BR", argentyna: "AR", nigeria: "NG", "republika poludniowej afryki": "ZA", maroko: "MA", algieria: "DZ", tunezja: "TN", australia: "AU", japonia: "JP",
};
const citizenOf = (s) => clean(s.replace(/<br\s*\/?>/gi, ",")).split(/[,;\n]/).map((x) => CITIZEN[flat(x)]).find((c) => c && COUNTRY.has(c)) ?? null;

const slug = (s) => flat(s).replace(/ /g, "-");
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
const strip = (s) => s.replace(/<ref[^>]*\/>/g, "").replace(/<ref[\s\S]*?<\/ref>/g, "").replace(/<!--[\s\S]*?-->/g, "");
/** An infobox field, in either language. */
function field(text, name) {
  const m = new RegExp(`\\n\\s*\\|\\s*${name}\\s*=([\\s\\S]*?)(?=\\n\\s*\\|\\s*[^\\n=|]+=|\\n\\s*\\}\\})`, "i").exec(text);
  return m ? strip(m[1]).trim() : "";
}

// ---------- birth dates, heights and reaches ----------

const EN_MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const PL_MONTHS = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
const iso = (y, m, d) => (y > 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null);
function bornEn(raw) {
  const t = /\{\{\s*(?:birth[ _-]?date(?:[ _]and[ _]age)?|bda|dob)\s*\|([^}]*)\}\}/i.exec(raw);
  if (t) {
    const named = Object.fromEntries(t[1].split("|").filter((x) => x.includes("=")).map((x) => x.split("=").map((y) => y.trim().toLowerCase())));
    const a = named.year ? [named.year, named.month, named.day] : t[1].split("|").map((x) => x.trim()).filter((x) => x && !x.includes("="));
    const mon = /^\d+$/.test(a[1] ?? "") ? Number(a[1]) : EN_MONTHS.findIndex((m) => m.startsWith((a[1] ?? "?").toLowerCase().slice(0, 3))) + 1;
    return iso(Number(a[0]), mon, Number(a[2]));
  }
  return parseDate(raw) || null;
}
function datePl(raw) {
  const t = clean(raw);
  let m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(t);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = /(\d{1,2})\s+(\p{L}+)\s+(\d{4})/u.exec(t);
  if (m) return iso(+m[3], PL_MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  m = /(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return m ? iso(+m[1], +m[2], +m[3]) : null;
}
/** A length in inches from "{{height|ft=5|in=11}}", "{{convert|180|cm|...}}", "72.4 in", "1.85 m", "175" (centimetres, as Polish infoboxes have it). */
function inches(raw) {
  if (!raw) return null;
  const tpl = /\{\{\s*(?:height|convert|cvt|infobox)\s*\|([^}]*)\}\}/i.exec(raw);
  if (tpl) {
    const a = tpl[1].split("|").map((x) => x.trim());
    const named = Object.fromEntries(a.filter((x) => x.includes("=")).map((x) => x.split("=").map((y) => y.trim().toLowerCase())));
    if (named.ft) return round(Number(named.ft) * 12 + Number(named.in ?? 0));
    if (named.m) return round((Number(named.m) * 100 + Number(named.cm ?? 0)) / 2.54);
    if (named.cm) return round(Number(named.cm) / 2.54);
    const p = a.filter((x) => !x.includes("="));
    if (p[1] === "ft") return round(Number(p[0]) * 12 + (p[3] === "in" || p[2] === "in" ? Number(p[3] === "in" ? p[2] : 0) : 0));
    if (p[1] === "cm") return round(Number(p[0]) / 2.54);
    if (p[1] === "m") return round((Number(p[0]) * 100) / 2.54);
    if (p[1] === "in") return round(Number(p[0]));
  }
  const t = clean(raw).replace(/,/g, ".");
  let m = /(\d)\s*(?:ft|')\s*(\d+(?:\.\d+)?)?/.exec(t);
  if (m) return round(Number(m[1]) * 12 + Number(m[2] ?? 0));
  m = /(\d{2,3}(?:\.\d+)?)\s*(?:in\b|")/.exec(t);
  if (m) return round(Number(m[1]));
  m = /(\d\.\d+)\s*m\b/.exec(t);
  if (m) return round((Number(m[1]) * 100) / 2.54);
  m = /(\d{3}(?:\.\d+)?)/.exec(t);
  return m ? round(Number(m[1]) / 2.54) : null;
}

/** The art an infobox names, in either language, as the source writes backgrounds. */
const ARTS = [[/greco|klasyczn/i, "Wrestling"], [/wrestl|zapas/i, "Wrestling"], [/judo|dżudo/i, "Judo"], [/sambo/i, "Sambo"], [/jiu[- ]?jits|bjj/i, "Jiu-Jitsu"], [/muay|boks tajski/i, "Muay Thai"], [/kick/i, "Kickboxing"], [/boxing|boks/i, "Boxing"], [/karate/i, "Karate"], [/tae ?kwon/i, "Taekwondo"]];
function baseOf(raw) {
  const t = clean(raw);
  let best = null;
  for (const [re, art] of ARTS) {
    const i = t.search(re);
    if (i >= 0 && (best === null || i < best.i)) best = { i, art };
  }
  return best?.art;
}

// ---------- Polish records ----------

const PL_COL = [[/^wynik/, "res"], [/^bilans/, "record"], [/^przeciwni/, "opp"], [/^rozstrzygni|^metoda/, "method"], [/^runda/, "round"], [/^czas/, "time"], [/^rozgrywki|^gala|^wydarzenie|^impreza/, "event"], [/^data/, "date"], [/^miejsce/, "loc"], [/^uwagi/, "notes"]];
const PL_DETAIL = new Map(Object.entries({
  "jednogłośna": "unanimous", "niejednogłośna": "split", "większościowa": "majority", "większościowy": "majority", "niejednogłośny": "split", "jednogłośny remis": "unanimous",
  "ciosy pięściami": "punches", "ciosy pięciami": "punches", "ciosy pięściami w parterze": "punches", "ciosy pięściami w parterze z krucyfiksu": "punches", "ciosy pięścią": "punches", "cios pięścią": "punch", "ciosy": "strikes", "cios": "strike",
  "ciosy w parterze": "ground strikes", "ciosy w parterze z krucyfiksu": "ground strikes", "uderzenia": "strikes", "uderzenia w parterze": "ground strikes", "uderzenia na korpus": "body punches", "ciosy na korpus w parterze": "body punches",
  "lewy sierpowy": "left hook", "prawy sierpowy": "right hook", "lewy i prawy sierpowy": "hooks", "lewy podbródkowy": "left uppercut", "prawy podbródkowy": "right uppercut", "cios podbródkowy": "uppercut",
  "lewy prosty": "left straight", "prawy prosty": "right straight", "cios prawy prosty": "right straight", "prawy krzyżowy": "right cross", "prawy overhand": "overhand right", "lewy hak": "left hook",
  "lewy hak na wątrobę": "liver punch", "prawy hak na wątrobę": "body punch", "cios na wątrobę": "liver punch", "cios na korpus": "body punch",
  "cios młotkowy w parterze": "hammerfist", "lewy cios młotkowy": "hammerfist", "backfist": "spinning backfist", "soccer kick": "soccer kick",
  "kopnięcie": "kick", "kopnięcie na korpus": "body kick", "kopnięcie w korpus": "body kick", "kopnięcie na wątrobę": "body kick", "kopnięcie frontalne na korpus": "front kick to the body",
  "wysokie kopnięcie na głowę": "head kick", "wysoke kopnięcie na głowę": "head kick", "wysokie kopnięcia na głowę": "head kicks", "wysokie kopnięcie": "head kick", "kopnięcie na głowę": "head kick",
  "niskie kopnięcia": "leg kicks", "niskie kopnięcie": "leg kick", "low kick": "leg kick",
  "kolano": "knee", "kolana": "knees", "cios kolanem": "knee", "ciosy kolanami": "knees", "kolano w stójce": "knee", "kolano na głowę": "knee", "lewe kolano na głowę": "knee", "kolano na korpus": "knee to the body", "latające kolano": "flying knee",
  "łokcie": "elbows", "łokieć": "elbow", "prawy łokieć": "elbow", "łokcie w parterze": "elbows", "ciosy łokciami": "elbows", "łokciami w parterze": "elbows", "łokciami": "elbows", "uderzenia łokciami w parterze": "elbows", "łokcie z krucyfiksa": "elbows",
  "przerwanie przez lekarza": "doctor stoppage", "przerwanie walki przez lekarza": "doctor stoppage", "przerwanie lekarskie": "doctor stoppage", "rozcięcie": "cut",
  "przerwanie przez narożnik": "corner stoppage", "poddanie przez narożnik": "corner stoppage", "poddanie walki przez narożnik": "corner stoppage", "zatrzymanie sędziego": "referee stoppage",
  "kontuzja": "injury", "kontuzja rywala": "injury", "kontuzja ręki": "arm injury", "kontuzja ramienia": "arm injury", "kontuzja barku": "shoulder injury", "kontuzja nogi": "leg injury", "kontuzja kolana": "knee injury", "kontuzja kostki": "ankle injury",
  "niezdolność do kontynuowania walki": "retirement", "niezdolność rywala do kontynuowania pojedynku": "retirement", "rezygnacja": "retirement", "liczenie": "knockdowns", "trzy liczenia": "knockdowns", "cztery nokdauny": "knockdowns",
  "poddanie się po ciosach": "submission to punches", "poddanie werbalne po ciosach kolanami": "submission to knees",
  "duszenie zza pleców": "rear-naked choke", "duszenie za pleców": "rear-naked choke", "duszenie gilotynowe": "guillotine choke", "duszenie bulldog": "bulldog choke", "duszenie ninja": "ninja choke", "duszenie brabo": "brabo choke", "brabo choke": "brabo choke",
  "duszenie anaconda": "anaconda choke", "duszenie anakonda": "anaconda choke", "duszenie von flue": "Von Flue choke", "peruwiański krawat": "Peruvian necktie", "buggy choke": "buggy choke",
  "duszenie trójkątne rękoma": "arm-triangle choke", "duszenie trójkątne rękami": "arm-triangle choke", "duszenie ramieniem": "arm-triangle choke", "duszenie trójkątne": "triangle choke", "duszenie trójkątne nogami": "triangle choke", "odwrotne duszenie trójkątne nogami": "inverted triangle choke",
  "dźwignia prosta na staw łokciowy": "armbar", "dźwignia na staw łokciowy": "armbar", "kimura": "kimura", "klucz na rękę": "keylock", "omoplata": "omoplata", "dźwignia na kark": "neck crank",
  "skrętówka": "heel hook", "dźwignia skrętowa na staw skokowy": "heel hook", "dźwignia skrętową na staw skokowy": "heel hook", "dźwignia skrętowa": "heel hook", "dźwignia prosta na staw skokowy": "ankle lock",
  "dźwignia prosta na staw kolanowy": "kneebar", "dźwignia na staw kolanowy": "kneebar", "dźwignia na kolano": "kneebar", "chwyt za palec stopy": "toe hold", "klucz na stopę": "toe hold",
  "ciosy pięściami z krucifiksa w parterze": "punches", "ciosy pięsciami w parterze": "punches", "prawy hak": "right hook", "kopnięcie rolling thunder": "rolling thunder kick", "wyłupywanie oka": "eye gouging", "kopnięcie kolanem w krocze": "groin strike",
  "unikanie walki": "timidity", "przypadkowy palec w oko": "accidental eye poke", "cios w oko": "eye poke", "cios w krocze": "groin strike", "przypadkowy cios w krocze": "accidental groin strike", "przypadkowe kopnięcie obrotowe w krocze": "accidental groin kick",
  "nielegalne łokcie w parterze": "illegal elbows", "zmiana werdyktu": "overturned",
}));
const unknown = new Map();
/** "TKO (kolano i ciosy pięściami w parterze)" → "TKO (knee and punches)"; a detail nobody has translated is left out, never guessed. */
function methodPl(raw) {
  const t = clean(raw).replace(/^Technicznie/, "Techniczne").trim();
  const m = /^([^(]+?)\s*(?:\((.*?)\)?)?$/.exec(t);
  const kind = (m?.[1] ?? t).toLowerCase();
  const head = /^techniczne poddanie/.test(kind) ? "Technical submission" : /^poddanie/.test(kind) ? "Submission" : /^techniczna decyzja/.test(kind) ? "Technical decision" : /^decyzja/.test(kind) ? "Decision"
    : /^tko/.test(kind) ? "TKO" : /^ko/.test(kind) ? "KO" : /^remis/.test(kind) ? "Draw" : /^dys/.test(kind) ? "Disqualification" : /^no contest|^nieodbyt/.test(kind) ? "No contest" : null;
  if (!head) {
    unknown.set(t, (unknown.get(t) ?? 0) + 1);
    return "";
  }
  if (!m?.[2]) return head;
  const said = m[2].toLowerCase().split(/\s+[–-]\s+/)[0].trim();
  const whole = PL_DETAIL.get(said);
  const parts = whole ? [whole] : said.split(/\s+i\s+/).map((x) => PL_DETAIL.get(x.trim()));
  if (parts.some((x) => !x)) {
    unknown.set(t, (unknown.get(t) ?? 0) + 1);
    return head;
  }
  return `${head} (${[...new Set(parts)].join(" and ")})`;
}

const PL_WEIGHT = { atomowej: "Atomweight", słomkowej: "Strawweight", muszej: "Flyweight", koguciej: "Bantamweight", piórkowej: "Featherweight", lekkiej: "Lightweight", półśredniej: "Welterweight", średniej: "Middleweight", półciężkiej: "Light Heavyweight", ciężkiej: "Heavyweight" };
/** The notes that say something about a belt, a bonus or the weight, in English; the rest (main events, debuts) are left out. */
function notesPl(raw) {
  const t = clean(raw).replace(/'''?/g, "").replace(/\s+/g, " ");
  const out = [];
  for (const part of t.split(/(?<=\.)\s+|;\s*/)) {
    const belt = /(zdobyła?|obroniła?|straciła?|pojedynek o|walka o)\s+((?:(?:inauguracyjny|wakujący|tymczasowy|międzynarodowy)\s+)*)(?:pas(?: mistrzowski| mistrzyni| (?:międzynarodowego )?mistrza)?|mistrzostwo|tytuł(?: mistrzowski| mistrza)?)\s+(.+?)\s+w wadze\s+(\p{L}+)/iu.exec(part);
    if (belt && PL_WEIGHT[belt[4].toLowerCase()]) {
      const how = belt[1].toLowerCase();
      const adj = [/inaug/.test(belt[2]) && "inaugural", /wakuj/.test(belt[2]) && "vacant", /tymcz/.test(belt[2]) && "interim", /międzynarodowego/.test(belt[0]) && "International"].filter(Boolean).join(" ");
      out.push(`${/^zdoby/.test(how) ? "Won the" : /^obron/.test(how) ? "Defended the" : /^strac/.test(how) ? "Lost the" : "For the"} ${adj ? `${adj} ` : ""}${belt[3]} ${PL_WEIGHT[belt[4].toLowerCase()]} Championship.`);
      continue;
    }
    if (/bonus za walkę wieczoru/i.test(part)) out.push("Fight of the Night.");
    if (/bonus za nokaut wieczoru/i.test(part)) out.push("Knockout of the Night.");
    if (/bonus za poddanie wieczoru/i.test(part)) out.push("Submission of the Night.");
    const kg = /limit umowny\s*-?\s*(?:do )?(\d+(?:,\d+)?) ?kg/i.exec(part);
    if (kg) out.push(`Catchweight (${kg[1].replace(",", ".")} kg) bout.`);
  }
  return out.join(" ");
}

/** The professional MMA record in a Polish article: the table under a heading about MMA that isn't the amateur one. */
function tablePl(text) {
  const heads = [...text.matchAll(/\n(=+)\s*(.+?)\s*\1\s*(?=\n)/g)].map((m) => ({ at: m.index, lvl: m[1].length, t: clean(m[2]).toLowerCase() }));
  let best = null;
  for (const m of text.matchAll(/\{\|[^\n]*\n([\s\S]*?)\n\|\}/g)) {
    if (!/przeciwni/i.test(m[1].slice(0, 1600))) continue;
    // The headings the table stands under, the nearest first.
    const over = [];
    let lvl = 9;
    for (const h of heads.filter((x) => x.at < m.index).reverse()) if (h.lvl < lvl) {
      over.push(h.t);
      lvl = h.lvl;
    }
    const path = over.join(" / ");
    const mma = /mma|mieszan/.test(path);
    const other = /kick|boks|boxing|grappling|sambo|muay|tajsk|k-1|gołe/.test(over[0] ?? "") && !/mma|mieszan/.test(over[0] ?? "");
    if (/amator/.test(over[0] ?? "") || other) continue;
    const score = (mma ? 2 : 0) + (/zawodow/.test(path) ? 1 : 0);
    if (!best || score > best.score) best = { score, body: m[1] };
  }
  if (!best) return null;
  const rows = `\n${best.body}`.split(/\n\|-[^\n]*/);
  let cols = null;
  const spans = [];
  const out = [];
  for (const raw of rows) {
    const row = raw.replace(/^\n+/, "").replace(/\{\{\s*flaga\s*\|[^}]*\}\}/gi, "");
    if (!row.trim()) continue;
    if (row.trim().startsWith("!")) {
      const names = row.split("\n").flatMap((l) => (l.trim().startsWith("!") ? splitTop(l.trim().slice(1), "!!") : [])).map((c) => clean(splitTop(c, "|").pop() ?? "").toLowerCase());
      if (names.length >= 6) cols = names.map((n) => PL_COL.find(([re]) => re.test(n))?.[1] ?? "x");
      continue;
    }
    if (!cols) continue;
    const cells = cellsOf(row);
    if (!cells.length) continue;
    const full = {};
    let ci = 0;
    for (let c = 0; c < cols.length; c++) {
      const sp = spans[c];
      if (sp && sp.left > 0) {
        full[cols[c]] = sp.raw;
        sp.left--;
        continue;
      }
      const cell = cells[ci++];
      if (!cell) break;
      full[cols[c]] = cell.raw;
      const m = /rowspan\s*=\s*"?(\d+)/i.exec(cell.attr);
      if (m && +m[1] > 1) spans[c] = { left: +m[1] - 1, raw: cell.raw };
    }
    const res = clean(full.res ?? "").toLowerCase();
    const r = /^wygran/.test(res) ? "W" : /^przegran/.test(res) ? "L" : /^remis/.test(res) ? "D" : /nieodbyt|no contest|nierozstrz/.test(res) ? "NC" : null;
    if (!r) continue;
    out.push({
      r,
      opp: clean(full.opp ?? "").replace(/\s*\(\s*\d+\s*[-–].*$/, "").trim(),
      oppLink: linkOf(full.opp ?? ""),
      method: methodPl(full.method ?? ""),
      event: clean(full.event ?? ""),
      date: datePl(full.date ?? "") ?? "",
      round: Number(/\d+/.exec(clean(full.round ?? ""))?.[0] ?? 0),
      time: /\d{1,2}:\d{2}/.exec(clean(full.time ?? ""))?.[0] ?? "",
      notes: notesPl(full.notes ?? ""),
    });
  }
  return out;
}

// ---------- who is there ----------

/** Which of these titles are articles, and under what title (redirects followed; lists of namesakes left out). */
async function existing(titles, lang) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const part = titles.slice(i, i + 50);
    const j = await api({ action: "query", prop: "pageprops", redirects: "1", titles: part.join("|") }, lang);
    const no = new Map((j.query?.normalized ?? []).map((n) => [n.from, n.to]));
    const re = new Map((j.query?.redirects ?? []).map((n) => [n.from, n.to]));
    const pg = new Map((j.query?.pages ?? []).filter((x) => !x.missing).map((x) => [x.title, x.pageprops ?? {}]));
    for (const t of part) {
      let x = no.get(t) ?? t;
      x = re.get(x) ?? x;
      if (pg.has(x) && !("disambiguation" in pg.get(x))) out.set(t, x);
    }
  }
  return out;
}
const page = async (title) => (await contents([title])).get(title)?.text ?? "";

/** The champions in a promotion's "Current champions" tables: the holder, the interim holder and the empty belts. */
function championsIn(text) {
  const i = text.search(/==\s*Current champions\s*==/i);
  if (i < 0) return [];
  const rest = text.slice(i + 5);
  const end = rest.search(/\n==[^=]/);
  const part = end < 0 ? rest : rest.slice(0, end);
  const out = [];
  let women = false;
  let div = null;
  for (const line of part.split(/\n(?=\|-|===)/)) {
    if (/^===/.test(line)) women = /women/i.test(line);
    const cells = cellsOf(line.replace(/^===.*$/m, "").replace(/^\|-[^\n]*/, ""));
    if (cells.length < 2) continue;
    const named = divOf(cells[0].raw, women || /women/i.test(cells[0].raw));
    if (named) div = named;
    if (!div) continue;
    const holder = cells.find((c, k) => (named ? k > 0 : true) && (/flag/i.test(c.raw) || /vacant/i.test(c.raw)));
    if (!holder) continue;
    const name = clean(holder.raw.replace(/<small>[\s\S]*?<\/small>/gi, "")).replace(/\(.*?\)/g, "").trim();
    const rest2 = cells.slice(cells.indexOf(holder) + 1);
    const since = rest2.map((c) => parseDate(c.raw)).find(Boolean) ?? "";
    const def = rest2.map((c) => clean(c.raw)).filter((x) => /^\d{1,2}$/.test(x)).pop();
    out.push({ div, name: /vacant/i.test(name) ? null : name, link: linkOf(holder.raw), flag: /\{\{\s*flag(?:icon)?\s*\|([^}|]+)/i.exec(holder.raw)?.[1]?.trim(), interim: /interim|\bic\b/i.test(holder.raw), since, defenses: Number(def ?? 0) });
  }
  return out;
}

/** KSW's rankings: division → names in order (the champion and the interim champion aside). */
function rankingsIn(text) {
  const i = text.search(/==\s*Rankings\s*==/i);
  const rest = i < 0 ? "" : text.slice(i + 5);
  const part = rest.slice(0, Math.max(0, rest.search(/\n==[^=]/)));
  const out = new Map();
  let cols = [];
  for (const row of part.split(/\n\|-[^\n]*/)) {
    if (/^\s*!/.test(row)) {
      const h = row.split("\n").filter((l) => /^\s*!/.test(l)).map((l) => clean(splitTop(l.trim().slice(1), "|").pop() ?? ""));
      if (h.length >= 4 && /rank/i.test(h[0])) cols = h.slice(1).map((x) => divOf(x));
      continue;
    }
    const cells = cellsOf(row);
    if (cells.length < 2 || !cols.length) continue;
    const at = clean(cells[0].raw);
    cells.slice(1).forEach((c, k) => {
      const d = cols[k];
      const name = clean(c.raw.replace(/\{\{\s*(?:increase|decrease|new|steady)\s*\}\}.*$/i, "")).replace(/\((?:ic|c)\)/gi, "").trim();
      if (!d || !name || /vacant/i.test(name)) return;
      (out.get(d) ?? out.set(d, []).get(d)).push({ at, name, link: linkOf(c.raw), flag: /\{\{\s*flagicon\s*\|([^}|]+)/i.exec(c.raw)?.[1]?.trim() });
    });
  }
  return out;
}

/** KSW's list of current fighters: name, link, flag, nickname and division. */
function rosterIn(text) {
  const out = [];
  const parts = text.split(/\n===\s*(.*?)\s*===\s*\n/);
  for (let i = 1; i < parts.length; i += 2) {
    const div = divOf(parts[i]);
    if (!div) continue;
    for (const row of parts[i + 1].split(/\n\|-/).slice(1)) {
      const c = row.split(/\n\|/).slice(1).map((x) => x.trim());
      if (c.length < 4) continue;
      const sn = /\{\{\s*sortname\s*\|([^|}]*)\|([^|}]*)(?:\|([^|}]*))?([^}]*)\}\}/i.exec(c[1]);
      const name = sn ? `${sn[1].trim()} ${sn[2].trim()}` : clean(c[1]).replace(/\(.*\)/, "").trim();
      if (!name) continue;
      out.push({ name, link: sn ? (sn[3]?.trim() && !sn[3].includes("=") ? sn[3].trim() : name) : linkOf(c[1]), flag: /\{\{flagicon\|([^}|]+)/i.exec(c[0])?.[1]?.trim(), nick: clean(c[2]), div });
    }
  }
  return out;
}

/** The same name with a letter or two written another way ("Andrzek Grzebyk", "Michal Martinek"). */
function alike(x, y) {
  const a = flat(x);
  const b = flat(y);
  if (a === b) return true;
  if (a[0] !== b[0] || a.split(" ").length !== b.split(" ").length || Math.min(a.length, b.length) < 9) return false;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length] <= 2;
}
/** Towns as Polish articles write them abroad, and Polish ones with an English name of their own. */
const TOWN = { praga: "Prague", zagrzeb: "Zagreb", warszawa: "Warsaw", "stargard szczeciński": "Stargard", wiedeń: "Vienna", moskwa: "Moscow", kijów: "Kyiv", berlin: "Berlin" };

const isFighter = { en: (t) => /\{\{\s*Infobox (martial artist|boxer|sportsperson)/i.test(t) && /MMA record start/i.test(t), pl: (t) => /\{\{\s*Zawodnik sportów walki infobox/i.test(t) };

const src = loadSource();
const UFC = JSON.parse(readFileSync(SOURCE, "utf8")).fighters;
const likeThem = likeThemIn(UFC);
const onBigRoster = new Map([...src.fighters, ...src.pfl.fighters].map((f) => [flat(f.name), f]));

const out = { meta: { snapshotDate: SNAP, source: "English and Polish Wikipedia (CC BY-SA 4.0): the promotions' articles, KSW's list of current fighters and the fighters' own articles", built: new Date().toISOString().slice(0, 10) } };
const everyone = [];
const without = {};
for (const [promo, P] of Object.entries(PROMOS)) {
  const main = await page(P.page);
  const champs = championsIn(main);
  const ranks = P.list ? rankingsIn(main) : new Map();
  const people = new Map(); // flat name → what the lists say
  const add = (p) => {
    if (!p.name) return;
    const k = [...people.keys()].find((x) => alike(x, p.name)) ?? flat(p.name);
    const had = people.get(k);
    people.set(k, had ? { ...p, ...had, link: had.link ?? p.link, flag: had.flag ?? p.flag, ranked: had.ranked || p.ranked, div: p.ranked ? p.div : had.div ?? p.div } : p);
  };
  if (P.list) for (const p of rosterIn(await page(P.list))) add({ ...p, listed: true });
  for (const c of champs) add({ name: c.name, link: c.link, flag: c.flag, div: c.div, ranked: true });
  for (const [d, list] of ranks) for (const r of list) add({ name: r.name, link: r.link, flag: r.flag, div: d, ranked: true });
  if (!P.list) for (const y of P.years) for (const b of boutsOn(await page(y))) for (const cell of [b.a, b.b]) {
    const link = linkOf(cell);
    if (link) add({ name: clean(cell).replace(/\s*\((c|ic|uc)\)\s*$/i, "").trim(), link, div: divOf(b.weight) });
  }
  const list = [...people.values()];
  // Their articles: the linked title, the plain name, the name marked as a fighter; then Polish ones.
  const en = await existing([...new Set(list.flatMap((p) => [p.link, p.name, `${p.name} (fighter)`].filter(Boolean)))], "en");
  const titled = list.map((p) => ({ p, titles: [...new Set([p.link, `${p.name} (fighter)`, p.name].map((t) => en.get(t)).filter(Boolean))] }));
  const enPages = new Map();
  const need = [...new Set(titled.flatMap((x) => x.titles))];
  for (let i = 0; i < need.length; i += 8) for (const [k, v] of await contents(need.slice(i, i + 8))) enPages.set(k, v);
  const found = new Map();
  for (const { p, titles } of titled) {
    const hit = titles.map((t) => enPages.get(t)).find((x) => x?.text && isFighter.en(x.text));
    if (hit) found.set(p, { lang: "en", title: hit.title, text: hit.text });
  }
  if (P.pl) {
    const rest = list.filter((p) => !found.has(p));
    const PL = (p) => [`${p.name} (zawodnik MMA)`, `${p.name} (zawodnik mieszanych sztuk walki)`, p.name];
    const pl = await existing(rest.flatMap(PL), "pl");
    const want = [...new Set(rest.flatMap((p) => PL(p).map((t) => pl.get(t)).filter(Boolean)))];
    const plPages = new Map();
    for (let i = 0; i < want.length; i += 8) for (const [k, v] of await contents(want.slice(i, i + 8), "pl")) plPages.set(k, v);
    for (const p of rest) {
      const hit = PL(p).map((t) => plPages.get(pl.get(t))).find((x) => x?.text && isFighter.pl(x.text));
      if (hit) found.set(p, { lang: "pl", title: hit.title, text: hit.text });
    }
  }

  const fighters = [];
  const left = { noArticle: list.filter((p) => !found.has(p)).map((p) => p.name), elsewhere: [], noBirth: [], noHeight: [], noRecord: [], bigRoster: [], retired: [], noDivision: [], totals: [] };
  const seen = new Set();
  for (const [p, a] of found) {
    if (seen.has(`${a.lang}:${a.title}`)) continue; // the same person under two spellings
    seen.add(`${a.lang}:${a.title}`);
    if (onBigRoster.has(flat(p.name)) || onBigRoster.has(flat(a.title))) {
      left.bigRoster.push(p.name);
      continue;
    }
    const rows = ((a.lang === "en" ? parseTable(a.text) : tablePl(a.text)) ?? []).filter((r) => !r.date || r.date <= SNAP);
    rows.sort((x, y) => String(y.date).localeCompare(String(x.date)));
    if (!rows.length) {
      left.noRecord.push(p.name);
      continue;
    }
    const last = rows[0];
    // One person under two spellings on the lists ("Sasha Moisa", "Oleksandr Moisa"): the article's
    // own title is the name, and what the rankings and the champions table say is looked up by both.
    const name = a.lang === "en" ? a.title.replace(/\s*\(.*\)$/, "") : p.name;
    const me = (n) => !!n && (alike(n, p.name) || alike(n, a.title));
    const ring = champs.find((c) => me(c.name));
    // KSW lets its fighters compete elsewhere: the ones its own rankings name are still its.
    const ranked = [...ranks.values()].some((l) => l.some((r) => me(r.name)));
    if (!ring && ((!P.is.test(last.event) && !ranked) || last.date < (P.list ? LIST_SINCE : SINCE))) {
      left.elsewhere.push(`${p.name} (${last.event} ${last.date})`);
      continue;
    }
    // Retired: the article says so, and nothing has happened since (a comeback is a fight).
    const said = a.lang === "en" ? /\d{4}\s*[–-]\s*\d{4}\s*$/.test(clean(field(a.text, "years_active"))) || /\b(?:his|her) retirement (?:fight|bout)\b/i.test(a.text) : /zakończyła? (?:sportową karierę|karierę (?:sportową|zawodniczą|w mma|w mieszanych))/i.test(a.text);
    if (said && last.date < RETIRED_SINCE) {
      left.retired.push(p.name);
      continue;
    }
    const born = a.lang === "en" ? bornEn(field(a.text, "birth_date")) : datePl(field(a.text, "data urodzenia"));
    if (!born) {
      left.noBirth.push(p.name);
      continue;
    }
    const [by, bm, bd] = born.split("-").map(Number);
    const [sy, sm, sd] = SNAP.split("-").map(Number);
    const age = sy - by - (sm < bm || (sm === bm && sd < bd) ? 1 : 0);
    if (!p.div) {
      left.noDivision.push(p.name);
      continue;
    }
    const n = { w: 0, l: 0, d: 0, nc: 0 };
    const methods = { koWins: 0, subWins: 0, decWins: 0, koLosses: 0, subLosses: 0, decLosses: 0 };
    const here = { w: 0, l: 0, d: 0 };
    let belts = 0;
    let defenses = 0;
    for (const r of rows) {
      const k = r.r === "W" ? "w" : r.r === "L" ? "l" : r.r === "D" ? "d" : "nc";
      n[k]++;
      const home = P.is.test(r.event);
      if (home && k !== "nc") here[k]++;
      if (k === "w" || k === "l") {
        const how = /submission/i.test(r.method) ? "sub" : /^t?ko/i.test(r.method) ? "ko" : "dec";
        methods[`${how}${k === "w" ? "Wins" : "Losses"}`]++;
      }
      if (home && k === "w" && /\bwon the\b.*championship/i.test(r.notes) && !/interim/i.test(r.notes)) belts++;
      if (home && k === "w" && /\b(defended|retained)\b.*championship/i.test(r.notes)) defenses++;
    }
    const streakOf = (want) => {
      let c = 0;
      for (const r of rows) {
        if (r.r === "NC") continue;
        if (r.r !== want) break;
        c++;
      }
      return c;
    };
    let best = 0;
    let run = 0;
    for (const r of [...rows].reverse()) {
      if (r.r === "NC") continue;
      run = r.r === "W" ? run + 1 : 0;
      best = Math.max(best, run);
    }
    const g = (x, y) => field(a.text, a.lang === "en" ? x : y);
    const code = FLAG[String(p.flag ?? "").toUpperCase()] ?? (COUNTRY.has(String(p.flag ?? "").toUpperCase()) ? p.flag.toUpperCase() : null) ?? countryByName.get(String(p.flag ?? "").toLowerCase()) ?? null;
    const bits = clean(g("birth_place", "miejsce urodzenia")).split(",").map((x) => x.trim()).filter(Boolean);
    const country = code ?? (a.lang === "pl" ? citizenOf(field(a.text, "obywatelstwo")) : null) ?? countryByName.get((bits[bits.length - 1] ?? "").toLowerCase()) ?? null;
    if (!country || !COUNTRY.has(country)) {
      left.noDivision.push(`${p.name} (no country: ${p.flag})`);
      continue;
    }
    const height = inches(g("height", "wzrost"));
    if (!height) {
      left.noHeight.push(p.name);
      continue;
    }
    const nick = [clean(g("other_names", "pseudonim")), p.nick ?? ""].map((x) => x.split(/,|;|\s\/\s|\(/)[0].replace(/["“”„]/g, "").trim()).find((x) => x && x.length <= 26 && !/\b(academy|team|gym|club)\b/i.test(x)) ?? null;
    const rank = ring ? (ring.interim ? 0.5 : 0) : (ranks.get(p.div) ?? []).filter((r) => r.at !== "C").findIndex((r) => me(r.name)) + 1 || null;
    // Some tables leave early fights out: then the article's own totals are the record, less
    // anything fought since the snapshot.
    const after = ((a.lang === "en" ? parseTable(a.text) : tablePl(a.text)) ?? []).filter((r) => r.date && r.date > SNAP);
    const num = (...k) => {
      const v = k.map((x) => /\d+/.exec(field(a.text, x).replace(/.*MMA\s*[–-]/is, ""))?.[0]).filter((x) => x !== undefined);
      return v.length ? v.reduce((t, x) => t + Number(x), 0) : null;
    };
    const box = a.lang === "en" ? { w: num("mma_ko_win", "mma_sub_win", "mma_dec_win", "mma_dq_win"), l: num("mma_ko_loss", "mma_sub_loss", "mma_dec_loss", "mma_dq_loss"), d: num("mma_draw") ?? 0 } : { w: num("zwycięstwa"), l: num("porażki"), d: num("remisy") ?? 0 };
    for (const r of after) if (r.r !== "NC") box[r.r === "W" ? "w" : r.r === "L" ? "l" : "d"]--;
    if (box.w !== null && (box.w !== n.w || (box.l ?? 0) !== n.l || box.d !== n.d)) left.totals.push(`${p.name}: table ${n.w}-${n.l}-${n.d}, infobox ${box.w}-${box.l ?? 0}-${box.d}`);
    const f = {
      id: `${promo}-${slug(name)}`,
      name,
      nickname: nick,
      countryCode: country,
      country: COUNTRY.get(country),
      hometown: bits[0] && !countryByName.has(bits[0].toLowerCase()) ? TOWN[bits[0].toLowerCase()] ?? bits[0] : null,
      born,
      age,
      heightIn: Math.round(height),
      reachIn: ((v) => (v ? Math.round(v * 2) / 2 : null))(inches(g("reach", "zasięg(?: ramion)?"))),
      divisionId: p.div,
      record: { w: n.w, l: n.l, d: n.d },
      methods,
      leagueRecord: here,
      winStreak: streakOf("W"),
      lossStreak: streakOf("L"),
      bestStreak: best,
      base: baseOf(g("style", "styl walki")),
      titleReigns: Math.max(belts, ring && !ring.interim ? 1 : 0),
      titleDefenses: defenses,
      lastFight: last.date,
      title: a.title,
      lang: a.lang,
      rank,
      rows,
    };
    // A Polish article's club is read here; an English one's team by scripts/build-teams.mjs.
    if (a.lang === "pl") f.club = g("", "klub");
    fighters.push(f);
  }
  without[promo] = left;
  out[promo] = { fighters, champs, ranks, people: list.length };
  everyone.push(...fighters);
}

// ---------- names, opponents, ratings ----------

/** Names Polish articles write their own way, as the English ones have them. */
const byFlat = new Map();
for (const f of everyone) for (const n of [f.name, f.title]) byFlat.set(flat(n), f.id);
/** A fight between two of them told from both sides: the same day, each naming the other, however the Polish article spells the name. */
const onDay = new Map();
for (const f of everyone) for (const r of f.rows) if (r.date) (onDay.get(r.date) ?? onDay.set(r.date, []).get(r.date)).push({ f, r });
const otherSide = (f, r) => {
  // A tournament night has several fights of the same people: there the names must agree too.
  const one = f.rows.filter((x) => x.date === r.date).length === 1;
  return (onDay.get(r.date) ?? []).find((x) => x.f !== f && (flat(x.r.opp) === flat(f.name) || flat(x.r.opp) === flat(f.title)) && (one || alike(r.opp, x.f.name)))?.f.id ?? null;
};
const eventOf = (s) => String(s).replace(/^\|/, "").replace(/^XTB\s+/i, "").replace(/^(KSW\s+\d+)\s*:.*$/i, "$1").trim();
for (const f of everyone) {
  f.h = f.rows.map((r) => {
    const oid = (r.oppLink && byFlat.get(flat(r.oppLink))) || byFlat.get(flat(r.opp)) || otherSide(f, r);
    const row = [r.r, oid && f.lang === "pl" ? everyone.find((x) => x.id === oid).name : r.opp, r.method, eventOf(r.event), r.date, r.round || 0, r.time, r.notes, oid];
    while (row.length && (row[row.length - 1] === null || row[row.length - 1] === "")) row.pop();
    return row;
  });
  delete f.rows;
  Object.assign(f, likeThem(f));
  delete f.near;
  // Known in their own country: by the fights there, the belts won and the place in the rankings.
  const n = f.leagueRecord.w + f.leagueRecord.l + f.leagueRecord.d;
  f.popularity = Math.round(Math.max(5, Math.min(45, 8 + Math.min(12, n) * 1.6 + Math.min(3, f.titleReigns) * 5 + (f.rank === null ? 0 : f.rank < 1 ? 8 : (11 - f.rank) * 0.6))));
  f.potential = null;
}

const idFor = (name) => (name ? byFlat.get(flat(name)) ?? everyone.find((f) => alike(name, f.name) || alike(name, f.title))?.id ?? null : null);
for (const promo of Object.keys(PROMOS)) {
  const x = out[promo];
  const champions = {};
  const interim = {};
  const reigns = {};
  const vacant = [];
  const missing = [];
  for (const c of x.champs) {
    const id = idFor(c.name);
    if (!c.name) {
      if (!c.interim) vacant.push(c.div);
      continue;
    }
    if (!id) {
      missing.push(`${c.name} (${c.div}${c.interim ? ", interim" : ""})`);
      continue;
    }
    (c.interim ? interim : champions)[c.div] = id;
    if (c.since) reigns[id] = [c.since, c.defenses, c.interim ? 1 : 0];
  }
  const ranks = {};
  for (const [d, list] of x.ranks) ranks[d] = list.filter((r) => r.at !== "C").map((r) => idFor(r.name)).filter((id) => id && id !== champions[d] && id !== interim[d]);
  const left = without[promo];
  console.log(`\n${promo}: ${x.fighters.length} real fighters of ${x.people} names (${x.fighters.filter((f) => f.lang === "pl").length} from Polish articles)`);
  console.log(`  champions ${Object.keys(champions).length}, interim ${Object.keys(interim).length}, empty belts ${vacant.length}; not in the game: ${missing.join(", ") || "none"}`);
  for (const [why, l] of Object.entries(left)) if (l.length) console.log(`  ${why}: ${l.length}${why === "noArticle" ? "" : ` (${l.join(", ")})`}`);
  out[promo] = { fighters: x.fighters, champions, interim, vacant, ranks, reigns };
}
if (unknown.size) console.log(`\nendings left untranslated: ${[...unknown].map(([k, n]) => `${k}${n > 1 ? ` ×${n}` : ""}`).join("; ")}`);

// One fighter a line: the file can be read, and a change to one fighter is one line of a diff.
const parts = Object.entries(out).map(([k, v]) => (v.fighters ? `"${k}": {\n"fighters": [\n${v.fighters.map((f) => JSON.stringify(f)).join(",\n")}\n],\n${Object.entries(v).filter(([x]) => x !== "fighters").map(([x, y]) => `"${x}": ${JSON.stringify(y)}`).join(",\n")}\n}` : `"${k}": ${JSON.stringify(v)}`));
writeFileSync(REGIONAL, `{\n${parts.join(",\n")}\n}\n`);
console.log(`\n${everyone.length} regional fighters, ${everyone.reduce((a, f) => a + f.h.length, 0)} fights -> ${REGIONAL}`);
