// The rivalries, the hottest first: how hot, what it's worth, how it stands in the cage, and the whole
// story of it, the latest on top.

import { heatOf, heatPays, pastRivalsOf, rivalsOf, seriesName, seriesOf } from "../../career/rivals";
import { calloutCheck, makePeace } from "../../career/social";
import { wordsFor } from "../../career/clientwords";
import { fmtDate } from "../../core/time";
import { lowerStart } from "../../core/util";
import { methodPhrase, roundWords } from "../../engine/sim";
import type { Fighter, Rivalry, World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { isTitleKind } from "../../world/belts";
import { Empty, FighterLink, Panel } from "../components";
import { Link, useVisit } from "../router";

/** What the next one would be, when there's a reason for it. */
function nextOne(w: World, f: Fighter, o: Fighter): string {
  const s = seriesOf(w, f.id, o.id);
  const next = f.booked ? w.bouts[f.booked] : null;
  const name = seriesName(s.fights.length, s.w === s.l);
  if (next && !next.pending && (next.a === o.id || next.b === o.id)) return `${name ?? "The grudge match"} is booked for ${fmtDate(next.day, { year: false })}.`;
  if (!name || o.status !== "active") return "";
  const it = lowerStart(name);
  if (s.l > s.w) return `A loss to avenge: the matchmaker can make ${it} while the heat lasts.`;
  if (s.w === s.l) return `One apiece: ${it} is the fight the fans want.`;
  return `${o.surname}'s camp wants ${it}.`;
}

function Story({ w, f, o, r }: { w: World; f: Fighter; o: Fighter; r: Rivalry }) {
  const s = seriesOf(w, f.id, o.id);
  const lines = [
    ...r.notes.map((n) => ({ day: n.day, text: n.text, fight: "" })),
    ...s.fights.map(({ bout: b, won }) => ({
      day: b.day,
      fight: won === true ? "won" : won === false ? "lost" : "drew",
      text: `${won === true ? "Won" : won === false ? "Lost" : b.res!.method === "DRAW" ? "Drew" : "No contest"}${won !== null ? ` by ${methodPhrase(b.res!.method, b.res!.detail)}` : ""}${b.res!.method === "DEC" ? "" : `, ${roundWords(b.res!)}`}${isTitleKind(b.kind) ? ", for the title" : ""}`,
    })),
  ].sort((a, b) => b.day - a.day);
  return (
    <div className="md-story">
      <p className="md-story-h">Since {fmtDate(r.since)}. At its hottest {Math.round(r.peak ?? r.heat)}.</p>
      <ol>
        {lines.slice(0, 14).map((l, i) => (
          <li key={i} className={l.fight || undefined}><time>{fmtDate(l.day, { year: l.day < w.day - 330 })}</time><span>{l.text}</span></li>
        ))}
      </ol>
    </div>
  );
}

export function Rivalries({ w, f }: { w: World; f: Fighter }) {
  const list = rivalsOf(w, f).slice(0, 6);
  const past = pastRivalsOf(w, f).slice(0, 6);
  const [open, setOpen] = useVisit<string | null>(`media.rival:${f.id}`, list[0] && list[0].r.heat >= 30 ? list[0].f.id : null);
  const say = wordsFor(w, f);
  const row = (o: Fighter, r: Rivalry, cold: boolean) => {
    const s = seriesOf(w, f.id, o.id);
    const isOpen = open === o.id;
    const heat = heatOf(w, f.id, o.id);
    const ck = cold ? null : calloutCheck(w, f, o);
    const pays = heatPays(heat);
    const then = nextOne(w, f, o);
    return (
      <li key={o.id} className={cold ? "cold" : undefined}>
        <div className="md-r">
          <FighterLink w={w} id={o.id} rank short />
          {s.fights.length > 0 && <span className="md-score" title={say("Your record against them")}>{s.w}–{s.l}{s.d ? `–${s.d}` : ""}</span>}
          {!cold && <b className={heat >= 60 ? "hot" : undefined}>{heat}</b>}
        </div>
        {!cold && <div className={`md-heat${heat >= 60 ? " hot" : ""}`}><i style={{ width: `${heat}%` }} /></div>}
        <p>
          {then || (r.notes[0] ? `${r.notes[0].text}, ${fmtDate(r.notes[0].day, { year: false })}.` : cold ? `It cooled off after ${fmtDate(r.last)}.` : "")}
          {pays > 0 && !cold && o.status === "active" && o.promo === f.promo && !/booked for/.test(then) && ` A purse against ${o.surname} would be about ${Math.round(pays * 100)}% bigger.`}
        </p>
        <div className="md-r-a">
          <button className="textlink" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : o.id)}>{isOpen ? "Fold it" : "The whole story"}</button>
          {ck?.ok && <Link to={`/media/callout/${o.id}${w.career.fighters.length > 1 ? `/${f.id}` : ""}`} className="textlink">Say something</Link>}
          {!cold && <button className="textlink" title="Fifteen points of heat less, and the fans like it" onClick={() => { toast(makePeace(w, f, o)); changed(); }}>Make peace</button>}
        </div>
        {isOpen && <Story w={w} f={f} o={o} r={r} />}
      </li>
    );
  };
  return (
    <Panel title="Rivalries" hint="Heat sells fights, and from 30 it pays">
      {!list.length && !past.length && <Empty title="No bad blood yet">{say("Call someone out, or answer back when someone calls you out.")}</Empty>}
      {list.length > 0 && <ul className="md-rs">{list.map(({ f: o, r }) => row(o, r, false))}</ul>}
      {past.length > 0 && (
        <>
          <p className="label md-old">Old rivalries</p>
          <ul className="md-rs">{past.map(({ f: o, r }) => row(o, r, true))}</ul>
        </>
      )}
    </Panel>
  );
}
