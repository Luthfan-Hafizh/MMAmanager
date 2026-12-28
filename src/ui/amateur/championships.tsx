// The amateur championships: the year's calendar as a row of dates, and the picked championship's
// brackets, one weight at a time.

import { useMemo } from "react";
import { fmtDate, MONTHS, ymd, yearOf } from "../../core/time";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS, type PromoId } from "../../data/promotions";
import type { AmBracket, ChampKind, MMAEvent, World } from "../../model/types";
import { FIELD_LEAD } from "../../world/champdates";
import { bracketsOf, champTitle, likelyField } from "../../world/championships";
import { amRecordText, fullName } from "../../world/core";
import { Empty, Flag, Seg } from "../components";
import { go, Link, useVisit } from "../router";
import { Bracket, BracketName, BracketRow } from "../world/bracket";
import { DivRow, divWord } from "../world/divs";
import { circuitWord } from "./rankings";

export interface ChampGroup {
  key: string;
  kind: ChampKind;
  circuit?: PromoId;
  year: number;
  title: string;
  brackets: AmBracket[];
  ev?: MMAEvent | null;
  /** The first day fought. */
  day?: number;
}

export function upcomingChamp(w: World, kind: ChampKind, circuit?: PromoId): MMAEvent | null {
  for (const id of w.upcoming) {
    const e = w.events[id];
    if (e?.champ && e.champ.round === 0 && e.champ.kind === kind && e.champ.circuit === circuit) return e;
  }
  return null;
}

/** This year's and last year's championships, and the ones on the calendar, in date order. */
export function champGroups(w: World): ChampGroup[] {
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
  const firstDay = (g: ChampGroup): number | undefined => {
    if (g.ev) return g.ev.day;
    for (const t of g.brackets) {
      const id = t.evs.find(Boolean);
      if (id && w.events[id]) return w.events[id].day - (t.evs.indexOf(id) + (t.start ?? 0));
    }
    const e = upcomingChamp(w, g.kind, g.circuit);
    return e && e.champ?.year === g.year ? e.day : undefined;
  };
  for (const g of out) g.day = firstDay(g);
  return out.sort((a, b) => (a.day ?? 1e9) - (b.day ?? 1e9));
}

/** The championship to open on: the one picked, the one under way, the next, or the last one held. */
export function pickChamp(list: ChampGroup[], sel?: string): ChampGroup | undefined {
  return (
    list.find((g) => g.key === sel) ??
    list.find((g) => g.brackets.length && !g.brackets.every((t) => t.done)) ??
    list.filter((g) => g.brackets.length).slice(-1)[0] ??
    list[0]
  );
}

export const champOver = (g: ChampGroup): boolean => g.brackets.length > 0 && g.brackets.every((t) => t.done);

export function champStatus(w: World, g: ChampGroup): string {
  if (!g.brackets.length) return g.ev ? `Field named ${fmtDate(Math.max(g.ev.day - FIELD_LEAD[g.kind], w.day), { year: false })}` : "To come";
  if (champOver(g)) return "Done";
  return g.brackets.some((t) => t.evs.some((id) => id && w.events[id]?.status === "done")) ? "Under way" : "Field named";
}

const shortTitle = (g: ChampGroup) => (g.kind === "worlds" ? "IMMAF Worlds" : g.kind === "gamma" ? "GAMMA Worlds" : g.circuit ? circuitWord(g.circuit) : g.title);

export function Championships({ w, list, pick }: { w: World; list: ChampGroup[]; pick?: ChampGroup }) {
  const [div, setDiv] = useVisit("amateur.bracket", "");
  if (!list.length || !pick) return <Empty title="No championships yet">The circuits' championships run between March and September, the world championships in October and November.</Empty>;
  const own = (t: AmBracket) => t.slots.some((s) => s?.some((id) => id && w.fighters[id]?.ctrl));
  const shown = pick.brackets;
  const cur = shown.find((t) => `${t.age}:${t.div}` === div) ?? shown.find(own) ?? shown[0];
  const juniors = shown.some((t) => t.age === "junior");
  const now = yearOf(w.day);
  return (
    <>
      <BracketRow
        label="Championships"
        value={pick.key}
        onPick={(k) => go(`/amateur/championships/${encodeURIComponent(k)}`, { keepScroll: true })}
        items={list.map((g) => {
          const t = g.day !== undefined ? ymd(g.day) : undefined;
          return {
            key: g.key,
            top: `${t ? `${t.d} ${MONTHS[t.m]}` : ""}${g.year !== now ? ` ${g.year}` : ""}`.trim() || "No date yet",
            name: shortTitle(g),
            note: `${champStatus(w, g)}${g.brackets.some((x) => x.medals?.gold && w.fighters[x.medals.gold]?.ctrl) ? ", gold for you" : ""}`,
            title: g.title,
          };
        })}
      />
      {!cur ? (
        <Likely w={w} pick={pick} />
      ) : (
        <>
          <div className="am-pick">
            {juniors && <Seg value={cur.age} onChange={(a) => setDiv(`${a}:${shown.find((t) => t.age === a && t.div === cur.div) ? cur.div : shown.find((t) => t.age === a)!.div}`)} options={[{ v: "senior", label: "Seniors" }, { v: "junior", label: "Juniors" }]} />}
            <DivRow value={cur.div} onPick={(d) => setDiv(`${cur.age}:${d}`)} picks={shown.filter((t) => t.age === cur.age).map((t) => ({ id: t.div, label: divWord(t.div), name: DIVISIONS[t.div].name, gold: own(t) }))} />
          </div>
          <View w={w} t={cur} />
        </>
      )}
    </>
  );
}

/** Before the field is named: who would be in it today, weight by weight. */
function Likely({ w, pick }: { w: World; pick: ChampGroup }) {
  const ev = pick.ev;
  const rule = pick.kind === "continental" ? "The circuit's top four at every weight" : "Each country's best-ranked amateur, the eight best of them in each bracket";
  const cols = useMemo(() => (ev ? PROMOTIONS[pick.circuit ?? "immaf"].divisions.map((d) => ({ d, list: likelyField(w, ev, d) })).filter((x) => x.list.length > 1) : []), [w, w.day, ev, pick]);
  if (!ev || !cols.length) return <Empty title="The brackets come with the field">{rule}, from the rankings on the day the field is named.</Empty>;
  return (
    <>
      <p className="am-today"><b>If the field were named today</b> {rule}. The rankings can still move until {fmtDate(Math.max(ev.day - FIELD_LEAD[pick.kind], w.day), { year: false })}.</p>
      <div className="rn-grid">
        {cols.map(({ d, list }) => (
          <article key={d} className="rn-col am-c">
            <p className="rn-k">{DIVISIONS[d].name}</p>
            <ol className="rn-list am-l">
              {list.map((f, i) => <li key={f.id} className={f.ctrl ? "me" : undefined}><Link to={`/fighter/${f.id}`}><b>{i + 1}</b><Flag code={f.country} /><span>{fullName(f)}</span><small>{amRecordText(f)}</small></Link></li>)}
            </ol>
          </article>
        ))}
      </div>
    </>
  );
}

function View({ w, t }: { w: World; t: AmBracket }) {
  const names = t.evs.length === 3 ? ["Quarterfinals", "Semifinals", "Final"] : ["Semifinals", "Final"];
  const m = t.medals;
  return (
    <Bracket
      w={w}
      data={{
        slots: t.slots,
        rounds: names.map((name, r) => ({ name, day: t.evs[r] ? w.events[t.evs[r]!]?.day : undefined })),
        boutOf: (r, p) => (t.evs[r] ? w.events[t.evs[r]!]?.bouts.map((id) => w.bouts[id]).find((x) => x?.am && x.am.round === r && x.am.slot === p && x.am.id === t.id) : undefined),
      }}
      endName="Medals"
      end={
        m ? (
          <>
            <p className="bx-medal"><i className="medal-dot gold" title="Gold" /><BracketName w={w} id={m.gold} cls="won" /></p>
            <p className="bx-medal"><i className="medal-dot silver" title="Silver" /><BracketName w={w} id={m.silver} /></p>
            {m.bronze.map((id) => <p key={id} className="bx-medal"><i className="medal-dot" title="Bronze" /><BracketName w={w} id={id} /></p>)}
          </>
        ) : <span className="bx-f tba">Gold, silver and two bronzes</span>
      }
    />
  );
}

/** What a championship page says first: when and where, or how it went. */
export function champSay(w: World, g: ChampGroup): string {
  if (!g.brackets.length) {
    const named = g.ev ? fmtDate(Math.max(g.ev.day - FIELD_LEAD[g.kind], w.day), { year: false }) : "";
    return g.ev
      ? `${fmtDate(g.ev.day, { year: false, dow: true })} in ${g.ev.city}. The field is named on ${named}: ${g.kind === "continental" ? "the circuit's top four at every weight" : "each country's best-ranked amateur at every weight, the eight best in each bracket"}.`
      : "The dates come with the calendar.";
  }
  const evs = [...new Set(g.brackets.flatMap((t) => t.evs).filter((x): x is string => !!x))].map((id) => w.events[id]).filter(Boolean).sort((a, b) => a.day - b.day);
  const where = evs[0]?.city ?? upcomingChamp(w, g.kind, g.circuit)?.city;
  if (champOver(g)) return `${g.brackets.length} champions crowned${where ? ` in ${where}` : ""}${evs.length ? `, ${fmtDate(evs[evs.length - 1].day, { year: true })}` : ""}.`;
  const next = evs.find((e) => e.status !== "done");
  return next ? `Next: ${fmtDate(next.day, { year: false, dow: true })} in ${next.city}. The rounds are fought on following days, and a fight level after three rounds goes to an extra round.` : `The field is named${where ? `; the first fights are in ${where}` : ""}. The rounds are fought on following days.`;
}

/** Who won it at every weight, or before the first fight the top seeds. */
export function ChampNames({ w, g }: { w: World; g: ChampGroup }) {
  const over = champOver(g);
  const list = g.brackets.filter((t) => t.age === "senior").map((t) => ({ t, f: w.fighters[(over ? t.medals?.gold : t.slots[0]?.[0]) ?? ""] })).filter((x) => x.f);
  if (!list.length) return null;
  return (
    <div className="am-names">
      <h2>{over ? "Champions" : "Top seeds"}</h2>
      <ul>
        {list.map(({ t, f }) => <li key={t.id} className={f.ctrl ? "me" : undefined}><b title={DIVISIONS[t.div].name}>{DIVISIONS[t.div].short}</b><Flag code={f.country} /><Link to={`/fighter/${f.id}`}>{fullName(f)}</Link></li>)}
      </ul>
    </div>
  );
}

export const champWhere = (g: ChampGroup): string => (g.kind === "continental" && g.circuit ? PROMOTIONS[g.circuit].name : g.kind === "gamma" ? "GAMMA" : "IMMAF");
