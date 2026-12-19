import { startGuide } from "../../career/guide";
import { CHALLENGES, type ChallengeId } from "../../career/modes";
import { FIGHT_EFFECT } from "../../data/attreffect";
import { DIFFICULTY_DESC, DIFFICULTY_NAMES, LEVER_ROWS, type Difficulty } from "../../career/difficulty";
import { useEffect, useMemo, useState } from "react";
import { COUNTRY_LIST, REGIONS, countryOf } from "../../data/countries";
import { DIVISIONS, DIVISION_IDS, typicalWalk, type DivisionId, type Sex } from "../../data/divisions";
import { apeBand, bodyEffects, BUILD_IDS, BUILDS, cutDifficulty, defaultWalk, walkRange, type Build } from "../../data/body";
import { ATTR_INFO, ATTRS, type AttrKey } from "../../model/attributes";
import { GROUP_BIAS, expectedAttrs } from "../../world/generate";
import { FitDots, StylePicker, styleFitFor } from "../stylepicker";
import { ARTS, ART_IDS, type BaseArt } from "../../data/styles";
import { LEVEL_NAME, sportOfArt } from "../../world/pedigree";
import type { PedigreeLevel } from "../../model/types";
import { PROMOTIONS, promoFor } from "../../data/promotions";
import { ovr } from "../../model/attributes";
import type { Stance, World } from "../../model/types";
import { ABILITY, abilityAllowed, ARC, arcOf, startOvr, type Ability, type CareerArc } from "../../world/create";
import { EDIT_LIMIT, EDIT_POOL, canEdit, createdAttrs, editsLeft, editsMoved, isInnate, type AttrEdits } from "../../world/shape";
import { ATTR_GROUPS, GROUP_NAMES, attrBand, groupRating, ovrOf, type AttrGroup } from "../../model/attributes";
import { createWorld, starterClients, addControlled, type CreatedFighter, type NewGameOptions, type StartLevel, type Talent } from "../../world/create";
import { isRealRegional, realFighter, REAL_REGIONAL, rosterContext, startDayOf, type RosterFile } from "../../world/real";
import { fmtLong } from "../../core/time";
import { frameText as frameLine } from "../../career/moves";
import { potentialText } from "../../world/development";
import { loadRoster, newGame, setBusy, setWorld, toast } from "../../state/store";
import { databasePack, databaseSize, readDatabase } from "../../state/database";
import { loadPack } from "../../world/editor";
import { listSaves, saveWorld } from "../../state/persist";
import { clamp, heightText, plainName } from "../../core/util";
import { go } from "../router";
import { Flag, Ovr, Panel, Seg, radioKeys, rovingTab, rowLink } from "../components";
import { Logo } from "../icons";
import { SIGNATURES, SIGNATURE_PICKS, type SignatureId } from "../../world/traits";
import { fullName, nickLine, recordText } from "../../world/core";
import { FIGHT_STYLES, KIND_NAMES, STYLE_KINDS, styleFit, stylesForArt, type GrappleStyle, type StrikeStyle, type StyleId, type StyleKind, type WrestleStyle } from "../../data/fightstyles";
import { RANGE_K, jamOf, styleRangeProfile } from "../../engine/range";
import { WEAK_WORD } from "../../data/matchups";
import { huntersText } from "../stylematch";
import { Rng } from "../../core/rng";
import { COUNTRY_ARTS, DEFAULT_ARTS } from "../../data/styles";
import { makeName } from "../../data/names";

/** The title screen's shortcuts: #/new?mode=manager, ?challenge=hardcore, ?quick=1. */
function newQuery(): URLSearchParams {
  return new URLSearchParams(window.location.hash.split("?")[1] ?? "");
}

/** Quick start: a random 21-year-old prospect from a fighting country, ready for a pro debut. */
export function randomCreated(seed = Math.floor(Math.random() * 2 ** 31)): CreatedFighter {
  const rng = new Rng(`quick-${seed}`);
  const lands = COUNTRY_LIST.filter((c) => c.talent >= 1);
  const c = rng.weighted(lands, (x) => x.talent);
  const sex: Sex = rng.chance(0.16) ? "F" : "M";
  const divs = DIVISION_IDS.filter((d) => DIVISIONS[d].sex === sex && d !== "HW");
  const div = divs[rng.int(0, divs.length - 1)];
  const nm = makeName(rng, c.culture, sex);
  const arts = COUNTRY_ARTS[c.code] ?? DEFAULT_ARTS;
  const art = rng.weighted(arts, (a) => a[1])[0];
  const height = Math.round(DIVISIONS[div].height + rng.normal(0, 1.4));
  return {
    first: nm.first,
    surname: nm.last,
    nick: "",
    sex,
    country: c.code,
    hometown: c.cities[rng.int(0, Math.min(3, c.cities.length - 1))],
    div,
    age: rng.int(20, 23),
    height,
    reach: Math.round(height + rng.normal(1.5, 1.5)),
    stance: rng.chance(0.24) ? "southpaw" : "orthodox",
    art,
    talent: "prospect",
    start: "debut",
  };
}

/** The styles a background offers first: its own, then the common ones. */
function styleChoices(art: BaseArt, kind: StyleKind): StyleId[] {
  const own = stylesForArt(art, kind);
  const common: StyleId[] = kind === "strike" ? ["volume", "pressure", "counter", "basic"] : kind === "wrestle" ? ["scrambler", "functional", "chain", "sprawl"] : ["backTaker", "positional", "getup", "subHunter"];
  return [...new Set([...own, ...common])].slice(0, 5);
}

/** The heading over each picker. */
const PICK_LABEL: Record<StyleKind, string> = { strike: "How you strike", wrestle: "How you wrestle", grapple: "How you grapple" };

/**
 * The road most fighters from each background take into MMA: a collegiate wrestler
 * comes in a functional striker, a chain wrestler and a positional grappler (Belal
 * Muhammad, Merab Dvalishvili), a black belt a functional wrestler and a submission hunter.
 */
const USUAL: Record<BaseArt, Record<StyleKind, StyleId>> = {
  wrestling: { strike: "basic", wrestle: "chain", grapple: "positional" },
  greco: { strike: "basic", wrestle: "grinder", grapple: "positional" },
  sambo: { strike: "basic", wrestle: "rider", grapple: "catchWrestler" },
  judo: { strike: "basic", wrestle: "thrower", grapple: "passer" },
  bjj: { strike: "basic", wrestle: "functional", grapple: "subHunter" },
  boxing: { strike: "outBoxer", wrestle: "sprawl", grapple: "getup" },
  kickboxing: { strike: "dutch", wrestle: "sprawl", grapple: "getup" },
  muaythai: { strike: "femur", wrestle: "sprawl", grapple: "getup" },
  karate: { strike: "point", wrestle: "sprawl", grapple: "getup" },
  taekwondo: { strike: "flash", wrestle: "sprawl", grapple: "getup" },
  mma: { strike: "volume", wrestle: "functional", grapple: "backTaker" },
  brawler: { strike: "brawler", wrestle: "sprawl", grapple: "getup" },
};

/** The backgrounds in two rows, the arts of the mat and of the feet, each with one that is neither set apart at its end. */
const ART_ROWS: { name: string; arts: BaseArt[]; side: BaseArt }[] = [
  { name: "On the mat", arts: ["wrestling", "greco", "sambo", "judo", "bjj"], side: "mma" },
  { name: "On the feet", arts: ["boxing", "kickboxing", "muaythai", "karate", "taekwondo"], side: "brawler" },
];
const ART_ORDER: BaseArt[] = ART_ROWS.flatMap((r) => [...r.arts, r.side]);

/** Which attribute points count toward each phase of the fight, for a background's profile. */
const PHASE_KEYS: Record<StyleKind, AttrKey[]> = {
  strike: ["boxing", "kicks", "clinchStrikes", "footwork", "strikeDef", "counters", "power", "speed"],
  wrestle: ["takedowns", "tdd", "clinchControl", "topControl", "scrambles", "groundStrikes"],
  grapple: ["subs", "bottomGame", "passing", "subDef"],
};

/** How much a background gives each phase, one to five, three being where an untrained fighter sits. */
function artProfile(art: BaseArt): Record<StyleKind, number> {
  const m = ARTS[art].mods;
  const lv = (k: StyleKind) => clamp(Math.round(3 + PHASE_KEYS[k].reduce((a, x) => a + (m[x] ?? 0), 0) / 4), 1, 5);
  return { strike: lv("strike"), wrestle: lv("wrestle"), grapple: lv("grapple") };
}

/**
 * The backgrounds, grouped: the mat arts over the striking arts, the all-rounder and the street
 * fighter beside them. Each tile says what it builds and gives its strike, wrestle and grapple
 * at a glance, so two backgrounds can be told apart without reading them.
 */
function BgPicker({ value, onChange }: { value: BaseArt; onChange: (a: BaseArt) => void }) {
  return (
    <div className="bg-pick" role="radiogroup" aria-label="Martial arts background" onKeyDown={(e) => radioKeys(e, ART_ORDER, onChange)}>
      {ART_ROWS.map((r, ri) => (
        <div key={r.name} className="bg-row">
          <div className="bg-gl">{r.name}</div>
          <div className="bg-gl bg-gl-side">{ri === 0 ? "Neither" : ""}</div>
            {[...r.arts, r.side].map((a) => {
              const p = artProfile(a);
              return (
                <button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={a === value}
                  tabIndex={rovingTab(ART_ORDER, value, a)}
                  className={`bg-tile${a === r.side ? " bg-side" : ""}${a === value ? " on" : ""}`}
                  title={`${ARTS[a].desc} ${openTitle(a)}`}
                  onClick={() => onChange(a)}
                >
                  <b>{ARTS[a].name}</b>
                  <span className="bg-lean">{ART_LEAN[a]}</span>
                  <span className="bg-prof" aria-label={STYLE_KINDS.map((k) => `${KIND_NAMES[k]} ${p[k]} of 5`).join(", ")}>
                    {STYLE_KINDS.map((k) => (
                      <span key={k} className="bg-ph">
                        <u>{KIND_NAMES[k]}</u>
                        <i>{[1, 2, 3, 4, 5].map((n) => <em key={n} className={n <= p[k] ? (p[k] >= 4 ? "on hi" : "on") : ""} />)}</i>
                      </span>
                    ))}
                  </span>
                </button>
              );
            })}
        </div>
      ))}
    </div>
  );
}

/** The defences a hole in hurts most: a weak one is what other styles hunt first. */
const DEFENSIVE = new Set<AttrKey>(["tdd", "bottomGame", "subDef", "strikeDef", "chin", "footwork", "cardio", "toughness", "clinchControl", "scrambles"]);

/** What a background leaves open: its biggest minuses among the attributes other styles hunt, the defences first. */
function leavesOpen(art: BaseArt): AttrKey[] {
  return (Object.entries(ARTS[art].mods) as [AttrKey, number][])
    .filter(([k, v]) => v <= -1 && WEAK_WORD[k] !== undefined)
    .sort((a, b) => a[1] * (DEFENSIVE.has(a[0]) ? 1.5 : 1) - b[1] * (DEFENSIVE.has(b[0]) ? 1.5 : 1))
    .slice(0, 3)
    .map(([k]) => k);
}

/** "poor takedown defence and a poor bottom game", for a line of text. */
function openWords(ks: AttrKey[]): string {
  const w = ks.map((k) => WEAK_WORD[k]!);
  return w.length > 1 ? `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}` : w[0] ?? "";
}

/** The background's open doors, with who walks through them, for a tile's tooltip. */
function openTitle(art: BaseArt): string {
  const ks = leavesOpen(art);
  if (!ks.length) return "Leaves nothing wide open.";
  return `Leaves open: ${ks.map((k) => `${WEAK_WORD[k]} (hunted by ${huntersText(k, 2)})`).join("; ")}.`;
}

/** What each background builds, in a few words, for its tile (read from its attribute points). */
const ART_LEAN: Record<BaseArt, string> = {
  wrestling: "Wrestling",
  greco: "Wrestling · clinch",
  sambo: "Wrestling, grappling",
  judo: "Wrestling · throws",
  bjj: "Grappling",
  mma: "All-round",
  boxing: "Striking · hands",
  kickboxing: "Striking · kicks",
  muaythai: "Striking · clinch",
  karate: "Striking · range",
  taekwondo: "Striking · kicks",
  brawler: "Power and chin",
};

/** A slot's style: the one picked, or until then the background's usual one. */
function chosenStyle(cf: CreatedFighter, kind: StyleKind): StyleId {
  const picked = cf[kind];
  if (picked) return picked;
  const usual = USUAL[cf.art]?.[kind];
  const own = stylesForArt(cf.art, kind);
  if (usual && own.includes(usual)) return usual;
  // A background without a usual road here: its own style that suits the body best.
  const attrs = previewAttrs(cf.art, cf.div, cf.height, bodyWalk(cf), cf.build ?? "athletic");
  return [...(own.length ? own : styleChoices(cf.art, kind))].sort((a, b) => styleFit(attrs, b) - styleFit(attrs, a))[0];
}

/** The three styles as a line: "Counter-puncher, chain wrestler, positional grappler". */
function stylesLine(cf: CreatedFighter): string {
  return STYLE_KINDS.map((k, i) => (i ? FIGHT_STYLES[chosenStyle(cf, k)].name.toLowerCase() : FIGHT_STYLES[chosenStyle(cf, k)].name)).join(", ");
}

/**
 * The create step as three screens: who the fighter is, how they are built (body, styles and the
 * attributes they make, side by side), and the last touches before the start.
 */
export const CREATE_PARTS = ["Who", "Build", "Review and start"] as const;

type Step = "mode" | "create" | "real" | "review" | "agency" | "clients";

/** The home town as it will be saved: what was chosen or typed, or the country's first city. */
/** The fighter as made on the create screens, ready for the world: the styles picked, the name trimmed. */
export function finishCreated(cf: CreatedFighter): CreatedFighter {
  const strike = chosenStyle(cf, "strike") as StrikeStyle;
  const wrestle = chosenStyle(cf, "wrestle") as WrestleStyle;
  const grapple = chosenStyle(cf, "grapple") as GrappleStyle;
  return { ...cf, strike, wrestle, grapple, build: cf.build ?? "athletic", walk: bodyWalk(cf), first: cf.first.trim(), surname: cf.surname.trim(), nick: cf.nick?.trim() || undefined, hometown: townOf(cf) };
}

function townOf(cf: CreatedFighter): string {
  return cf.hometown?.replace(/\s+/g, " ").trim() || countryOf(cf.country).cities[0];
}

const OTHER_TOWN = "__other";

const TALENT: { v: Talent; label: string; sub: string; pot: number; desc: string }[] = [
  { v: "average", label: "Hard worker", sub: "Potential about 72", pot: 72, desc: "A limited ceiling and a grinder's career." },
  { v: "prospect", label: "Prospect", sub: "Potential about 82", pot: 82, desc: "Real talent: a UFC fighter if it goes right." },
  { v: "phenom", label: "Phenom", sub: "Potential about 90", pot: 90, desc: "Once in a generation: built to be champion." },
];
const START: { v: StartLevel; label: string; record: string; desc: string }[] = [
  { v: "amateur", label: "Amateur", record: "0-0", desc: "0-0 on your region's IMMAF circuit. No purses; turn pro when a promoter calls." },
  { v: "debut", label: "Pro debut", record: "0-0", desc: "0-0 as a pro at your region's local show, after a 4-1 amateur career." },
  { v: "regional", label: "Regional prospect", record: "5-1", desc: "5-1 and signed to your region's regional promotion." },
];

/** Where a created fighter starts: the region's amateur circuit, local show or regional promotion. */
function startPromo(cf: CreatedFighter, start: StartLevel = cf.start) {
  return promoFor(countryOf(cf.country).region, start === "amateur" ? "amateur" : start === "debut" ? "local" : "regional") ?? PROMOTIONS.cffc;
}

/** One of a few options as small tiles: a name and a short line each (the full text goes under the tiles). */
/** A background at the top of the base art's sport: points in what it built, and doors in MMA. */
function PedigreePanel({ cf, setCf }: { cf: CreatedFighter; setCf: (c: CreatedFighter) => void }) {
  const sport = sportOfArt(cf.art);
  const levels: (PedigreeLevel | "none")[] = ["none", "national", "continental", "world", "olympic"];
  const young = cf.age < 21;
  const value: PedigreeLevel | "none" = cf.pedigree ?? "none";
  const subOf = (l: PedigreeLevel | "none") =>
    l === "none" ? "No other sport" : !sport ? "Not for this background" : (l === "world" || l === "olympic") && young ? "From 21: years in the sport" : l === "national" ? "+0.8 in what it built" : l === "continental" ? "+1.2, regional interest" : l === "world" ? "+1.6, straight to a pro debut" : "+2, the big shows call early";
  return (
    <Panel title="Pedigree" hint={sport ? `Optional: a ${ARTS[cf.art].name.toLowerCase()} background at the top of the sport` : "A wrestler, judoka, boxer or kickboxer can have one"}>
      <Tiles
        label="Pedigree"
        value={value}
        onChange={(v) => {
          const ok = v === "none" || (!!sport && !(young && (v === "world" || v === "olympic")));
          if (ok) setCf({ ...cf, pedigree: v === "none" ? undefined : (v as PedigreeLevel) });
        }}
        options={levels.map((l) => ({ v: l, label: l === "none" ? "None" : LEVEL_NAME[l as PedigreeLevel], sub: subOf(l) }))}
      />
      <p className="tile-desc">
        {cf.pedigree && sport
          ? `${LEVEL_NAME[cf.pedigree]} in ${ARTS[cf.art].name.toLowerCase()}: points in what the sport built, and promoters read it like a medal table. ${cf.pedigree === "world" || cf.pedigree === "olympic" ? "A world-level athlete can turn pro without an amateur career: the regional promotion calls with a pro debut, and the bigger shows take an early look." : "It helps a pitch and a first deal, and the local and regional shows notice."}`
          : "No pedigree: the fighter came up through MMA itself (or a gym, not a national team)."}
      </p>
    </Panel>
  );
}

function Tiles<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: { v: T; label: string; sub?: string; title?: string }[]; onChange: (v: T) => void; className?: string }) {
  const ids = options.map((o) => o.v);
  return (
    <div className={`tiles${className ? ` ${className}` : ""}`} role="radiogroup" aria-label={label} onKeyDown={(e) => radioKeys(e, ids, onChange)}>
      {options.map((o) => (
        <button key={o.v} type="button" className={`tile${o.v === value ? " on" : ""}`} role="radio" aria-checked={o.v === value} tabIndex={rovingTab(ids, value, o.v)} aria-label={o.sub ? `${o.label}, ${o.sub}` : o.label} title={o.title} onClick={() => onChange(o.v)}>
          <b>{o.label}</b>
          {o.sub && <span>{o.sub}</span>}
        </button>
      ))}
    </div>
  );
}

export function NewGame() {
  const [step, setStep] = useState<Step>("mode");
  const [mode, setMode] = useState<"fighter" | "manager">(() => (newQuery().get("mode") === "manager" ? "manager" : "fighter"));
  const [difficulty, setDifficulty] = useState<NewGameOptions["difficulty"]>("normal");
  const [challenge, setChallenge] = useState<ChallengeId>(() => CHALLENGES.find((c) => c.v === newQuery().get("challenge"))?.v ?? "none");
  const [cf, setCf] = useState<CreatedFighter>({
    first: "",
    surname: "",
    nick: "",
    sex: "M",
    country: "US",
    div: "LW",
    age: 20,
    height: 70,
    reach: 72,
    stance: "orthodox",
    art: "wrestling",
    talent: "prospect",
    start: "debut",
  });
  const [takeover, setTakeover] = useState<string | null>(null);
  // Create a fighter, or take over a real one: chosen on the first screen with the kind of career.
  const [origin, setOrigin] = useState<"create" | "real">("create");
  const [part, setPartRaw] = useState(0);
  const [reached, setReached] = useState(0);
  const setPart = (n: number) => {
    setPartRaw(n);
    setReached((r) => Math.max(r, n));
  };
  const [roster, setRoster] = useState<RosterFile | null>(null);
  const [agency, setAgency] = useState("Apex Fight Management");
  const [managerName, setManagerName] = useState("");
  const [draft, setDraft] = useState<World | null>(null);
  const [picks, setPicks] = useState<string[]>([]);

  // The guided first camp: on for a first career in this browser, off once there's one to open.
  const [guide, setGuide] = useState(true);

  useEffect(() => {
    loadRoster().then(setRoster).catch((e) => toast(String(e), "bad"));
    const first = listSaves().then((s) => !s.length).catch(() => true);
    void first.then(setGuide);
    // Quick start from the title screen: a random prospect, straight into the career.
    if (newQuery().get("quick")) {
      const r = randomCreated();
      void first
        .then((g) => newGame({ name: "Career", seed: Math.floor(Math.random() * 2 ** 31), mode: "fighter", difficulty: "normal", created: finishCreated(r), guide: g }, databasePack()))
        .then((w) => {
          go("/home");
          toast(`Meet ${fullName(w.fighters[w.career.fighters[0]])}: a pro debut is next.`, "good");
        })
        .catch((e) => toast(String(e), "bad"));
    }
  }, []);

  const real = origin === "real";
  const steps: Step[] = mode === "fighter" ? (real ? ["mode", "real", "review"] : ["mode", "create"]) : ["mode", "agency", "clients"];
  const stepName: Record<Step, string> = { mode: "Career", create: "Create", real: "Real fighter", review: "Ready", agency: "Agency", clients: "Clients" };
  // The stepper: the create step shows as its four screens, and a finished one can be gone back to.
  const at = steps.indexOf(step);
  const crumbs: { key: string; label: string; state: "on" | "done" | ""; go?: () => void }[] = [];
  steps.forEach((s, i) => {
    if (s === "create") {
      CREATE_PARTS.forEach((label, k) => {
        const on = step === "create" && part === k;
        const done = at > i || (step === "create" && k < part);
        const can = !on && k <= reached && (step === "create" || at > i);
        crumbs.push({ key: `create-${k}`, label, state: on ? "on" : done ? "done" : "", go: can ? () => { setStep("create"); setPart(k); } : undefined });
      });
    } else {
      const done = at > i;
      crumbs.push({ key: s, label: stepName[s], state: s === step ? "on" : done ? "done" : "", go: done ? () => setStep(s) : undefined });
    }
  });

  // Your database (the title screen's Editor): in by default once it changes anything.
  const [dbSize] = useState(() => databaseSize(readDatabase()));
  const hasDb = dbSize.fighters + dbSize.gyms > 0;
  const [useDb, setUseDb] = useState<"official" | "mine">(hasDb ? "mine" : "official");
  const pack = () => (useDb === "mine" ? databasePack() : undefined);

  // Chosen up front so the real-fighter list shows the potential this world will have.
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));

  const start = async () => {
    if (mode === "fighter") {
      if (takeover) {
        await newGame({ name: "Career", seed, mode, difficulty, takeover, guide }, pack());
      } else {
        if (!cf.first.trim() || !cf.surname.trim()) {
          toast("Give your fighter a name.", "bad");
          setStep("create");
          setPart(0);
          return;
        }
        await newGame({ name: "Career", seed, mode, difficulty, created: finishCreated(cf), challenge, guide }, pack());
      }
      go("/home");
    } else if (draft) {
      for (const id of picks) addControlled(draft, draft.fighters[id]);
      if (guide) startGuide(draft);
      draft.inbox[0].body = draft.inbox[0].body.replace(/You manage \d+ fighters?/, `You manage ${picks.length} fighter${picks.length === 1 ? "" : "s"}`);
      setWorld(draft);
      void saveWorld(draft);
      go("/home");
    }
  };

  const buildDraft = async () => {
    setBusy("Building the world…");
    await new Promise((r) => setTimeout(r, 30));
    try {
      const ros = await loadRoster();
      const w = createWorld(ros, { name: "Career", seed: Math.floor(Math.random() * 2 ** 31), mode: "manager", difficulty, agency, managerName: managerName || "You" });
      const p = pack();
      if (p) loadPack(w, p);
      setDraft(w);
      setPicks([]);
      setStep("clients");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <header className="band ng-band">
        <div className="wrap">
          <div className="ng-top">
            <Logo size={30} />
            <h1>New career</h1>
            <button className="btn sm" onClick={() => go("/")} aria-label="Back to the title screen">
              <span className="ng-full">Back to the title screen</span>
              <span className="ng-short">Title screen</span>
            </button>
          </div>
          <nav className="steps" aria-label="Steps">
            {crumbs.map((c, n) =>
              c.go ? (
                <button key={c.key} type="button" className={c.state} onClick={c.go}>
                  {n + 1}. {c.label}
                </button>
              ) : (
                <div key={c.key} className={c.state} aria-current={c.state === "on" ? "step" : undefined}>
                  {n + 1}. {c.label}
                </div>
              ),
            )}
            <span className="steps-count" aria-hidden="true">Step {crumbs.findIndex((c) => c.state === "on") + 1} of {crumbs.length}</span>
          </nav>
        </div>
      </header>
      <div className="wrap page-body">

      {step === "mode" && (
        <Panel title="What kind of career?">
          <div className="choice-grid">
            <button className={`choice${mode === "fighter" ? " on" : ""}`} onClick={() => setMode("fighter")}>
              <b>Fighter career</b>
              <span>You are the fighter. Train, cut weight, take fights, negotiate, corner yourself round by round, and chase the belt.</span>
            </button>
            <button className={`choice${mode === "manager" ? " on" : ""}`} onClick={() => setMode("manager")}>
              <b>Manager</b>
              <span>Run an MMA management company. Sign clients, take 10-20% of their purses, negotiate their deals, plan their camps and build a stable of champions.</span>
            </button>
          </div>
          <div className="row" style={{ marginTop: 16 }}>
            <span className="small dim">Difficulty</span>
            <Seg value={difficulty} onChange={setDifficulty} options={[{ v: "easy", label: "Easy" }, { v: "normal", label: "Normal" }, { v: "hard", label: "Hard" }, { v: "veryhard", label: "Very hard" }]} />
          </div>
          <p className="small dim diff-desc">{DIFFICULTY_DESC[difficulty]}</p>
          <DifficultyTable pick={difficulty} />
          {mode === "fighter" && (
            <div className="ng-origin">
              <div className="label">Your fighter</div>
              <div className="choice-grid" role="radiogroup" aria-label="Your fighter">
                <button role="radio" aria-checked={origin === "create"} className={`choice${origin === "create" ? " on" : ""}`} onClick={() => { setOrigin("create"); setTakeover(null); }}>
                  <b>Create a fighter</b>
                  <span>Name, home town, weight class, background, body and talent. Start as an amateur, a debutant or a regional prospect.</span>
                </button>
                <button role="radio" aria-checked={origin === "real"} className={`choice${origin === "real" ? " on" : ""}`} onClick={() => setOrigin("real")}>
                  <b>Take over a real fighter</b>
                  <span>Any fighter on the UFC or PFL roster of autumn 2026, or a champion or contender in KSW: their record, ranking, contract and rivals.</span>
                </button>
              </div>
            </div>
          )}
          {mode === "fighter" && (
            <label className="switch ng-guide">
              <input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} />
              <span><b>Guided first camp.</b> A first fight is offered on day one, and your coach walks you through it on the pages themselves: the offer, the camp, the night, the purse. Skip it whenever you like.</span>
            </label>
          )}
          {mode === "manager" && (
            <label className="switch ng-guide">
              <input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} />
              <span><b>Guided first weeks.</b> Your assistant walks you through the agency on the pages themselves: signing a prospect, a client's first offer, the fight plan and the night. Skip it whenever you like.</span>
            </label>
          )}
          {hasDb && (
            <>
              <div className="row" style={{ marginTop: 16 }}>
                <span className="small dim">Database</span>
                <Seg value={useDb} onChange={setUseDb} options={[{ v: "official", label: "Official" }, { v: "mine", label: "My database" }]} />
              </div>
              <p className="small dim diff-desc">{useDb === "mine" ? `The real fighters and gyms with your changes from the Editor: ${dbSize.fighters} fighter${dbSize.fighters === 1 ? "" : "s"}, ${dbSize.gyms} gym${dbSize.gyms === 1 ? "" : "s"}.` : "The real fighters and gyms as they are, without your changes."}</p>
            </>
          )}
          {mode === "fighter" && origin === "create" && (() => {
            const ch = CHALLENGES.find((c) => c.v === challenge) ?? CHALLENGES[0];
            return (
              <div className="ch-pick">
                <div className="label">Challenge</div>
                <div className="ch-grid" role="radiogroup" aria-label="Challenge">
                  {CHALLENGES.map((c) => (
                    <button key={c.v} role="radio" aria-checked={challenge === c.v} className={`choice ch-card${challenge === c.v ? " on" : ""}`} onClick={() => setChallenge(c.v)}>
                      <b>{c.label}</b>
                      <span>{c.what}</span>
                    </button>
                  ))}
                </div>
                <div className="ch-detail" key={ch.v}>
                  <div className="ch-row"><span className="label">Goal</span><p>{ch.goal}</p></div>
                  <div className="ch-row"><span className="label">Rules</span><ul>{ch.rules.map((r) => <li key={r}>{r}</li>)}</ul></div>
                  <div className="ch-row"><span className="label">Start</span><p>{ch.start}</p></div>
                  <div className="ch-row"><span className="label">Tip</span><p>{ch.tip}</p></div>
                </div>
              </div>
            );
          })()}
          <div className="row" style={{ marginTop: 16, justifyContent: "flex-end" }}>
            <button className="btn primary" onClick={() => { if (mode !== "fighter") setStep("agency"); else if (origin === "real") setStep("real"); else { setStep("create"); setPart(0); } }}>
              Next<span className="cb-next">: {mode !== "fighter" ? "Agency" : origin === "real" ? "Pick a real fighter" : CREATE_PARTS[0]}</span>
            </button>
          </div>
        </Panel>
      )}

      {step === "create" && <CreateForm cf={cf} setCf={setCf} part={part} setPart={setPart} difficulty={difficulty} onBack={() => setStep("mode")} onNext={() => void start()} />}

      {step === "real" && roster && (
        <RealPicker roster={roster} seed={seed} value={takeover} onPick={setTakeover} onBack={() => { setTakeover(null); setStep("mode"); }} onNext={() => takeover && setStep("review")} />
      )}

      {step === "review" && (
        <Panel title="Ready">
          <div className="prose" style={{ maxWidth: 760 }}>
            {takeover && roster ? (
              <p>
                You take over <b>{roster.fighters.find((f) => f.id === takeover)?.n}</b> on the {PROMOTIONS[roster.fighters.find((f) => f.id === takeover)?.p ?? "ufc"].short} roster, on {fmtLong(startDayOf(roster))}.
              </p>
            ) : (
              <p>
                <b>
                  {nickLine(cf.first, cf.nick, cf.nickAt)} {cf.surname}
                </b>
                , {cf.age}, from {townOf(cf)}, {countryOf(cf.country).name}; {DIVISIONS[cf.div].name.toLowerCase()}, {heightText(cf.height)} with a {inches(cf.reach)} reach, a {BUILDS[cf.build ?? "athletic"].name.toLowerCase()} build walking at {bodyWalk(cf)} lb, {ARTS[cf.art].name.toLowerCase()} background ({stylesLine(cf).toLowerCase()}). Starts as a{" "}
                {START.find((s) => s.v === cf.start)?.label.toLowerCase()} at {startPromo(cf).name}.
              </p>
            )}
            <p>Difficulty: {DIFFICULTY_NAMES[difficulty]}. The game saves itself in this browser after every step of the calendar; export a save file from Settings to keep a copy.</p>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => setStep(takeover ? "real" : "create")}>Back</button>
            <button className="btn primary lg" onClick={start}>Start career</button>
          </div>
        </Panel>
      )}

      {step === "agency" && (
        <Panel title="Your agency">
          <div className="grid">
            <label className="field c6">
              Agency name
              <input className="input" value={agency} onChange={(e) => setAgency(e.target.value)} />
            </label>
            <label className="field c6">
              Your name
              <input className="input" value={managerName} onChange={(e) => setManagerName(e.target.value)} placeholder="Manager" />
            </label>
          </div>
          <p className="small dim" style={{ marginTop: 12 }}>
            You start with $60,000, one agent and a small office. Next you choose up to three clients from the prospects on the regional scene and the PFL.
          </p>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => setStep("mode")}>Back</button>
            <button className="btn primary" onClick={buildDraft} disabled={!agency.trim()}>Next</button>
          </div>
        </Panel>
      )}

      {step === "clients" && draft && (
        <Panel title="Choose your first clients" hint={`${picks.length} of 3`}>
          <ClientPicker w={draft} picks={picks} setPicks={setPicks} />
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => setStep("agency")}>Back</button>
            <button className="btn primary lg" onClick={start} disabled={!picks.length}>Open the agency</button>
          </div>
        </Panel>
      )}
      </div>
    </div>
  );
}

/** The walking weight the fighter will have: the one chosen, or the build's usual at the division. */
function bodyWalk(cf: CreatedFighter): number {
  const [lo, hi] = walkRange(cf.div);
  return clamp(cf.walk ?? defaultWalk(cf.div, cf.build ?? "athletic"), lo, hi);
}

/** Roughly how a background and a body shape the attributes, at an even level: for the style fit. */
function previewAttrs(art: BaseArt, div: DivisionId, height: number, walk: number, build: Build): Record<AttrKey, number> {
  const fx = bodyEffects(div, height, walk, build);
  return Object.fromEntries(ATTRS.map((k) => [k, 11 + (ARTS[art].mods[k] ?? 0) * 0.85 + (GROUP_BIAS[k] ?? 0) + (fx[k] ?? 0)])) as Record<AttrKey, number>;
}

/** Inches, with the half when there is one: 84.5". */
function inches(x: number): string {
  return `${Number.isInteger(x) ? x : x.toFixed(1)}"`;
}

/** What the height does, against the division's average in the UFC. */
function frameText(h: number, avg: number, div: string): string {
  const d = Math.round((h - avg) * 2) / 2;
  if (Math.abs(d) < 1) return `Right on the ${div} average.`;
  return d > 0 ? `${inches(d)} over the ${div} average: lighter on the feet at range, a little less strength in the clinch.` : `${inches(-d)} under the ${div} average: stronger in the clinch, a little slower on the feet.`;
}


export function CreateForm({ cf, setCf, onBack, onNext, part = 0, setPart = () => {}, difficulty = "normal" }: { cf: CreatedFighter; setCf: (c: CreatedFighter) => void; onBack: () => void; onNext: () => void; part?: number; setPart?: (n: number) => void; difficulty?: string }) {
  const set = <K extends keyof CreatedFighter>(k: K, v: CreatedFighter[K]) => setCf({ ...cf, [k]: v });
  // Which of the three styles is being picked: one at a time, at full size.
  const [showKind, setShowKind] = useState<StyleKind>("strike");
  // Home town: the country's cities to pick from, or any town typed in.
  const cities = countryOf(cf.country).cities;
  const [otherTown, setOtherTown] = useState(() => !!cf.hometown && !cities.includes(cf.hometown));
  const setCountry = (country: string) => {
    setOtherTown(false);
    setCf({ ...cf, country, hometown: countryOf(country).cities[0] });
  };
  const pickTown = (v: string) => {
    setOtherTown(v === OTHER_TOWN);
    set("hometown", v === OTHER_TOWN ? "" : v);
  };
  const townMissing = otherTown && !cf.hometown?.trim();
  const divs = DIVISION_IDS.filter((d) => DIVISIONS[d].sex === cf.sex);
  const d = DIVISIONS[cf.div];
  const setSex = (s: Sex) => {
    const div = DIVISION_IDS.find((x) => DIVISIONS[x].sex === s && (s === "F" ? x === "WFLY" : x === "LW"))!;
    setCf({ ...cf, sex: s, div, height: Math.round(DIVISIONS[div].height), reach: Math.round(DIVISIONS[div].reach), walk: defaultWalk(div, cf.build ?? "athletic") });
  };
  const build: Build = cf.build ?? "athletic";
  const setDiv = (div: DivisionId) => setCf({ ...cf, div, height: Math.round(DIVISIONS[div].height), reach: Math.round(DIVISIONS[div].reach), walk: defaultWalk(div, build) });
  // Changing the height keeps the arms: the reach moves with it.
  const setHeight = (h: number) => setCf({ ...cf, height: h, reach: clamp(h + (cf.reach - cf.height), h - 5, h + 9) });
  const ape = Math.round((cf.reach - cf.height) * 2) / 2;
  const band = apeBand(ape);
  const [walkLo, walkHi] = walkRange(cf.div);
  const walk = clamp(cf.walk ?? defaultWalk(cf.div, build), walkLo, walkHi);
  // A new build carries its usual walking weight with it.
  const setBuild = (b: Build) => setCf({ ...cf, build: b, walk: clamp(walk + Math.round((BUILDS[b].walk - BUILDS[build].walk) * d.limit), walkLo, walkHi) });
  const cut = cutDifficulty(cf.div, walk);
  const cutText = cut.lb === 0 ? `No cut: fights at ${walk} lb, giving size away to the big men.` : `Cuts ${cut.lb} lb (${Math.round(cut.pct * 100)}%) to make ${d.limit}: ${cut.label === "brutal" ? "a brutal cut" : `${cut.label === "easy" ? "an" : "a"} ${cut.label} cut`}.`;
  const cutTitle = "Heavier is stronger on fight night; a harder cut drains the gas tank and the chin and makes missing weight likelier.";
  // What the frame does, as the generator applies it, biggest first.
  const fx = (Object.entries(bodyEffects(cf.div, cf.height, walk, build)) as [AttrKey, number][]).filter(([, v]) => Math.abs(v) >= 0.15).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const reachEdge = cf.reach - d.reach;
  // Inside, long arms get jammed; a striking style built for close range folds them (at full mastery).
  const insideStyle = FIGHT_STYLES[chosenStyle(cf, "strike")];
  const jamRaw = clamp(reachEdge, 0, 8) * (0.45 * RANGE_K.jamShort + 0.55 * RANGE_K.jamLong);
  const jamStyle = jamOf({ rp: styleRangeProfile(insideStyle.id), reach: cf.reach, height: cf.height }, { rp: styleRangeProfile(insideStyle.id), reach: d.reach, height: d.height });
  // The fighter as the background and the body would make them: what the style fit is read from.
  const preview = previewAttrs(cf.art, cf.div, cf.height, walk, build);
  // The attributes the fighter will start with, before the dice: the style card's own numbers.
  // The level: the start, and how far ahead of the record the fighter already is.
  const target = startOvr(cf);
  const base = expectedAttrs({ div: cf.div, ovr: target, art: cf.art, age: cf.age, height: cf.height, walk, build });
  const picks = STYLE_KINDS.map((k) => chosenStyle(cf, k));
  // As the styles shape them (what the edits start from), and with the edits: the career's own numbers.
  const shaped = createdAttrs(base, picks, target);
  // Moving points is for Easy: on Normal and harder the career starts with the numbers it was dealt.
  const canMove = difficulty === "easy";
  const expect = createdAttrs(base, picks, target, canMove ? cf.edits : undefined);
  // A new background starts the three styles from its own usual ones again.
  const setArt = (art: BaseArt) => setCf({ ...cf, art, strike: undefined, wrestle: undefined, grapple: undefined });
  const regions = Object.values(REGIONS);
  const styleOf = (kind: StyleKind) => chosenStyle(cf, kind);
  const talent = TALENT.find((t) => t.v === cf.talent)!;
  const start = START.find((t) => t.v === cf.start)!;
  const name = [nickLine(cf.first, cf.nick, cf.nickAt), cf.surname.trim()].filter(Boolean).join(" ");
  const missing = !cf.first.trim() || !cf.surname.trim() ? "Give your fighter a first name and a surname." : townMissing ? "Type your home town, or pick one from the list." : null;
  const last = part === CREATE_PARTS.length - 1;
  const ovrNow = Math.round(ovrOf(expect));
  // What the body does to each attribute, for the marks in the live table.
  const bodyFx = Object.fromEntries(fx) as Partial<Record<AttrKey, number>>;
  // Each screen opens at its top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [part]);
  const ability = cf.ability && abilityAllowed(cf.ability, cf.talent) ? cf.ability : "standard";
  const arc = arcOf(cf);
  return (
    <div className="create">
      <div className={`cr-layout cr-p${part}`}>
        <div className="cr-main">
          {part === 0 && (
            <>
              <Panel title="Identity">
                <div className="grid id-grid">
                  <label className="field c4 id-half">First name<input className="input" value={cf.first} onChange={(e) => set("first", e.target.value)} placeholder="First name" /></label>
                  <label className="field c4 id-half">Surname<input className="input" value={cf.surname} onChange={(e) => set("surname", e.target.value)} placeholder="Surname" /></label>
                  <label className="field c4">Nickname<input className="input" value={cf.nick} maxLength={30} onChange={(e) => set("nick", e.target.value)} placeholder="Optional" /></label>
                  <div className="field c4">
                    Nickname goes
                    <Seg value={cf.nickAt === "front" ? "front" : "middle"} onChange={(v) => set("nickAt", v === "front" ? "front" : undefined)} options={[{ v: "middle", label: "In the middle" }, { v: "front", label: "In front" }]} />
                  </div>
                  <label className="field c4">
                    Country
                    <select className="input" value={cf.country} onChange={(e) => setCountry(e.target.value)}>
                      {regions.map((r) => (
                        <optgroup key={r.id} label={r.name}>
                          {COUNTRY_LIST.filter((c) => c.region === r.id).map((c) => (
                            <option key={c.code} value={c.code}>{c.name}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <label className="field c4" title="Where the fans back home are: the home-town fan club, the hospital visit and the parade after a title all happen there.">
                    Home town
                    <select className="input" value={otherTown ? OTHER_TOWN : cf.hometown || cities[0]} onChange={(e) => pickTown(e.target.value)}>
                      {cities.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                      <option value={OTHER_TOWN}>Somewhere else…</option>
                    </select>
                    {otherTown && (
                      <input className="input" value={cf.hometown ?? ""} maxLength={40} autoFocus aria-label="Your home town" placeholder={`A town in ${countryOf(cf.country).name}`} onChange={(e) => set("hometown", e.target.value)} />
                    )}
                  </label>
                  <label className="field c6 id-half">
                    Sex
                    <Seg value={cf.sex} onChange={setSex} options={[{ v: "M", label: "Men" }, { v: "F", label: "Women" }]} />
                  </label>
                  <label className="field c6 id-half">
                    Age: {cf.age}
                    {/* Under 18 is the amateur circuit only: the start follows the age. */}
                    <input type="range" min={16} max={34} value={cf.age} onChange={(e) => { const age = Number(e.target.value); setCf({ ...cf, age, start: age < 18 ? "amateur" : cf.start }); }} />
                    <span className="field-note">{cf.age < 18 ? "Under 18: an amateur start only." : cf.age >= 30 ? "A late start: less time to reach the ceiling." : "The prime runs from the late twenties to about 32."}</span>
                  </label>
                </div>
              </Panel>
              <div className="grid create-cols">
                <div className="c6">
                  <Panel title="Talent">
                    <Tiles label="Talent" value={cf.talent} onChange={(v) => setCf({ ...cf, talent: v, ability: cf.ability && !abilityAllowed(cf.ability, v) ? "standard" : cf.ability })} options={TALENT.map((t) => ({ v: t.v, label: t.label, sub: t.sub }))} />
                    <p className="tile-desc">{talent.desc}</p>
                  </Panel>
                </div>
                <div className="c6">
                  <Panel title="Start">
                    <Tiles
                      label="Start"
                      value={cf.start}
                      onChange={(v) => setCf({ ...cf, start: v, age: v !== "amateur" && cf.age < 18 ? 18 : cf.age })}
                      options={START.map((t) => ({ v: t.v, label: t.label, sub: `${t.record} · ${startPromo(cf, t.v).short}` }))}
                    />
                    <p className="tile-desc">{start.desc}</p>
                  </Panel>
                </div>
              </div>
              {/* Most careers keep these as they are: folded away, with what they are set to on the fold. */}
              <details className="cr-more panel">
                <summary>
                  <span className="cr-more-t">More options</span>
                  <span className="cr-more-v">Ability now: <b>{ABILITY[ability].label}</b> · Development: <b>{ARC[arc].label}</b></span>
                </summary>
                <div className="grid create-cols cr-more-b">
                  <div className="c6">
                    <div className="label">Ability now <span className="dim">· starts at an overall of {target}</span></div>
                    <Tiles<Ability>
                      label="Ability now"
                      value={ability}
                      onChange={(v) => { if (abilityAllowed(v, cf.talent)) setCf({ ...cf, ability: v }); }}
                      options={(Object.keys(ABILITY) as Ability[]).map((k) => ({ v: k, label: ABILITY[k].label, sub: abilityAllowed(k, cf.talent) ? ABILITY[k].sub : `Needs ${ABILITY[k].needs!.map((t) => TALENT.find((x) => x.v === t)!.label).join(" or ")}`, title: ABILITY[k].desc }))}
                    />
                    <p className="tile-desc">{ABILITY[ability].desc} The potential stays the talent's: the further ahead now, the less left to grow.</p>
                  </div>
                  <div className="c6">
                    <div className="label">Development</div>
                    <Tiles<CareerArc>
                      label="Development"
                      value={arc}
                      onChange={(v) => { if (!ARC[v].needs || ARC[v].needs!.includes(cf.talent)) setCf({ ...cf, arc: v, early: v === "early" || v === "prodigy" }); }}
                      options={(Object.keys(ARC) as CareerArc[]).map((k) => ({ v: k, label: ARC[k].label, sub: !ARC[k].needs || ARC[k].needs!.includes(cf.talent) ? ARC[k].sub : `Needs ${ARC[k].needs!.map((t) => TALENT.find((x) => x.v === t)!.label).join(" or ")}`, title: ARC[k].title }))}
                    />
                    <p className="tile-desc">{ARC[arc].desc}</p>
                  </div>
                </div>
              </details>
            </>
          )}
          {part === 1 && (
            <>
              <Panel title="Weight class and body" hint="The body moves points between attributes; the overall stays the same">
                <div className="row" style={{ marginBottom: 10 }}>
                  {divs.map((x) => (
                    <button key={x} className={`btn sm${cf.div === x ? " on" : ""}`} onClick={() => setDiv(x)}>
                      {DIVISIONS[x].name.replace("Women's ", "")} <span className="dim">{DIVISIONS[x].limit}</span>
                    </button>
                  ))}
                </div>
                <div className="tape" aria-label="Tale of the tape">
                  <div><span>Height</span><b>{heightText(cf.height)}</b><i>{Math.round(cf.height * 2.54)} cm</i></div>
                  <div><span>Reach</span><b>{inches(cf.reach)}</b><i>{Math.round(cf.reach * 2.54)} cm</i></div>
                  <div className={band.tone}><span>Ape index</span><b>{ape > 0 ? "+" : ape < 0 ? "−" : ""}{inches(Math.abs(ape))}</b><i>{band.label}</i></div>
                  <div className={cut.label === "hard" || cut.label === "brutal" ? "hot" : ""}><span>Walks at</span><b>{walk} lb</b><i>{cut.lb > 0 ? `cuts ${cut.lb} lb · ${cut.label}` : "no cut"}</i></div>
                  <div><span>Build</span><b>{BUILDS[build].name}</b><i>{BUILDS[build].sub}</i></div>
                </div>
                <div className="grid body-grid create-cols">
                  <div className="c6 body-col">
                    <label className="field">
                      <span className="body-h"><span>Height</span><b>{heightText(cf.height)} · {Math.round(cf.height * 2.54)} cm</b></span>
                      <input type="range" min={Math.round(d.height - 6)} max={Math.round(d.height + 6)} value={cf.height} onChange={(e) => setHeight(Number(e.target.value))} />
                      <span className="field-note">{frameText(cf.height, d.height, d.name.toLowerCase())}</span>
                    </label>
                    <label className="field" title="Long arms win at long range and get jammed inside, where the shorter fighter wants to be, unless the style is built for close range: elbows and knees need no reach.">
                      <span className="body-h"><span>Reach</span><b>{inches(cf.reach)} · {Math.round(cf.reach * 2.54)} cm</b></span>
                      <input type="range" min={cf.height - 5} max={cf.height + 9} step={0.5} value={cf.reach} onChange={(e) => set("reach", Number(e.target.value))} />
                      <span className="field-note">{band.note}</span>
                    </label>
                    <label className="field" title={cutTitle}>
                      <span className="body-h"><span>Walking weight</span><b>{walk} lb · {Math.round(walk * 0.4536)} kg</b></span>
                      <input type="range" min={walkLo} max={walkHi} value={walk} onChange={(e) => set("walk", Number(e.target.value))} />
                      <span className="field-note">{cutText}</span>
                      <span className="field-note">{frameLine(cf.height, walk, cf.div, build, cf.age, cf.reach)}</span>
                    </label>
                  </div>
                  <div className="c6 body-col">
                    <div className="field">
                      <span className="body-h"><span>Build</span><b>{BUILDS[build].name}</b></span>
                      <Tiles label="Build" value={build} onChange={setBuild} options={BUILD_IDS.map((b) => ({ v: b, label: BUILDS[b].name, sub: BUILDS[b].sub }))} />
                      <span className="field-note">{BUILDS[build].desc}</span>
                    </div>
                    <label className="field">
                      Stance
                      <Seg<Stance> value={cf.stance} onChange={(v) => set("stance", v)} options={[{ v: "orthodox", label: "Orthodox" }, { v: "southpaw", label: "Southpaw" }, { v: "switch", label: "Switch" }]} />
                      <span className="field-note">{cf.stance === "southpaw" ? "One fighter in five: awkward to prepare for." : cf.stance === "switch" ? "Both stances: the angles change mid-fight." : "Four fighters in five lead with the left foot."}</span>
                    </label>
                    {/* The reach in a fight (the attribute changes are marked in the table beside). */}
                    <div className="body-fx" aria-label="The reach in a fight" title={`Against an average ${d.name.toLowerCase()}: ${heightText(d.height)}, a ${inches(Math.round(d.reach * 2) / 2)} reach, walking at ${typicalWalk(cf.div)} lb. The engine's numbers, for punches and kicks.`}>
                      <div className="label">The reach in a fight</div>
                      <div className="fx-chips">
                        {Math.abs(reachEdge) >= 1 && (
                          <span className={`fx ${reachEdge > 0 ? "gain" : "cost"}`}>Long range {reachEdge > 0 ? "+" : "−"}{(Math.min(8, Math.abs(reachEdge)) * RANGE_K.reachLong * 100).toFixed(1)}% accuracy</span>
                        )}
                        {reachEdge >= 1 && <span className="fx cost">Inside −{(jamRaw * 100).toFixed(1)}%: long arms jammed</span>}
                        {reachEdge >= 1 && jamRaw - jamStyle > 0.004 && (
                          <span className="fx gain" title="At full mastery: the style folds the long arms">{insideStyle.name}: only −{(jamStyle * 100).toFixed(1)}% inside</span>
                        )}
                        {reachEdge <= -1 && <span className="fx gain">Inside: the longer arms are the other one's problem</span>}
                        {Math.abs(reachEdge) < 1 && <span className="fx">The division's usual reach: nothing given, nothing extra</span>}
                      </div>
                    </div>
                  </div>
                </div>
              </Panel>
              <Panel
                title="Background and style"
                className="style-panel"
                hint={<>{ARTS[cf.art].desc} {leavesOpen(cf.art).length ? <span title={openTitle(cf.art)}>Leaves open: <b>{openWords(leavesOpen(cf.art))}</b>.</span> : <span>Leaves nothing wide open.</span>}</>}
                acts={
                  <select className="input" value={cf.art} onChange={(e) => setArt(e.target.value as BaseArt)} aria-label="Martial arts background">
                    {ART_IDS.map((a) => (
                      <option key={a} value={a}>{ARTS[a].name}</option>
                    ))}
                  </select>
                }
              >
                {/* The background as tiles on a laptop, two rows of six, each saying what it builds (a phone keeps the list in the header). */}
                <BgPicker value={cf.art} onChange={setArt} />
                {/* The three styles take turns, each at full size: a tab for each with the style it holds
                    and how well that suits the body, then that one's tiles and card. */}
                <div className="sp-kinds" role="tablist" aria-label="Which style to pick">
                  {STYLE_KINDS.map((k, i) => {
                    const id = styleOf(k);
                    const f = styleFitFor(k, preview, id);
                    return (
                      <button key={k} type="button" role="tab" aria-selected={showKind === k} className={showKind === k ? "on" : ""} onClick={() => setShowKind(k)}>
                        <span className="spk-k"><span className="spk-n" aria-hidden="true">{i + 1}</span><span className="spk-long">{PICK_LABEL[k]}</span><span className="spk-short">{KIND_NAMES[k]}</span></span>
                        <b>{FIGHT_STYLES[id].name}</b>
                        <span className={`sp-fit d${f.dots}`}><FitDots n={f.dots} /><span className="spk-fw">{f.label}</span></span>
                      </button>
                    );
                  })}
                </div>
                {/* All three are on the page (each remembers its family), only the chosen one shows. */}
                {STYLE_KINDS.map((kind) => (
                  <div key={kind} role="tabpanel" aria-label={PICK_LABEL[kind]} className={`sp-slot${showKind === kind ? " on" : ""}`}>
                    <StylePicker kind={kind} art={cf.art} value={styleOf(kind)} attrs={preview} start={cf.start} expect={expect} onChange={(id) => setCf({ ...cf, [kind]: id })} />
                  </div>
                ))}
              </Panel>
              {/* Moving points is for Easy: folded under the styles, the table beside shows the result. */}
              {canMove && (
                <details className="cr-more cr-adjust" open={!!cf.edits && Object.keys(cf.edits).length > 0}>
                  <summary>
                    <span className="cr-more-t">Adjust points</span>
                    <span className="cr-more-v">Easy: move up to {EDIT_POOL} points between attributes, {EDIT_LIMIT} either way</span>
                  </summary>
                  <AttrEditor cf={cf} setCf={setCf} shaped={shaped} final={expect} target={target} picks={picks} />
                </details>
              )}
            </>
          )}
          {part === 2 && (
            <>
              <div className="grid create-cols create-path">
                <div className="c6">
                  <Panel title="Signature trait" hint="Optional: one thing you're known for, at a cost">
                    <Tiles
                      label="Signature trait"
                      value={cf.signature ?? "none"}
                      onChange={(v) => setCf({ ...cf, signature: v === "none" ? undefined : (v as SignatureId) })}
                      options={[{ v: "none" as const, label: "None", sub: "Balanced" }, ...SIGNATURE_PICKS.map((p) => ({ v: p.id, label: SIGNATURES[p.id].name, sub: p.costText }))]}
                    />
                    <p className="tile-desc">{cf.signature ? `${SIGNATURES[cf.signature].desc}${SIGNATURES[cf.signature].effect ? ` ${SIGNATURES[cf.signature].effect}` : ""} The cost: ${SIGNATURE_PICKS.find((p) => p.id === cf.signature)?.costText}. Traits are also earned (and lost) over a career.` : "No signature trait: the attributes stay as the background and body make them. Traits are also earned (and lost) over a career."}</p>
                  </Panel>
                </div>
                <div className="c6">
                  <PedigreePanel cf={cf} setCf={setCf} />
                </div>
              </div>
              <p className="small dim cr-note">Difficulty: {DIFFICULTY_NAMES[difficulty as Difficulty] ?? difficulty}. The game saves itself in this browser after every step of the calendar; export a save file from Settings to keep a copy.</p>
            </>
          )}
        </div>
        <aside className="cr-aside" aria-label="Your fighter">
          <section className="cr-card">
            <div className="id-k"><Flag code={cf.country} /> {townOf(cf)}, {countryOf(cf.country).name}</div>
            <div className={`cr-first${cf.first.trim() || cf.nick?.trim() ? "" : " ph"}`}>{nickLine(cf.first.trim() || "First name", cf.nick, cf.nickAt)}</div>
            <div className={`cr-last${cf.surname.trim() ? "" : " ph"}`}>{cf.surname.trim() || "Surname"}</div>
            <div className="cr-facts">
              <div><span>Age</span><b>{cf.age}</b></div>
              <div><span>Division</span><b>{d.name}</b></div>
              <div><span>Height · reach</span><b>{heightText(cf.height)} · {inches(cf.reach)}</b></div>
              <div><span>Walks at</span><b>{walk} lb</b></div>
              {part !== 1 && <div><span>Background</span><b>{ARTS[cf.art].name}</b></div>}
              {part !== 1 && <div><span>Start</span><b>{start.label} · {startPromo(cf).short}</b></div>}
              {part === 2 && <div className="cr-wide"><span>Styles</span><b>{stylesLine(cf)}</b></div>}
              {part === 2 && <div><span>Development</span><b>{ARC[arc].label}</b></div>}
              {part === 2 && <div><span>Ability now</span><b>{ABILITY[ability].label}</b></div>}
              <div className="cr-wide cr-ovr"><span>Overall · potential</span><b>{ovrNow} <i>→</i> about {talent.pot}</b></div>
            </div>
          </section>
          {part === 1 && <LiveAttrs final={expect} picks={picks} body={bodyFx} />}
        </aside>
      </div>
      {/* The way on stays in view: who you are making, the level, and Back / Next to the next screen. */}
      <div className="create-bar">
        <div className="cb-who">
          <b>{name || "Your fighter"}</b>
          <span>Overall {ovrNow} · potential about {talent.pot} · {talent.label}</span>
        </div>
        {missing && (part === 0 ? <span className="cb-hint">{missing}</span> : <button type="button" className="cb-hint cb-fix" onClick={() => setPart(0)}>{missing}</button>)}
        <div className="cb-acts">
          <button className="btn" onClick={() => (part === 0 ? onBack() : setPart(part - 1))}>Back</button>
          <button className="btn primary" onClick={() => (last ? onNext() : setPart(part + 1))} disabled={!!missing}>
            {last ? "Start career" : <span>Next<span className="cb-next">: {CREATE_PARTS[part + 1]}</span></span>}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * The attributes as the body, background and styles make them, live beside the Build screen:
 * a pick on the left shows here at once. Bold: what the styles are built on; a dot: inborn;
 * an arrow: what the body adds or takes.
 */
function LiveAttrs({ final, picks, body }: { final: Record<AttrKey, number>; picks: StyleId[]; body: Partial<Record<AttrKey, number>> }) {
  const keyOf = new Map<AttrKey, string[]>();
  for (const id of picks) for (const k of FIGHT_STYLES[id].keys) keyOf.set(k, [...(keyOf.get(k) ?? []), FIGHT_STYLES[id].name]);
  return (
    <section className="cr-live" aria-label="Attributes">
      <div className="cr-live-h">
        <b>Attributes</b>
        <span>Bold: your styles' keys · <i className="inb">•</i> inborn · <em className="up">▲</em><em className="down">▼</em> the body</span>
      </div>
      {(Object.keys(ATTR_GROUPS) as AttrGroup[]).map((g) => (
        <div key={g} className="cr-lg">
          <h4>{GROUP_NAMES[g]} <span>{groupRating(final, g)}</span></h4>
          <div className="cr-lrows">
            {(ATTR_GROUPS[g] as readonly AttrKey[]).map((k) => {
              const v = Math.round(final[k]);
              const by = keyOf.get(k);
              const fxv = body[k] ?? 0;
              const tip = [by ? `Built on by: ${by.join(", ")}` : "", isInnate(k) ? "Inborn: follows the level less" : "", Math.abs(fxv) >= 0.15 ? `The body: ${fxv > 0 ? "+" : "−"}${Math.abs(fxv).toFixed(1)}` : ""].filter(Boolean).join(". ");
              return (
                <div key={k} className={`cr-lr${by ? " key" : ""}`} title={tip || undefined}>
                  <span className="nm">{ATTR_INFO[k].name}{isInnate(k) && <i className="inb" aria-label="inborn">•</i>}</span>
                  {Math.abs(fxv) >= 0.3 ? <em className={fxv > 0 ? "up" : "down"} aria-label={`the body ${fxv > 0 ? "adds" : "takes"} ${Math.abs(fxv).toFixed(1)}`}>{fxv > 0 ? "▲" : "▼"}</em> : <em />}
                  <b className={`a-${attrBand(v)}`}>{v}</b>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      <p className="tiny dim">The numbers the career starts with, give or take a few tenths; a trait or pedigree on the next screen still moves them.</p>
    </section>
  );
}

/** Before the career: the attributes as the background, body and styles make them, and points moved between them. */
function AttrEditor({ cf, setCf, shaped, final, target, picks, locked }: { cf: CreatedFighter; setCf: (c: CreatedFighter) => void; shaped: Record<AttrKey, number>; final: Record<AttrKey, number>; target: number; picks: StyleId[]; locked?: boolean }) {
  const ed: AttrEdits = locked ? {} : cf.edits ?? {};
  const left = editsLeft(ed);
  const moved = editsMoved(ed);
  const keyOf = new Map<AttrKey, string[]>();
  for (const id of picks) for (const k of FIGHT_STYLES[id].keys) keyOf.set(k, [...(keyOf.get(k) ?? []), FIGHT_STYLES[id].name]);
  const bump = (k: AttrKey, d: 1 | -1) => {
    if (!canEdit(ed, shaped, k, d)) return;
    const next: AttrEdits = { ...ed, [k]: (ed[k] ?? 0) + d };
    if (!next[k]) delete next[k];
    setCf({ ...cf, edits: next });
  };
  return (
    <Panel
      title="Attributes"
      hint={locked ? "The numbers the career starts with" : `Up to ${EDIT_LIMIT} either way, ${EDIT_POOL} in all; the overall stays at ${target}`}
      acts={!locked && (moved > 0 || left > 0) ? <button type="button" className="btn sm" onClick={() => setCf({ ...cf, edits: undefined })}>Reset</button> : undefined}
    >
      <div className="ae-head">
        {!locked && <div><b className={left > 0 ? "warn" : ""}>{left}</b><span>{left === 1 ? "point" : "points"} to give</span></div>}
        {!locked && <div><b>{moved}/{EDIT_POOL}</b><span>moved</span></div>}
        <div><b>{Math.round(ovrOf(final))}</b><span>overall</span></div>
        <p className="small dim">{locked ? "" : "Take a point off (−) to give it to another (+). "}Bold: what your styles are built on. Dotted: inborn, grows slower.{!locked && left > 0 ? " Points taken off and not given count for nothing: spend them." : ""}</p>
      </div>
      <div className="ae-grid">
        {(Object.keys(ATTR_GROUPS) as AttrGroup[]).map((g) => (
          <div key={g} className="ae-group">
            <h4>{GROUP_NAMES[g]} <span>{groupRating(final, g)}</span></h4>
            {(ATTR_GROUPS[g] as readonly AttrKey[]).map((k) => {
              const d = ed[k] ?? 0;
              const v = Math.round(final[k]);
              const by = keyOf.get(k);
              return (
                <div key={k} className={`ae-row${by ? " key" : ""}${d ? (d > 0 ? " ae-up" : " ae-down") : ""}`} title={by ? `Built on by: ${by.join(", ")}` : isInnate(k) ? "Inborn: follows the level less" : undefined}>
                  <span className="nm">{ATTR_INFO[k].name}{isInnate(k) && <i className="inb" aria-label="inborn">•</i>}</span>
                  {locked ? <span /> : <button type="button" className="ae-b" aria-label={`${ATTR_INFO[k].name} down`} disabled={!canEdit(ed, shaped, k, -1)} onClick={() => bump(k, -1)}>−</button>}
                  <b className={`a-${attrBand(v)}`}>{v}</b>
                  {locked ? <span /> : <button type="button" className="ae-b" aria-label={`${ATTR_INFO[k].name} up`} disabled={!canEdit(ed, shaped, k, 1)} onClick={() => bump(k, 1)}>+</button>}
                  <span className="ae-d">{d ? (d > 0 ? `+${d}` : d) : ""}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {moved > 0 && (
        <div className="ae-effects">
          <div className="label">What changes in a fight</div>
          <ul>
            {(Object.keys(ed) as AttrKey[]).filter((k) => ed[k]).map((k) => (
              <li key={k} className={ed[k]! > 0 ? "up" : "down"}>
                <b>{ed[k]! > 0 ? `+${ed[k]}` : ed[k]} {ATTR_INFO[k].name.toLowerCase()}:</b> {ed[k]! > 0 ? FIGHT_EFFECT[k] : `a little weaker here (higher means ${FIGHT_EFFECT[k]})`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}


function RealPicker({ roster, seed, value, onPick, onBack, onNext }: { roster: RosterFile; seed: number; value: string | null; onPick: (id: string) => void; onBack: () => void; onNext: () => void }) {
  const [from, setFrom] = useState<"ufc" | "pfl" | "regional">("ufc");
  const [div, setDiv] = useState<DivisionId | "all">("all");
  const [q, setQ] = useState("");
  const ctx = useMemo(() => rosterContext(roster), [roster]);
  const interim = useMemo(() => new Set(Object.values(roster.pfl.interim)), [roster]);
  // The regional scene's real names, by the promotions that have any (KSW, and the LFA's one).
  const scene = useMemo(() => REAL_REGIONAL.filter((p) => roster.fighters.some((f) => f.p === p)), [roster]);
  const rows = useMemo(() => {
    // Fighters released or retired since the source aren't on a roster to take over.
    const named = plainName(q);
    return roster.fighters
      .filter((f) => (from === "regional" ? isRealRegional(f.p) : f.p === from) && !f.rel && !f.ret && (div === "all" || f.d === div) && (!named || plainName(f.n).includes(named)))
      .map((rf) => ({ rf, f: realFighter(rf, ctx, seed), rank: ctx.rankOf(rf.id), interim: interim.has(rf.id) || !!ctx.interim?.(rf.id) }))
      .sort((a, b) => (a.interim ? 0.5 : a.rank ?? 99) - (b.interim ? 0.5 : b.rank ?? 99) || ovr(b.f.attrs) - ovr(a.f.attrs));
  }, [roster, ctx, interim, seed, from, div, q]);
  return (
    <Panel title="Pick a real fighter" hint={`${rows.length} fighters`} acts={<button className="btn sm" onClick={onBack}>Back</button>}>
      <div className="row" style={{ marginBottom: 12 }}>
        <Seg value={from} onChange={setFrom} options={[{ v: "ufc", label: "UFC" }, { v: "pfl", label: "PFL" }, ...(scene.length ? [{ v: "regional" as const, label: scene.map((p) => PROMOTIONS[p].short).join(", ") }] : [])]} />
        <select className="input" value={div} onChange={(e) => setDiv(e.target.value as DivisionId | "all")}>
          <option value="all">All weight classes</option>
          {DIVISION_IDS.map((d) => <option key={d} value={d}>{DIVISIONS[d].name}</option>)}
        </select>
        <input className="input" placeholder="Search a name" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ flex: 1 }} />
        <button className="btn primary" disabled={!value} onClick={onNext}>Next</button>
      </div>
      <div style={{ maxHeight: 520, overflowY: "auto" }}>
        <table className="tbl compact">
          <thead>
            <tr><th>Rank</th><th>Fighter</th><th>Division</th><th className="r">Record</th><th className="r">Age</th><th className="c">Overall</th><th>Outlook</th></tr>
          </thead>
          <tbody>
            {rows.slice(0, 300).map(({ rf, f, rank, interim }) => (
              <tr key={rf.id} className={`click${value === rf.id ? " me" : ""}`} {...rowLink(() => onPick(rf.id))}>
                <td>{interim ? <span className="rank ic" title="Interim champion">IC</span> : rank === 0 ? <span className="rank c">C</span> : rank ? <span className="rank">{rank}</span> : <span className="dim">-</span>}</td>
                <td><span className="row tight"><Flag code={rf.c} /> <b>{rf.n}</b>{rf.k && <span className="dim small">"{rf.k}"</span>}</span></td>
                <td>{DIVISIONS[rf.d].name}{from === "regional" && scene.length > 1 ? <span className="dim small"> · {PROMOTIONS[rf.p].short}</span> : null}</td>
                <td className="r">{rf.r[0]}-{rf.r[1]}{rf.r[2] ? `-${rf.r[2]}` : ""}</td>
                <td className="r">{rf.a}</td>
                <td className="c"><Ovr v={ovr(f.attrs)} sm /></td>
                <td className="small">{potentialText(f, 0, 0.7)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function ClientPicker({ w, picks, setPicks }: { w: World; picks: string[]; setPicks: (p: string[]) => void }) {
  const list = useMemo(() => starterClients(w, 30), [w]);
  const toggle = (id: string) => setPicks(picks.includes(id) ? picks.filter((x) => x !== id) : picks.length >= 3 ? picks : [...picks, id]);
  return (
    <table className="tbl compact">
      <thead>
        <tr><th></th><th>Fighter</th><th>Promotion</th><th>Division</th><th className="r">Record</th><th className="r">Age</th><th className="c">Overall</th><th>Ceiling</th></tr>
      </thead>
      <tbody>
        {list.map((f) => (
          <tr key={f.id} className={`click${picks.includes(f.id) ? " me" : ""}`} {...rowLink(() => toggle(f.id))}>
            <td>{picks.includes(f.id) ? "✔" : ""}</td>
            <td><span className="row tight"><Flag code={f.country} /> <b>{fullName(f)}</b></span></td>
            <td>{f.promo ? PROMOTIONS[f.promo].short : ""}</td>
            <td>{DIVISIONS[f.div].name}</td>
            <td className="r">{recordText(f)}</td>
            <td className="r">{Math.floor((w.day - f.birth) / 365.25)}</td>
            <td className="c"><Ovr v={ovr(f.attrs)} sm /></td>
            <td className="small">{potentialText(f, w.day, 0.7)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const DIFFS: Difficulty[] = ["easy", "normal", "hard", "veryhard"];

/** What each difficulty changes in the career, side by side; the chosen one marked. */
function DifficultyTable({ pick }: { pick: Difficulty }) {
  return (
    <div className="diff-table-wrap">
      <table className="tbl compact diff-table" aria-label="What each difficulty changes">
        <thead>
          <tr>
            <th />
            {DIFFS.map((d) => <th key={d} className={d === pick ? "on" : undefined} aria-current={d === pick ? "true" : undefined}>{DIFFICULTY_NAMES[d]}</th>)}
          </tr>
        </thead>
        <tbody>
          {LEVER_ROWS.map((r) => (
            <tr key={r.k} className={r.v[pick] === r.v.normal ? "same" : undefined}>
              <th scope="row">{r.k}</th>
              {DIFFS.map((d) => <td key={d} className={d === pick ? "on" : undefined}>{r.v[d]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="tiny dim">Change it later in Settings: it counts from the next camp. Close decisions are judged fairly on every difficulty.</p>
    </div>
  );
}
