// A set of the Editor's changes as it travels: a file, your database, another career. On its own so
// the title screen can read your database without the editor behind it.

import type { Edit } from "../model/types";

export const PACK_KIND = "mma-manager-data-pack";

export interface DataPack {
  kind: typeof PACK_KIND;
  v: 1;
  /** The career it was saved from: the world's own made-up fighters and gyms load back only there. */
  world: string;
  /** `r`: a real fighter or gym, the same in every career. */
  edits: (Edit & { r?: 1 })[];
}

/** A change without what stood there before, which is its own world's. */
export const bareEdit = (e: Edit): Edit => ({ k: e.k, id: e.id, set: { ...e.set } });
