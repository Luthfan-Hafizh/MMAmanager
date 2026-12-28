// Sitting down with a fighter the agency wants (/scouting/<id>, career/signing.ts): who they are on the
// left, what they ask and what you answer in the middle, the chance they sign and what's behind it on
// the right. Opening the page costs nothing: the meeting begins with your first answer.

import { useEffect, useRef } from "react";
import { AGENT_COST, AGENTS_MAX, hireStaff, scoutAccuracy } from "../../career/agency";
import { guideDone, markOn } from "../../career/guide";
import { cantSit, freshSitting, lastSitting, openSitting, sitChance, sitDown, sitMoves } from "../../career/signing";
import { PROMISE } from "../../career/promises";
import { ageYears, fmtDate } from "../../core/time";
import { money } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { ovr } from "../../model/attributes";
import { initialsOf } from "../../story/people";
import { changed, toast, useWorld } from "../../state/store";
import { agencyById } from "../../world/agencies";
import { amRankLabel, bestMedal, medalTitle } from "../../world/amateur";
import { fullName, rankLabel, recordText, withRng } from "../../world/core";
import { potentialText } from "../../world/development";
import { Empty } from "../components";
import { go, Link } from "../router";
import { forPage, MoodBar, Oct, SceneName, SceneStage, SideBox, Transcript, type Choice } from "../scene";

const mood = (p: number) => (p >= 0.65 ? "Nearly there" : p >= 0.45 ? "Listening" : p >= 0.25 ? "Polite" : "Looking at the door");

export function Signing({ id }: { id: string }) {
  const w = useWorld();
  const f = w.fighters[id];
  const now = f ? openSitting(w, f) : undefined;
  const live = useRef(true);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && forPage(e)) go("/scouting");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  if (!f || !w.career.agency) return <div className="wrap page-body"><Empty title="Nobody by that name"><Link to="/scouting" className="textlink">Scouting</Link></Empty></div>;
  const last = lastSitting(w, f);
  // What's on the page: the meeting going on, the one that ended today, or one that could begin.
  const done = !now && last?.end && last.day === w.day ? last : undefined;
  const no = now || done ? null : cantSit(w, f);
  const s = now ?? done ?? freshSitting(w, f);
  const { p, why } = sitChance(w, f, s);
  const pc = Math.round(p * 100);
  const rank = rankLabel(w, f);
  const am = amRankLabel(w, f);
  const medal = bestMedal(f);
  const held = agencyById(w, f.agent);
  const moves = done || no ? [] : sitMoves(w, f, s);
  const act = (c: Choice) => {
    const before = w.career.pitches.length;
    withRng(w, (rng) => sitDown(w, rng, f, String(c.key)));
    // Asked for a signature: the guide's first step, whatever the answer was.
    if (w.career.pitches.length > before && markOn(w, "scout")) guideDone(w, "scout");
    live.current = true;
    changed();
  };
  const full = no?.startsWith("The agency is full");
  return (
    <SceneStage
      corners
      light="office"
      who={
        <>
          <Oct initials={initialsOf(fullName(f))} color="var(--corner-blue)" size="lg" />
          <p className="tk-role">{rank ? `${rank === "C" ? "Champion" : rank === "IC" ? "Interim champion" : rank} · ` : ""}{DIVISIONS[f.div].name}{f.promo ? `, ${PROMOTIONS[f.promo].short}` : ", free agent"}</p>
          <SceneName name={f.surname} to={`/fighter/${f.id}`} />
          {!no && !done && <MoodBar label="How it's going" word={mood(p)} v={pc} />}
        </>
      }
      side={
        <SideBox title="What you know">
          <p className="tk-stand">{f.amateur ? `${f.am.w}-${f.am.l} as an amateur` : recordText(f)}, {ageYears(f.birth, w.day)} years old</p>
          <p className="tk-stand">{ovr(f.attrs)} overall. {potentialText(f, w.day, scoutAccuracy(w))}</p>
          <div className="tk-mem">
            {medal && <p>{medalTitle(medal)}</p>}
            {!medal && am && <p>{am}</p>}
            <p>{f.ctrl ? `With you, at ${w.career.fc[f.id]?.share ?? w.career.agency.cut}% of the purses.` : held ? `Managed by ${held.name}.` : f.real ? "Who manages them now isn't known." : "Nobody manages them."}</p>
            {last && !now && !done && <p>{last.end === "no" ? "Said no the last time." : "You left it open the last time."}<span>{fmtDate(last.day)}</span></p>}
          </div>
        </SideBox>
      }
      far={
        <SideBox title={done ? "How it ended" : "The chance they sign"} className="tk-facts">
          <div className={`tk-fact${done ? (done.end === "yes" ? " good" : done.end === "no" ? " bad" : "") : pc >= 55 ? " good" : pc < 25 ? " bad" : ""}`}><span>{done?.end === "left" ? "They're thinking about it" : `At ${s.cut}% of the purses`}</span><b>{done ? (done.end === "yes" ? "Signed" : done.end === "no" ? "No" : "Open") : `${pc}%`}</b></div>
          {s.promise && <div className="tk-fact words"><span>Promised</span><b>{PROMISE[s.promise].label}</b></div>}
          {!done && (
            <ul className="tk-why">
              {why.slice(0, 5).map((x) => <li key={x.text} className={x.good ? "good" : "bad"}>{x.text}</li>)}
            </ul>
          )}
        </SideBox>
      }
    >
      <Transcript
        id={`sit:${f.id}:${s.day}`}
        lines={no ? s.log.slice(0, 1) : s.log}
        live={live.current && !done}
        call={f.surname}
        replies={moves}
        onReply={act}
        top={
          <p className="tk-top">
            <b>A meeting</b> {fullName(f)}
            <span>{fmtDate(s.day, { year: false, dow: true })}</span>
          </p>
        }
        foot={
          done ? (
            <div className="tk-end">
              {done.end === "yes" ? <Link to={`/contracts/${f.id}`} className="btn primary lg">Find a fight for {f.surname}</Link> : <Link to="/scouting" className="btn primary lg">Somebody else</Link>}
              <Link to="/agency" className="textlink">Your clients</Link>
            </div>
          ) : no ? (
            <div className="tk-over">
              <p className="tk-ask">{no}</p>
              <div className="tk-end">
                {full && w.career.agency.staff < AGENTS_MAX ? <button className="btn primary lg" onClick={() => { toast(hireStaff(w)); changed(); }}>Hire an agent, {money(AGENT_COST)} a month</button> : <Link to="/scouting" className="btn primary lg">Scouting</Link>}
                <Link to={`/fighter/${f.id}`} className="textlink">{f.surname}'s page</Link>
              </div>
            </div>
          ) : (
            <div className="tk-links">
              <Link to="/scouting" className="textlink">{now ? "Get up and go" : "Not today"}</Link>
              <span className="small">{now ? "The meeting lasts the day: you can come back to it until you press Continue." : "Nothing has been said yet: looking costs nothing."}</span>
            </div>
          )
        }
      />
    </SceneStage>
  );
}
