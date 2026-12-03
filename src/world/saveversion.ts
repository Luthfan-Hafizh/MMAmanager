// The save format's version, on its own so the title screen can check a save without
// loading the world's code (world/create.ts re-exports both; bump them there in spirit:
// a change to the save format bumps SAVE_VERSION here and adds a migrate step in create.ts).

export const SAVE_VERSION = 10;
/** The oldest save format this version can bring up to date. */
export const OLDEST_SAVE = 1;
