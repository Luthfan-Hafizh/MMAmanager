// The agency's first day: its name on the stage as it's typed, and up to three first clients out of the
// prospects who would sign with nobody's agency, each with the reason to.

import { useMemo, useState } from "react";
import { AGENT_COST, clientCapacity } from "../../career/agency";
import { leadWhy } from "../../career/stable";
import { ageYears } from "../../core/time";
import { countWord, lowerStart, money } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { ovr } from "../../model/attributes";
import type { World } from "../../model/types";
import { fullName, recordText } from "../../world/core";
import { starterClients } from "../../world/create";
import { Fig } from "../art";
import { Flag, Ovr, Panel } from "../components";
import { MakeBar, MakeFoot, MakeStage, type Crumb } from "./frame";

export const FIRST_CLIENTS = 3;

export function Office({ w, name, setName, person, setPerson, picks, setPicks, crumbs, out, onBack, onStart }: { w: World; name: string; setName: (v: string) => void; person: string; setPerson: (v: string) => void; picks: string[]; setPicks: (f: (p: string[]) => string[]) => void; crumbs: Crumb[]; out: { label: string; go: () => void }; onBack: () => void; onStart: () => void }) {
  const [all, setAll] = useState(false);
  const list = useMemo(() => {
    const said: Record<string, number> = {};
    return starterClients(w, 30).map((f) => ({ f, why: leadWhy(w, f, said) }));
  }, [w]);
  const full = picks.length >= FIRST_CLIENTS;
  const toggle = (id: string) => setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= FIRST_CLIENTS ? p : [...p, id]));
  const taken = (w.agencies ?? []).some((a) => a.name.toLowerCase() === name.trim().toLowerCase());
  const missing = !name.trim() ? "Give the agency a name" : taken ? "There is an agency by that name already" : !picks.length ? "Pick at least one client" : null;
  const shown = all ? list : list.slice(0, 12);
  const a = w.career.agency!;
  return (
    <div className="mk">
      <MakeStage
        bar={<MakeBar crumbs={crumbs} out={out} logo />}
        eyebrow={<span>{person.trim() ? `${person.trim()}'s management company` : "A management company"}</span>}
        title={name.trim() || "Your agency"}
        blank={!name.trim()}
        say={`${picks.length ? `${picks.map((id) => fullName(w.fighters[id])).join(", ").replace(/, ([^,]*)$/, " and $1")} ${picks.length === 1 ? "comes" : "come"} with you.` : "An office, one agent and a phone."} You take ${a.cut}% of every purse and a fifth of every sponsor.`}
        figs={<><Fig n={money(w.career.money)} k="In the bank" /><Fig n={clientCapacity(w)} k="Clients at most, with one agent" /><Fig n={money(AGENT_COST)} k="A month, each agent" /></>}
      />
      <div className="wrap page-body mk-body mk-office">
        <Panel title="The door sign">
          <div className="mk-form one">
            <label className="field">Agency<input className="input" value={name} maxLength={40} autoFocus onChange={(e) => setName(e.target.value)} /></label>
            <label className="field">Your name<input className="input" value={person} maxLength={40} placeholder="Optional" onChange={(e) => setPerson(e.target.value)} /></label>
          </div>
          <p className="mk-note">More clients come from Scouting: you sit down with them, and they ask what they'd get out of it.</p>
        </Panel>
        <Panel title="The first clients" hint={full ? "All three chosen: take one off to pick another" : `Up to ${countWord(FIRST_CLIENTS).toLowerCase()}. ${picks.length ? `${countWord(FIRST_CLIENTS - picks.length)} more` : "They've already said yes to the right offer"}`}>
          <ul className="mk-cl">
            {shown.map(({ f, why }) => {
              const on = picks.includes(f.id);
              return (
                <li key={f.id}>
                  <button type="button" aria-pressed={on} disabled={full && !on} className={on ? "on" : ""} onClick={() => toggle(f.id)}>
                    <i aria-hidden="true" />
                    <span className="mk-cl-w"><b><Flag code={f.country} /> {fullName(f)}</b><small>{DIVISIONS[f.div].name}{f.promo ? `, ${PROMOTIONS[f.promo].short}` : ""}</small></span>
                    <span className="mk-cl-y">{why}</span>
                    <span className="mk-cl-r">{recordText(f)}<small>{ageYears(f.birth, w.day)} years old</small></span>
                    <Ovr v={ovr(f.attrs)} sm />
                  </button>
                </li>
              );
            })}
          </ul>
          {!all && list.length > shown.length && <button type="button" className="btn sm" onClick={() => setAll(true)}>{list.length - shown.length} more</button>}
        </Panel>
      </div>
      <MakeFoot who={name.trim() || "Your agency"} say={picks.length ? `${countWord(picks.length)} ${lowerStart(picks.length === 1 ? "Client" : "Clients")}` : "No clients yet"} back={{ go: onBack }} next={{ label: "Open the agency", go: onStart }} missing={missing ? { text: missing } : null} />
    </div>
  );
}
