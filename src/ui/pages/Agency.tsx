import { useMemo, useState } from "react";
import { ageYears, fmtDate, weeksText } from "../../core/time";
import { money } from "../../core/util";
import { REGIONS } from "../../data/countries";
import { DIVISIONS, DIVISION_IDS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, TIER_NAME, type PromoId, type Tier } from "../../data/promotions";
import { ovr } from "../../model/attributes";
import type { Fighter, OfferOrder, StaffRole, World } from "../../model/types";
import { OFFER_ORDERS, orderLabel, orderNote, orderOf, setOfferOrder } from "../../career/orders";
import { clientCapacity, dropClient, fireRole, hireRole, pitch, pitchChance, ROLES, rolesCost, scoutAccuracy } from "../../career/agency";
import { cantPromise, makePromise, openPromise, PROMISE, promisesOf, type PromiseKind } from "../../career/promises";
import { ties } from "../../career/promoter";
import { IFW_COST } from "../../career/ifw";
import { agencyById, agencyStable } from "../../world/agencies";
import { amRankLabel, bestMedal, medalTitle, prospectWatch } from "../../world/amateur";
import { fullName, rankLabel, recordText, withRng } from "../../world/core";
import { outlookRoom, potentialText } from "../../world/development";
import { pedigreeText } from "../../world/pedigree";
import { changed, toast, useWorld } from "../../state/store";
import { go } from "../router";
import { Bar, Empty, FighterLink, Form, Modal, Ovr, Panel, PromoBadge, StickyTools, Table, type Col, confirmBox } from "../components";
import { NeedsBoard } from "../pitch";
import { GuideMark } from "../guide";

export function Agency() {
  const w = useWorld();
  const a = w.career.agency;
  const [promising, setPromising] = useState<Fighter | null>(null);
  if (!a) return <Empty title="Not a manager career" />;
  const clients = w.career.fighters.map((id) => w.fighters[id]).filter(Boolean);
  const cols: Col<Fighter>[] = [
    {
      key: "n",
      label: "Client",
      render: (f) => (
        <>
          <FighterLink w={w} id={f.id} rank />
          <span className="sm-only tiny dim">{f.promo ? PROMOTIONS[f.promo].short : "Free"} · {DIVISIONS[f.div].short} · {f.amateur ? `${f.am.w}-${f.am.l} am` : recordText(f)} · {ageYears(f.birth, w.day)}</span>
        </>
      ),
      sort: (f) => f.surname,
    },
    { key: "p", label: "Promotion", wide: true, render: (f) => <PromoBadge p={f.promo} /> },
    { key: "d", label: "Division", wide: true, render: (f) => DIVISIONS[f.div].short },
    { key: "r", label: "Record", wide: true, render: (f) => (f.amateur ? `${f.am.w}-${f.am.l} am` : recordText(f)), align: "r", sort: (f) => f.rec.w },
    { key: "a", label: "Age", render: (f) => ageYears(f.birth, w.day), align: "r", sort: (f) => -f.birth, wide: true },
    { key: "f", label: "Form", wide: true, mid: true, render: (f) => <Form w={w} f={f} brief /> },
    { key: "n2", label: "Next", render: (f) => {
      const b = f.booked ? w.bouts[f.booked] : undefined;
      return b && !b.pending ? <span className="cl-next">{w.fighters[b.a === f.id ? b.b : b.a].surname}<span className="tiny dim">{weeksText(b.day - w.day)}</span></span> : "-";
    } },
    {
      key: "pr",
      label: "Promise",
      render: (f) => {
        const p = openPromise(w, f);
        return p ? (
          <span className="small" title={PROMISE[p.kind].label}>{PROMISE[p.kind].label.split(" within")[0].split(" in the")[0]} · <span className="dim">by {fmtDate(p.due, { year: false })}</span></span>
        ) : (
          <button className="btn sm ghost" onClick={(e) => { e.stopPropagation(); setPromising(f); }}>Make one</button>
        );
      },
    },
    {
      key: "or",
      label: "Offers",
      render: (f) => (
        <select
          className="input orders-sel"
          value={orderOf(w, f)}
          title={orderNote(w, f, orderOf(w, f))}
          aria-label={`Fight offers for ${fullName(f)}`}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => { toast(setOfferOrder(w, f, e.target.value as OfferOrder)); changed(); }}
        >
          {OFFER_ORDERS.map((o) => <option key={o} value={o}>{orderLabel(w, f, o)}</option>)}
        </select>
      ),
    },
    { key: "o", label: "Ovr", render: (f) => <Ovr v={ovr(f.attrs)} sm />, align: "c", sort: (f) => ovr(f.attrs) },
    { key: "x", label: "", render: (f) => <button className="btn sm danger" onClick={(e) => { e.stopPropagation(); void confirmBox({ title: "Release the client?", body: `${fullName(f)} leaves the agency: no more commission from the purses, and the contract the agency negotiated stays with the fighter.`, ok: "Release", danger: true }).then((yes) => { if (yes) { dropClient(w, f); changed(); } }); }}>Release</button> },
  ];
  const costs = a.staff * 3200 + rolesCost(a);
  return (
    <div className="grid">
      <div className="c12">
        <div className="stat-tiles">
          <div className="tile"><div className="k">Reputation</div><div className="v">{Math.round(a.rep)}</div><div className="s">grows with the stable's success</div></div>
          <div className="tile"><div className="k">Clients</div><div className="v">{clients.length} / {clientCapacity(w)}</div><div className="s">two more for each agent</div></div>
          <div className="tile"><div className="k">Staff</div><div className="v">{a.staff + Object.values(a.roles ?? {}).filter(Boolean).length}</div><div className="s">{money(costs)} a month</div></div>
          <div className="tile"><div className="k">Commission</div><div className="v">{a.cut}%</div><div className="s">of purses; 20% of sponsorship</div></div>
        </div>
      </div>
      <FightWeekCard w={w} />
      <div className="c12">
        <Panel title="Clients" className="clients-tbl" acts={<><button className="btn sm" onClick={() => { toast(hireStaff(w)); changed(); }}>Hire an agent</button><button className="btn sm primary" onClick={() => go("/scouting")}>Sign fighters</button></>} flush>
          {clients.length ? <Table cols={cols} rows={clients} rowKey={(f) => f.id} onRow={(f) => go(`/fighter/${f.id}`)} /> : <Empty title="No clients yet">Sign fighters on the Scouting page; the prospect watch lists the best amateurs anywhere.</Empty>}
        </Panel>
      </div>
      <div className="c7 stack">
        <Specialists w={w} />
        <NeedsBoard w={w} limit={8} />
      </div>
      <div className="c5 stack">
        <Ties w={w} />
        <Promises w={w} />
        <Rivals w={w} />
        <Panel title="Commission">
          <p className="muted">The cut you ask from new clients. Lower wins more signatures; most MMA managers take 10 to 20%.</p>
          <input type="range" min={8} max={25} value={a.cut} onChange={(e) => { a.cut = Number(e.target.value); changed(); }} aria-label="Commission" />
          <div className="spread small"><span>8%</span><b>{a.cut}%</b><span>25%</span></div>
        </Panel>
      </div>
      {promising && <PromiseModal w={w} f={promising} onClose={() => setPromising(null)} />}
    </div>
  );
}

function hireStaff(w: World): string {
  const a = w.career.agency;
  if (!a) return "";
  if (a.staff >= 6) return "The office is full.";
  a.staff++;
  return `Hired a new agent. Agents: ${a.staff}, each ${money(3200)} a month.`;
}

/** International Fight Week, when it is near or on. */
function FightWeekCard({ w }: { w: World }) {
  const i = w.career.ifw;
  if (!i || w.day > i.to + 3 || w.day < i.from - 45) return null;
  const on = w.day >= i.from && w.day <= i.to;
  return (
    <div className="c12">
      <div className={`ifw-card${on ? " on" : ""}`}>
        <div>
          <span className="label">International Fight Week · Las Vegas</span>
          <b>{fmtDate(i.from, { year: false })} to {fmtDate(i.to, { year: false })}</b>
          <span className="small">{i.going === undefined ? `The invitation is in the inbox: ${money(IFW_COST)} for the trip and three meetings with the matchmakers.` : i.going ? (on ? `On now: ${i.meetings} meeting${i.meetings === 1 ? "" : "s"} left. Pitch from a client's Contracts page: no wait between calls, better odds.` : "Booked: three meetings with the matchmakers that week.") : "Not this year."}</span>
        </div>
        <span className="ifw-mark" aria-hidden="true">IFW</span>
      </div>
    </div>
  );
}

/** Scout, matchmaking liaison, contract lawyer: hire, improve, let go. */
function Specialists({ w }: { w: World }) {
  const a = w.career.agency!;
  return (
    <Panel title="Specialists" hint="Three levels each">
      <div className="roles">
        {(Object.keys(ROLES) as StaffRole[]).map((r) => {
          const lvl = a.roles?.[r] ?? 0;
          return (
            <div key={r} className={`role${lvl ? " on" : ""}`}>
              <div className="role-top">
                <b>{ROLES[r].name}</b>
                <span className="role-lvl" aria-label={`Level ${lvl} of 3`}>{[1, 2, 3].map((k) => <i key={k} className={k <= lvl ? "on" : ""} />)}</span>
              </div>
              <p className="small dim">{ROLES[r].does}</p>
              <div className="row">
                <button className="btn sm" disabled={lvl >= 3} onClick={() => { toast(hireRole(w, r)); changed(); }}>{lvl ? `Level ${lvl + 1}: ${money(ROLES[r].cost * (lvl + 1))}/mo` : `Hire: ${money(ROLES[r].cost)}/mo`}</button>
                {lvl > 0 && <button className="btn sm ghost" onClick={() => { toast(fireRole(w, r)); changed(); }}>{lvl > 1 ? "Step down" : "Let go"}</button>}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

/** The agency's standing with each promotion's matchmakers. */
function Ties({ w }: { w: World }) {
  const list: PromoId[] = ["ufc", "pfl", ...(Object.keys(w.career.ties ?? {}) as PromoId[]).filter((p) => p !== "ufc" && p !== "pfl" && p !== "one")];
  return (
    <Panel title="With the matchmakers" hint="Clients who deliver and pitches that land build it">
      <div className="ties">
        {list.slice(0, 8).map((p) => {
          const t = ties(w, p);
          return (
            <div key={p} className="tie-row">
              <PromoBadge p={p} />
              <Bar v={t} thin kind={t >= 60 ? undefined : t >= 45 ? "gold" : "red"} />
              <b className="num">{Math.round(t)}</b>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function Promises({ w }: { w: World }) {
  const list = (w.career.promises ?? []).slice().reverse().slice(0, 8);
  return (
    <Panel title="Promises" hint="Kept, the client stays loyal; broken, they listen to other agencies" flush>
      {list.length === 0 ? (
        <Empty title="No promises made">Promise a client the UFC, a title shot or a busy year: it wins signatures and lifts a sulking fighter.</Empty>
      ) : (
        <div className="promises">
          {list.map((p) => {
            const f = w.fighters[p.fighter];
            return (
              <div key={p.id} className="promise">
                <span className={`st ${p.state === "kept" ? "good" : p.state === "broken" ? "bad" : "info"}`}>{p.state === "open" ? "Open" : p.state === "kept" ? "Kept" : "Broken"}</span>
                <span className="small"><b>{f ? fullName(f) : "A client"}</b>: {PROMISE[p.kind].label.toLowerCase()}</span>
                <span className="tiny dim">{p.state === "open" ? `by ${fmtDate(p.due, { year: false })}` : fmtDate(p.due, { year: false })}</span>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

function PromiseModal({ w, f, onClose }: { w: World; f: Fighter; onClose: () => void }) {
  const kinds = Object.keys(PROMISE) as PromiseKind[];
  return (
    <Modal title={`A promise to ${fullName(f)}`} onClose={onClose}>
      <p className="muted">One open promise per client. Kept, morale and loyalty go up; broken, the trust goes and other agencies get a hearing.</p>
      <div className="promise-picks">
        {kinds.map((k) => {
          const why = cantPromise(w, f, k);
          return (
            <button key={k} className="promise-pick" disabled={!!why} onClick={() => { toast(makePromise(w, f, k)); changed(); onClose(); }}>
              <b>{PROMISE[k].label}</b>
              <span className="tiny dim">{why ?? "Morale now, loyalty if kept"}</span>
            </button>
          );
        })}
      </div>
      {promisesOf(w, f).length > 0 && <p className="tiny dim">Before: {promisesOf(w, f).slice(0, 3).map((p) => `${PROMISE[p.kind].label.toLowerCase()} (${p.state})`).join("; ")}.</p>}
    </Modal>
  );
}

/** The other agencies. */
function Rivals({ w }: { w: World }) {
  const list = (w.agencies ?? []).map((a) => ({ a, st: agencyStable(w, a) })).sort((x, y) => y.a.rep - x.a.rep);
  if (!list.length) return null;
  return (
    <Panel title="Other agencies" hint="They sign the medallists and the unbeaten prospects first" flush>
      <table className="tbl compact">
        <thead><tr><th>Agency</th><th>Region</th><th className="c">Rep</th><th className="c">Fighters</th><th className="c">UFC/PFL</th></tr></thead>
        <tbody>
          {list.map(({ a, st }) => (
            <tr key={a.id}>
              <td><b>{a.name}</b></td>
              <td className="small dim">{REGIONS[a.region as keyof typeof REGIONS]?.name ?? a.region}</td>
              <td className="c"><b className="num">{a.rep}</b></td>
              <td className="c">{st.n}</td>
              <td className="c">{st.big}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

// ---------- Scouting ----------

type Pool = Tier | "all" | "free" | "released" | "amateur";
type ScoutTab = "all" | "watch";

export function Scouting() {
  const w = useWorld();
  const a = w.career.agency;
  const [tab, setTab] = useState<ScoutTab>("all");
  const [tier, setTier] = useState<Pool>("all");
  const [div, setDiv] = useState<DivisionId | "all">("all");
  const [pick, setPick] = useState<Fighter | null>(null);
  const acc = scoutAccuracy(w);
  const rows = useMemo(() => {
    if (tab === "watch") return prospectWatch(w, 50).map((x) => x.f).filter((f) => div === "all" || f.div === div);
    return Object.values(w.fighters).filter((f) => {
      if (f.status !== "active" || f.ctrl || (div !== "all" && f.div !== div)) return false;
      const t = f.promo ? PROMOTIONS[f.promo].tier : null;
      if (tier === "free") return !f.promo;
      if (tier === "released") return !f.promo && f.freeSince !== undefined && w.day - f.freeSince <= 45;
      if (tier === "amateur") return t === "amateur";
      if (tier === "all") return t !== "amateur";
      return t === tier;
    });
  }, [w, tab, tier, div, w.stamp]);
  if (!a) return <Empty title="Not a manager career" />;
  const cols: Col<Fighter>[] = [
    {
      key: "n",
      label: "Fighter",
      render: (f) => (
        <>
          <FighterLink w={w} id={f.id} rank />
          <span className="sm-only tiny dim">{f.promo ? PROMOTIONS[f.promo].short : "Free"} · {f.amateur ? `${f.am.w}-${f.am.l} am` : recordText(f)} · {ageYears(f.birth, w.day)} years old</span>
        </>
      ),
      sort: (f) => f.surname,
    },
    { key: "p", label: "Promotion", wide: true, render: (f) => (f.promo ? <PromoBadge p={f.promo} /> : <span className="st">Free{f.freeSince !== undefined && w.day - f.freeSince <= 45 ? " · new" : ""}</span>), sort: (f) => (f.promo ? PROMOTIONS[f.promo].prestige : 0) },
    { key: "d", label: "Div", render: (f) => DIVISIONS[f.div].short },
    { key: "r", label: "Record", wide: true, render: (f) => (f.amateur ? `${f.am.w}-${f.am.l} am` : recordText(f)), align: "r", sort: (f) => (f.amateur ? f.am.w - f.am.l : f.rec.w - f.rec.l) },
    { key: "a", label: "Age", wide: true, render: (f) => ageYears(f.birth, w.day), align: "r", sort: (f) => -f.birth },
    {
      key: "m",
      label: tab === "watch" ? "Standing" : "Honours",
      wide: true,
      render: (f) => {
        const m = bestMedal(f);
        const r = amRankLabel(w, f);
        return <span className="small">{m ? <span className={`medal-dot ${m.color}`} /> : null} {m ? medalTitle(m) : r ?? (f.pedigree ? pedigreeText(f.pedigree) : <span className="dim">-</span>)}</span>;
      },
    },
    { key: "pot", label: "Outlook", render: (f) => <span className="small">{potentialText(f, w.day, acc)}</span>, sort: (f) => outlookRoom(f, w.day), wide: true },
    { key: "ag", label: "Managed by", render: (f) => <span className="small dim">{agencyById(w, f.agent)?.name ?? "-"}</span>, wide: true },
    { key: "o", label: "Ovr", render: (f) => <Ovr v={ovr(f.attrs)} sm />, align: "c", sort: (f) => ovr(f.attrs) },
    { key: "c", label: "Interest", render: (f) => `${Math.round(pitchChance(w, f, a.cut).p * 100)}%`, align: "r", sort: (f) => pitchChance(w, f, a.cut).p },
  ];
  return (
    <div className="stack">
      <div className="scout-tabs seg" role="tablist">
        <button role="tab" aria-selected={tab === "all"} className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>Every fighter</button>
        <button role="tab" aria-selected={tab === "watch"} className={tab === "watch" ? "on" : ""} onClick={() => setTab("watch")}>Prospect watch: the 50 best amateurs</button>
      </div>
      <StickyTools>
        {tab === "all" && (
          <select className="input" value={tier} onChange={(e) => setTier(e.target.value as Pool)} aria-label="Level">
            <option value="all">Every pro level</option>
            {(["major", "league", "regional", "local"] as Tier[]).map((t) => <option key={t} value={t}>{TIER_NAME[t]}</option>)}
            <option value="amateur">Amateurs</option>
            <option value="free">Free agents</option>
            <option value="released">Released lately</option>
          </select>
        )}
        <select className="input" value={div} onChange={(e) => setDiv(e.target.value as DivisionId | "all")} aria-label="Weight class">
          <option value="all">All weight classes</option>
          {DIVISION_IDS.map((d) => <option key={d} value={d}>{DIVISIONS[d].name}</option>)}
        </select>
        <span className="small dim">{rows.length} fighters · {w.career.fighters.length} of {clientCapacity(w)} client places used{a.roles?.scout ? ` · your scout reads the outlooks (${Math.round(acc * 100)}% sure)` : ""}</span>
      </StickyTools>
      <GuideMark at="scout" value={[w.career.pitches.length, w.career.pitches[w.career.pitches.length - 1]?.fighter, w.career.fighters.length]}>
        <div className="panel">
          <Table cols={cols} rows={rows} rowKey={(f) => f.id} onRow={setPick} initial={tab === "watch" ? undefined : { key: "o" }} page={50} stick />
        </div>
      </GuideMark>
      {pick && <SignModal w={w} f={pick} onClose={() => setPick(null)} />}
    </div>
  );
}

function SignModal({ w, f, onClose }: { w: World; f: Fighter; onClose: () => void }) {
  const a = w.career.agency!;
  const [promise, setPromise] = useState<PromiseKind | "">("");
  const pc = pitchChance(w, f, a.cut, promise || undefined);
  const pct = Math.round(pc.p * 100);
  const rank = rankLabel(w, f);
  const am = amRankLabel(w, f);
  return (
    <Modal title={`Pitch to ${fullName(f)}`} onClose={onClose}>
      <div className="pitch-head">
        <div className="pitch-who">
          <span className="pitch-meta">
            <PromoBadge p={f.promo} />
            {rank && <span className="tag red">{rank === "C" ? "Champion" : rank}</span>}
            {am && <span className="st info">{am}</span>}
            <span>{DIVISIONS[f.div].name} · {f.amateur ? `${f.am.w}-${f.am.l} amateur` : recordText(f)} · {ageYears(f.birth, w.day)} years old</span>
          </span>
          <span className="small dim">{f.promo ? PROMOTIONS[f.promo].name : "Free agent"} · overall {ovr(f.attrs)} · {potentialText(f, w.day, scoutAccuracy(w)).toLowerCase()}</span>
        </div>
        <div className={`pitch-chance ${pct >= 50 ? "good" : pct >= 25 ? "fair" : "bad"}`}>
          <b>{pct}%</b>
          <span>Chance they sign at {a.cut}%</span>
        </div>
      </div>
      <div className="pitch-asks" role="radiogroup" aria-label="A promise">
        <button type="button" role="radio" aria-checked={promise === ""} className={`pa${promise === "" ? " on" : ""}`} onClick={() => setPromise("")}>No promise</button>
        {(Object.keys(PROMISE) as PromiseKind[]).map((k) => {
          const why = k === "title" && (!f.promo || PROMOTIONS[f.promo].rankSize === 0) ? "no belts there" : k === "ufc" && (f.promo === "ufc" || f.amateur) ? "not open" : k === "bigger" && (f.promo === "ufc" || f.promo === "pfl" || f.promo === "one") ? "nowhere bigger" : null;
          return (
            <button key={k} type="button" role="radio" aria-checked={promise === k} disabled={!!why} title={why ?? undefined} className={`pa${promise === k ? " on" : ""}`} onClick={() => setPromise(k)}>
              {PROMISE[k].label}
            </button>
          );
        })}
      </div>
      <ul className="pitch-why">
        {pc.why.map((x, i) => <li key={i} className={pc.tones[i]}>{x}</li>)}
      </ul>
      <div className="row">
        <button className="btn primary" onClick={() => { toast(withRng(w, (rng) => pitch(w, rng, f, a.cut, promise || undefined))); onClose(); changed(); }}>Make the pitch</button>
        <button className="btn" onClick={() => go(`/fighter/${f.id}`)}>Profile</button>
        {promise && <span className="tiny dim">A promise made on signing runs from today.</span>}
      </div>
    </Modal>
  );
}

