// The attributes as the body, the background and the styles make them, beside the screens that make
// them: a choice on the left shows here at once. On Easy the same list moves points around.

import { lowerStart } from "../../core/util";
import { useState } from "react";
import { FIGHT_EFFECT } from "../../data/attreffect";
import { FIGHT_STYLES, type StyleId } from "../../data/fightstyles";
import { ATTR_GROUPS, ATTR_INFO, GROUP_NAMES, attrBand, groupRating, ovrOf, type AttrGroup, type AttrKey } from "../../model/attributes";
import { EDIT_LIMIT, EDIT_POOL, canEdit, editsLeft, editsMoved, isInnate, type AttrEdits } from "../../world/shape";

/** The groups in two columns as long as each other. */
const COLS: AttrGroup[][] = [["striking", "physical"], ["wrestling", "grappling", "mental"]];

export interface AttrMoves {
  edits: AttrEdits | undefined;
  /** The attributes before any points were moved. */
  shaped: Record<AttrKey, number>;
  onChange: (e: AttrEdits | undefined) => void;
}

export function LiveAttrs({ final, picks, body, moves }: { final: Record<AttrKey, number>; picks: StyleId[]; body: Partial<Record<AttrKey, number>>; moves?: AttrMoves }) {
  const ed = moves?.edits ?? {};
  const [on, setOn] = useState(() => Object.keys(ed).length > 0);
  const edit = !!moves && on;
  const left = editsLeft(ed);
  const moved = editsMoved(ed);
  const by = new Map<AttrKey, string[]>();
  for (const id of picks) for (const k of FIGHT_STYLES[id].keys) by.set(k, [...(by.get(k) ?? []), FIGHT_STYLES[id].name]);
  const bump = (k: AttrKey, d: 1 | -1) => {
    if (!moves || !canEdit(ed, moves.shaped, k, d)) return;
    const next: AttrEdits = { ...ed, [k]: (ed[k] ?? 0) + d };
    if (!next[k]) delete next[k];
    moves.onChange(Object.keys(next).length ? next : undefined);
  };
  return (
    <section className={`la${edit ? " edit" : ""}`} aria-label="Attributes">
      <header>
        <h3>What that makes</h3>
        <span><b>{Math.round(ovrOf(final))}</b> overall</span>
      </header>
      {moves && (
        <p className="la-mv">
          {edit ? (
            <>
              <b className={left > 0 ? "warn" : ""}>{left} to give</b>, {moved} of {EDIT_POOL} moved, {EDIT_LIMIT} either way at most.
              <span>
                {moved > 0 || left > 0 ? <button type="button" className="textlink" onClick={() => moves.onChange(undefined)}>Put them back</button> : null}
                <button type="button" className="textlink" onClick={() => setOn(false)}>Done</button>
              </span>
            </>
          ) : (
            <>On Easy you can move points between them. <button type="button" className="textlink" onClick={() => setOn(true)}>Move points</button></>
          )}
        </p>
      )}
      <div className="la-cols">
        {COLS.map((col) => <div key={col[0]}>{col.map((g) => (
          <div key={g} className="la-g">
            <h4>{GROUP_NAMES[g]}<b>{groupRating(final, g)}</b></h4>
            {(ATTR_GROUPS[g] as readonly AttrKey[]).map((k) => {
              const v = Math.round(final[k]);
              const fx = body[k] ?? 0;
              const d = ed[k] ?? 0;
              const tip = [by.has(k) ? `Your styles are built on it: ${by.get(k)!.join(", ")}` : "", isInnate(k) ? "Inborn: it grows slower than the rest" : "", Math.abs(fx) >= 0.15 ? `The body: ${fx > 0 ? "+" : "−"}${Math.abs(fx).toFixed(1)}` : ""].filter(Boolean).join(". ");
              return (
                <div key={k} className={`la-r${by.has(k) ? " key" : ""}`} title={tip || undefined}>
                  <span>{edit ? ATTR_INFO[k].name.replace("defence", "def.").replace("striking", "strikes") : ATTR_INFO[k].name}{isInnate(k) && <i aria-label=", inborn">•</i>}</span>
                  {Math.abs(fx) >= 0.3 ? <em className={fx > 0 ? "is-up" : "is-down"} aria-label={`the body ${fx > 0 ? "adds" : "takes"} ${Math.abs(fx).toFixed(1)}`}>{fx > 0 ? "▲" : "▼"}</em> : null}
                  {edit && <button type="button" aria-label={`${ATTR_INFO[k].name} down`} disabled={!canEdit(ed, moves.shaped, k, -1)} onClick={() => bump(k, -1)}>−</button>}
                  <b className={`a-${attrBand(v)}${d ? " moved" : ""}`}>{v}</b>
                  {edit && <button type="button" aria-label={`${ATTR_INFO[k].name} up`} disabled={!canEdit(ed, moves.shaped, k, 1)} onClick={() => bump(k, 1)}>+</button>}
                </div>
              );
            })}
          </div>
        ))}</div>)}
      </div>
      {moved > 0 && (
        <ul className="la-fx">
          {(Object.keys(ed) as AttrKey[]).filter((k) => ed[k]).map((k) => (
            <li key={k} className={ed[k]! > 0 ? "is-up" : "is-down"}>
              <b>{ed[k]! > 0 ? `+${ed[k]}` : `−${Math.abs(ed[k]!)}`} {lowerStart(ATTR_INFO[k].name)}:</b> {ed[k]! > 0 ? FIGHT_EFFECT[k] : `a little weaker here (higher means ${FIGHT_EFFECT[k]})`}
            </li>
          ))}
        </ul>
      )}
      <p className="la-key">Heavy: what your styles are built on. <i>•</i> inborn, grows slower. <em className="is-up">▲</em> <em className="is-down">▼</em> what the body does.</p>
    </section>
  );
}
