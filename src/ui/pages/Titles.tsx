// Title history: the lineage of every belt, with the interim reigns, how each
// reign began and ended, and the defences; and the UFC's BMF title.

import { useState } from "react";
import { fmtDate, fmtMonth } from "../../core/time";
import { DIVISIONS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, PROMO_IDS, type PromoId } from "../../data/promotions";
import type { Reign, World } from "../../model/types";
import { fullName } from "../../world/core";
import { isBeltFight, stripDeadline } from "../../world/belts";
import { useWorld } from "../../state/store";
import { LINEAGES, pastDate, pastOf, useLineage, type PastReign, type Season } from "../../state/lineage";
import { go, Link } from "../router";
import { Empty, ScrollRow } from "../components";
import { Band } from "../art";

const HOW: Record<string, string> = { won: "Won it", vacant: "Won the vacant title", promoted: "Promoted from interim", interim: "Won the interim title", inaugural: "Won the inaugural title", awarded: "Awarded the inaugural title" };
/** Real reigns shown before "Show all". */
const PAST_SHOWN = 10;
const ENDED: Record<string, string> = { lost: "Lost it", vacated: "Vacated", stripped: "Stripped", retired: "Retired", moved: "Left the promotion", unified: "Unified", injury: "Vacated (injury)" };

export function Titles({ promo, div }: { promo?: string; div?: string }) {
  const w = useWorld();
  const ranked = PROMO_IDS.filter((p) => PROMOTIONS[p].rankSize > 0);
  const pid = (promo && ranked.includes(promo as PromoId) ? promo : "ufc") as PromoId;
  const p = PROMOTIONS[pid];
  const bmf = pid === "ufc" && div === "bmf";
  const d = (div && p.divisions.includes(div as DivisionId) ? div : p.divisions[0]) as DivisionId;
  return (
    <>
      <Band
        eyebrow="Lineage"
        title="Title history"
        sub={`${hasPast(w, pid) ? `Every reign since the first champion: the real lineage up to ${fmtMonth(w.start)}, then this world's.` : "Every reign in this world."} How each began and ended, interim belts and their defences, unifications and strippings.`}
        tabs={
          <ScrollRow className="tabs" active={pid} label="Promotions">
            {ranked.map((x) => (
              <button key={x} className={x === pid ? "on" : ""} onClick={() => go(`/titles/${x}`)}>{PROMOTIONS[x].short}</button>
            ))}
          </ScrollRow>
        }
      />
      <div className="wrap page-body">
        <div className="pills" role="tablist" aria-label="Weight classes">
          {p.divisions.map((x) => (
            <button key={x} role="tab" aria-selected={!bmf && x === d} className={`pill${!bmf && x === d ? " on" : ""}`} onClick={() => go(`/titles/${pid}/${x}`)}>{DIVISIONS[x].name.replace("Women's ", "W. ")}</button>
          ))}
          {pid === "ufc" && <button role="tab" aria-selected={bmf} className={`pill bmf${bmf ? " on" : ""}`} onClick={() => go("/titles/ufc/bmf")}>BMF</button>}
        </div>
        {bmf ? <BmfLineage w={w} /> : <Lineage key={`${pid}-${d}`} w={w} promo={pid} d={d} />}
      </div>
    </>
  );
}

/**
 * Whether the real reigns before the world belong on this belt's page: the UFC's and the PFL's
 * always, KSW's where the world began with its real champions (a career from before they were
 * in the game has champions of its own there, and the real list would contradict them).
 */
const hasPast = (w: World, promo: PromoId): boolean =>
  promo === "ufc" || promo === "pfl" || ((LINEAGES as readonly string[]).includes(promo) && w.promos[promo].reigns.some((r) => r.fighter.startsWith(`${promo}-`)));

/** How a reign began, naming who was beaten for it where that is known. */
function howText(how: string, beat: string | undefined): string {
  if (!beat) return HOW[how] ?? how;
  if (how === "won") return `Beat ${beat}`;
  if (how === "vacant") return `Won the vacant title vs ${beat}`;
  if (how === "interim") return `Won the interim title vs ${beat}`;
  if (how === "inaugural") return `Won the inaugural title vs ${beat}`;
  return HOW[how] ?? how;
}

/** Days between two lineage dates (a month-only date counts from its first day). */
const spanDays = (a: string, b: string) => Math.round((Date.parse(b.length === 7 ? `${b}-01` : b) - Date.parse(a)) / 86400000);

/** The note's reason, without the part the "How it ended" label already says. */
function reasonOf(why: string | undefined): string {
  if (!why) return "";
  const m = /\b(due to|after|when|citing|in order to|to move|to focus|to drop|for inactivity|for his|for her|because)\b(.*)$/i.exec(why);
  if (!m) return "";
  const t = `${m[1]}${m[2]}`.replace(/[.\s]+$/, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** The line in a few numbers: since when, how many champions, the most defences, the longest reign. */
function LineFacts({ w, promo, d, past }: { w: World; promo: PromoId; d: DivisionId; past: PastReign[] }) {
  const mine = w.promos[promo].reigns.filter((r) => r.div === d && !r.interim);
  const names = new Set<string>();
  const rows: { name: string; d: number; days: number }[] = [];
  for (const r of past) {
    if (r.i) continue;
    names.add(r.id ?? r.n);
    rows.push({ name: r.n, d: r.d, days: r.u ? spanDays(r.w, r.u) : 0 });
  }
  for (const r of mine) {
    const f = w.fighters[r.fighter];
    names.add(r.fighter);
    rows.push({ name: f ? fullName(f) : r.fighter, d: r.defenses, days: (r.lost ?? w.day) - r.won });
  }
  if (rows.length < 2) return null;
  const most = [...rows].sort((a, b) => b.d - a.d)[0];
  const longest = [...rows].sort((a, b) => b.days - a.days)[0];
  const first = past.length ? past[past.length - 1] : null;
  return (
    <div className="line-facts">
      {first ? <div><div className="n">{first.w.slice(0, 4)}</div><div className="k">The first champion</div><div className="s">{first.n}</div></div> : null}
      <div><div className="n">{names.size}</div><div className="k">Undisputed champions</div><div className="s">{rows.length} reigns in all</div></div>
      {most.d > 0 ? <div><div className="n">{most.d}</div><div className="k">Most defences in one reign</div><div className="s">{most.name}</div></div> : null}
      {longest.days > 0 ? <div><div className="n">{longest.days.toLocaleString("en-US")}</div><div className="k">Days: the longest reign</div><div className="s">{longest.name}</div></div> : null}
    </div>
  );
}

function PastRow({ w, r, beat }: { w: World; r: PastReign; beat?: string }) {
  const f = r.id ? w.fighters[r.id] : undefined;
  const reason = reasonOf(r.why);
  return (
    <tr className="past">
      <td>{f ? <Link to={`/fighter/${f.id}`}><b>{fullName(f)}</b></Link> : <b>{r.n}</b>}</td>
      <td>{r.i ? <span className="badge">Interim</span> : <span className="badge gold">Undisputed</span>}</td>
      <td className="nowrap">{pastDate(r.w)}</td>
      <td className="small">
        {howText(r.how, r.vs ?? beat)}
        {r.ev ? <div className="tiny dim">{r.ev}{r.at ? ` · ${r.at}` : ""}</div> : null}
      </td>
      <td className="nowrap">{r.u ? pastDate(r.u) : "—"}</td>
      <td className={`small${r.e === "stripped" ? " bad" : ""}`} title={r.why}>
        {ENDED[r.e ?? ""] ?? ""}
        {reason ? <div className="tiny dim why">{reason}</div> : null}
      </td>
      <td className="c"><b className="num">{r.d}</b></td>
    </tr>
  );
}

function Seasons({ w, list }: { w: World; list: Season[] }) {
  const years = list.map((s) => s.y);
  const who = (name: string, id?: string) => {
    const f = id ? w.fighters[id] : undefined;
    return f ? <Link to={`/fighter/${f.id}`}>{fullName(f)}</Link> : name;
  };
  return (
    <div className="panel" style={{ marginTop: 16 }}>
      <div className="panel-h"><h3>Season champions</h3><span className="hint">Before its belts the PFL crowned a champion at the end of each season, {Math.min(...years)} to {Math.max(...years)}</span></div>
      <div className="tbl-wrap">
        <table className="tbl compact">
          <thead><tr><th>Season</th><th>Champion</th><th>Runner-up</th><th>Final</th></tr></thead>
          <tbody>
            {list.map((s, i) => (
              <tr key={i}>
                <td><b className="num">{s.y}</b></td>
                <td><b>{who(s.n, s.id)}</b></td>
                <td className="small">{s.ru ? who(s.ru, s.rid) : "—"}</td>
                <td className="small dim nowrap">{s.ev} · {pastDate(s.w)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Lineage({ w, promo, d }: { w: World; promo: PromoId; d: DivisionId }) {
  const ps = w.promos[promo];
  const lin = useLineage();
  const past: PastReign[] = hasPast(w, promo) ? pastOf(lin, promo, d) : [];
  const seasons = promo === "pfl" ? lin?.seasons?.[d] ?? [] : [];
  const [all, setAll] = useState(false);
  const shown = all ? past : past.slice(0, PAST_SHOWN);
  const reigns = ps.reigns.filter((r) => r.div === d).sort((a, b) => b.won - a.won);
  // Who each reign's first fight beat: this world's title fights, and for a real reign won
  // from the champion, the champion before it (the list's previous reign, lost that night).
  const beaten = new Map<string, string>();
  for (const b of Object.values(w.bouts)) {
    if (b.promo !== promo || b.div !== d || b.status !== "done" || !b.res?.winner || !isBeltFight(b)) continue;
    const win = b.res.winner === "a" ? b.a : b.b;
    const lose = w.fighters[b.res.winner === "a" ? b.b : b.a];
    if (lose) beaten.set(`${b.day}:${win}`, fullName(lose));
  }
  const pastBeat = past.map((r, i) => {
    if (r.i || r.how !== "won") return undefined;
    const before = past.slice(i + 1).find((x) => !x.i);
    return before && before.e === "lost" ? before.n : undefined;
  });
  const latest = past.find((x) => !x.i);
  const firstBeat = latest && latest.e === "lost" ? latest.n : undefined;
  const champ = ps.champs[d] ? w.fighters[ps.champs[d]!] : null;
  const ic = ps.interim[d] ? w.fighters[ps.interim[d]!] : null;
  const deadline = champ && (ic || (champ.injury && champ.injury.until > w.day)) ? stripDeadline(w, promo, d) : null;
  return (
    <section className="sec">
      <div className="sec-h">
        <h2>{PROMOTIONS[promo].short} {DIVISIONS[d].name}</h2>
        <span className="hint">
          {champ ? <>Champion: <Link to={`/fighter/${champ.id}`}>{fullName(champ)}</Link></> : "Vacant"}
          {ic ? <> · Interim: <Link to={`/fighter/${ic.id}`}>{fullName(ic)}</Link></> : null}
          {deadline ? <> · champion out: the belt is at risk from {fmtDate(deadline)}</> : null}
        </span>
      </div>
      <LineFacts w={w} promo={promo} d={d} past={past} />
      <div className="panel">
        {reigns.length === 0 && past.length === 0 ? (
          <Empty title="No reigns recorded yet">The first champion in this world will appear here.</Empty>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Champion</th><th>Belt</th><th>Won</th><th>How</th><th>Until</th><th>How it ended</th><th className="c">Defences</th></tr></thead>
              <tbody>
                {reigns.map((r: Reign, i) => {
                  const f = w.fighters[r.fighter];
                  const now = r.lost === undefined;
                  return (
                    <tr key={i} className={now ? "hl" : ""}>
                      <td>{f ? <Link to={`/fighter/${f.id}`}><b>{fullName(f)}</b></Link> : r.fighter}</td>
                      <td>{r.interim ? <span className="badge">Interim</span> : <span className="badge gold">Undisputed</span>}</td>
                      <td className="nowrap">{fmtDate(r.won)}</td>
                      <td className="small">{howText(r.how, beaten.get(`${r.won}:${r.fighter}`) ?? (r.won < w.start && !r.interim ? firstBeat : undefined))}</td>
                      <td className="nowrap">{now ? <b>Current</b> : fmtDate(r.lost!)}</td>
                      <td className={`small${r.ended === "stripped" ? " bad" : ""}`}>{now ? "" : ENDED[r.ended ?? ""] ?? r.ended ?? ""}</td>
                      <td className="c"><b className="num">{r.defenses}</b></td>
                    </tr>
                  );
                })}
                {past.length > 0 ? (
                  <tr className="era">
                    <td colSpan={7}>
                      <b>Before this world</b>
                      <span>The real {PROMOTIONS[promo].short} lineage to {fmtMonth(w.start)}, from Wikipedia&apos;s {promo === "ksw" ? "article on KSW" : `list of ${PROMOTIONS[promo].short} champions`}</span>
                    </td>
                  </tr>
                ) : null}
                {shown.map((r, i) => <PastRow key={`p${i}`} w={w} r={r} beat={pastBeat[i]} />)}
              </tbody>
            </table>
          </div>
        )}
        {past.length > PAST_SHOWN ? (
          <div className="tbl-pager">
            <span className="small dim">{all ? `All ${past.length} reigns before this world` : `The latest ${PAST_SHOWN} of ${past.length} reigns before this world`}</span>
            <button className="btn sm" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all, back to ${past[past.length - 1].w.slice(0, 4)}`}</button>
          </div>
        ) : null}
      </div>
      {seasons.length ? <Seasons w={w} list={seasons} /> : null}
    </section>
  );
}

function BmfLineage({ w }: { w: World }) {
  const bmf = w.promos.ufc.bmf;
  const reigns = [...(bmf?.reigns ?? [])].reverse();
  const holder = bmf?.holder ? w.fighters[bmf.holder] : null;
  return (
    <section className="sec">
      <div className="bmf-card big">
        <div>
          <div className="label">The BMF title · UFC lightweight</div>
          <div className="bmf-name">{holder ? <Link to={`/fighter/${holder.id}`}>{fullName(holder)}</Link> : "Vacant"}</div>
          <div className="small">The Baddest Motherf*cker: a ceremonial belt for the most exciting names, first won by Jorge Masvidal at UFC 244. Defended about once a year, over five rounds; it has no rankings behind it and no bearing on the lightweight title.</div>
        </div>
        <span className="bmf-mark" aria-hidden="true">BMF</span>
      </div>
      <div className="panel" style={{ marginTop: 16 }}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>BMF</th><th>Won</th><th>Where</th><th>Until</th><th>How it ended</th><th className="c">Defences</th></tr></thead>
            <tbody>
              {reigns.map((r, i) => {
                const f = r.fighter ? w.fighters[r.fighter] : null;
                const now = r.lost === undefined;
                return (
                  <tr key={i} className={now ? "hl" : ""}>
                    <td>{f ? <Link to={`/fighter/${f.id}`}><b>{r.name}</b></Link> : <b>{r.name}</b>}</td>
                    <td className="nowrap">{fmtDate(r.won)}</td>
                    <td className="small">{r.at ?? ""}</td>
                    <td className="nowrap">{now ? <b>Current</b> : fmtDate(r.lost!)}</td>
                    <td className="small">{now ? "" : ENDED[r.ended ?? ""] ?? ""}</td>
                    <td className="c"><b className="num">{r.defenses}</b></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
