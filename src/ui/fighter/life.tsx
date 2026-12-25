// The life story: the career year by year with the choices and the talks that shaped it, the name
// it's made, a card to share, and the end of it.

import { cantRaise, endWords, raiseEnd, wouldListen } from "../../career/clientend";
import { askFarewell, callOffFarewell, farewellBout, farewellCase, farewellChoice, farewellOf } from "../../career/farewell";
import { hasStory, lifeStory, type StoryEntry, type StoryKind } from "../../career/lifestory";
import { retirePlayer } from "../../career/retire";
import { fmtDate } from "../../core/time";
import { lowerStart, plural } from "../../core/util";
import { The } from "../../data/promotions";
import type { Fighter, World } from "../../model/types";
import { farewellPast, useHistory } from "../../state/history";
import { useLineage } from "../../state/lineage";
import { changed, toast, useWorld } from "../../state/store";
import { taleOf } from "../../story/engine";
import { firstName, fullName } from "../../world/core";
import { CareerCard } from "../careercard";
import { FighterLink, Panel, Seg, confirmBox } from "../components";
import { go, Link, useVisit } from "../router";
import { StoryPanel } from "../story";
import { realFights, type PastFight } from "./record";

const KIND: Record<StoryKind, string> = {
  born: "Born", amateur: "Amateur", medal: "Medal", debut: "Debut", promo: "New stage", title: "Champion", "lost-title": "Title fight",
  win: "Win", loss: "Loss", draw: "Draw", life: "Life", press: "Press", retire: "Retired", story: "Story",
};

/** Whether there's a story to tell: the player's own always has one. */
export const storied = (w: World, f: Fighter): boolean => f.ctrl || hasStory(w, f);

const told = (x: PastFight) => `${x.r === "W" ? "Beat" : x.r === "L" ? "Lost to" : x.r === "D" ? "Drew with" : "A no contest with"} ${x.opp}: ${lowerStart(x.how)}${x.fin && x.round ? `, round ${x.round}` : ""}, ${x.ev}.`;

/** The days a real career turned on before this world began: the first fight, the first in the UFC, the title fights. */
function before(fights: PastFight[]): StoryEntry[] {
  const dated = fights.filter((x) => !x.undated).sort((a, b) => a.day - b.day);
  const out: StoryEntry[] = [];
  const ufc = dated.find((x) => /^UFC\b/.test(x.ev));
  for (const [i, x] of dated.entries()) {
    const at = { day: x.day, who: x.oid, text: told(x) };
    if (i === 0) out.push({ ...at, kind: "debut", title: "The first professional fight" });
    else if (x.belt) out.push({ ...at, kind: x.r === "W" ? "title" : "lost-title", title: x.r === "W" ? "A title fight, won" : x.r === "L" ? "A title fight, lost" : "A title fight, and no winner" });
    else if (x === ufc) out.push({ ...at, kind: "promo", title: "The first fight in the UFC" });
  }
  return out;
}

/** The stories told in talks (story/engine.ts), a line for each chapter. */
function tales(w: World, f: Fighter): StoryEntry[] {
  return (w.career.talks?.arcs ?? []).filter((a) => a.fighter === f.id).flatMap((a) => a.log.map((l) => ({ day: l.day, kind: "story" as const, title: taleOf(a.id), text: l.text })));
}

type Part = "all" | "cage" | "life";
const LIFE = new Set<StoryKind>(["life", "press", "story", "born", "retire"]);

function Timeline({ w, f }: { w: World; f: Fighter }) {
  const hist = useHistory(f.id, f.real, w.start);
  const [part, setPart] = useVisit<Part>(`fighter.life:${f.id}`, "all");
  const years = lifeStory(w, f, [...before(realFights(hist)), ...tales(w, f)]);
  const n = (p: Part) => years.reduce((s, y) => s + y.entries.filter((e) => p === "all" || (p === "life") === LIFE.has(e.kind)).length, 0);
  const total = n("all");
  const shown = years.map((y) => ({ ...y, entries: y.entries.filter((e) => part === "all" || (part === "life") === LIFE.has(e.kind)) })).filter((y) => y.entries.length).reverse();
  return (
    <Panel
      title="Life story" hint={`${plural(total, "moment")}, the latest first`}
      acts={total > 7 ? <Seg<Part> value={part} onChange={setPart} options={[{ v: "all", label: "All" }, { v: "cage", label: `In the cage ${n("cage")}` }, { v: "life", label: `Outside it ${n("life")}` }]} /> : undefined}
    >
      <ol className="ls">
        {shown.map((y) => (
          <li key={y.year} className="ls-year">
            <div className="ls-when"><b>{y.year}</b><span>{y.age > 0 ? `Age ${y.age}` : ""}</span></div>
            <ul className="ls-entries">
              {[...y.entries].reverse().map((e, i) => (
                <li key={i} className={`ls-e k-${e.kind}`}>
                  {KIND[e.kind] !== e.title && <span className="ls-kind">{KIND[e.kind]}</span>}
                  <div>
                    <b className="ls-title">{e.title}</b>
                    {e.text && <p className={`ls-text${e.kind === "story" ? " told" : ""}`}>{e.text}</p>}
                    <span className="ls-date">
                      {fmtDate(e.day, { year: false })}
                      {e.who && w.fighters[e.who] ? <>, <FighterLink w={w} id={e.who} flag={false} /></> : null}
                      {e.ev && w.events[e.ev] ? <>, <Link to={`/event/${e.ev}`}>{w.events[e.ev].name}</Link></> : null}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

/** The end of a career: retire whenever, or ask the promotion for a farewell fight first (career/farewell.ts). */
function TheEnd({ w, f }: { w: World; f: Fighter }) {
  // An agency's client decides for themself: the agency asks, and raises the subject when it's time (career/clientend.ts).
  const client = w.career.mode === "manager";
  const no = client ? cantRaise(w, f) : null;
  const near = !client || wouldListen(w, f) || !!farewellOf(w, f) || !!w.career.fc[f.id]?.ending?.last;
  const raise = () => {
    const r = raiseEnd(w, f);
    toast(r.text);
    changed();
    if (r.msg) go(`/inbox/${r.msg}`);
  };
  const hist = useHistory(f.id, f.real, w.start);
  const lin = useLineage();
  // A real fighter's record before the world counts too: it loads with the page.
  const loading = !!f.real && (hist === undefined || lin === undefined);
  const past = f.promo && f.real ? farewellPast(hist, lin, f.id, f.promo) : undefined;
  const c = farewellCase(w, f, past);
  const st = farewellOf(w, f);
  const fb = farewellBout(w, f);
  const choice = farewellChoice(w, f);
  const Them = f.promo ? The(f.promo) : "";
  const live = !!st && w.day < st.until;
  const ask = () => {
    const r = askFarewell(w, f, past);
    toast(r.text);
    changed();
    if (r.msg) go(`/inbox/${r.msg}`);
  };
  const callOff = () => {
    void confirmBox({ title: "Call off the farewell?", body: `${fb ? "The fight goes on as a normal one, at the usual purse. " : ""}${Them} won't bill another farewell for six months.`, ok: "Keep fighting", danger: true }).then((yes) => {
      if (yes) {
        toast(callOffFarewell(w, f));
        changed();
      }
    });
  };
  const retire = () => {
    void confirmBox({ title: "Retire from MMA?", body: `This ends ${fullName(f)}'s fighting career now${fb ? ", before the farewell" : ""}. It can't be undone.`, ok: "Retire", danger: true }).then((yes) => {
      if (yes) {
        toast(retirePlayer(w, f));
        changed();
        go("/home");
      }
    });
  };
  const opp = fb ? w.fighters[fb.a === f.id ? fb.b : fb.a] : null;
  const fev = fb ? w.events[fb.ev] : null;
  return (
    <Panel title="The end">
      <p className="small muted">{client ? endWords(w, f) : "Retire whenever you choose. The team will say when they think it's time; nobody makes you stop."}</p>
      {c && near && (
        <div className="fp-last">
          <h4>One last fight</h4>
          <p>{Them} bills a last fight for its legends: high on a big card, half as much again, against an opponent you pick. {client ? `${firstName(f)} retires` : "You retire"} after it, win or lose. Any one of these is enough:</p>
          <ul className="fp-bars">
            {c.bars.map((x) => (
              <li key={x.k} className={x.met ? "met" : undefined} title={x.need}><span>{x.k}</span><span>{x.v}</span></li>
            ))}
          </ul>
          {fb && opp ? (
            <>
              <p className="good">Booked: the farewell against <FighterLink w={w} id={opp.id} /> at {fev ? <Link to={`/event/${fev.id}`}>{fev.name}</Link> : "the next card"}, {fmtDate(fb.day)}.</p>
              <button className="btn sm" onClick={callOff}>Keep fighting after all</button>
            </>
          ) : choice ? (
            <p className="good">{Them} said yes. <Link to={`/inbox/${choice.id}`} className="textlink">{choice.data?.bout ? "Make the booked fight the farewell?" : choice.data?.event ? "Pick the opponent" : "See the answer"}</Link></p>
          ) : live && st!.ok ? (
            <>
              <p className="good">{Them} said yes on {fmtDate(st!.day)}; it holds until {fmtDate(st!.until)}.</p>
              <button className="btn primary sm" onClick={ask}>Book the farewell</button>
            </>
          ) : live ? (
            <p>{st!.called ? `You called the farewell off on ${fmtDate(st!.day)}. ${Them} won't bill another before ${fmtDate(st!.until)}.` : `${Them} said no on ${fmtDate(st!.day)}. Ask again from ${fmtDate(st!.until)}.`}</p>
          ) : (
            <button className="btn primary sm" disabled={loading} onClick={ask}>{loading ? "Checking the record…" : "Ask for a farewell fight"}</button>
          )}
        </div>
      )}
      {client ? (
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn sm" disabled={!!no} onClick={raise}>Talk about stopping</button>
          {no && <span className="small muted">{no}</span>}
        </div>
      ) : (
        <button className="btn danger sm" style={{ marginTop: 14 }} onClick={retire}>Retire from MMA</button>
      )}
    </Panel>
  );
}

export function Life({ f }: { f: Fighter }) {
  const w = useWorld();
  const mine = f.ctrl || f.id === w.career.retiredFighter;
  if (!mine) return <Timeline w={w} f={f} />;
  return (
    <div className="grid">
      <div className="c8"><Timeline w={w} f={f} /></div>
      <div className="c4 stack">
        <StoryPanel w={w} f={f} />
        <CareerCard w={w} f={f} />
        {f.ctrl && f.status === "active" && <TheEnd w={w} f={f} />}
      </div>
    </div>
  );
}
