// How a fighter's attributes take their shape. Two things on top of the level:
// - the inborn ones (the chin, strength, speed, toughness, heart) sit much closer
//   together across levels than the skills do: an amateur can have a granite chin,
//   and a champion a glass one. Training still moves them (neck work for the chin).
// - for a created fighter, the three styles picked: each one's key attributes come up,
//   paid for by the skills no picked style uses, so the overall stays at the start level.
//   Then the player's own edits, inside a few points either way.

import { clamp } from "../core/util";
import { FIGHT_STYLES, type StyleId } from "../data/fightstyles";
import { ATTRS, ovrOf, type AttrKey } from "../model/attributes";

/** Born with more than built. */
export const INNATE: readonly AttrKey[] = ["chin", "power", "strength", "speed", "toughness", "heart"];
const INNATE_SET = new Set<AttrKey>(INNATE);

/** Where the inborn attributes centre, and how much of the level they follow. */
export const INNATE_CENTER = 11.5;
export const INNATE_LEVEL = 0.4;
export const INNATE_TOP = 0.7;

/** The inborn attributes' mean for a level whose skills average `mean`. */
export function innateMean(mean: number): number {
  // Above the middle the elite keep more of it: the best are often born with the power and the chin too.
  return INNATE_CENTER + (mean - INNATE_CENTER) * (mean > INNATE_CENTER ? INNATE_TOP : INNATE_LEVEL);
}

export function isInnate(k: AttrKey): boolean {
  return INNATE_SET.has(k);
}

/** Move the skills (never the inborn attributes, nor those held) until the overall is the target. */
export function fitOvr(a: Record<AttrKey, number>, target: number, hold: ReadonlySet<AttrKey> = new Set(), floor?: Partial<Record<AttrKey, number>>): void {
  const all = ATTRS.filter((k) => !INNATE_SET.has(k) && !hold.has(k));
  for (let pass = 0; pass < 16; pass++) {
    const cur = ovrOf(a);
    if (Math.abs(cur - target) < 0.05) break;
    // Going down, an attribute already at its floor gives no more: the others pay.
    const free = cur > target && floor ? all.filter((k) => a[k] > (floor[k] ?? 1) + 0.01) : all;
    if (!free.length) break;
    const shift = ((target - cur) / 4) * (ATTRS.length / free.length);
    for (const k of free) a[k] = clamp(a[k] + shift, Math.min(a[k], floor?.[k] ?? 1), 20);
  }
}

/** How far below the background's own number the styles' lift can push an attribute it doesn't use. */
export const LIFT_FLOOR = 2;

/**
 * How much a picked style lifts each of its key attributes, and the most any one attribute gains from
 * all three. A style is learned, so it lifts skills; the body it is fought with (power, strength, speed)
 * comes up much less. Lifted like a skill it made a created fighter who hit like nobody else of the
 * level: two thirds of the fights won at the same overall, and twice the knockouts.
 */
export const STYLE_LIFT = 1.4;
export const STYLE_LIFT_MAX = 3;
export const STYLE_LIFT_BODY = 0.45;
export const STYLE_LIFT_BODY_MAX = 0.9;

/** What the picked styles add, attribute by attribute. */
export function styleLift(styles: StyleId[]): Partial<Record<AttrKey, number>> {
  const out: Partial<Record<AttrKey, number>> = {};
  for (const id of styles) {
    const def = FIGHT_STYLES[id];
    if (!def) continue;
    for (const k of def.keys) out[k] = INNATE_SET.has(k) ? Math.min(STYLE_LIFT_BODY_MAX, (out[k] ?? 0) + STYLE_LIFT_BODY) : Math.min(STYLE_LIFT_MAX, (out[k] ?? 0) + STYLE_LIFT);
  }
  return out;
}

/** Edits before the career: each attribute up to this far either way, and this many points moved in all. */
export const EDIT_LIMIT = 3;
export const EDIT_POOL = 12;
export type AttrEdits = Partial<Record<AttrKey, number>>;

/** Points still free to spend: taken off one attribute, given to another. */
export function editsLeft(e: AttrEdits | undefined): number {
  const v = Object.values(e ?? {}) as number[];
  return v.filter((x) => x < 0).reduce((a, x) => a - x, 0) - v.filter((x) => x > 0).reduce((a, x) => a + x, 0);
}

/** Points moved so far (the pool caps it). */
export function editsMoved(e: AttrEdits | undefined): number {
  return (Object.values(e ?? {}) as number[]).filter((x) => x > 0).reduce((a, x) => a + x, 0);
}

/** Whether one more point can go to (+1) or come off (-1) an attribute. */
export function canEdit(e: AttrEdits | undefined, base: Record<AttrKey, number>, k: AttrKey, d: 1 | -1): boolean {
  const cur = e?.[k] ?? 0;
  const next = cur + d;
  if (Math.abs(next) > EDIT_LIMIT) return false;
  if (base[k] + next < 1 || base[k] + next > 20) return false;
  // Going up takes a free point, unless it only gives back a point taken off.
  if (d > 0 && cur >= 0 && editsLeft(e) <= 0) return false;
  // Taking off beyond the pool: nothing to spend it on any more.
  if (d < 0 && cur <= 0 && editsMoved(e) + editsLeft(e) >= EDIT_POOL) return false;
  return true;
}

/**
 * A created fighter's attributes: the expected ones for the background, body and age, a
 * quarter of the dice's roll on top (no wild draws), the picked styles' lift, the player's
 * edits, and the overall back at the start level. The same numbers New Career shows.
 */
export function createdAttrs(expect: Record<AttrKey, number>, styles: StyleId[], target: number, edits?: AttrEdits, rolled?: Record<AttrKey, number>): Record<AttrKey, number> {
  const a = { ...expect };
  if (rolled) for (const k of ATTRS) a[k] = expect[k] + (rolled[k] - expect[k]) * 0.25;
  const lift = styleLift(styles);
  const held = new Set<AttrKey>(Object.keys(lift) as AttrKey[]);
  for (const k of held) a[k] = clamp(a[k] + (lift[k] ?? 0), 1, 20);
  const floor = Object.fromEntries(ATTRS.map((k) => [k, Math.max(1, a[k] - LIFT_FLOOR)])) as Record<AttrKey, number>;
  fitOvr(a, target, held, floor);
  const ed = Object.entries(edits ?? {}).filter(([, v]) => v) as [AttrKey, number][];
  if (ed.length) {
    for (const [k, v] of ed) {
      a[k] = clamp(a[k] + v, 1, 20);
      held.add(k);
    }
    fitOvr(a, target, held, floor);
  }
  for (const k of ATTRS) a[k] = Math.round(clamp(a[k], 1, 20) * 10) / 10;
  return a;
}
