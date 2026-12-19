// The amateur scene: the eight IMMAF circuits' rankings, the championships (each
// circuit's own, GAMMA's and IMMAF's world championships) with their brackets, and the
// medal tables (world/amateur.ts, world/championships.ts).

import { useState } from "react";
import { fmtDate, ymd } from "../../core/time";
import { countryOf } from "../../data/countries";
import { DIVISIONS, type DivisionId } from "../../data/divisions";
import { CIRCUITS, PROMOTIONS, type PromoId } from "../../data/promotions";
import type { AmBracket, ChampKind, Fighter, Medal, MMAEvent, World } from "../../model/types";
import { amDivisions, amMove, amPlace, bestMedal, medalTitle } from "../../world/amateur";
import { bracketsOf, champTitle, medalTable, nextChamp, qualifyLine } from "../../world/championships";
import { FIELD_LEAD } from "../../world/champdates";
import { fullName } from "../../world/core";
import { useWorld } from "../../state/store";
import { go, Link } from "../router";
import { Empty, Flag, Panel, ScrollRow } from "../components";
import { Band } from "../art";

type Tab = "rankings" | "championships" | "medals";

export function Amateur({ tab, sel }: { tab?: string; sel?: string }) {
  const w = useWorld();
  const t: Tab = tab === "championships" || tab === "medals" ? tab : "rankings";
  return (
    <>
      <Band
        eyebrow="IMMAF · GAMMA"
        title="The amateur scene"
        sub="Eight IMMAF circuits ranked to ten at every weight. Each circuit's top four meet at its championship between March and September; the national teams go to GAMMA's world championships in October and IMMAF's in November. The professional promotions sign from the medal tables first."
        tabs={
          <ScrollRow className="tabs" active={t} label="Amateur">
            {(["rankings", "championships", "medals"] as Tab[]).map((x) => (
              <button key={x} className={x === t ? "on" : ""} onClick={() => go(`/amateur/${x}`)}>{x === "rankings" ? "Circuit rankings" : x === "championships" ? "Championships" : "Medal tables"}</button>
            ))}
          </ScrollRow>
        }
      />
      <div className="wrap page-body">
        <YourAmateurs w={w} />
        {t === "rankings" ? <AmRankings w={w} circuit={sel} /> : t === "championships" ? <Championships w={w} sel={sel} /> : <Medals w={w} />}
      </div>
    </>
  );
}

/** The player's amateurs: where each stands with the championships. */
function YourAmateurs({ w }: { w: World }) {
  const mine = w.career.fighters.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f && f.amateur && f.status === "active");
  if (!mine.length) return null;
  return (
    <div className="am-mine">
      {mine.map((f) => (
        <div key={f.id} className="am-mine-row">
          <Link to={`/fighter/${f.id}`} className="am-mine-name"><Flag code={f.country} /> <b>{fullName(f)}</b> <span className="tiny dim">{f.am.w}-{f.am.l}{f.am.d ? `-${f.am.d}` : ""} amateur</span></Link>
          <span className="small">{qualifyLine(w, f) ?? "Not ranked yet: a fight on the circuit puts a fighter on the list."}</span>
        </div>
      ))}
    </div>
  );
}

// ---------- rankings ----------

function AmRankings({ w, circuit }: { w: World; circuit?: string }) {
  const cid = (circuit && CIRCUITS.includes(circuit as PromoId) ? circuit : CIRCUITS[0]) as PromoId;
  const [only, setOnly] = useState<DivisionId | "all">("all");
  const divs = amDivisions(cid);
  const ev = upcomingChamp(w, "continental", cid);
  return (
    <>
      <ScrollRow className="rk-divs" active={cid} label="Circuits">
        {CIRCUITS.map((c) => (
          <button key={c} type="button" className={`btn sm${c === cid ? " on" : ""}`} onClick={() => go(`/amateur/rankings/${c}`)}>{PROMOTIONS[c].short.replace("IMMAF ", "")}</button>
        ))}
      </ScrollRow>
      <div className="am-champline">
        <b>{PROMOTIONS[cid].name}</b>
        <span className="small dim">
          {ev ? `Championships ${fmtDate(ev.day, { year: false })} in ${ev.city}: the top four at every weight, picked from these lists on ${fmtDate(Math.max(w.day, ev.day - FIELD_LEAD.continental), { year: false })}.` : "Championships every year between March and September: the top four at every weight."}
        </span>
      </div>
      <ScrollRow className="rk-divs" active={only} label="Divisions">
        <button type="button" className={`btn sm${only === "all" ? " on" : ""}`} onClick={() => setOnly("all")}>All divisions</button>
        {divs.map((d) => (
          <button key={d} type="button" className={`btn sm${only === d ? " on" : ""}`} title={DIVISIONS[d].name} onClick={() => setOnly(d)}>{DIVISIONS[d].short}</button>
        ))}
      </ScrollRow>
      <div className="rk-grid am-grid">
        {(only === "all" ? divs : [only]).map((d) => <AmColumn key={d} w={w} promo={cid} d={d} />)}
      </div>
    </>
  );
}

function AmColumn({ w, promo, d }: { w: World; promo: PromoId; d: DivisionId }) {
  const list = w.amRanks?.[promo]?.[d] ?? [];
  // The champion stands over the numbers.
  const top = list.length - (list[0] && amPlace(w, promo, d, list[0]) === "C" ? 1 : 0);
  return (
    <article className="rk-col am-col">
      <div className="am-head">
        <span className="am-div">{DIVISIONS[d].name}</span>
        <span className="am-n">{top ? `Top ${top}` : list.length ? "Champion" : "Unranked"}</span>
      </div>
      <div className="rk-list">
        {list.length === 0 ? (
          <div className="rk-item"><span /><span className="tiny dim">Nobody ranked yet</span><span /></div>
        ) : (
          list.map((id) => {
            const f = w.fighters[id];
            if (!f) return null;
            const mv = amMove(w, promo, d, id);
            const m = bestMedal(f);
            return (
              <Link key={id} to={`/fighter/${id}`} className={f.ctrl ? "me" : undefined}>
                {amPlace(w, promo, d, id) === "C" ? <span className="rank c" title={`${PROMOTIONS[promo].short} champion`}>C</span> : <span className="n">{amPlace(w, promo, d, id)}</span>}
                <span className="rk-name"><Flag code={f.country} /> <span className="ellip">{fullName(f)}</span>{m && m.kind !== "other" && <span className={`medal-dot ${m.color}`} title={medalTitle(m)} />}</span>
                <span className="am-rec tiny dim">{f.am.w}-{f.am.l}{mv === "new" ? <b className="mv up"> new</b> : mv > 0 ? <b className="mv up"> ▲{mv}</b> : mv < 0 ? <b className="mv down"> ▼{-mv}</b> : null}</span>
              </Link>
            );
          })
        )}
      </div>
    </article>
  );
}

// ---------- championships ----------

interface ChampGroup {
  key: string;
  kind: ChampKind;
  circuit?: PromoId;
  year: number;
  title: string;
  brackets: AmBracket[];
  ev?: MMAEvent | null;
}

function upcomingChamp(w: World, kind: ChampKind, circuit?: PromoId): MMAEvent | null {
  for (const id of w.upcoming) {
    const e = w.events[id];
    if (e?.champ && e.champ.round === 0 && e.champ.kind === kind && e.champ.circuit === circuit) return e;
  }
  return null;
}

function groups(w: World): ChampGroup[] {
  const y = ymd(w.day).y;
  const out: ChampGroup[] = [];
  const seen = new Set<string>();
  for (const year of [y, y - 1]) {
    for (const t of bracketsOf(w, year)) {
      const key = `${t.year}:${t.kind}:${t.circuit ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ key, kind: t.kind, circuit: t.circuit, year: t.year, title: champTitle(t.kind, t.year, t.circuit), brackets: bracketsOf(w, year).filter((x) => x.kind === t.kind && x.circuit === t.circuit) });
    }
  }
  // Coming up, fields not yet named.
  for (const id of w.upcoming) {
    const e = w.events[id];
    const c = e?.champ;
    if (!c || c.round !== 0) continue;
    const key = `${c.year}:${c.kind}:${c.circuit ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ key, kind: c.kind, circuit: c.circuit, year: c.year, title: champTitle(c.kind, c.year, c.circuit), brackets: [], ev: e });
  }
  // In date order: the first day fought, or the first day on the calendar.
  const firstDay = (g: ChampGroup): number => {
    if (g.ev) return g.ev.day;
    for (const t of g.brackets) {
      const id = t.evs.find(Boolean);
      if (id && w.events[id]) return w.events[id].day - (t.evs.indexOf(id) + (t.start ?? 0));
    }
    const e = upcomingChamp(w, g.kind, g.circuit);
    return e && e.champ?.year === g.year ? e.day : Number.MAX_SAFE_INTEGER;
  };
  return out.sort((a, b) => firstDay(a) - firstDay(b));
}

function status(w: World, g: ChampGroup): { text: string; tone: "good" | "warn" | "info" | "" } {
  if (!g.brackets.length) {
    const named = g.ev ? g.ev.day - FIELD_LEAD[g.kind] : 0;
    return { text: g.ev ? `${fmtDate(g.ev.day, { year: false })} · field named ${fmtDate(Math.max(named, w.day), { year: false })}` : "To come", tone: "" };
  }
  if (g.brackets.every((t) => t.done)) return { text: "Done", tone: "good" };
  const live = g.brackets.find((t) => !t.done && t.made.some(Boolean));
  return live ? { text: "Under way", tone: "warn" } : { text: "Field named", tone: "info" };
}

function Championships({ w, sel }: { w: World; sel?: string }) {
  const list = groups(w);
  const pick = list.find((g) => g.key === sel) ?? list.find((g) => g.brackets.length && !g.brackets.every((t) => t.done)) ?? list.filter((g) => g.brackets.length).slice(-1)[0] ?? list[0];
  const [div, setDiv] = useState<string>("");
  if (!list.length) return <Empty title="No championships yet">The circuits' championships run between March and September, the world championships in October and November.</Empty>;
  const shown = pick?.brackets ?? [];
  const cur = shown.find((t) => `${t.age}:${t.div}` === div) ?? shown[0];
  return (
    <div className="am-champs">
      <div className="am-champ-list" role="list">
        {list.map((g) => {
          const s = status(w, g);
          const gold = g.brackets.filter((t) => t.medals?.gold && w.fighters[t.medals.gold]?.ctrl).length;
          return (
            <button key={g.key} role="listitem" className={`am-champ-card${g === pick ? " on" : ""}${g.kind !== "continental" ? " world" : ""}`} onClick={() => go(`/amateur/championships/${encodeURIComponent(g.key)}`)}>
              <span className="acc-kind">{g.kind === "worlds" ? "World championships" : g.kind === "gamma" ? "GAMMA" : "Continental"}</span>
              <b>{g.title}</b>
              <span className="acc-foot">
                <span className={`st ${s.tone}`}>{s.text}</span>
                {gold > 0 && <span className="st gold">{gold} gold for you</span>}
              </span>
            </button>
          );
        })}
      </div>
      <Panel title={pick?.title ?? "Championship"} hint={pick && !shown.length ? "The brackets appear when the field is named" : `${shown.length} bracket${shown.length === 1 ? "" : "s"}`} flush>
        {!shown.length ? (
          <Empty title="Not yet">{pick?.kind === "continental" ? "The circuit's top four at every weight, from the rankings on the day the field is named." : "Each country's best-ranked amateur at every weight, the eight best in the bracket."}</Empty>
        ) : (
          <>
            <ScrollRow className="rk-divs am-bdivs" active={cur ? `${cur.age}:${cur.div}` : ""} label="Brackets">
              {shown.map((t) => (
                <button key={t.id} type="button" className={`btn sm${t === cur ? " on" : ""}`} onClick={() => setDiv(`${t.age}:${t.div}`)}>
                  {DIVISIONS[t.div].short}{t.age === "junior" ? " jr" : ""}
                  {t.medals?.gold && w.fighters[t.medals.gold]?.ctrl ? " ★" : ""}
                </button>
              ))}
            </ScrollRow>
            {cur && <BracketView w={w} t={cur} />}
          </>
        )}
      </Panel>
    </div>
  );
}

/** A bracket, round by round, with the medals at the end. */
function BracketView({ w, t }: { w: World; t: AmBracket }) {
  const rounds = t.evs.length;
  const names = rounds === 3 ? ["Quarterfinals", "Semifinals", "Final"] : ["Semifinals", "Final"];
  const who = (id: string | null | undefined, won?: boolean) =>
    id ? (
      <span className={`bk-f${won === true ? " w" : won === false ? " l" : ""}${w.fighters[id]?.ctrl ? " me" : ""}`}>
        <Flag code={w.fighters[id]?.country ?? "US"} /> <Link to={`/fighter/${id}`}>{w.fighters[id] ? fullName(w.fighters[id]) : "?"}</Link>
      </span>
    ) : (
      <span className="bk-f tba">TBA</span>
    );
  const cols = [];
  for (let r = 0; r < rounds; r++) {
    const slots = t.slots[r];
    const next = t.slots[r + 1];
    const ev = t.evs[r] ? w.events[t.evs[r]!] : null;
    const pairs = [];
    const n = slots ? slots.length / 2 : Math.pow(2, rounds - r - 1);
    for (let p = 0; p < n; p++) {
      const a = slots?.[2 * p] ?? null;
      const b = slots?.[2 * p + 1] ?? null;
      const win = next?.[p];
      const bout = ev ? ev.bouts.map((id) => w.bouts[id]).find((x) => x?.am && x.am.round === r && x.am.slot === p && x.am.id === t.id) : undefined;
      // Level after three rounds, a championship fight goes to an extra round (IMMAF rules).
      const rd = bout?.res?.ot ? "extra round" : `R${bout?.res?.round}`;
      const how = bout?.res ? (bout.res.method === "DEC" ? (bout.res.ot ? "Dec, extra round" : "Dec") : bout.res.method === "SUB" ? `Sub ${rd}` : bout.res.method === "KO" || bout.res.method === "TKO" ? `KO ${rd}` : bout.res.method) : win && (!a || !b) ? "Walkover" : "";
      pairs.push(
        <div key={p} className="bk-match">
          {who(a, win ? win === a : undefined)}
          {who(b, win ? win === b : undefined)}
          {how && <span className="bk-how tiny dim">{how}</span>}
        </div>,
      );
    }
    cols.push(
      <div key={r} className="bk-round">
        <div className="label">{names[r]}{ev ? ` · ${fmtDate(ev.day, { year: false })}` : ""}</div>
        {pairs}
      </div>,
    );
  }
  const m = t.medals;
  return (
    <div className="bk-wrap">
      <div className="bk" style={{ gridTemplateColumns: `repeat(${rounds}, minmax(170px, 1fr)) minmax(170px, 0.9fr)` }}>
        {cols}
        <div className="bk-round bk-medals">
          <div className="label">Medals</div>
          {m ? (
            <>
              <div className="bk-medal gold">{who(m.gold)}</div>
              <div className="bk-medal silver">{who(m.silver)}</div>
              {m.bronze.map((id) => <div key={id} className="bk-medal bronze">{who(id)}</div>)}
            </>
          ) : (
            <span className="tiny dim">Gold, silver and two bronzes (both semifinal losers).</span>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- medals ----------

function Medals({ w }: { w: World }) {
  const [kind, setKind] = useState<ChampKind | "all">("all");
  const [real, setReal] = useState(false);
  const table = medalTable(w, { kind, real });
  const leaders = Object.values(w.fighters)
    .map((f) => ({ f, ms: (f.medals ?? []).filter((m: Medal) => (real || !m.real) && (kind === "all" || m.kind === kind) && m.kind !== "other") }))
    .filter((x) => x.ms.length)
    .map((x) => ({ ...x, g: x.ms.filter((m) => m.color === "gold").length, s: x.ms.filter((m) => m.color === "silver").length, b: x.ms.filter((m) => m.color === "bronze").length }))
    .sort((a, b) => b.g - a.g || b.s - a.s || b.b - a.b)
    .slice(0, 20);
  return (
    <>
      <div className="row am-medal-ctrl">
        <div className="seg">
          {(["all", "worlds", "gamma", "continental"] as const).map((k) => (
            <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k === "all" ? "Every championship" : k === "worlds" ? "IMMAF Worlds" : k === "gamma" ? "GAMMA Worlds" : "Circuits"}</button>
          ))}
        </div>
        <label className="small"><input type="checkbox" checked={real} onChange={(e) => setReal(e.target.checked)} /> Include real medals from before this world</label>
      </div>
      <div className="grid">
        <div className="c6">
          <Panel title="By country" flush>
            {table.length === 0 ? <Empty title="No medals yet">The first championships of this world haven't been fought.</Empty> : (
              <table className="tbl compact medal-tbl">
                <thead><tr><th>#</th><th>Country</th><th className="c">Gold</th><th className="c">Silver</th><th className="c">Bronze</th><th className="c">Total</th></tr></thead>
                <tbody>
                  {table.slice(0, 25).map((r, i) => (
                    <tr key={r.country}>
                      <td className="dim">{i + 1}</td>
                      <td><Flag code={r.country} /> {countryOf(r.country).name}</td>
                      <td className="c"><b>{r.g}</b></td>
                      <td className="c">{r.s}</td>
                      <td className="c">{r.b}</td>
                      <td className="c dim">{r.g + r.s + r.b}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
        <div className="c6">
          <Panel title="The medallists" flush>
            {leaders.length === 0 ? <Empty title="No medallists yet" /> : (
              <table className="tbl compact medal-tbl">
                <thead><tr><th>Fighter</th><th>Now</th><th className="c">Gold</th><th className="c">Silver</th><th className="c">Bronze</th></tr></thead>
                <tbody>
                  {leaders.map(({ f, g, s, b }) => (
                    <tr key={f.id} className={f.ctrl ? "me" : undefined}>
                      <td><Flag code={f.country} /> <Link to={`/fighter/${f.id}`}><b>{fullName(f)}</b></Link></td>
                      <td className="small dim">{f.amateur ? "Amateur" : f.promo ? PROMOTIONS[f.promo].short : "Free agent"}</td>
                      <td className="c"><b>{g}</b></td>
                      <td className="c">{s}</td>
                      <td className="c">{b}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

/** For other pages: the next championship a fighter is heading for, in a line. */
export function nextChampLine(w: World, f: Fighter): string | null {
  const e = nextChamp(w, f);
  return e ? `${e.name.split(":")[0]} · ${fmtDate(e.day, { year: false })}` : null;
}
