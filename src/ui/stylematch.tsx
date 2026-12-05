// What a style hunts and fears, and how it does against the others: the style cards' matchup
// lines, and the matchup panel on Next Fight. The numbers are measured (data/stylematrix.ts):
// fighters with the same attributes and mastery, only the one style different.

import { FIGHT_STYLES, KIND_NAMES, STYLE_KINDS, slotOf, type FighterStyle, type StyleId, type StyleKind } from "../data/fightstyles";
import { COUNTERS, HUNTS, WEAK_WORD, countersOf, huntersOf } from "../data/matchups";
import { STYLE_STRENGTH, STYLE_VS } from "../data/stylematrix";
import { ATTR_INFO, type AttrKey } from "../model/attributes";
import type { Fighter } from "../model/types";
import { huntsOn, type HuntOn } from "../engine/plan";
import { fightStyle } from "../world/fightstyle";
import { Panel } from "./components";

/** How far from even a measured matchup has to be to count: closer than this is the dice. */
const EDGE_MIN = 3;

/**
 * A style's measured matchups: up to three it clearly beats and up to three it clearly
 * struggles with. A matchup within a few points of even is neither.
 */
export function styleEdges(id: StyleId): { good: [StyleId, number][]; bad: [StyleId, number][] } | null {
  const row = STYLE_VS[id];
  if (!row) return null;
  const all = (Object.entries(row) as [StyleId, number][]).sort((a, b) => b[1] - a[1]);
  if (all.length < 4) return null;
  return {
    good: all.filter(([, v]) => v >= 50 + EDGE_MIN).slice(0, 3),
    bad: all.filter(([, v]) => v <= 50 - EDGE_MIN).slice(-3).reverse(),
  };
}

/** The short name of a style, without the gloss in brackets: "Muay Khao", not "Muay Khao (knee fighter)". */
export function shortStyle(id: StyleId): string {
  return FIGHT_STYLES[id].name.replace(/\s*\(.*\)$/, "");
}

/** "chain wrestlers, wrestle-boxers and 1 more": the styles that hunt an attribute, for a line of text. */
export function huntersText(attr: AttrKey, max = 3): string {
  const ids = huntersOf(attr);
  if (!ids.length) return "";
  const names = ids.slice(0, max).map((id) => FIGHT_STYLES[id].name);
  const more = ids.length - max;
  return more > 0 ? `${names.join(", ")} and ${more} more` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
}

/**
 * How a style is countered, for New Career: what it beats and what beats it (the named counters
 * with why, then the measured matchups), and the weak spots it goes after.
 */
export function StyleCounters({ id }: { id: StyleId }) {
  const { beats, beatenBy } = countersOf(id);
  const e = styleEdges(id);
  const row = STYLE_VS[id] ?? {};
  const kind = FIGHT_STYLES[id].kind;
  const hunts = HUNTS[id] ?? [];
  const side = (named: { id: StyleId; why: string }[], measured: [StyleId, number][]) => {
    const out = named.map((n) => ({ id: n.id, why: n.why, v: row[n.id] as number | undefined }));
    for (const [o, v] of measured) if (out.length < 3 && !out.some((x) => x.id === o)) out.push({ id: o, why: "", v });
    return out.slice(0, 3);
  };
  const good = side(beats.map((c) => ({ id: c.b, why: c.why })), e?.good ?? []);
  const bad = side(beatenBy.map((c) => ({ id: c.a, why: c.why })), e?.bad ?? []);
  const col = (list: typeof good, g: boolean, empty: string) =>
    list.length ? (
      list.map((x) => (
        <div key={x.id} className="sc-item">
          {x.v !== undefined ? <EdgeBar id={x.id} v={x.v} good={g} /> : <div className="se-bar"><span>{shortStyle(x.id)}</span></div>}
          {x.why && <p className="sc-why">{x.why}</p>}
        </div>
      ))
    ) : (
      <p className="small dim se-none">{empty}</p>
    );
  return (
    <div className="sc">
      <div className="sc-h">
        <span className="label">Counters</span>
        {STYLE_STRENGTH[id] !== undefined && <span className="sc-avg">vs an average {KIND_NAMES[kind].toLowerCase()} style: <b>{Math.round(STYLE_STRENGTH[id])}%</b></span>}
      </div>
      <div className="sc-cols">
        <div>
          <div className="sc-k g">Beats</div>
          {col(good, true, `No clear edge over any ${KIND_NAMES[kind].toLowerCase()} style`)}
        </div>
        <div>
          <div className="sc-k b">Beaten by</div>
          {col(bad, false, "Nothing has a clear edge over it")}
        </div>
      </div>
      <dl className="se-lines sc-hunts">
        <dt>Hunts</dt>
        <dd>{hunts.length ? hunts.map((h, i) => <span key={h.attr}>{i ? "; " : ""}<b>{WEAK_WORD[h.attr]}</b></span>) : <span className="dim">Nothing in particular: an all-round style</span>}</dd>
      </dl>
    </div>
  );
}

function EdgeBar({ id, v, good }: { id: StyleId; v: number; good: boolean }) {
  return (
    <div className="se-bar" title={`${FIGHT_STYLES[id].name}: wins ${v}% of the time`}>
      <span>{shortStyle(id)}</span>
      <i aria-hidden="true"><em className={good ? "g" : "b"} style={{ width: `${v}%` }} /><s /></i>
      <b>{v}%</b>
    </div>
  );
}

/**
 * A style card's matchup lines: what it hunts, what it fears, and the measured chart of the
 * three styles it beats most and the three it struggles with most.
 */
export function StyleEdges({ id, compact }: { id: StyleId; compact?: boolean }) {
  const hunts = HUNTS[id] ?? [];
  const { beatenBy } = countersOf(id);
  const e = styleEdges(id);
  const kind = FIGHT_STYLES[id].kind;
  // The named counters first; failing those, the worst measured matchup (on the full card only).
  const fears = beatenBy.length ? beatenBy.map((c) => ({ id: c.a, why: c.why })) : e && e.bad.length && !compact ? [{ id: e.bad[0][0], why: `wins only ${e.bad[0][1]}% against it` }] : [];
  const strength = STYLE_STRENGTH[id];
  return (
    <div className={`se${compact ? " se-compact" : ""}`}>
      <dl className="se-lines">
        <dt>Hunts</dt>
        <dd>{hunts.length ? hunts.map((h, i) => <span key={h.attr}>{i ? "; " : ""}<b>{WEAK_WORD[h.attr]}</b>{compact ? "" : `: ${h.how}`}</span>) : <span className="dim">Nothing in particular: an all-round style</span>}</dd>
        {fears.length > 0 && (
          <>
            <dt>Fears</dt>
            <dd>{fears.map((x, i) => <span key={x.id}>{i ? "; " : ""}<b>{shortStyle(x.id)}</b>{compact ? "" : `: ${x.why}`}</span>)}</dd>
          </>
        )}
      </dl>
      {e && !compact && (
        <div className="se-chart">
          <div>
            <div className="label">Good against</div>
            {e.good.length ? e.good.map(([o, v]) => <EdgeBar key={o} id={o} v={v} good />) : <p className="small dim se-none">No clear edge over any {KIND_NAMES[kind].toLowerCase()} style</p>}
          </div>
          <div>
            <div className="label">Struggles against</div>
            {e.bad.length ? e.bad.map(([o, v]) => <EdgeBar key={o} id={o} v={v} good={false} />) : <p className="small dim se-none">No {KIND_NAMES[kind].toLowerCase()} style has a clear edge over it</p>}
          </div>
        </div>
      )}
      {e && !compact && (
        <p className="tiny dim se-note">
          Measured: fighters with the same attributes and mastery, only the {KIND_NAMES[kind].toLowerCase()} style different.{strength !== undefined ? ` Against an average ${KIND_NAMES[kind].toLowerCase()} style: ${Math.round(strength)}%.` : ""}
        </p>
      )}
    </div>
  );
}

/** The attribute behind a weak spot, its name only when the words don't already say it. */
function attrNote(attr: AttrKey, of: Fighter): string {
  const name = ATTR_INFO[attr].name.toLowerCase();
  const v = Math.round(of.attrs[attr]);
  return (WEAK_WORD[attr] ?? "").toLowerCase().includes(name) ? `${v}` : `${name} ${v}`;
}

function HuntList({ list, of, empty }: { list: HuntOn[]; of: Fighter; empty: string }) {
  if (!list.length) return <p className="small dim" style={{ margin: "4px 0 0" }}>{empty}</p>;
  // One entry a weak spot: when two of the styles go after the same one, both say how under it.
  const spots: { attr: AttrKey; by: HuntOn[] }[] = [];
  for (const h of list) {
    const s = spots.find((x) => x.attr === h.attr);
    if (s) s.by.push(h);
    else spots.push({ attr: h.attr, by: [h] });
  }
  return (
    <ul className="mu-hunt">
      {spots.slice(0, 3).map(({ attr, by }) => (
        <li key={attr}>
          <b>{WEAK_WORD[attr]}</b> <span className="mu-val dim">{attrNote(attr, of)}</span>
          {by.map((h) => <span key={h.style} className="mu-how">{shortStyle(h.style)}: {h.how}</span>)}
        </li>
      ))}
    </ul>
  );
}

/** The matchup panel on Next Fight: the styles head to head, and the weak spots each side's styles hunt. */
export function MatchupPanel({ me, opp }: { me: Fighter; opp: Fighter }) {
  const a: FighterStyle = fightStyle(me);
  const b: FighterStyle = fightStyle(opp);
  const rows = STYLE_KINDS.map((k: StyleKind) => {
    const x = slotOf(a, k).id;
    const y = slotOf(b, k).id;
    const v = x === y ? 50 : STYLE_VS[x]?.[y];
    const counter = COUNTERS.find((c) => (c.a === x && c.b === y) || (c.a === y && c.b === x));
    return { k, x, y, v, counter };
  });
  const mine = huntsOn(a, opp.attrs);
  const theirs = huntsOn(b, me.attrs);
  return (
    <Panel title="The matchup" hint="The styles head to head, at equal attributes, and the weak spots each side's styles hunt">
      <div className="mu">
        {rows.map(({ k, x, y, v, counter }) => (
          <div key={k} className="mu-row">
            <div className="mu-names">
              <b title={FIGHT_STYLES[x].name}>{shortStyle(x)}</b>
              <span className="label">{KIND_NAMES[k]}</span>
              <b title={FIGHT_STYLES[y].name}>{shortStyle(y)}</b>
            </div>
            {v !== undefined ? (
              <div className="mu-split" role="img" aria-label={`${shortStyle(x)} wins ${v}% against ${shortStyle(y)} at equal attributes`}>
                <span className="num">{v}%</span>
                <span className="mu-bar" aria-hidden="true"><i style={{ width: `${v}%` }} /></span>
                <span className="num">{100 - v}%</span>
              </div>
            ) : (
              <div className="mu-split"><span className="small dim mu-none">{x === y ? "The same style: even" : "Not measured"}</span></div>
            )}
            {counter && <p className="mu-why"><b className={`mu-tag ${counter.a === x ? "g" : "b"}`}>{counter.a === x ? "Your edge" : "Their edge"}</b> {counter.why.charAt(0).toUpperCase() + counter.why.slice(1)}.</p>}
          </div>
        ))}
      </div>
      <div className="mu-cols">
        <div>
          <div className="label">You hunt</div>
          <HuntList list={mine} of={opp} empty={`No weak spot your styles go after: ${opp.surname} has nothing low there.`} />
        </div>
        <div>
          <div className="label">{opp.surname} hunts</div>
          <HuntList list={theirs} of={me} empty={`Nothing: ${opp.surname}'s styles find no weak spot in ${me.surname}.`} />
        </div>
      </div>
      {(mine.length > 0 || theirs.length > 0) && <p className="tiny dim" style={{ margin: "10px 0 0" }}>Suggest in the game plan goes after the top of your list and covers the top of {opp.surname}'s.</p>}
    </Panel>
  );
}
