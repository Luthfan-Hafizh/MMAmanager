// Who answers what: the questions that come back every camp, and the answer each gets without asking
// (career/habits.ts). In a sports manager this is the staff's list of responsibilities.

import { HABITS, habitOf, setHabit } from "../../career/habits";
import { taxGroup, taxHome } from "../../career/tax";
import { changed, toast, useWorld } from "../../state/store";
import { OptRow } from "../components";
import { Link } from "../router";

export function WhoAnswers() {
  const w = useWorld();
  const agency = w.career.mode === "manager";
  const f = agency ? undefined : w.fighters[w.career.fighters[0]];
  const fc = f && w.career.fc[f.id];
  const taxed = !!f && !!fc && taxGroup(taxHome(w, f)) !== "us";
  // An agency's clients sell their own tickets; what's left is the same for both.
  const list = HABITS.filter((h) => !agency || h.id !== "tickets");
  return (
    <div className="opt-list">
      {list.map((h) => (
        <OptRow key={h.id} label={h.name} help={h.when}>
          <select
            className="input"
            aria-label={h.name}
            value={habitOf(w, h.id) ?? ""}
            onChange={(e) => {
              const way = e.target.value;
              setHabit(w, h.id, way || null);
              changed();
              toast(way ? `${h.name}: ${h.can.find((x) => x.v === way)!.label.toLowerCase()}, from now on.` : `${h.name}: you're asked every time.`, "good");
            }}
          >
            <option value="">{agency ? "Ask the agency" : "Ask me"}</option>
            {h.can.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}
          </select>
        </OptRow>
      ))}
      {taxed && (
        <OptRow label="The US tax agreement" help="When a fight in the US is worth its fee">
          <select className="input" aria-label="The US tax agreement" value={fc!.cwaAlways ? "always" : ""} onChange={(e) => { fc!.cwaAlways = e.target.value ? true : undefined; changed(); }}>
            <option value="">Ask me</option>
            <option value="always">The accountant applies</option>
          </select>
        </OptRow>
      )}
      <OptRow label="Fight offers" help={agency ? "Each client's own standing order: every fight, ranked opponents only, or the analyst's call" : "Every fight, ranked opponents only, or the adviser's call"}>
        <Link to={agency ? "/agency" : "/contracts"} className="btn sm">{agency ? "On the clients' page" : "On the Contracts page"}</Link>
      </OptRow>
    </div>
  );
}
