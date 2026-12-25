// The BMF race, for the fighters it's open to: UFC lightweights. Everybody else finds the belt's story in Title history.

import { wordsFor } from "../../career/clientwords";
import { bmfEligible, callOut } from "../../career/social";
import { fmtDate } from "../../core/time";
import { ordinal, plural } from "../../core/util";
import type { Fighter, World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { bmfRace } from "../../world/belts";
import { withRng } from "../../world/core";
import { FighterLink, Panel } from "../components";
import { Link } from "../router";

export function BmfPanel({ w, f }: { w: World; f: Fighter }) {
  const bmf = w.promos.ufc?.bmf;
  if (!bmf || f.promo !== "ufc" || f.div !== "LW") return null;
  const holder = bmf.holder ? w.fighters[bmf.holder] : null;
  const cur = bmf.reigns[bmf.reigns.length - 1];
  const all = bmfRace(w, 99);
  const mine = all.findIndex((x) => x.f.id === f.id);
  // Six names, and yours with its place when it's further down.
  const race = [...all.slice(0, 6), ...(mine >= 6 ? [all[mine]] : [])];
  const booked = w.upcoming.map((id) => w.events[id]).flatMap((e) => e.bouts.map((b) => w.bouts[b])).find((b) => b.kind === "bmf" && b.status === "booked");
  const eligible = bmfEligible(w, f);
  const called = (w.career.fc[f.id]?.bmfCall ?? -1) >= w.day;
  const nextAfter = bmf.last !== undefined ? bmf.last + 240 : w.day;
  const say = wordsFor(w, f);
  const call = () => {
    if (holder && holder.id !== f.id) {
      toast(withRng(w, (rng) => callOut(w, rng, f, holder, "callout", { asBmf: true })).text);
    } else {
      const fc = w.career.fc[f.id];
      if (fc) fc.bmfCall = w.day + 360;
      toast(say("You've asked for the vacant BMF title. The promotion likes the sound of it."));
    }
    changed();
  };
  return (
    <Panel title="The BMF title" hint="UFC lightweight" className="gold">
      <p className="md-bmf">
        {holder ? <FighterLink w={w} id={holder.id} /> : <b>Vacant</b>}
        {holder && cur && <span>holds it since {fmtDate(cur.won)}{cur.defenses ? `, ${plural(cur.defenses, "defence")}` : ""}</span>}
      </p>
      <ol className="mn-bars md-race">
        {race.map(({ f: x, score }) => (
          <li key={x.id} className={x.id === f.id ? "mine" : undefined}><span><FighterLink w={w} id={x.id} short flag={false} />{x.id === f.id && mine >= 6 ? ` ${ordinal(mine + 1)} in the race` : ""}</span><b>{score}</b><i><s style={{ width: `${Math.max(4, (100 * score) / Math.max(1, all[0].score))}%` }} /></i></li>
        ))}
      </ol>
      <p className="small">
        Popular, exciting names lead the race: finishes, aggression, a following.{" "}
        {booked ? <>Next on the line: <Link to={`/event/${booked.ev}`} className="textlink">{w.fighters[booked.a].surname} vs. {w.fighters[booked.b].surname}</Link>, {fmtDate(booked.day)}.</> : nextAfter > w.day ? <>Next on the line on a numbered card after {fmtDate(nextAfter)}.</> : <>It&apos;s due: any numbered card can carry the next one.</>}
      </p>
      {!eligible ? (
        <p className="small">{say(f.pop >= 35 ? "The champion has a belt to defend: the BMF title is for the rest of the division." : `You need a bigger following first (popularity 35 or more; you're at ${Math.round(f.pop)}).`)}</p>
      ) : called ? (
        <p className="small good">{say("You've called for it: you're first in line when it's next on the line.")}</p>
      ) : (
        <button className="btn gold" onClick={call}>Call for the BMF title</button>
      )}
    </Panel>
  );
}
