// The gym: what the room is and what it does for the fighter, who there is to spar with, the fighter's
// own people in a line, and the gyms that would be a move.

import { useMemo, useState } from "react";
import { cantPay } from "../../career/bank";
import { wordsFor } from "../../career/clientwords";
import { betterGyms, compareGym, gymFit } from "../../career/gymfit";
import { countrymen, gymFee, gymOptions, gymQuality, isElite, joinGym, settleDays, trainingPartners, type GymOption } from "../../career/moves";
import { STAFF_ROLES, wageOf } from "../../career/staff";
import { listText, money, plainName, plural } from "../../core/util";
import { countryOf, REGIONS, type RegionId, landOf } from "../../data/countries";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import type { Fighter, World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { gymPlace, rankLabel } from "../../world/core";
import { Fig } from "../art";
import { confirmBox, Flag, FighterLink, Modal, Panel, Seg } from "../components";
import { Link } from "../router";
import { NextUp, type StageText } from "../stage";
import type { Trained } from "./week";

export function gymStage({ w, f }: Trained, find: () => void): StageText {
  const g = w.gyms[f.gym];
  const act = <button type="button" className="btn sm" onClick={find}>Find a new gym</button>;
  if (!g) return { title: "No gym", say: "Nobody to train with: find a room before the next camp.", acts: act };
  const fit = gymFit(w, f);
  const best = ([["striking", g.coaches.striking], ["wrestling", g.coaches.wrestling], ["grappling", g.coaches.grappling], ["strength", g.coaches.sc]] as [string, number][]).sort((a, b) => b[1] - a[1]);
  const near = fit.partners.length;
  const top = fit.partners.filter((p) => p.gap >= -3).length;
  const better = betterGyms(w, f, 1)[0];
  return {
    eyebrow: <><span><Flag code={g.country} /> {gymPlace(g)}</span>{g.headCoach && <span>Head coach {g.headCoach}</span>}{isElite(g) && <span className="tag gold">An elite camp</span>}</>,
    title: g.name,
    who: "The room",
    say: `Best at ${best[0][0]}, ${best[0][1]}; the ${best[3][0]} is the least of it at ${best[3][1]}. ${near ? `${plural(near, "partner")} near the weight, ${top === near ? (near === 1 ? "" : "all ") : `${top || "none"} `}at the level or better` : "Nobody near the weight to spar with"}.`,
    figs: (
      <>
        <Fig n={gymQuality(g)} k="The room" />
        <Fig n={g.coaches.striking} k="Striking" /><Fig n={g.coaches.wrestling} k="Wrestling" /><Fig n={g.coaches.grappling} k="Grappling" /><Fig n={g.coaches.sc} k="Strength" />
        <Fig n={`${g.fee}%`} k="Of each purse" />
      </>
    ),
    right: better ? (
      <NextUp k="A room that does more, and would likely say yes" title={better.opt.g.name} acts={act}>
        <p>
          {gymPlace(better.opt.g)}: training {better.growth >= 0 ? "+" : "−"}{Math.abs(Math.round(better.growth * 100))}%{better.ceiling ? `, the ceiling ${better.ceiling > 0 ? "+" : "−"}${Math.abs(better.ceiling)}` : ""}, {Math.round(better.opt.chance * 100)}% to say yes, {money(better.opt.cost)} to join. The chemistry here ({Math.round(fit.chem * 100)}%) starts again there.
        </p>
      </NextUp>
    ) : (
      <NextUp k="Another room?" acts={act}><p>{isElite(g) ? "Nothing beats an elite camp for long: a move only makes sense for a different kind of coaching." : wordsFor(w, f)("No gym that would take you now does clearly more than this one. That changes with the ranking.")}</p></NextUp>
    ),
  };
}

export function GymTab({ w, f, fc, open, onClose }: Trained & { open: boolean; onClose: () => void }) {
  const g = w.gyms[f.gym];
  const say = wordsFor(w, f);
  if (!g) return <>{open && <GymBrowser w={w} f={f} onClose={onClose} />}</>;
  const fit = gymFit(w, f);
  const partners = trainingPartners(w, f);
  const near = new Map(fit.partners.map((p) => [p.f.id, p]));
  const pace = Math.round((fit.speed - 1) * 100);
  return (
    <div className="stack">
      <Panel title="Gym" hint={say("What it does for you")}>
        {fc.adapt ? <p className="notice warn">Settling in: {plural(fc.adapt, "more week")} at reduced training speed.</p> : null}
        <div className="gy">
          <div><b>{fit.coaching}</b><h4>{say("Your coaching")}</h4><p>{say("The gym's coaches, or your own where better, with the one-on-one time a private coach adds.")}</p></div>
          <div><b className={pace >= 3 ? "good" : pace < -2 ? "warn" : undefined}>{pace >= 0 ? "+" : "−"}{Math.abs(pace)}%</b><h4>Training speed</h4><p>{say(fit.partners.length ? `${plural(fit.partners.length, "partner")} near your weight, ${fit.partners.filter((p) => p.gap >= -3).length} at your level or better${fit.partners.some((p) => p.champ) ? ", a champion among them" : ""}: every week counts for more.` : "Nobody near your weight to spar with. Partners at your level, and any champion, make every week count for more.")}</p></div>
          <div><b className={fit.lift.total > 0 ? "good" : undefined}>+{fit.lift.total}</b><h4>Ceiling</h4><p>{say(`How far above the talent you were born with this room can take you, at most +4: +${fit.lift.coach} from the coaching${fit.coaching < 66 ? " (it starts above 66)" : ""}, +${fit.lift.room} from the room.`)}</p></div>
          <div><b>{Math.round(fit.chem * 100)}%</b><h4>Settled in</h4><p>The chemistry with a gym builds over a year; a move starts it again.{g.country !== f.country ? <AbroadLine w={w} f={f} /> : null}</p></div>
        </div>
      </Panel>
      <div className="grid">
        <div className={w.career.mode === "fighter" ? "c7" : "c12"}>
          <Panel title="Training partners" hint={partners.length ? say("The best in the room; near your weight they count") : undefined}>
            {partners.length ? (
              <ul className="gy-mates">
                {partners.map((x) => {
                  const r = rankLabel(w, x);
                  const p = near.get(x.id);
                  return (
                    <li key={x.id}>
                      <FighterLink w={w} id={x.id} />
                      <span>{r ? <><b className={r === "C" ? "gold-t" : undefined}>{r === "C" ? "Champion" : r}</b>, {DIVISIONS[x.div].name.toLowerCase()}</> : DIVISIONS[x.div].name}{x.promo ? `, ${PROMOTIONS[x.promo].short}` : ""}</span>
                      <em>{p ? say(p.gap >= 3 ? "Better than you" : p.gap >= -3 ? "At your level" : "Below your level") : "Another weight"}</em>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="small dim">{say("Nobody on the books here fights as a professional: the sparring is what the room can find.")}</p>}
          </Panel>
        </div>
        {w.career.mode === "fighter" && <div className="c5"><OwnTeam w={w} f={f} /></div>}
      </div>
      {open && <GymBrowser w={w} f={f} onClose={onClose} />}
    </div>
  );
}

/** The fighter's own people, in a line: who, what they cost, and the Team page for the rest. */
function OwnTeam({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  const roles = STAFF_ROLES.filter((r) => fc?.team?.[r.id]);
  const weekly = roles.reduce((a, r) => a + wageOf(fc.team?.[r.id] ?? 0, fc.staff?.[r.id]), 0);
  return (
    <Panel title="Your own team" hint={weekly ? `${money(weekly)} a week` : "On top of the gym's coaches"} acts={<Link to="/team" className="textlink">The team</Link>}>
      {roles.length ? (
        <ul className="gy-own">{roles.map((r) => { const p = fc.staff?.[r.id]; return <li key={r.id}><span>{r.name}</span><b>{p ? `${p.first} ${p.last}` : "Hired"}</b></li>; })}</ul>
      ) : (
        <p className="small">Nobody of your own: the gym's coaches run every session. {listText(["Coaches", "a strength coach", "a nutritionist"])} of your own are on the Team page.</p>
      )}
    </Panel>
  );
}

/** Training abroad, under the gym's numbers: who from home is in the room, and how long it takes to feel at home. */
function AbroadLine({ w, f }: { w: World; f: Fighter }) {
  const g = w.gyms[f.gym];
  if (!g) return null;
  const home = countrymen(w, f, g.id);
  const days = settleDays(w, f, g);
  const from = landOf(f.country);
  return <> Abroad, a long way from {from}: {home ? `${home} fighter${home === 1 ? "" : "s"} from home in the room` : "nobody from home in the room"}, and {days <= 400 ? "about a year" : days <= 455 ? "well over a year" : "about a year and a half"} to feel at home.</>;
}

function GymBrowser({ w, f, onClose }: { w: World; f: Fighter; onClose: () => void }) {
  const [region, setRegion] = useState<RegionId | "all">(countryOf(f.country).region);
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const now = gymFit(w, f);
    return gymOptions(w, f).map((o) => compareGym(w, f, o, now));
  }, [w, f, w.stamp]);
  const [sort, setSort] = useState<"room" | "growth">("growth");
  const say = wordsFor(w, f);
  // Asking another gym when the fighter is settled in an elite camp, or long in one: leaving is a decision.
  const ask = async (o: GymOption) => {
    const from = w.gyms[f.gym];
    const fc = w.career.fc[f.id];
    const years = fc?.gymSince === undefined ? null : (w.day - fc.gymSince) / 365;
    const you = w.career.mode === "manager" ? f.surname : "you";
    if (from && !from.owner && (isElite(from) || years === null || years >= 2)) {
      const ok = await confirmBox({
        title: `Leave ${from.name}?`,
        body: `If ${o.g.name} says yes, ${you} leave${w.career.mode === "manager" ? "s" : ""} ${from.name}${years !== null && years >= 2 ? ` after ${Math.floor(years)} years` : ""}${isElite(from) ? ": an elite camp doesn't take back who walks out, not for two years" : ", and the coaches who built the game"}. A move means ${o.settle} weeks of settling in and a year or more before the new room feels like home.`,
        ok: `Ask ${o.g.name}`,
        danger: true,
      });
      if (!ok) return;
    }
    const r = joinGym(w, f, o.g.id);
    const joined = r.startsWith("Joined");
    toast(r, joined ? "good" : "bad");
    changed();
    if (joined) onClose();
  };
  const shown = list.slice().sort((a, b) => (sort === "growth" ? b.growth * 10 + b.ceiling - (a.growth * 10 + a.ceiling) : b.opt.quality - a.opt.quality)).map((c) => ({ ...c.opt, c })).filter((o) => (region === "all" || countryOf(o.g.country).region === region) && (!q || plainName(o.g.name).includes(plainName(q)))).slice(0, 60);
  return (
    <Modal title="Find a gym" onClose={onClose} wide>
      <div className="gf-tools">
        <Seg value={sort} onChange={setSort} options={[{ v: "growth", label: say("Best for you") }, { v: "room", label: "Best room" }]} />
        <select className="input" aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value as RegionId | "all")}>
          <option value="all">Every region</option>
          {Object.values(REGIONS).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <input className="input" type="search" aria-label="Search gyms by name" placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <table className="tbl gf cards">
        <thead><tr><th>Gym</th><th className="r">Room</th><th className="r">Training</th><th className="r">Ceiling</th><th className="r">Its cut</th><th className="r">To join</th><th className="r">Says yes</th><th /></tr></thead>
        <tbody>
          {shown.map((o) => {
            const dear = cantPay(w, w.career.mode === "fighter" ? o.cost : Math.round(o.cost * 0.3));
            const shut = o.closed || o.wait !== undefined;
            const abroad = o.g.country !== f.country;
            // Why it might say no, or that it won't listen yet: said, not hidden behind the number.
            const doubt = shut ? o.why : o.chance < 0.7 ? [o.why, ...o.doubts.slice(1)].join("; ") : "";
            const more = [o.champs ? plural(o.champs, "champion") : "", o.ranked ? `${o.ranked} ranked` : ""].filter(Boolean).join(", ");
            return (
              <tr key={o.g.id}>
                <td>
                  <b className="gf-n">{o.g.name}</b> <span className="mini-tag">{o.known.what} {o.known.v}</span>
                  <p><Flag code={o.g.country} /> {o.g.city || countryOf(o.g.country).name}, {plural(o.members, "fighter")}{more ? <b>, {more}</b> : null}{o.best ? <>. Best: <Link to={`/fighter/${o.best.id}`}>{o.best.surname}</Link></> : null}</p>
                  {abroad && <p>Abroad: {plural(o.settle, "week")} to settle{o.home ? `, ${o.home} from home in the room` : ", nobody from home in the room"}</p>}
                  {doubt && <p className="warn">{doubt}</p>}
                </td>
                <td className="r" data-k="Room"><b>{o.quality}</b></td>
                <td className={`r ${o.c.growth >= 0.05 ? "good" : o.c.growth <= -0.05 ? "bad" : ""}`} data-k="Training"><b>{o.c.growth >= 0 ? "+" : "−"}{Math.abs(Math.round(o.c.growth * 100))}%</b></td>
                <td className={`r ${o.c.ceiling > 0 ? "good" : o.c.ceiling < 0 ? "bad" : ""}`} data-k="Ceiling"><b>{o.c.ceiling >= 0 ? "+" : "−"}{Math.abs(o.c.ceiling)}</b></td>
                <td className="r" data-k="Its cut">{gymFee(o.g)}%</td>
                <td className={`r${dear ? " bad" : ""}`} data-k="To join" title={dear ?? undefined}>{money(o.cost)}</td>
                <td className={`r ${shut ? "dim" : o.chance < 0.15 ? "bad" : o.chance >= 0.7 ? "good" : ""}`} data-k="Says yes">{o.closed ? "Closed" : shut ? "Not yet" : `${Math.round(o.chance * 100)}%`}</td>
                <td className="r">
                  <button type="button" className="btn sm" disabled={shut || !!dear} title={shut ? o.why : dear ?? undefined} onClick={() => void ask(o)}>Ask</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {shown.length === 0 && <p className="empty">No gym by that name in this region.</p>}
      <p className="gf-note">{say("Training and Ceiling compare each gym with yours now, for you: the coaching (your own coaches count wherever you go), the facilities and the partners near your weight.")} Each gym decides for itself: the better the room, the harder it is to get in, a no stands for six months, and the elite camps don't take each other's fighters. Moving costs money and a few weeks of settling in, longer abroad, and the chemistry with a gym takes a year to build again, longer still with nobody from home in the room.</p>
    </Modal>
  );
}
