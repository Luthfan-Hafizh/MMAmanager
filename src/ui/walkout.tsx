// The walkout: three ways to the cage, each with what it does, while the arena plays the music that
// goes with the one picked and the crowd takes the fighter as it takes them.

import { useEffect } from "react";
import type { Bout, World } from "../model/types";
import { crowdFor, setWalkout, walkoutOf, WALKOUTS } from "../career/broadcast";
import { boo, pushAmbience, pushMusic, roar } from "../state/sound";
import { changed } from "../state/store";

export function Walkout({ w, b, started }: { w: World; b: Bout; started: boolean }) {
  const mine = w.fighters[b.a].ctrl ? w.fighters[b.a] : w.fighters[b.b];
  const crowd = crowdFor(w, b, mine);
  const pick = walkoutOf(b, mine) ?? "calm";
  // The arena before the bell: the walkout's music, and the crowd as it takes the fighter.
  useEffect(() => {
    if (started) return;
    const popM = pushMusic(pick);
    const loud = { home: 0.75, warm: 0.55, cold: 0.3, hostile: 0.5 }[crowd.mood];
    const popA = pushAmbience("arena", loud);
    const iv = window.setInterval(() => {
      if (crowd.mood === "hostile") boo(0.35);
      else if (crowd.mood !== "cold" && Math.random() < (pick === "crowd" ? 0.9 : 0.5)) roar(crowd.mood === "home" ? 0.55 : 0.35);
    }, 7000);
    return () => {
      window.clearInterval(iv);
      popA();
      popM();
    };
  }, [started, pick, crowd.mood]);
  if (started) return null;
  return (
    <div className="nt-walk">
      <p><b>The walkout</b> {crowd.text}</p>
      <div role="radiogroup" aria-label="How to walk out">
        {WALKOUTS.map((x) => (
          <button key={x.v} type="button" role="radio" aria-checked={pick === x.v} className={pick === x.v ? "on" : undefined} onClick={() => { setWalkout(w, b, mine, x.v); changed(); }}>
            <b>{x.label}</b>
            <span>{x.what}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
