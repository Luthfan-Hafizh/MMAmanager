// The data editor, opened from the title screen as in FIFA: on your database (changes to the
// real fighters and gyms, put into new careers that start with it) or on a career's world
// without playing it. The changes travel as data-pack files (world/editor.ts); its screens are
// in ui/editor/.

import { Changes } from "../editor/changes";
import { FighterEditor } from "../editor/fighters";
import type { Scope } from "../editor/frame";
import { GymEditor } from "../editor/gyms";
import { Scenarios } from "../editor/scenarios";

export function Editor({ tab, id, scope = "career" }: { tab?: string; id?: string; scope?: Scope }) {
  if (tab === "gyms") return <GymEditor id={id} scope={scope} />;
  if (tab === "pack") return <Changes scope={scope} />;
  if (tab === "scenarios" && scope === "career") return <Scenarios />;
  return <FighterEditor id={id} scope={scope} />;
}
