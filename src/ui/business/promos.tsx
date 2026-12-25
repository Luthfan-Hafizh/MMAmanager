// The promotions, one row each: how its matchmaker sees the fighter, what it would pay, the chance of a
// yes to a pitch and the last answer, with the call at the end of the row. Under them, what has moved the
// matchmakers lately and the pitches made. Beside it: a main event at home, and the road to the UFC.

import { useState } from "react";
import { wordsFor } from "../../career/clientwords";
import { askHome, canAskHome, homeOutlook, homePlace, mayHeadline } from "../../career/homenight";
import { ufcRoad, valueOf } from "../../career/offers";
import { atFightWeek, nextPitchDay, pitchesOf, pitchTargets } from "../../career/pitching";
import { rapport, rapportLabel, rapportTone } from "../../career/promoter";
import { fmtDate } from "../../core/time";
import { money, plural } from "../../core/util";
import { countryOf, landOf } from "../../data/countries";
import { brandOn, PROMOTIONS, the, The, TIER_RANK, type PromoId } from "../../data/promotions";
import type { Fighter, PitchAskKind, World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { Panel, PromoBadge } from "../components";
import { FavourChip } from "../decline";
import { AuctionModal, firstRead, PitchModal, pitchAnswer, PitchTimeline, pitchTone } from "../pitch";

/** Everybody worth a row: who can be called, who has an opinion of the fighter, and the two at the top. */
export function promosFor(w: World, f: Fighter): PromoId[] {
  const seen = Object.keys(w.career.fc[f.id]?.rapport ?? {}) as PromoId[];
  const list = new Set<PromoId>([...pitchTargets(w, f), ...seen, ...(f.amateur ? [] : (["ufc", "pfl"] as PromoId[]))]);
  if (f.promo) list.add(f.promo);
  return [...list]
    .filter((p) => PROMOTIONS[p].tier !== "amateur" && PROMOTIONS[p].divisions.includes(f.div))
    .sort((a, b) => Number(b === f.promo) - Number(a === f.promo) || TIER_RANK[PROMOTIONS[b].tier] - TIER_RANK[PROMOTIONS[a].tier] || PROMOTIONS[b].prestige - PROMOTIONS[a].prestige);
}

/** What the terms with the fighter's own promotion change, in a sentence or two. */
function meaning(r: number): string {
  return r >= 65
    ? "Good terms: the next offer comes sooner after a no, short-notice calls come to you first, and a new deal opens up to 6% higher."
    : r >= 45
    ? "Fair terms: nothing for or against you yet. Taking fights, stepping in on short notice and winning build it; weak excuses, missed weight and unanswered offers wear it down."
    : r >= 30
    ? "Strained: a longer wait after a no, fewer short-notice calls, and a new deal opens lower."
    : "Poor terms: you're left off some cards, the phone rarely rings, and a new deal opens up to 8% lower.";
}

export function PromosPanel({ w, f }: { w: World; f: Fighter }) {
  const [open, setOpen] = useState<{ promo: PromoId; ask?: PitchAskKind } | null>(null);
  const [auction, setAuction] = useState(false);
  const say = wordsFor(w, f);
  const manager = w.career.mode === "manager";
  const caller = manager || !!w.career.fc[f.id]?.manager;
  const targets = pitchTargets(w, f);
  const log = pitchesOf(w, f);
  const moved = (w.career.fc[f.id]?.rapportLog ?? []).slice(0, 6);
  const week = atFightWeek(w);
  const rows = promosFor(w, f);
  const war = manager && (!f.contract || f.contract.left <= 1) && targets.filter((t) => t !== f.promo).length >= 2;
  const here = f.promo && PROMOTIONS[f.promo].tier !== "amateur" ? rapport(w, f.id, f.promo) : null;
  const most = Math.max(1, ...rows.map((p) => valueOf(w, f, p)));
  const reads = new Map(rows.filter((p) => caller && targets.includes(p)).map((p) => [p, firstRead(w, f, p).read] as const));
  // One reason that shuts every other door is said once, under the rows.
  const shut = [...reads].filter(([p]) => p !== f.promo).map(([, r]) => r.blocked);
  const same = shut.length > 1 && shut[0] && shut.every((x) => x === shut[0]) ? shut[0] : null;
  if (!rows.length) return null;
  return (
    <Panel
      title="The promotions"
      hint={week ? `International Fight Week: ${plural(w.career.ifw!.meetings, "meeting")} left` : say("How they see you, what they'd pay, and who'd take a call")}
      acts={war ? <button className="btn sm" onClick={() => setAuction(true)}>Start a bidding war</button> : undefined}
      className={week ? "pitch-fw" : undefined}
    >
      <ul className="bd-ps">
        {rows.map((p) => {
          const own = f.promo === p;
          const r = rapport(w, f.id, p);
          const known = own || !!w.career.fc[f.id]?.rapport?.[p];
          const pay = valueOf(w, f, p);
          const read = reads.get(p) ?? null;
          const next = nextPitchDay(w, f, p);
          const last = log.find((e) => e.promo === p);
          const pct = read ? Math.round(read.p * 100) : 0;
          return (
            <li key={p} className={own ? "own" : undefined}>
              <div className="bd-p">
                <PromoBadge p={p} />
                <div>
                  <b>{PROMOTIONS[p].name}</b>
                  <span>{own ? say("Your promotion") : read && !(same && read.blocked) ? read.blocked ?? read.yes : caller && !read ? "Not taking calls about this fighter" : PROMOTIONS[p].tier === "major" ? "The biggest stage" : PROMOTIONS[p].tier === "league" ? "The other big league" : "A show in the region"}</span>
                </div>
              </div>
              <div className="bd-t">
                <span>Terms</span>
                <b className={known ? rapportTone(r) ?? "" : "none"}>{known ? rapportLabel(r) : "No history"}</b>
                <i aria-hidden="true"><s style={{ width: `${known ? r : 0}%` }} className={rapportTone(r) ?? ""} /></i>
              </div>
              <div className="bd-v">
                <span>Would pay to show</span>
                <b>{money(pay)}</b>
                <i aria-hidden="true"><s style={{ width: `${Math.max(3, Math.round((pay / most) * 100))}%` }} /></i>
              </div>
              <div className="bd-c">
                <span>{own ? "The matchmakers" : "A pitch"}</span>
                {!read ? <b className="none">{caller ? "No" : "Nobody to call"}</b> : own ? <b>Take requests</b> : read.blocked ? <b className="none">{next ? `From ${fmtDate(next, { year: false })}` : "Not now"}</b> : <b className={`pct ${pitchTone(read.p)}`}>{pct}%</b>}
                <small>{last ? <span title={last.note}>{pitchAnswer(last).label}, {fmtDate(last.day, { year: false })}</span> : read && !own && !read.blocked ? "Never pitched" : ""}</small>
              </div>
              <div className="bd-a">
                {read && (own || !read.blocked || next) && (
                  <button className={`btn sm${!read.blocked && !own ? " primary" : ""}`} onClick={() => setOpen({ promo: p })}>
                    {own ? "Ask" : read.blocked ? "Look" : "Pitch"}
                  </button>
                )}
              </div>
              <FavourChip w={w} fighter={f.id} promo={p} block />
            </li>
          );
        })}
      </ul>
      {!caller && <p className="bd-foot">Nobody makes the calls without a manager. Hire one, below, and they'll pitch you to these promotions: a contract, the Contender Series, a card at home.</p>}
      {same && <p className="bd-foot">{same}</p>}
      {here !== null && <p className="bd-foot">{say(meaning(here))}</p>}
      {(moved.length > 0 || log.length > 0) && (
        <div className="bd-logs">
          {moved.length > 0 && (
            <div>
              <div className="label">What moved the matchmakers</div>
              <ul className="bd-log">
                {moved.map((e, i) => (
                  <li key={i}>
                    <b className={e.d < 0 ? "bad" : "good"}>{e.d > 0 ? `+${Math.max(1, Math.round(e.d))}` : `−${Math.max(1, Math.round(-e.d))}`}</b>
                    <span>{e.why}</span>
                    <small>{brandOn(e.promo, e.day).short}, {fmtDate(e.day, { year: false })}</small>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {log.length > 0 && <PitchTimeline w={w} log={log.slice(0, 6)} />}
        </div>
      )}
      {open && <PitchModal w={w} f={f} promo={open.promo} initial={open.ask} onClose={() => setOpen(null)} />}
      {auction && <AuctionModal w={w} f={f} onClose={() => setAuction(false)} />}
    </Panel>
  );
}

/** A main event at home (career/homenight.ts): where it would be, how the promotion would take it, and the ask. */
export function HomeNight({ w, f }: { w: World; f: Fighter }) {
  if (!f.promo || !mayHeadline(w, f)) return null;
  const place = homePlace(f, f.promo);
  if (!place) return null;
  const chk = canAskHome(w, f);
  const h = w.career.fc[f.id]?.homeNight;
  const agreed = h?.outcome === "yes" && h.ev && w.events[h.ev]?.status !== "done" && w.events[h.ev]?.day >= w.day;
  const look = chk.ok ? homeOutlook(w, f) : null;
  return (
    <Panel title={`A main event ${place.near ? "near home" : "at home"}`} hint={look ? <>How it looks: <b className={look.tone}>{look.word}</b></> : undefined}>
      <h4 className="bd-city">{place.city}{place.near ? "" : <span>{countryOf(place.country).name}</span>}</h4>
      {place.near && <p className="small">{The(f.promo)} isn't taking cards to {landOf(f.country)}: {place.city} is as close as it goes.</p>}
      {look && (
        <ul className="why-lines">
          {look.c.reasons.slice(0, 4).map((r) => (
            <li key={r.text} className={r.d > 0 ? "why-good" : "why-bad"}><span className="why-mark" aria-hidden="true">{r.d > 0 ? "+" : "−"}</span><span>{r.text}</span></li>
          ))}
        </ul>
      )}
      {chk.ok ? (
        <button type="button" className="btn primary" onClick={() => { toast(askHome(w, f), "good"); changed(); }}>Ask {the(f.promo)} to headline there</button>
      ) : (
        <p className={`small ${agreed ? "good" : "dim"}`}>{chk.why}</p>
      )}
    </Panel>
  );
}

/** What the UFC looks for and where the fighter stands: nothing hidden about how to get there. */
export function UfcRoad({ w, f }: { w: World; f: Fighter }) {
  const road = ufcRoad(w, f);
  if (!road) return null;
  return (
    <Panel title="Road to the UFC" hint="What it looks for">
      {road.map((line, i) => <p key={i} className={i === road.length - 1 ? "bd-last" : "small"}>{line}</p>)}
    </Panel>
  );
}
