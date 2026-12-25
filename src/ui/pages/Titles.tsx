// Title history. The stage says whose belt it is and what its line has been; under it the reigns on
// one line of years (world/beltline.tsx), and each of them in the table: how it began, how it ended,
// the interim belts and the defences. The UFC's BMF title has a page of its own.

import { Fragment } from "react";
import { durationText, fmtDate, fmtMonth, ymd } from "../../core/time";
import { lowerStart, plural } from "../../core/util";
import { DIVISIONS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, PROMO_IDS, type PromoId, realShort, MVP_DAY } from "../../data/promotions";
import type { Reign, World } from "../../model/types";
import { fullName } from "../../world/core";
import { isBeltFight, stripDeadline } from "../../world/belts";
import { reignOver } from "../../world/titles";
import { useWorld } from "../../state/store";
import { LINEAGES, pastDate, pastOf, useLineage, type PastReign, type Season } from "../../state/lineage";
import { go, Link, useVisit } from "../router";
import { Empty } from "../components";
import { Fig } from "../art";
import { Stage } from "../stage";
import { BeltLine, type BeltSpan } from "../world/beltline";
import { DivRow, PromoTabs, divPicks } from "../world/divs";

const HOW: Record<string, string> = { won: "Won it", vacant: "Won the vacant title", promoted: "Promoted from interim", interim: "Won the interim title", inaugural: "Won the inaugural title", awarded: "Awarded the inaugural title" };
/** Real reigns shown before "Show all". */
const PAST_SHOWN = 10;

export function Titles({ promo, div }: { promo?: string; div?: string }) {
  const w = useWorld();
  const ranked = PROMO_IDS.filter((p) => PROMOTIONS[p].rankSize > 0);
  const pid = (promo && ranked.includes(promo as PromoId) ? promo : "ufc") as PromoId;
  const p = PROMOTIONS[pid];
  const bmf = pid === "ufc" && div === "bmf";
  const own = w.career.fighters.map((id) => w.fighters[id]).find((f) => f?.promo === pid && p.divisions.includes(f.div));
  const d = (div && p.divisions.includes(div as DivisionId) ? div : own?.div ?? p.divisions[0]) as DivisionId;
  const tabs = <PromoTabs list={ranked} value={pid} to={(x) => `/titles/${x}`} />;
  return (
    <>
      {bmf ? <BmfStage w={w} tabs={tabs} /> : <LineStage key={`${pid}-${d}`} w={w} promo={pid} d={d} tabs={tabs} />}
      <div className="wrap page-body rn">
        <DivRow value={bmf ? "bmf" : d} onPick={(id) => go(`/titles/${pid}/${id}`)} picks={[...divPicks(p.divisions), ...(pid === "ufc" ? [{ id: "bmf", label: "BMF", name: "The BMF title", gold: true }] : [])]} />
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

const surname = (name: string) => name.replace(/ (?:Jr\.?|Sr\.?|I{2,3})$/, "").split(" ").slice(1).join(" ") || name;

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

/** Whose belt it is now, and the line behind it in figures: since when, how many champions, the most defences, the longest reign. */
function LineStage({ w, promo, d, tabs }: { w: World; promo: PromoId; d: DivisionId; tabs: React.ReactNode }) {
  const lin = useLineage();
  const past: PastReign[] = hasPast(w, promo) ? pastOf(lin, promo, d) : [];
  const ps = w.promos[promo];
  const mine = ps.reigns.filter((r) => r.div === d && !r.interim);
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
  const champ = ps.champs[d] ? w.fighters[ps.champs[d]!] : null;
  const ic = ps.interim[d] ? w.fighters[ps.interim[d]!] : null;
  const deadline = champ && (ic || (champ.injury && champ.injury.until > w.day)) ? stripDeadline(w, promo, d) : null;
  const reign = champ ? [...mine].reverse().find((r) => r.fighter === champ.id && r.lost === undefined) : undefined;
  const most = [...rows].sort((a, b) => b.d - a.d)[0];
  const longest = [...rows].sort((a, b) => b.days - a.days)[0];
  const first = past.length ? past[past.length - 1] : null;
  return (
    <Stage
      className="rn-stage"
      tabs={tabs}
      eyebrow={<><span className="tag gold">Title history</span><span>{PROMOTIONS[promo].name}</span></>}
      first={PROMOTIONS[promo].short}
      title={`${DIVISIONS[d].name} title`}
      say={
        <>
          {champ ? <><Link to={`/fighter/${champ.id}`}>{fullName(champ)}</Link> {!reign ? "holds it" : w.day - reign.won < 7 ? "has just won it" : `has held it for ${durationText(w.day - reign.won)}`}{reign?.defenses ? `, with ${plural(reign.defenses, "defence")}` : ""}.</> : "Nobody holds it now."}
          {ic ? <> <Link to={`/fighter/${ic.id}`}>{fullName(ic)}</Link> has the interim belt.</> : null}
          {deadline ? ` The champion is out, and the belt is at risk from ${fmtDate(deadline)}.` : ""}
        </>
      }
      figs={rows.length > 1 && (
        <>
          {first && <Fig n={first.w.slice(0, 4)} k={<>The first champion: {first.n}</>} />}
          <Fig n={names.size} k={`Undisputed champions, in ${plural(rows.length, "reign")}`} />
          {most.d > 0 && <Fig n={most.d} k={`The most defences in one reign: ${most.name}`} tone="gold" />}
          {longest.days > 0 && <Fig n={durationText(longest.days)} k={`The longest reign: ${longest.name}`} />}
        </>
      )}
    />
  );
}

const yearAt = (day: number) => {
  const t = ymd(day);
  return t.y + (t.m + t.d / 31) / 12;
};
const yearIn = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return y + (m - 1 + (d || 15) / 31) / 12;
};

function PastRow({ w, r, beat }: { w: World; r: PastReign; beat?: string }) {
  const f = r.id ? w.fighters[r.id] : undefined;
  const reason = reasonOf(r.why);
  return (
    <tr className="past">
      <td>{f ? <Link to={`/fighter/${f.id}`}><b>{fullName(f)}</b></Link> : <b>{r.n}</b>}</td>
      <td data-k="Belt">{r.i ? <span className="badge">Interim</span> : <span className="badge gold">Undisputed</span>}</td>
      <td data-k="Won" className="nowrap">{pastDate(r.w)}</td>
      <td data-k="How" className="small">
        {howText(r.how, r.vs ?? beat)}
        {r.ev ? <div className="tiny dim">{r.ev}{r.at ? ` · ${r.at}` : ""}</div> : null}
      </td>
      <td data-k="Until" className="nowrap">{r.u ? pastDate(r.u) : "—"}</td>
      <td data-k="How it ended" className={`small${r.e === "stripped" ? " bad" : ""}`} title={r.why}>
        {reignOver(r.e)}
        {reason ? <div className="tiny dim why">{reason}</div> : null}
      </td>
      <td data-k="Defences" className="c"><b className="num">{r.d}</b></td>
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
    <div className="panel" style={{ marginTop: 36 }}>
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
  const [all, setAll] = useVisit(`titles.all:${promo}:${d}`, false);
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
  const spans: BeltSpan[] = [
    ...past.map((r, i): BeltSpan => ({
      key: `p${i}`,
      short: surname(r.n),
      name: r.id && w.fighters[r.id] ? <Link to={`/fighter/${r.id}`}>{r.n}</Link> : r.n,
      plain: r.n,
      from: yearIn(r.w),
      to: r.u ? yearIn(r.u) : yearAt(w.start),
      interim: !!r.i,
      defences: r.d,
      dates: `${pastDate(r.w)}${r.u ? ` to ${pastDate(r.u)}` : ""}`,
      how: `${howText(r.how, r.vs ?? pastBeat[i])}${r.e ? `, ${lowerStart(reignOver(r.e))}` : ""}`,
    })),
    ...reigns.map((r, i): BeltSpan => {
      const f = w.fighters[r.fighter];
      return {
        key: `w${i}`,
        short: f?.surname ?? r.fighter,
        name: f ? <Link to={`/fighter/${f.id}`}>{fullName(f)}</Link> : r.fighter,
        plain: f ? fullName(f) : r.fighter,
        from: yearAt(r.won),
        to: yearAt(r.lost ?? w.day),
        now: r.lost === undefined,
        interim: !!r.interim,
        defences: r.defenses,
        dates: `${fmtDate(r.won)} ${r.lost === undefined ? "to today" : `to ${fmtDate(r.lost)}`}`,
        how: `${howText(r.how, beaten.get(`${r.won}:${r.fighter}`) ?? (r.won < w.start && !r.interim ? firstBeat : undefined))}${r.lost === undefined ? "" : `, ${lowerStart(reignOver(r.ended, r.div, r.to))}`}`,
      };
    }),
  ].sort((a, b) => a.from - b.from);
  return (
    <section>
      <BeltLine spans={spans} />
      <div className="panel">
        <div className="panel-h"><h3>Every reign</h3><span className="hint">{hasPast(w, promo) ? `The real lineage up to ${fmtMonth(w.start)}, then this world's` : "All of them in this world"}</span></div>
        {reigns.length === 0 && past.length === 0 ? (
          <Empty title="No reigns recorded yet">The first champion in this world will appear here.</Empty>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl cards reigns">
              <thead><tr><th>Champion</th><th>Belt</th><th>Won</th><th>How</th><th>Until</th><th>How it ended</th><th className="c">Defences</th></tr></thead>
              <tbody>
                {reigns.map((r: Reign, i) => {
                  const f = w.fighters[r.fighter];
                  const now = r.lost === undefined;
                  // The PFL's years, under its own name, once it has become MVP (newest reign first).
                  const era = promo === "pfl" && w.day >= MVP_DAY && r.won < MVP_DAY && (i === 0 || reigns[i - 1].won >= MVP_DAY);
                  return (
                    <Fragment key={i}>
                    {era ? (
                      <tr className="era">
                        <td colSpan={7}><b>Won as the PFL</b><span>Reigns that began before 1 January 2027, when the PFL became MVP. The belts carried over.</span></td>
                      </tr>
                    ) : null}
                    <tr className={now ? "hl" : ""}>
                      <td>{f ? <Link to={`/fighter/${f.id}`}><b>{fullName(f)}</b></Link> : r.fighter}</td>
                      <td data-k="Belt">{r.interim ? <span className="badge">Interim</span> : <span className="badge gold">Undisputed</span>}</td>
                      <td data-k="Won" className="nowrap">{fmtDate(r.won)}</td>
                      <td data-k="How" className="small">{howText(r.how, beaten.get(`${r.won}:${r.fighter}`) ?? (r.won < w.start && !r.interim ? firstBeat : undefined))}</td>
                      <td data-k="Until" className="nowrap">{now ? <b>Current</b> : fmtDate(r.lost!)}</td>
                      <td data-k="How it ended" className={`small${r.ended === "stripped" ? " bad" : ""}`}>{now ? "" : reignOver(r.ended, r.div, r.to)}</td>
                      <td data-k="Defences" className="c"><b className="num">{r.defenses}</b></td>
                    </tr>
                    </Fragment>
                  );
                })}
                {past.length > 0 ? (
                  <tr className="era">
                    <td colSpan={7}>
                      <b>Before this world</b>
                      <span>The real {realShort(promo)} lineage to {fmtMonth(w.start)}, from Wikipedia&apos;s {promo === "ksw" ? "article on KSW" : `list of ${realShort(promo)} champions`}</span>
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

/** The BMF belt's own stage. */
function BmfStage({ w, tabs }: { w: World; tabs: React.ReactNode }) {
  const bmf = w.promos.ufc.bmf;
  const holder = bmf?.holder ? w.fighters[bmf.holder] : null;
  const reigns = bmf?.reigns ?? [];
  const now = [...reigns].reverse().find((r) => r.lost === undefined);
  const most = [...reigns].sort((a, b) => b.defenses - a.defenses)[0];
  return (
    <Stage
      className="rn-stage"
      tabs={tabs}
      eyebrow={<><span className="tag bmf">BMF</span><span>UFC lightweight</span></>}
      first="The BMF title"
      title={holder ? <Link to={`/fighter/${holder.id}`}>{fullName(holder)}</Link> : "Vacant"}
      say="The Baddest Motherf*cker: a ceremonial belt for the most exciting names, first won by Jorge Masvidal at UFC 244. Defended about once a year, over five rounds; it has no rankings behind it and no bearing on the lightweight title."
      figs={
        <>
          <Fig n={reigns.length} k={reigns.length === 1 ? "Holder so far" : "Holders so far"} />
          {now && <Fig n={now.defenses} k={`${now.defenses === 1 ? "Defence" : "Defences"} since ${fmtDate(now.won)}`} />}
          {most && most.defenses > 0 && <Fig n={most.defenses} k={`The most defences: ${most.name}`} tone="gold" />}
        </>
      }
    />
  );
}

function BmfLineage({ w }: { w: World }) {
  const bmf = w.promos.ufc.bmf;
  const reigns = [...(bmf?.reigns ?? [])].reverse();
  return (
    <section>
      <div className="panel">
        <div className="panel-h"><h3>Every holder</h3></div>
        <div className="tbl-wrap">
          <table className="tbl cards reigns">
            <thead><tr><th>Holder</th><th>Won</th><th>Where</th><th>Until</th><th>How it ended</th><th className="c">Defences</th></tr></thead>
            <tbody>
              {reigns.map((r, i) => {
                const f = r.fighter ? w.fighters[r.fighter] : null;
                const now = r.lost === undefined;
                return (
                  <tr key={i} className={now ? "hl" : ""}>
                    <td>{f ? <Link to={`/fighter/${f.id}`}><b>{r.name}</b></Link> : <b>{r.name}</b>}</td>
                    <td data-k="Won" className="nowrap">{fmtDate(r.won)}</td>
                    <td data-k="Where" className="small">{r.at ?? ""}</td>
                    <td data-k="Until" className="nowrap">{now ? <b>Current</b> : fmtDate(r.lost!)}</td>
                    <td data-k="How it ended" className="small">{now ? "" : reignOver(r.ended)}</td>
                    <td data-k="Defences" className="c"><b className="num">{r.defenses}</b></td>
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
