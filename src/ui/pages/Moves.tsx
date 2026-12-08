import { useMemo, useState } from "react";
import { money } from "../../core/util";
import { countryOf, REGIONS, type RegionId } from "../../data/countries";
import { DIVISIONS, neighbourDivisions } from "../../data/divisions";
import type { Fighter, World } from "../../model/types";
import { askFirst, askMove, canAsk, canMove, gymFee, gymOptions, gymQuality, joinGym, moveCase, moveDivision, moveOutlook, trainingPartners, walkRange, frameRange, sizeAt } from "../../career/moves";
import { ageAt, fmtDate } from "../../core/time";
import { compareGym, gymFit } from "../../career/gymfit";
import { PROMOTIONS } from "../../data/promotions";
import { rankLabel, fullName, gymPlace } from "../../world/core";
import { changed, toast } from "../../state/store";
import { Link } from "../router";
import { confirmBox, Flag, Modal, Panel, Seg } from "../components";

export function GymPanel({ w, f }: { w: World; f: Fighter }) {
  const [open, setOpen] = useState(false);
  const g = w.gyms[f.gym];
  const fc = w.career.fc[f.id];
  const partners = g ? trainingPartners(w, f) : [];
  const fit = gymFit(w, f);
  return (
    <Panel title="Gym" acts={<button className="btn sm" onClick={() => setOpen(true)}>Find a new gym</button>}>
      {g ? (
        <>
          <div className="dx" style={{ fontSize: 28 }}>{g.name}</div>
          <div className="small dim row tight" style={{ marginTop: 4 }}><Flag code={g.country} /> {gymPlace(g)}{g.headCoach ? ` · head coach ${g.headCoach}` : ""}</div>
          <div className="stat-tiles" style={{ marginTop: 14 }}>
            <div className="tile"><div className="k">Room</div><div className="v">{gymQuality(g)}</div></div>
            <div className="tile"><div className="k">Striking</div><div className="v">{g.coaches.striking}</div></div>
            <div className="tile"><div className="k">Wrestling</div><div className="v">{g.coaches.wrestling}</div></div>
            <div className="tile"><div className="k">Grappling</div><div className="v">{g.coaches.grappling}</div></div>
            <div className="tile"><div className="k">Strength</div><div className="v">{g.coaches.sc}</div></div>
            <div className="tile"><div className="k">Purse cut</div><div className="v">{g.fee}%</div></div>
          </div>
          <div className="stat-tiles" style={{ marginTop: 8 }}>
            <div className="tile" title="The coaching you get here: the gym's coaches, or your own where better, with the one-on-one a private coach adds"><div className="k">Your coaching</div><div className="v">{fit.coaching}</div></div>
            <div className="tile" title="Partners at your weight or one class either side, at your level or better, and any champion, make every week count for more"><div className="k">Sparring room</div><div className={`v ${fit.speed >= 1.03 ? "good" : fit.speed < 0.98 ? "warn" : ""}`}>{fit.speed >= 1 ? "+" : ""}{Math.round((fit.speed - 1) * 100)}%</div></div>
            <div className="tile" title="Elite coaching and a strong room lift how far training can take you, above the talent you were born with (at most +4)"><div className="k">Ceiling</div><div className={`v ${fit.lift.total > 0 ? "good" : ""}`}>+{fit.lift.total}</div></div>
            <div className="tile" title="The chemistry with a gym builds over a year; a move starts it again"><div className="k">Settled in</div><div className="v">{Math.round(fit.chem * 100)}%</div></div>
          </div>
          <p className="tiny dim" style={{ marginTop: 6 }}>
            Ceiling +{fit.lift.coach} from the coaching{fit.coaching < 66 ? " (it starts above 66)" : ""}, +{fit.lift.room} from the room: {fit.partners.length ? `${fit.partners.length} partner${fit.partners.length === 1 ? "" : "s"} near your weight, ${fit.partners.filter((p) => p.gap >= -3).length} at your level or better${fit.partners.some((p) => p.champ) ? ", a champion among them" : ""}` : "nobody near your weight to spar with"}.
          </p>
          {fc?.adapt ? <p className="small warn" style={{ marginTop: 10 }}>Settling in: {fc.adapt} more week{fc.adapt === 1 ? "" : "s"} at reduced training speed.</p> : null}
          {partners.length > 0 && (
            <div className="gym-mates">
              <span className="label">Training partners</span>
              <ul>
                {partners.map((x) => {
                  const r = rankLabel(w, x);
                  return (
                    <li key={x.id}>
                      <Link to={`/fighter/${x.id}`}>{fullName(x)}</Link>
                      <span className="dim">{r ? <b className={r === "C" ? "gold-t" : ""}> {r === "C" ? "Champion" : r}</b> : null} · {DIVISIONS[x.div].short}{x.promo ? ` · ${PROMOTIONS[x.promo].short}` : ""}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      ) : (
        <p className="muted">No gym.</p>
      )}
      {open && <GymBrowser w={w} f={f} onClose={() => setOpen(false)} />}
    </Panel>
  );
}

function GymBrowser({ w, f, onClose }: { w: World; f: Fighter; onClose: () => void }) {
  const [region, setRegion] = useState<RegionId | "all">(countryOf(f.country).region);
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const now = gymFit(w, f);
    return gymOptions(w, f).map((o) => compareGym(w, f, o, now));
  }, [w, f, w.stamp]);
  const [sort, setSort] = useState<"room" | "growth">("growth");
  const shown = list.slice().sort((a, b) => (sort === "growth" ? b.growth * 10 + b.ceiling - (a.growth * 10 + a.ceiling) : b.opt.quality - a.opt.quality)).map((c) => ({ ...c.opt, c })).filter((o) => (region === "all" || countryOf(o.g.country).region === region) && (!q || o.g.name.toLowerCase().includes(q.toLowerCase()))).slice(0, 60);
  return (
    <Modal title="Find a gym" onClose={onClose}>
      <div className="row" style={{ marginBottom: 10 }}>
        <select className="input" value={region} onChange={(e) => setRegion(e.target.value as RegionId | "all")}>
          <option value="all">Every region</option>
          {Object.values(REGIONS).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <input className="input" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <Seg value={sort} onChange={setSort} options={[{ v: "growth", label: "Best for you" }, { v: "room", label: "Best room" }]} />
      </div>
      <div style={{ maxHeight: "60vh", overflowY: "auto" }}>
        <table className="tbl compact">
          <thead><tr><th>Gym</th><th className="c">Room</th><th className="c" title="Training speed against your gym now">Training</th><th className="c" title="How far training can take you, against your gym now">Ceiling</th><th className="c">Cut</th><th className="r">Move</th><th className="r">Chance</th><th /></tr></thead>
          <tbody>
            {shown.map((o) => (
              <tr key={o.g.id}>
                <td>
                  <b>{o.g.name}</b> <span className="gym-known" title={`The best coaching here: ${o.known.what.toLowerCase()}, ${o.known.v}`}>{o.known.what} {o.known.v}</span>
                  <div className="tiny dim row tight">
                    <Flag code={o.g.country} /> {o.g.city || countryOf(o.g.country).name} · {o.members} fighter{o.members === 1 ? "" : "s"}
                    {o.champs ? <b className="gym-champs"> · {o.champs} champion{o.champs === 1 ? "" : "s"}</b> : null}
                    {o.ranked ? <> · {o.ranked} ranked</> : null}
                    {o.best ? <> · best: <Link to={`/fighter/${o.best.id}`}>{o.best.surname}</Link></> : null}
                  </div>
                </td>
                <td className="c"><b className="num" style={{ fontSize: 18 }}>{o.quality}</b></td>
                <td className={`c num ${o.c.growth >= 0.05 ? "good" : o.c.growth <= -0.05 ? "bad" : ""}`}>{o.c.growth >= 0 ? "+" : ""}{Math.round(o.c.growth * 100)}%</td>
                <td className={`c num ${o.c.ceiling > 0 ? "good" : o.c.ceiling < 0 ? "bad" : ""}`}>{o.c.ceiling >= 0 ? "+" : ""}{o.c.ceiling}</td>
                <td className="c">{gymFee(o.g)}%</td>
                <td className="r">{money(o.cost)}</td>
                <td className="r" title={o.why}>{Math.round(o.chance * 100)}%</td>
                <td className="r">
                  <button className="btn sm" onClick={() => { toast(joinGym(w, f, o.g.id)); changed(); onClose(); }}>Ask</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tiny dim" style={{ marginTop: 10 }}>Training and Ceiling compare each gym with yours now, for you: the coaching (your own coaches count wherever you go), the facilities and the partners near your weight. Elite gyms are choosy and take a bigger cut. Moving costs money, a few weeks of settling in, and the chemistry with a gym takes a year to build again.</p>
    </Modal>
  );
}

export function WeightPanel({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  const d = DIVISIONS[f.div];
  const [lo, hi] = walkRange(f.div);
  const target = fc?.walkTarget ?? f.walk;
  const nb = neighbourDivisions(f.div);
  const cut = ((f.walk - d.limit) / f.walk) * 100;
  // At the UFC or the PFL a move is the promotion's call: the fighter asks, the matchmaker answers.
  const ask = askFirst(f);
  const short = f.promo ? PROMOTIONS[f.promo].short : "";
  const move = async (to: typeof f.div) => {
    const chk = ask ? canAsk(w, f, to) : canMove(w, f, to);
    if (!chk.ok) return toast(chk.why, "bad");
    if (chk.vacates && !(await confirmBox({ title: "Give up the belt?", body: `Moving to ${DIVISIONS[to].name.toLowerCase()} vacates the ${DIVISIONS[f.div].name.toLowerCase()} title${ask ? `, if the ${short} agrees` : ""}.`, ok: ask ? "Ask anyway" : "Move and vacate", danger: true }))) return;
    toast(ask ? askMove(w, f, to) : moveDivision(w, f, to), "good");
    changed();
  };
  const pending = fc?.weightAsk && fc.weightAsk.outcome === undefined ? fc.weightAsk : null;
  const dirs = [nb.down, nb.up].filter((x): x is typeof f.div => !!x && canMove(w, f, x).ok);
  return (
    <Panel title="Weight class">
      <div className="spread">
        <div>
          <div className="dx" style={{ fontSize: 28 }}>{d.name}</div>
          <div className="small dim">{d.limit} lb limit · walking at {f.walk} lb · a {cut.toFixed(1)}% cut</div>
        </div>
        <span className={`badge ${cut > 12 ? "bad" : cut > 9 ? "" : "good"}`}>{cut > 12 ? "Hard cut" : cut > 9 ? "Normal cut" : "Easy cut"}</span>
      </div>
      <hr className="sep" />
      <div className="label">Walking weight target</div>
      <div className="row" style={{ marginTop: 6 }}>
        <input type="range" min={lo} max={hi} value={target} onChange={(e) => { if (fc) { fc.walkTarget = Number(e.target.value); changed(); } }} style={{ flex: 1 }} aria-label="Walking weight target" />
        <b className="num" style={{ fontSize: 20, minWidth: 64, textAlign: "right" }}>{target} lb</b>
      </div>
      <p className="tiny dim">Bulking adds about 1.5 lb a month and a little strength; slimming down takes off about 2.5 lb a month. A lighter walking weight makes the cut easier, and makes moving down possible.</p>
      <p className="tiny" style={{ marginTop: 4 }}>
        {f.surname}'s frame carries about {frameRange(f, ageAt(f.birth, w.day)).lo}-{frameRange(f, ageAt(f.birth, w.day)).hi} lb.{" "}
        {target > frameRange(f, ageAt(f.birth, w.day)).hi ? <span className="warn">Past {frameRange(f, ageAt(f.birth, w.day)).hi} lb the weight comes on slowly and costs speed and cardio.</span> : target < frameRange(f, ageAt(f.birth, w.day)).lo ? <span className="warn">Under {frameRange(f, ageAt(f.birth, w.day)).lo} lb the body is drying out: strength, chin and recovery pay.</span> : "Inside it, bulking and slimming cost nothing extra."}
        {sizeAt(f, f.div).kind === "small" && <span className="warn"> Small for {d.name.toLowerCase()} at {f.walk} lb: bigger opponents have the edge in strength and power.</span>}
      </p>
      <div className="row" style={{ marginTop: 8 }}>
        {nb.down && <button className="btn sm" disabled={!!pending} onClick={() => void move(nb.down!)} title={canMove(w, f, nb.down).why}>{ask ? `Ask the ${short}: down to ` : "Down to "}{DIVISIONS[nb.down].name.replace("Women's ", "")}</button>}
        {nb.up && <button className="btn sm" disabled={!!pending} onClick={() => void move(nb.up!)} title={canMove(w, f, nb.up).why}>{ask ? `Ask the ${short}: up to ` : "Up to "}{DIVISIONS[nb.up].name.replace("Women's ", "")}</button>}
      </div>
      {pending && <p className="tiny" style={{ marginTop: 6 }}>Asked the {short} about {DIVISIONS[pending.to].name.toLowerCase()}: the answer comes by {fmtDate(pending.due)}.</p>}
      {ask && !pending && fc?.weightAsk?.outcome === "no" && w.day < fc.weightAsk.day + 90 && <p className="tiny warn" style={{ marginTop: 6 }}>The {short} said no on {fmtDate(fc.weightAsk.day)}: ask again from {fmtDate(fc.weightAsk.day + 90)}.</p>}
      {f.promo && PROMOTIONS[f.promo].rankSize > 0 && dirs.map((to) => {
        const o = moveOutlook(w, f, to);
        const c = ask ? moveCase(w, f, to) : null;
        return (
          <div key={to} className="move-outlook" style={{ marginTop: 10 }}>
            <div className="label">If {f.surname} moves to {DIVISIONS[to].name.toLowerCase()}</div>
            <ul className="tiny" style={{ margin: "4px 0 0 16px", padding: 0 }}>
              {o.gives.map((g) => <li key={g}>Gives up: {g}</li>)}
              {o.size && <li>{o.size}</li>}
              <li>{o.ranks}</li>
              <li>First fight: {o.first}</li>
              {c && <li>The {short} is likely to say <b className={c.verdict === "yes" ? "good" : c.verdict === "prove" ? "warn" : "bad"}>{c.verdict === "yes" ? "yes" : c.verdict === "prove" ? "yes, after a test" : "no"}</b> ({c.score} of 100{c.reasons[0] ? `: ${c.reasons[0].text.toLowerCase()}` : ""})</li>}
            </ul>
          </div>
        );
      })}
      {nb.down && !canMove(w, f, nb.down).ok && <p className="tiny warn" style={{ marginTop: 6 }}>{canMove(w, f, nb.down).why}</p>}
    </Panel>
  );
}

export { Seg };
