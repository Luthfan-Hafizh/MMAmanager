// Coach mode: a retired fighter opens a gym and takes on one protégé, the agency alongside.

import { ageAt } from "../core/time";
import { clamp } from "../core/util";
import { countryOf } from "../data/countries";
import { pillarRating } from "../model/attributes";
import type { Fighter, Gym, World } from "../model/types";
import { addControlled } from "../world/create";
import { addNews, fullName, nextId, touch, touchRoster } from "../world/core";
import { notify } from "./inbox";
import { becomeManager } from "./retire";

/** The prospects a retired fighter could take on: young, unsigned to the player, the best potential first, from home first. */
export function protegeOptions(w: World): Fighter[] {
  const me = w.career.retiredFighter ? w.fighters[w.career.retiredFighter] : null;
  if (!me) return [];
  const region = countryOf(me.country).region;
  return Object.values(w.fighters)
    .filter((f) => f.status === "active" && !f.ctrl && !f.real && ageAt(f.birth, w.day) <= 22 && f.hid.pot >= 70 && countryOf(f.country).region === region)
    .sort((a, b) => Number(b.country === me.country) - Number(a.country === me.country) || b.hid.pot - a.hid.pot)
    .slice(0, 6);
}

/** The coach's gym: the old fighter's strengths are the coaching. */
export function becomeCoach(w: World, protegeId: string): string {
  const me = w.career.retiredFighter ? w.fighters[w.career.retiredFighter] : null;
  const p = w.fighters[protegeId];
  if (!me || !p) return "";
  becomeManager(w, `${me.surname} Coaching`);
  const q = (v: number) => Math.round(clamp(v, 40, 88));
  const legacy = me.legacy ?? 0;
  const c = countryOf(me.country);
  const g: Gym = {
    id: nextId(w, "gym"),
    name: `Team ${me.surname}`,
    country: me.country,
    city: c.cities[0],
    rep: q(45 + legacy / 3),
    facilities: 50,
    coaches: {
      head: q(55 + me.attrs.fightIQ * 1.2 + legacy / 6),
      striking: q(pillarRating(me.attrs, "striking") * 0.85),
      wrestling: q(pillarRating(me.attrs, "wrestling") * 0.85),
      grappling: q(pillarRating(me.attrs, "grappling") * 0.85),
      sc: 50,
    },
    headCoach: fullName(me),
    fee: 0,
    owner: "agency",
  };
  w.gyms[g.id] = g;
  addControlled(w, p);
  p.gym = g.id;
  touchRoster(w, p);
  w.career.coach = { gym: g.id, protege: p.id, since: w.day };
  notify(w, { kind: "client", fighter: p.id, from: fullName(p), subject: `${fullName(p)}, the protégé`, body: `${fullName(me)} opens ${g.name} in ${g.city} and takes on ${fullName(p)} (${Math.floor(ageAt(p.birth, w.day))}), a prospect with real potential. Everything learned in a career goes into one fighter now: you plan the training, the camps and the fights. The agency is open too, if more fighters come knocking.` });
  addNews(w, { kind: "other", fighters: [me.id, p.id], text: `${fullName(me)} turns coach: ${g.name} opens with ${fullName(p)} as its first fighter.` });
  touch(w);
  return `${g.name} is open, with ${fullName(p)}.`;
}

