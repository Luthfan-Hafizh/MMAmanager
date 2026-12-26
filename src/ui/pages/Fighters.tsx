// Every fighter in the world. The stage has the search and the lists people come for (who is on a
// run, the unbeaten, the young, the free, your own weight); under it the filters and the table.

import { useMemo } from "react";
import { ageYears } from "../../core/time";
import { plainName } from "../../core/util";
import { REGIONS, countryOf, type RegionId } from "../../data/countries";
import { DIVISIONS, DIVISION_IDS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, PROMO_IDS, type PromoId } from "../../data/promotions";
import { GROUP_NAMES, PILLARS, ovr, pillarRating } from "../../model/attributes";
import { FIGHT_STYLES, KIND_NAMES, STYLE_KINDS, type StyleId } from "../../data/fightstyles";
import { fightStyle, gameTag, type GameKind } from "../../world/fightstyle";
import type { Fighter, World } from "../../model/types";
import { recordText, fullName, rankOf } from "../../world/core";
import { useWorld } from "../../state/store";
import { go, useVisit } from "../router";
import { Empty, FighterLink, Ovr, PromoBadge, Range, ScrollRow, StickyTools, Table, type Col } from "../components";
import { Band } from "../art";

/** Does the fighter strike, wrestle or grapple in this style? */
function styleHas(f: Fighter, id: StyleId): boolean {
  const st = fightStyle(f);
  return st.s === id || st.w === id || st.g === id;
}

type ListId = "all" | "run" | "unbeaten" | "young" | "champions" | "free" | "weight" | "follow";

interface Quick {
  id: ListId;
  label: string;
  /** What the list holds, under the stage's title. */
  say: string;
  has: (f: Fighter) => boolean;
  sort: string;
}

function quickLists(w: World): Quick[] {
  const me = w.career.fighters.map((id) => w.fighters[id]).find((f) => f && f.status === "active");
  const follow = new Set(w.career.follow ?? []);
  return [
    { id: "all", label: "Everyone", say: `Every active fighter, from the IMMAF circuits to the UFC.`, has: () => true, sort: "ovr" },
    { id: "run", label: "On a run", say: "Five wins in a row or more, as a professional.", has: (f) => !f.amateur && f.streak >= 5, sort: "streak" },
    { id: "unbeaten", label: "Unbeaten", say: "Professionals with five wins or more and no loss.", has: (f) => !f.amateur && f.rec.w >= 5 && f.rec.l === 0, sort: "rec" },
    { id: "young", label: "23 and under", say: "Professionals who are 23 or younger, the best of them first.", has: (f) => !f.amateur && ageYears(f.birth, w.day) <= 23, sort: "ovr" },
    { id: "champions", label: "Champions", say: "Everybody who holds a belt today.", has: (f) => rankOf(w, f) === 0, sort: "ovr" },
    { id: "free", label: "Free agents", say: "Without a promotion: anybody can sign them.", has: (f) => !f.promo && !f.amateur, sort: "ovr" },
    ...(me ? [{ id: "weight" as const, label: w.career.mode === "manager" ? `${DIVISIONS[me.div].name}s` : "Your weight", say: `Every ${DIVISIONS[me.div].name.toLowerCase()} in the world.`, has: (f: Fighter) => f.div === me.div, sort: "ovr" }] : []),
    ...(follow.size ? [{ id: "follow" as const, label: "Followed", say: "The fighters you follow.", has: (f: Fighter) => follow.has(f.id), sort: "ovr" }] : []),
  ];
}

export function Fighters() {
  const w = useWorld();
  const [listId, setList] = useVisit<ListId>("fighters.list", "all");
  // Kept for Back: from a fighter's page to the list as it was searched, filtered and ordered.
  const [q, setQ] = useVisit("fighters.q", "");
  const [div, setDiv] = useVisit<DivisionId | "all">("fighters.div", "all");
  const [promo, setPromo] = useVisit<PromoId | "all" | "free">("fighters.promo", "all");
  const [region, setRegion] = useVisit<RegionId | "all">("fighters.region", "all");
  const [maxAge, setMaxAge] = useVisit("fighters.age", 45);
  const [game, setGame] = useVisit<GameKind | "all">("fighters.game", "all");
  const [style, setStyle] = useVisit<StyleId | "all">("fighters.style", "all");
  const lists = useMemo(() => quickLists(w), [w, w.stamp]);
  const list = lists.find((l) => l.id === listId) ?? lists[0];
  const counts = useMemo(() => {
    const act = Object.values(w.fighters).filter((f) => f.status === "active");
    return new Map(lists.map((l) => [l.id, act.reduce((n, f) => n + (l.has(f) ? 1 : 0), 0)]));
  }, [w, lists]);
  const filtered = div !== "all" || promo !== "all" || region !== "all" || maxAge < 45 || game !== "all" || style !== "all" || !!q;
  const clear = () => {
    setQ("");
    setDiv("all");
    setPromo("all");
    setRegion("all");
    setMaxAge(45);
    setGame("all");
    setStyle("all");
  };
  const rows = useMemo(() => {
    const s = plainName(q);
    return Object.values(w.fighters).filter(
      (f) =>
        f.status === "active" &&
        list.has(f) &&
        (div === "all" || f.div === div) &&
        (promo === "all" ? true : promo === "free" ? !f.promo : f.promo === promo) &&
        (region === "all" || countryOf(f.country).region === region) &&
        (maxAge >= 45 || ageYears(f.birth, w.day) <= maxAge) &&
        (game === "all" || gameTag(f).kind === game) &&
        (style === "all" || styleHas(f, style)) &&
        (!s || plainName(`${fullName(f)} ${f.nick ?? ""}`).includes(s)),
    );
  }, [w, list, q, div, promo, region, maxAge, game, style, w.stamp]);
  const cols: Col<Fighter>[] = [
    { key: "name", label: "Fighter", render: (f) => <FighterLink w={w} id={f.id} rank />, sort: (f) => f.surname },
    { key: "promo", label: "Promotion", render: (f) => <PromoBadge p={f.promo} />, sort: (f) => (f.promo ? PROMOTIONS[f.promo].prestige : 0) },
    { key: "div", label: "Division", render: (f) => DIVISIONS[f.div].short, sort: (f) => DIVISIONS[f.div].order, wide: true },
    { key: "rec", label: "Record", render: (f) => (f.amateur ? `${f.am.w}-${f.am.l} am` : recordText(f)), sort: (f) => f.rec.w - f.rec.l, align: "r" },
    { key: "streak", label: "Run", render: (f) => <span className={`small${f.streak >= 3 ? " good" : f.streak <= -3 ? " bad" : ""}`}>{f.streak > 0 ? `Won ${f.streak}` : f.streak < 0 ? `Lost ${-f.streak}` : ""}</span>, sort: (f) => f.streak, align: "r", wide: true, title: "Wins or losses in a row" },
    { key: "age", label: "Age", render: (f) => ageYears(f.birth, w.day), sort: (f) => -f.birth, align: "r", wide: true },
    { key: "style", label: "Game", render: (f) => <span className="small" title={`${FIGHT_STYLES[fightStyle(f).s].name} · ${FIGHT_STYLES[fightStyle(f).w].name} · ${FIGHT_STYLES[fightStyle(f).g].name}`}>{gameTag(f).tag}</span>, sort: (f) => gameTag(f).tag, wide: true },
    // The three pillars, rated like the overall: sort by any of them.
    ...PILLARS.map((p): Col<Fighter> => ({ key: p, label: GROUP_NAMES[p].slice(0, 3), title: GROUP_NAMES[p], render: (f) => <span className="num-cell">{pillarRating(f.attrs, p)}</span>, sort: (f) => pillarRating(f.attrs, p), align: "c", wide: true })),
    { key: "pop", label: "Pop", render: (f) => Math.round(f.pop), sort: (f) => f.pop, align: "r", title: "Popularity", wide: true },
    { key: "ovr", label: "Ovr", render: (f) => <Ovr v={ovr(f.attrs)} sm />, sort: (f) => ovr(f.attrs), align: "c" },
  ];
  return (
    <>
      <Band
        className="al-stage"
        title={list.id === "all" ? `${rows.length.toLocaleString("en-US")} fighters` : list.label}
        sub={list.id === "all" ? list.say : `${rows.length.toLocaleString("en-US")} of them. ${list.say}`}
        right={
          <div className="al-find">
            <input className="input" type="search" placeholder="Search a name or a nickname" aria-label="Search a name or a nickname" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && rows.length === 1) go(`/fighter/${rows[0].id}`); }} />
          </div>
        }
        tabs={
          <ScrollRow className="tabs al-lists" active={list.id} label="Lists">
            {lists.map((l) => <button key={l.id} type="button" role="tab" aria-selected={l.id === list.id} className={l.id === list.id ? "on" : undefined} onClick={() => setList(l.id)}>{l.label} <span>{(counts.get(l.id) ?? 0).toLocaleString("en-US")}</span></button>)}
          </ScrollRow>
        }
      />
      <div className="wrap page-body al">
      <section className="panel">
      <StickyTools>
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
        <label className="al-age">{maxAge >= 45 ? "Any age" : `Up to ${maxAge}`}<Range label="Oldest age" min={18} max={45} value={maxAge} onChange={setMaxAge} /></label>
        {filtered && <span className="al-n">{rows.length.toLocaleString("en-US")} fit <button type="button" className="textlink" onClick={clear}>Clear the filters</button></span>}
      </StickyTools>
        {rows.length ? (
          <Table key={list.id} keep={`fighters:${list.id}`} cols={cols} rows={rows} rowKey={(f) => f.id} onRow={(f) => go(`/fighter/${f.id}`)} highlight={(f) => !!f.ctrl} initial={{ key: list.sort }} page={50} stick />
        ) : <Empty title="Nobody fits">{filtered ? "Take a filter away, or search another name." : "This list is empty today."}</Empty>}
      </section>
      </div>
    </>
  );
}
