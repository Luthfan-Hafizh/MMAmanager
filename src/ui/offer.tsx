// A fight offer that can be answered where it stands: the fight page shows it while nothing is booked.
// The message it came in (pages/Inbox.tsx) has the same answers, with all the reasons.

import { useState } from "react";
import type { Fighter, World } from "../model/types";
import { fmtDate } from "../core/time";
import { PROMOTIONS } from "../data/promotions";
import { answer } from "../career/actions";
import { canAsk } from "../career/snasks";
import { changed, toast } from "../state/store";
import { FightOfferView } from "./advice";
import { Panel } from "./components";
import { AskPicker, DeclinePicker } from "./decline";
import { Link } from "./router";

export function OfferPanel({ w, f }: { w: World; f: Fighter }) {
  const offer = w.career.fightOffers.find((o) => o.fighter === f.id && o.status === "open");
  const [picking, setPicking] = useState<"no" | "ask" | null>(null);
  if (!offer) return null;
  const opp = w.fighters[offer.opp];
  const msg = w.inbox.find((m) => m.ref === offer.id && m.needs);
  const yes = msg?.actions?.find((a) => a.id === "accept")?.label ?? "Accept";
  const no = msg?.actions?.find((a) => a.id === "decline")?.label ?? "Decline";
  const say = (a: string, tone?: "good") => {
    toast(answer(w, msg!.id, a), tone);
    setPicking(null);
    changed();
  };
  return (
    <Panel title={offer.stay ? "New opponent" : offer.shortNotice ? "Short-notice call" : `${PROMOTIONS[offer.promo].short} fight offer`} hint={offer.expires <= w.day ? "answer today" : `answer by ${fmtDate(offer.expires)}`} className={offer.shortNotice ? "accent" : "gold"}>
      <FightOfferView w={w} o={offer} f={f} compact />
      {msg && !picking && (
        <div className="row" style={{ marginTop: 16 }}>
          <button className="btn primary" onClick={() => say("accept", "good")}>{yes}</button>
          <button className="btn danger" onClick={() => setPicking("no")}>{no}…</button>
          {canAsk(w, offer) && <button className="btn" onClick={() => setPicking("ask")}>Ask for…</button>}
          <Link to={`/inbox/${msg.id}`} className="textlink">All the reasons</Link>
          <Link to={`/fighter/${opp.id}`} className="textlink">Scout {opp.surname}</Link>
        </div>
      )}
      {msg && picking === "ask" && <AskPicker w={w} o={offer} onCancel={() => setPicking(null)} onPick={(k) => say(`ask:${k}`)} />}
      {msg && picking === "no" && <DeclinePicker w={w} o={offer} onCancel={() => setPicking(null)} onPick={(r) => say(`decline:${r}`)} />}
    </Panel>
  );
}
