// Calling somebody out (/media/callout/<them>[/<yours>], career/feud.ts): who it is and what's between the
// two of you on the left, what's been said and what you can say in the middle, what it has moved on the
// right. The words are there before you choose them; what comes back can be answered.

import { useEffect, useRef } from "react";
import { wordsFor } from "../../career/clientwords";
import { answerFeud, feudMoves, feudOf, feudOpen, howTheyAre, openers, startFeud } from "../../career/feud";
import { compact, heatOf, heatPays, heatWord, rivalry, seriesOf } from "../../career/rivals";
import { calloutCheck, type CallTone } from "../../career/social";
import { hashString } from "../../core/rng";
import { fmtDate } from "../../core/time";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import type { Fact } from "../../model/types";
import { initialsOf } from "../../story/people";
import type { SceneLine } from "../../story/types";
import { changed, useWorld } from "../../state/store";
import { fullName, withRng } from "../../world/core";
import { cardStanding } from "../../world/amateur";
import { Empty } from "../components";
import { go, Link } from "../router";
import { forPage, MoodBar, Oct, SceneName, SceneStage, SideBox, SoFar, Transcript, type Choice } from "../scene";

const EVENINGS = [
  "A quiet evening. Your phone is on the table, and everybody who follows you is on the other end of it.",
  "After training. The post is half written, and the coach has gone home.",
  "Nothing on tonight, so the whole sport is looking at its phone.",
  "You've typed it twice already and deleted it once.",
];


export function CallOut({ tid, fid }: { tid: string; fid?: string }) {
  const w = useWorld();
  const f = w.fighters[fid && w.career.fc[fid] ? fid : w.career.fighters[0]];
  const t = w.fighters[tid];
  const back = f ? `/media/${f.id}` : "/media";
  const x = f ? feudOf(w, f) : null;
  const mine = x && x.with === tid ? x : null;
  // An evening that was over before the page opened is read, not heard again.
  const live = useRef(!mine || feudOpen(w, mine));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && forPage(e)) go(back);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [back]);
  if (!f || !t) return <div className="wrap page-body"><Empty title="Nobody by that name"><Link to="/media" className="textlink">Press and rivals</Link></Empty></div>;
  const say = wordsFor(w, f);
  const ck = calloutCheck(w, f, t);
  const open = !!mine && feudOpen(w, mine);
  const starts = !open && ck.ok;
  const heat = heatOf(w, f.id, t.id);
  const met = seriesOf(w, f.id, t.id);
  const last = rivalry(w, f.id, t.id)?.notes[0];
  const place = cardStanding(w, t, t.promo ?? undefined);
  const day = starts ? w.day : mine?.day ?? w.day;
  const setting: SceneLine = { by: "scene", text: say(EVENINGS[hashString(`${f.id}:${t.id}:${day}`) % EVENINGS.length]) };
  const lines: SceneLine[] = mine && !starts ? [setting, ...mine.log] : [setting];
  const moves = open ? feudMoves(w, f) : starts ? openers(w, f, t) : [];
  const act = (c: Choice) => {
    const key = String(c.key);
    withRng(w, (rng) => (open ? answerFeud(w, rng, f, key) : void startFeud(w, rng, f, t, key as CallTone)));
    live.current = true;
    changed();
  };
  const facts: Fact[] = [];
  if (mine && !starts) {
    const fans = mine.got.fans;
    if (Math.abs(fans) >= 1) facts.push({ k: fans > 0 ? "New followers" : "Followers lost", v: `${fans > 0 ? "+" : "−"}${compact(Math.abs(fans))}`, tone: fans > 0 ? "good" : "bad" });
    const up = Math.round(mine.got.heat);
    if (up) facts.push({ k: `Heat with ${t.surname}`, v: `${up > 0 ? "+" : "−"}${Math.abs(up)}`, tone: up > 0 ? "warn" : undefined });
    const heard = w.career.fc[f.id]?.callout;
    if (heard?.target === t.id) facts.push({ k: "The matchmaker", v: heard.ok ? "Two yeses" : "Has heard it", tone: heard.ok ? "good" : undefined });
  }
  const pays = heatPays(heat);
  const over = !!mine && !starts && !open;
  return (
    <SceneStage
      corners
      light="press"
      who={
        <>
          <Oct initials={initialsOf(fullName(t))} color="var(--corner-blue)" size="lg" />
          <p className="tk-role">{place.rank !== "Unranked" ? `${place.rank === "C" ? "Champion" : place.rank === "IC" ? "Interim champion" : place.rank} · ` : ""}{DIVISIONS[t.div].name}{t.promo && !(place.am && place.rank !== "Unranked") ? `, ${PROMOTIONS[t.promo].short}` : ""}</p>
          <SceneName name={t.surname} to={`/fighter/${t.id}`} />
          <MoodBar label={w.career.mode === "manager" ? "Between them" : "Between you"} word={`${heatWord(heat)}${heat ? `, ${heat}` : ""}`} v={heat} cool />
        </>
      }
      side={
        <SideBox title={over ? "On the record" : `How ${t.surname} takes it`}>
          {met.fights.length > 0 && <p className="tk-stand">{met.w}–{met.l}{met.d ? `–${met.d}` : ""} in the cage, from {f.surname}'s side</p>}
          {pays > 0 && ck.bookable && <p className="tk-stand">A fight between the two pays about {Math.round(pays * 100)}% more</p>}
          <div className="tk-mem">
            {/* Once it's been answered, the odds of an answer are yesterday's news. */}
            {!over && <p>{open ? `${t.surname} hasn't put the phone down all evening.` : howTheyAre(w, f, t)}</p>}
            {last && <p>{last.text}<span>{fmtDate(last.day)}</span></p>}
          </div>
        </SideBox>
      }
      far={<SoFar facts={facts} title={over ? "What it did" : "So far"} none={starts ? "Nothing said yet. What you pick is what goes out, word for word." : undefined} />}
    >
      <Transcript
        id={`feud:${f.id}:${t.id}:${day}`}
        lines={lines}
        live={live.current}
        call={t.surname}
        replies={moves.map((m) => ({ key: m.key, text: m.text, hint: say(m.hint) }))}
        onReply={act}
        top={
          <p className="tk-top">
            <b>{open || over ? "In public" : "Call-out"}</b> {fullName(f)} and {fullName(t)}
            <span>{fmtDate(day, { year: false, dow: true })}</span>
          </p>
        }
        foot={
          over ? (
            <div className="tk-end">
              <Link to={back} className="btn primary lg">Press and rivals</Link>
              <Link to="/home" className="textlink">Today</Link>
            </div>
          ) : !ck.ok && !open ? (
            <div className="tk-over">
              <p className="tk-ask">{ck.why}</p>
              <div className="tk-end"><Link to={back} className="btn primary lg">Press and rivals</Link><Link to={`/fighter/${t.id}`} className="textlink">{t.surname}'s page</Link></div>
            </div>
          ) : (
            <div className="tk-links">
              <Link to={back} className="textlink">{open ? "Leave it for now" : "Say nothing"}</Link>
              <span className="small">{open ? "An answer still counts for the next three days." : !ck.credible ? "Too big a jump: the fans will laugh, and it costs a little of the following." : ck.bookable ? "The matchmaker can make this fight." : t.amateur && t.promo === f.promo ? "Amateur bouts are drawn, not asked for: it's talk, and it's heat." : "Another promotion or division: it's talk, and it's heat."}</span>
            </div>
          )
        }
      />
    </SceneStage>
  );
}
