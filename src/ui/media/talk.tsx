// The fights everybody has seen, and what you make of them: four things to say about each, the words
// there to be read first.

import { useEffect, useState } from "react";
import { compact, followers, heatOf } from "../../career/rivals";
import { calloutCheck, mockRisk, talkFight, talkWords, talkableFights, type TalkTone } from "../../career/social";
import { assists } from "../../career/difficulty";
import { wordsFor } from "../../career/clientwords";
import { fmtDate } from "../../core/time";
import { methodText, roundWords } from "../../engine/sim";
import type { Bout, Fighter, World } from "../../model/types";
import { changed } from "../../state/store";
import { stakeLabel } from "../../world/belts";
import { withRng } from "../../world/core";
import { Empty, Panel } from "../components";
import { Link } from "../router";
import { forPage } from "../scene";

interface Said {
  text: string;
  who: string;
  heat: number;
  fans: number;
}

/** What each answer does, before it's given. */
function choices(w: World, f: Fighter, b: Bout): { k: TalkTone; text: string; hint: string; off?: boolean }[] {
  const winner = w.fighters[b.res!.winner === "a" ? b.a : b.b];
  const loser = w.fighters[b.res!.winner === "a" ? b.b : b.a];
  const ck = calloutCheck(w, f, winner, true);
  const risk = mockRisk(w, f, b);
  const close = b.res!.verdict === "split" || b.res!.verdict === "majority";
  return [
    { k: "credit", text: talkWords(w, f, b, "credit"), hint: `The fans like it. A little less heat with ${winner.surname}` },
    { k: "callout", text: talkWords(w, f, b, "callout"), hint: !ck.ok ? ck.why ?? "Not now" : !ck.credible ? "Heat, but the fans would laugh at the jump" : ck.bookable ? "Heat with the winner, and the matchmaker hears it" : "Heat with the winner. The fight itself isn't one your promotion can make", off: !ck.ok },
    { k: "doubt", text: talkWords(w, f, b, "doubt"), hint: close ? "Heat with the winner, and half the fans saw it the same way" : "Heat with the winner, and some talk" },
    { k: "mock", text: talkWords(w, f, b, "mock"), hint: risk >= 1 ? `More people follow ${loser.surname} than you: it'll cost you followers` : risk > 0 ? `The most talk. ${assists(w).odds ? `${Math.round(risk * 100)}% that it` : "After a knockout it may"} ${assists(w).odds ? "comes" : "come"} back at you` : `The most talk, and heat with ${loser.surname}` },
  ];
}

export function FightTalk({ w, f }: { w: World; f: Fighter }) {
  const list = talkableFights(w, f, 5);
  const [open, setOpen] = useState<string | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const say = wordsFor(w, f);
  const at = open === "" ? null : list.find((b) => b.id === open) ?? list[0] ?? null;
  // 1 to 4 answer the fight that's open, as in every other conversation.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const i = Number(e.key) - 1;
      if (!at || !forPage(e) || !Number.isInteger(i) || i < 0 || i > 3) return;
      const c = choices(w, f, at)[i];
      if (c && !c.off) speak(at, c.k);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const speak = (b: Bout, k: TalkTone) => {
    const about = w.fighters[(b.res!.winner === "a") === (k === "mock") ? b.b : b.a];
    const was = { heat: heatOf(w, f.id, about.id), fans: followers(f.pop) };
    const text = withRng(w, (rng) => talkFight(w, rng, f, b, k));
    setSaid({ text, who: about.surname, heat: heatOf(w, f.id, about.id) - was.heat, fans: followers(f.pop) - was.fans });
    setOpen(null);
    changed();
  };
  return (
    <Panel title="Fight talk" hint={say("What the fans want your word on")}>
      {said && (
        <div className="md-said" role="status">
          <p>{said.text}</p>
          <span>
            {said.fans !== 0 && <b className={said.fans > 0 ? "good" : "bad"}>{said.fans > 0 ? "+" : "−"}{compact(Math.abs(said.fans))} followers</b>}
            {said.heat !== 0 && <b>{said.heat > 0 ? "+" : "−"}{Math.abs(said.heat)} heat with {said.who}</b>}
          </span>
        </div>
      )}
      {!list.length && !said && <Empty title="Nothing to talk about yet">{say("The big fights in your division of the last month show up here. Say something, and the heat follows.")}</Empty>}
      <ul className="md-qs">
        {list.map((b) => {
          const won = b.res!.winner === "a";
          const winner = w.fighters[won ? b.a : b.b];
          const loser = w.fighters[won ? b.b : b.a];
          const stake = stakeLabel(b);
          const isOpen = at?.id === b.id;
          return (
            <li key={b.id} className={isOpen ? "open" : undefined}>
              <button className="md-q" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? "" : b.id)}>
                <b>{winner.surname} <i>beat</i> {loser.surname}</b>
                <small>{methodText(b.res!.method, b.res!.detail)}{b.res!.method !== "DEC" ? `, ${roundWords(b.res!)}` : ""}. {w.events[b.ev]?.name}, {fmtDate(b.day, { year: false })}{stake ? `, ${stake.toLowerCase()}` : ""}</small>
              </button>
              {isOpen && (
                <div className="rps">
                  {choices(w, f, b).map((c, i) => (
                    <button key={c.k} className={`rp${c.k === "mock" ? " danger" : ""}`} disabled={c.off} onClick={() => speak(b, c.k)}>
                      <kbd>{i + 1}</kbd>
                      <span className="rp-t"><b>{c.text}</b><small>{say(c.hint)}</small></span>
                    </button>
                  ))}
                  <Link to={`/event/${b.ev}?bout=${b.id}`} className="textlink">How the fight went</Link>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
