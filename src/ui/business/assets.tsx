// What the money is put into: the markets, and a gym with your name on the door (career/business.ts).

import { useState } from "react";
import { cantOpen, gymIncome, gymPlace, gymValue, invest, openGym, OWN_GYMS, playerGym, sellGym, upgradeGym, withdrawInvestment } from "../../career/business";
import { money } from "../../core/util";
import type { World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { confirmBox, Panel } from "../components";
import { Link } from "../router";

const tone = (v: number) => (v < 0 ? "bad" : v > 0 ? "good" : "");

/** Money in the markets: about 6% a year over the long run, and down some months. */
export function InvestPanel({ w }: { w: World }) {
  const inv = w.career.invest;
  const have = w.career.money;
  const [amount, setAmount] = useState(() => (have >= 100000 ? 50000 : have >= 40000 ? 25000 : 5000));
  const bal = inv?.balance ?? 0;
  const gain = inv ? inv.balance - inv.paidIn : 0;
  const last = inv?.last ?? 0;
  const quick = [...new Set([0.25, 0.5].map((x) => Math.round((have * x) / 5000) * 5000))].filter((v) => v >= 5000 && v !== amount);
  return (
    <Panel title="Investments" hint="About 6% a year over the long run, and some months it falls">
      <div className="mn-inv">
        <div><b>{money(bal)}</b><span>Invested</span></div>
        <div><b className={tone(gain)}>{money(gain, { sign: true })}</b><span>Gain so far</span></div>
        <div><b className={tone(last)}>{money(last, { sign: true })}</b><span>Last month</span></div>
      </div>
      <div className="mn-put">
        <input className="input" type="number" min={0} step={5000} value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} aria-label="Amount to put in or take out" />
        <button className="btn primary" onClick={() => { toast(invest(w, amount), "good"); changed(); }} disabled={amount <= 0 || have < amount}>Put in</button>
        <button className="btn" onClick={() => { toast(withdrawInvestment(w, amount)); changed(); }} disabled={amount <= 0 || bal <= 0}>Take out</button>
        {bal > 0 && <button className="textlink" onClick={() => { toast(withdrawInvestment(w, bal)); changed(); }}>Take it all out</button>}
      </div>
      {quick.length > 0 && <div className="pills mn-quick">{quick.map((v) => <button key={v} className="pill" onClick={() => setAmount(v)}>{money(v)}</button>)}</div>}
      <p className="mn-note">An overdraft is covered from here on the first of the month.</p>
    </Panel>
  );
}

/** A gym of your own: no gym cut, no membership, and a room that grows with the career. */
export function OwnGymPanel({ w }: { w: World }) {
  const f = w.career.mode === "fighter" ? w.fighters[w.career.fighters[0]] : undefined;
  const [name, setName] = useState(() => (f ? `${f.surname} Fight Team` : ""));
  const g = playerGym(w);
  if (g) {
    const t = OWN_GYMS[g.ownTier ?? 0];
    const up = OWN_GYMS[(g.ownTier ?? 0) + 1];
    const upCost = up ? up.cost - t.cost : 0;
    const income = gymIncome(w, g);
    const net = income - t.run;
    const agency = g.owner === "agency";
    const here = agency ? w.career.fighters.filter((id) => w.fighters[id]?.gym === g.id).length : 0;
    const value = gymValue(w, g);
    const sell = () =>
      void confirmBox({
        title: `Sell ${g.name}?`,
        body: `${money(value)} for it now. It carries on as a gym like any other under its new owners; ${agency ? "clients" : "you"} can still train there, paying the usual cut from the purses.`,
        ok: `Sell for ${money(value)}`,
        danger: true,
      }).then((yes) => {
        if (!yes) return;
        toast(sellGym(w), "good");
        changed();
      });
    const grow = () =>
      up &&
      void confirmBox({ title: `Make it ${up.name.toLowerCase()}?`, body: `Coaches at ${up.q}, facilities ${up.fac}, and ${money(up.run)} a month to run. It costs ${money(upCost)}.`, ok: `Upgrade for ${money(upCost)}` }).then((yes) => {
        if (!yes) return;
        toast(upgradeGym(w), "good");
        changed();
      });
    return (
      <Panel title={agency ? "The agency's gym" : "Your gym"} hint={net >= 0 ? `${money(net)} a month ahead` : `${money(-net)} a month to run`}>
        <h4 className="mn-gym">{g.name}<span>{t.name} in {g.city}, head coach {g.headCoach}</span></h4>
        <div className="mn-inv">
          <div><b>{t.q}</b><span>Coaches</span></div>
          <div><b>{g.facilities}</b><span>Facilities</span></div>
          <div><b>{money(income)}</b><span>Members pay a month, against {money(t.run)} to run</span></div>
        </div>
        <p className="mn-note">
          {agency
            ? `No gym cut for clients who train here (${here} do). Members come for the name on the door and the fighters in the room.`
            : f && f.gym !== g.id
            ? <>{f.surname} trains somewhere else for now. <Link to="/training?tab=gym" className="textlink">Move back</Link></>
            : "No cut from the purses. Members come for the name on the door: the more famous, the more they pay."}
        </p>
        <div className="mn-put">
          {up ? <button className="btn primary" disabled={w.career.money < upCost} onClick={grow}>Upgrade to {up.name.toLowerCase()} ({money(upCost)})</button> : <span className="small">As good as a gym gets.</span>}
          <button className="textlink" onClick={sell}>Sell it for {money(value)}</button>
        </div>
      </Panel>
    );
  }
  if (!f || f.status !== "active") return null;
  const general = cantOpen(w, f, 0, name);
  return (
    <Panel title="A gym of your own" hint="No gym cut and no membership">
      <label className="field">The name on the door<input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
      <ul className="mn-tiers">
        {OWN_GYMS.map((t) => {
          const no = cantOpen(w, f, t.tier, name);
          return (
            <li key={t.tier}>
              <div><b>{t.name}</b><span>Coaches {t.q}, facilities {t.fac}, {money(t.run - t.income)} a month to run</span></div>
              <button
                className="btn"
                disabled={!!no}
                title={no ?? undefined}
                onClick={() =>
                  void confirmBox({
                    title: `Open ${name.trim()}?`,
                    body: `${t.name} in ${gymPlace(w, f).city}: coaches at ${t.q}, facilities ${t.fac}. It costs ${money(t.cost)} to open and ${money(t.run - t.income)} a month to run, and ${f.surname} trains there from now on with no gym cut from the purses.`,
                    ok: `Open for ${money(t.cost)}`,
                  }).then((yes) => {
                    if (!yes) return;
                    toast(openGym(w, f, t.tier, name), "good");
                    changed();
                  })
                }
              >
                {money(t.cost)}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mn-note">{general && !general.startsWith("That takes") ? general : w.career.money < OWN_GYMS[0].cost ? `${money(OWN_GYMS[0].cost - Math.max(0, w.career.money))} short of the smallest one.` : `It opens in ${gymPlace(w, f).city}.`}</p>
    </Panel>
  );
}
