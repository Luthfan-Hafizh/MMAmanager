// Press and rivals (/media[/<fighter>]): how many follow you and how loud it is right now as the answer,
// with the one thing worth saying next beside it; then what the next fight sells on, the fights the
// fans want your word on, who's worth calling out, the rivalries, and everything said in public.

import { callNames, feudOf, feudOpen } from "../../career/feud";
import { compact, fightHype, followers, heatPays, rivalsOf } from "../../career/rivals";
import { calloutCheck, talkableFights } from "../../career/social";
import { wordsFor } from "../../career/clientwords";
import { fmtDate } from "../../core/time";
import { pct } from "../../core/util";
import { assists } from "../../career/difficulty";
import { PROMOTIONS } from "../../data/promotions";
import type { Bout, Fighter, World } from "../../model/types";
import { useWorld } from "../../state/store";
import { fullName, promoRoster, signedFight } from "../../world/core";
import { Fig } from "../art";
import { Empty } from "../components";
import { focusPanel } from "../findable";
import { Flow } from "../flow";
import { BmfPanel } from "../media/bmf";
import { HypePanel } from "../media/hype";
import { callLine, NamesPanel } from "../media/names";
import { Rivalries } from "../media/rivals";
import { SaidPanel } from "../media/said";
import { FightTalk } from "../media/talk";
import { fightPage } from "../fighttab";
import { Link } from "../router";
import { NextUp, Stage } from "../stage";
import { FighterSwitch } from "./Training";

/** How loud it is around them now, in a sentence. */
function loud(w: World, f: Fighter, opp: Fighter | null, hype: number): string {
  const x = feudOf(w, f);
  if (feudOpen(w, x)) return `${w.fighters[x!.with].surname} has answered, and everybody is waiting for the next word.`;
  const top = rivalsOf(w, f)[0];
  if (opp) {
    const it = `the fight with ${opp.surname}`;
    if (hype >= 80) return `People who never watch are asking about ${it}.`;
    if (hype >= 62) return `Everybody in the sport is talking about ${it}.`;
    if (hype >= 45) return `There's a buzz around ${it}.`;
    return hype >= 28 ? `Some interest in ${it}. A word in public would help.` : `Nobody outside the gym is talking about ${it} yet.`;
  }
  if (top && top.r.heat >= 45) return `You and ${top.f.surname} can't leave each other alone.`;
  return "It's quiet. The next thing people read about you can be something you said.";
}

/** The one thing worth saying or answering now. */
function NextWord({ w, f, b, opp }: { w: World; f: Fighter; b: Bout | null; opp: Fighter | null }) {
  const say = wordsFor(w, f);
  const by = w.career.fighters.length > 1 ? `/${f.id}` : "";
  const x = feudOf(w, f);
  if (x && feudOpen(w, x)) {
    const t = w.fighters[x.with];
    return (
      <NextUp k="In public, right now" title={`${t.surname} is waiting`} acts={<Link to={`/media/callout/${t.id}${by}`} className="btn primary">Answer back</Link>}>
        <p>{x.log[x.log.length - 1]?.by === "you" ? "You had the last word so far." : say("The last word isn't yours.")} It runs out in a few days by itself.</p>
      </NextUp>
    );
  }
  const m = w.inbox.find((y) => y.fighter === f.id && y.kind === "media" && y.needs && !y.done);
  if (m)
    return (
      <NextUp k="The cameras are waiting" title={m.subject} acts={<Link to={`/inbox/${m.id}`} className="btn primary">Go in</Link>}>
        <p>What's said there moves the hype, the heat and the week.</p>
      </NextUp>
    );
  const names = callNames(w, f);
  // With a fight signed, the name to say is the one on the poster.
  const best = opp ? names.find((n) => n.t.id === opp.id) ?? null : names[0] ?? null;
  const wait = best ? calloutCheck(w, f, best.t).why : undefined;
  if (best && !wait && (!opp || best.heat < 60))
    return (
      <NextUp k={opp ? "Sell the fight" : "Worth calling out"} title={fullName(best.t)} acts={<Link to={`/media/callout/${best.t.id}${by}`} className="btn primary">{opp ? "Say something" : "Call out"}</Link>}>
        <p>{opp ? `Heat ${best.heat} so far. More of it sells the night${b && b.order > 1 ? ", and moves a fight up the card" : ""}.` : `${say(callLine(w, f, best))}.${assists(w).odds ? ` ${pct(best.yes)} for a yes.` : ""}`}</p>
      </NextUp>
    );
  const talk = talkableFights(w, f, 5).length;
  if (talk)
    return (
      <NextUp k="The press is listening" title={talk === 1 ? "One fight to talk about" : `${talk} fights to talk about`} acts={<button className="btn primary" onClick={() => focusPanel(["Fight talk"])}>Say something</button>}>
        <p>{wait ?? say("A word on a big night in your division keeps the name in people's mouths.")}</p>
      </NextUp>
    );
  return (
    <NextUp k="Nothing to say today" title={b ? fmtDate(b.day, { year: false, dow: true }) : "Let it rest"} acts={b ? <Link to={fightPage(w, f)} className="btn primary">The fight</Link> : undefined}>
      <p>{wait ?? "The best answer now is a win."}</p>
    </NextUp>
  );
}

export function Media({ id }: { id?: string }) {
  const w = useWorld();
  const fid = id && w.career.fc[id] ? id : w.career.fighters[0];
  const f = fid ? w.fighters[fid] : undefined;
  if (!f) return <div className="wrap page-body"><Empty title="No fighter">Sign a client or start a fighter career and the spotlight follows.</Empty></div>;
  const b = signedFight(w, f) ?? null;
  const opp = b ? w.fighters[b.a === f.id ? b.b : b.a] : null;
  const hype = b ? fightHype(w, b) : 0;
  const rivals = rivalsOf(w, f);
  const top = rivals[0];
  const many = w.career.fighters.length > 1;
  // How many in the same promotion are better known.
  const known = f.promo && f.status === "active" ? promoRoster(w, f.promo).filter((x) => x.pop > f.pop).length + 1 : 0;
  const pays = top ? heatPays(top.r.heat) : 0;
  return (
    <>
      <Stage
        eyebrow={many ? <FighterSwitch w={w} id={f.id} base="/media" /> : "Press and rivals"}
        first={many ? `Following ${f.surname}` : "Following you"}
        title={compact(followers(f.pop))}
        say={wordsFor(w, f)(loud(w, f, opp, hype))}
        figs={
          <>
            {known > 0 && <Fig n={`#${known}`} k={`Best known in ${PROMOTIONS[f.promo!].tier === "major" ? "the " : ""}${PROMOTIONS[f.promo!].short}`} />}
            {b && <Fig n={String(hype)} k="Hype, of 100" />}
            {top && <Fig n={String(Math.round(top.r.heat))} k={`Heat with ${top.f.surname}${pays ? `, worth ${Math.round(pays * 100)}% a purse` : ""}`} tone="red" />}
          </>
        }
        right={f.status === "active" ? <NextWord w={w} f={f} b={b} opp={opp} /> : undefined}
      />
      <div className="wrap page-body">
        <Flow min={430} max={2}>
          {b && opp && <HypePanel w={w} f={f} b={b} opp={opp} />}
          <FightTalk w={w} f={f} />
          <NamesPanel w={w} f={f} />
          <Rivalries w={w} f={f} />
          <SaidPanel w={w} f={f} />
          <BmfPanel w={w} f={f} />
        </Flow>
      </div>
    </>
  );
}
