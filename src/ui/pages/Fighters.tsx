import { useMemo, useState } from "react";
import { ageYears } from "../../core/time";
import { plainName } from "../../core/util";
import { REGIONS, countryOf, type RegionId } from "../../data/countries";
import { DIVISIONS, DIVISION_IDS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, PROMO_IDS, type PromoId } from "../../data/promotions";
import { GROUP_NAMES, PILLARS, ovr, pillarRating } from "../../model/attributes";
import { FIGHT_STYLES, KIND_NAMES, STYLE_KINDS, type StyleId } from "../../data/fightstyles";
import { fightStyle, gameTag, type GameKind } from "../../world/fightstyle";
import type { Fighter } from "../../model/types";
import { recordText, fullName } from "../../world/core";
import { useWorld } from "../../state/store";
import { go } from "../router";
import { FighterLink, Ovr, PromoBadge, StickyTools, Table, type Col } from "../components";

/** Does the fighter strike, wrestle or grapple in this style? */
function styleHas(f: Fighter, id: StyleId): boolean {
  const st = fightStyle(f);
  return st.s === id || st.w === id || st.g === id;
}

export function Fighters() {
  const w = useWorld();
  const [q, setQ] = useState("");
  const [div, setDiv] = useState<DivisionId | "all">("all");
  const [promo, setPromo] = useState<PromoId | "all" | "free">("all");
  const [region, setRegion] = useState<RegionId | "all">("all");
  const [maxAge, setMaxAge] = useState(45);
  const [game, setGame] = useState<GameKind | "all">("all");
  const [style, setStyle] = useState<StyleId | "all">("all");
  const rows = useMemo(() => {
    const s = plainName(q);
    return Object.values(w.fighters).filter(
      (f) =>
        f.status === "active" &&
        (div === "all" || f.div === div) &&
        (promo === "all" ? true : promo === "free" ? !f.promo : f.promo === promo) &&
        (region === "all" || countryOf(f.country).region === region) &&
        ageYears(f.birth, w.day) <= maxAge &&
        (game === "all" || gameTag(f).kind === game) &&
        (style === "all" || styleHas(f, style)) &&
        (!s || plainName(`${fullName(f)} ${f.nick ?? ""}`).includes(s)),
    );
  }, [w, q, div, promo, region, maxAge, game, style, w.stamp]);
  const cols: Col<Fighter>[] = [
    { key: "name", label: "Fighter", render: (f) => <FighterLink w={w} id={f.id} rank />, sort: (f) => f.surname },
    { key: "promo", label: "Promotion", render: (f) => <PromoBadge p={f.promo} />, sort: (f) => (f.promo ? PROMOTIONS[f.promo].prestige : 0) },
    { key: "div", label: "Division", render: (f) => DIVISIONS[f.div].short, sort: (f) => DIVISIONS[f.div].order, wide: true },
    { key: "rec", label: "Record", render: (f) => (f.amateur ? `${f.am.w}-${f.am.l} am` : recordText(f)), sort: (f) => f.rec.w - f.rec.l, align: "r" },
    { key: "age", label: "Age", render: (f) => ageYears(f.birth, w.day), sort: (f) => -f.birth, align: "r", wide: true },
    { key: "style", label: "Game", render: (f) => <span className="small" title={`${FIGHT_STYLES[fightStyle(f).s].name} · ${FIGHT_STYLES[fightStyle(f).w].name} · ${FIGHT_STYLES[fightStyle(f).g].name}`}>{gameTag(f).tag}</span>, sort: (f) => gameTag(f).tag, wide: true },
    // The three pillars, rated like the overall: sort by any of them.
    ...PILLARS.map((p): Col<Fighter> => ({ key: p, label: GROUP_NAMES[p].slice(0, 3), title: GROUP_NAMES[p], render: (f) => <span className="num-cell">{pillarRating(f.attrs, p)}</span>, sort: (f) => pillarRating(f.attrs, p), align: "c", wide: true })),
    { key: "pop", label: "Pop", render: (f) => Math.round(f.pop), sort: (f) => f.pop, align: "r", title: "Popularity", wide: true },
    { key: "ovr", label: "Ovr", render: (f) => <Ovr v={ovr(f.attrs)} sm />, sort: (f) => ovr(f.attrs), align: "c" },
  ];
  return (
    <div className="stack">
      <StickyTools>
        <input className="input" placeholder="Search a name" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 220 }} />
        <select className="input" aria-label="Weight class" value={div} onChange={(e) => setDiv(e.target.value as DivisionId | "all")}>
          <option value="all">All weight classes</option>
          {DIVISION_IDS.map((d) => <option key={d} value={d}>{DIVISIONS[d].name}</option>)}
        </select>
        <select className="input" aria-label="Promotion" value={promo} onChange={(e) => setPromo(e.target.value as PromoId | "all" | "free")}>
          <option value="all">All promotions</option>
          <option value="free">Free agents</option>
          {PROMO_IDS.map((p) => <option key={p} value={p}>{PROMOTIONS[p].name}</option>)}
        </select>
        <select className="input" aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value as RegionId | "all")}>
          <option value="all">All regions</option>
          {Object.values(REGIONS).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <select className="input" aria-label="Game" value={game} onChange={(e) => setGame(e.target.value as GameKind | "all")}>
          <option value="all">Any game</option>
          <option value="striker">Strikers</option>
          <option value="wrestler">Wrestlers</option>
          <option value="grappler">Grapplers</option>
          <option value="allround">All-rounders</option>
        </select>
        <select className="input" aria-label="Fighting style" value={style} onChange={(e) => setStyle(e.target.value as StyleId | "all")}>
          <option value="all">Any style</option>
          {STYLE_KINDS.map((k) => (
            <optgroup key={k} label={KIND_NAMES[k]}>
              {Object.values(FIGHT_STYLES).filter((x) => x.kind === k).sort((x, y) => x.name.localeCompare(y.name)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </optgroup>
          ))}
        </select>
        <label className="row small dim">Max age {maxAge}<input type="range" min={18} max={45} value={maxAge} onChange={(e) => setMaxAge(Number(e.target.value))} style={{ width: 120 }} /></label>
        <span className="small dim">{rows.length} fighters</span>
      </StickyTools>
      <div className="panel">
        <Table cols={cols} rows={rows} rowKey={(f) => f.id} onRow={(f) => go(`/fighter/${f.id}`)} highlight={(f) => !!f.ctrl} initial={{ key: "ovr" }} page={50} stick />
      </div>
    </div>
  );
}
