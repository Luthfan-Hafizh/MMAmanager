// Before the bell: how the arena takes the fighter, the walkout, and the booth's call.

import type { Bout, World } from "../model/types";
import { boothIntro, crowdFor, setWalkout, WALKOUTS, type Walkout } from "../career/broadcast";
import { changed } from "../state/store";
import { Seg } from "./components";
import { useEffect } from "react";
import { boo, pushAmbience, pushMusic, roar } from "../state/sound";

export function Walkout({ w, b, started }: { w: World; b: Bout; started: boolean }) {
  const mine = w.fighters[b.a].ctrl ? w.fighters[b.a] : w.fighters[b.b];
  const side = mine.id === b.a ? "a" : "b";
  const crowd = crowdFor(w, b, mine);
  const pick = b.walkout?.[side] ?? "calm";
  const booth = boothIntro(w, b);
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
  return (
    <div style={{ marginTop: 10 }}>
      <p className={`small${crowd.mood === "home" || crowd.mood === "warm" ? " good" : crowd.mood === "hostile" ? " bad" : " dim"}`}>{crowd.text}</p>
      {!started && (
        <div style={{ marginTop: 8 }}>
          <div className="tiny dim" style={{ marginBottom: 4 }}>The walkout</div>
          <Seg value={pick} onChange={(v: Walkout) => { setWalkout(w, b, mine, v); changed(); }} options={WALKOUTS.map((x) => ({ v: x.v, label: x.label }))} />
          <div className="tiny dim" style={{ marginTop: 4 }}>{WALKOUTS.find((x) => x.v === pick)?.what}</div>
        </div>
      )}
      <div className="booth" style={{ marginTop: 10 }}>
        {booth.map((l, i) => (
          <p key={i} className="small" style={{ marginTop: i ? 4 : 0 }}>
            <b className="tiny up dim">{l.who}</b> {l.text}
          </p>
        ))}
      </div>
    </div>
  );
}
