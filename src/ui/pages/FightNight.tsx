// Fight night: the card before the bell (ui/night/card.tsx), your fight as it happens (live.tsx), and
// what came of it (after.tsx). This page only says which of the three it is, and puts the result in
// the books, once.

import { useEffect, useState } from "react";
import { fmtDate } from "../../core/time";
import { guard } from "../../core/faults";
import { methodText, type FightOutcome } from "../../engine/sim";
import type { Bout, MMAEvent, World } from "../../model/types";
import { fullName } from "../../world/core";
import { fightNight, openFightNight, quickSim, resolvePlayerBout } from "../../sim/advance";
import { doneTonight } from "../../career/waiting";
import { dropLive, keepLive, liveFight, tidyLive, underWay } from "../../state/live";
import { sting } from "../../state/sound";
import { changed, save, toast, useWorld } from "../../state/store";
import { InTheBooks } from "../night/after";
import { TonightsCard } from "../night/card";
import { callModeNow, coachEye, LiveFight } from "../night/live";
import { Link } from "../router";
import { NextUp, Stage } from "../stage";

/** The player's fights on a card. */
const mineOn = (w: World, ev: MMAEvent): Bout[] => ev.bouts.map((id) => w.bouts[id]).filter((b) => b && (w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl));

/** Another day: when the next one is, and the way there. */
function NoFight({ w }: { w: World }) {
  const next = w.career.fighters
    .map((id) => w.fighters[id])
    .map((f) => (f?.booked ? w.bouts[f.booked] : undefined))
    .filter((b): b is Bout => !!b && b.status === "booked")
    .sort((x, y) => x.day - y.day)[0];
  const ev = next ? w.events[next.ev] : undefined;
  return (
    <Stage
      size="md"
      eyebrow={<span>Fight night</span>}
      title="No fight tonight"
      say={next ? undefined : "The page opens on the day of a fight: the walkout, the fight itself, and what comes after it."}
      right={next && ev ? (
        <NextUp k={fmtDate(next.day, { dow: true })} title={`${w.fighters[next.a].surname} vs. ${w.fighters[next.b].surname}`} acts={<Link to="/fight" className="btn primary">To the fight camp</Link>}>
          <p>{ev.name}, {ev.venue}, {ev.city}. This page opens on the night.</p>
        </NextUp>
      ) : (
        <NextUp k="Nothing booked" acts={<Link to="/home" className="btn primary">To today</Link>}>
          <p>Offers come when the next cards are made.</p>
        </NextUp>
      )}
    />
  );
}

export function FightNight() {
  const w = useWorld();
  const ev = fightNight(w);
  // A fight already under way (the page was left, or the browser reloaded) opens where it was.
  const [live, setLive] = useState<Bout | null>(() => (ev ? mineOn(w, ev).find((b) => underWay(w, b)) ?? null : null));
  useEffect(() => {
    tidyLive(w);
    if (ev) {
      openFightNight(w, ev);
      changed();
    }
  }, [ev?.id]);
  /** Into the books, once, and saved; the fight's tape goes only when the save is safe. */
  const commit = (b: Bout, out: FightOutcome) => {
    if (!resolvePlayerBout(w, b, out)) return;
    changed();
    void save().then((ok) => {
      if (ok) dropLive(w, b);
    });
  };
  // Another fight on the card means another fight on the screen: nothing of the last one stays.
  if (live) return <LiveFight key={live.id} w={w} b={live} onEnd={(out) => commit(live, out)} onDone={() => setLive(null)} />;
  if (!ev) {
    const today = doneTonight(w);
    return today ? <InTheBooks w={w} ev={today} /> : <NoFight w={w} />;
  }
  const simulate = (b: Bout) => {
    const mine: 0 | 1 = w.fighters[b.a].ctrl ? 0 : 1;
    let out: FightOutcome;
    if (underWay(w, b)) {
      // The fight that started goes on to the end. Nothing replaces it.
      out = guard(w, "a watched fight", () => {
        const sim = liveFight(w, b);
        return sim.over ? sim.outcome() : sim.playOut(mine, coachEye(w, b, mine), callModeNow() === "follow", w.career.mode === "fighter");
      }) ?? quickSim(w, b);
      keepLive(w, b);
    } else out = quickSim(w, b);
    commit(b, out);
    const side = mine === 0 ? "a" : "b";
    sting(!out.winner ? "draw" : out.winner === side ? (b.kind === "title" || b.kind === "vacant" || b.kind === "interim" ? "title" : "win") : "loss");
    toast(`${out.winner ? fullName(w.fighters[out.winner === "a" ? b.a : b.b]) + " wins" : out.method === "NC" ? "No contest" : "Draw"}: ${methodText(out.method, out.detail)}`, "info");
  };
  // In the order they're fought: the main event comes last.
  const awaiting = ev.bouts.map((id) => w.bouts[id]).filter((b) => b.awaiting).sort((x, y) => y.order - x.order);
  return <TonightsCard w={w} ev={ev} awaiting={awaiting} onWatch={setLive} onSimulate={simulate} />;
}
