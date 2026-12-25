// The pages about your fighter, in a career that has none right now: the gloves are hung up and what
// comes after hasn't been picked, or an agency has nobody signed. One stage says so, and leads on.

import type { World } from "../model/types";
import { fullName } from "../world/core";
import { Link } from "./router";
import { Stage } from "./stage";

/** The pages that are about somebody you train, book or speak for: their name, and what an agency would find there. */
const ABOUT_YOURS: Record<string, [name: string, agency: string]> = {
  fight: ["Fights", "The camps, the game plans and the fight weeks of your clients are run from here."],
  training: ["Training", "Every client's week is planned here: what they work on, how hard, and in which gym."],
  team: ["Team", "Clients bring their gym's coaches with them. The agency's own people are hired in its office."],
  talk: ["People", "Your clients, their coaches and the matchmakers who book them talk to you here."],
  media: ["Press and rivals", "Your clients' press days, their rivals and their call-outs are here."],
  contracts: ["Contracts", "Your clients' deals, their offers and what every promotion thinks of them are here."],
};

/** Whether this career has nobody to train, book or speak for. */
export const noFighter = (w: World): boolean => !w.career.fighters.some((id) => w.fighters[id]?.status === "active" && w.career.fc[id]);

/** Whether this page needs somebody the career doesn't have. */
export const needsFighter = (w: World, page: string): boolean => !!ABOUT_YOURS[page] && noFighter(w);

export function Nobody({ w, page }: { w: World; page: string }) {
  const [name, agency] = ABOUT_YOURS[page];
  const was = w.career.retiredFighter ? w.fighters[w.career.retiredFighter] : undefined;
  if (w.career.mode === "manager")
    return <Stage eyebrow={name} title="Nobody signed yet" say={agency} acts={<Link to="/scouting" className="btn primary">Find somebody to sign</Link>} />;
  return (
    <Stage
      eyebrow={name}
      first={was && fullName(was)}
      title="The gloves are off"
      say="There's no next fight to get ready for. What comes after is yours to pick: an agency, a young fighter to coach, somebody new to fight as, or a seat to watch from."
      acts={<><Link to="/home" className="btn primary">What comes after</Link>{was && <Link to={`/fighter/${was.id}/story`} className="btn">The life story</Link>}</>}
    />
  );
}
