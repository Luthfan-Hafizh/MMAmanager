// The row of weight classes over the rankings and the title history, in one word each so that all of
// them stand on one line, and the row of promotions on a page's stage.

import { DIVISIONS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, type PromoId } from "../../data/promotions";
import { ScrollRow } from "../components";
import { go } from "../router";

/** "Bantam", "Light heavy", "W straw". */
export const divWord = (d: DivisionId): string => {
  const s = DIVISIONS[d].name.replace("Women's ", "W ").replace(/weight$/i, "").trim();
  return s.charAt(0) + s.slice(1).toLowerCase();
};

export interface DivPick {
  id: string;
  label: string;
  /** The whole name, read out and shown on hover. */
  name?: string;
  gold?: boolean;
}

export function DivRow({ value, picks, onPick, label = "Weight classes" }: { value: string; picks: DivPick[]; onPick: (id: string) => void; label?: string }) {
  return (
    <ScrollRow className="dv" active={value} label={label}>
      {picks.map((p) => (
        <button key={p.id} type="button" className={`${p.id === value ? "on" : ""}${p.gold ? " gold" : ""}`} aria-pressed={p.id === value} aria-label={p.name} title={p.name} onClick={() => onPick(p.id)}>{p.label}</button>
      ))}
    </ScrollRow>
  );
}

export const divPicks = (list: DivisionId[]): DivPick[] => list.map((d) => ({ id: d, label: divWord(d), name: DIVISIONS[d].name }));

/** The promotions as a stage's tabs. */
export function PromoTabs({ list, value, to }: { list: PromoId[]; value: PromoId; to: (p: PromoId) => string }) {
  return (
    <ScrollRow className="tabs" active={value} label="Promotions">
      {list.map((x) => <button key={x} className={x === value ? "on" : ""} aria-current={x === value ? "page" : undefined} onClick={() => go(to(x))}>{PROMOTIONS[x].short}</button>)}
    </ScrollRow>
  );
}
